import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

const num = (v) => Number(v || 0);

async function nextCode(prefix, modelName, field, companyId) {
  const rows = await prisma[modelName].findMany({
    where: { companyId },
    select: { [field]: true },
  });
  let max = 0;
  for (const r of rows) {
    const m = /(\d+)$/.exec(r[field] || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

export async function getInventoryDashboard(companyId, filters = {}) {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const itemWhere = {
    companyId,
    isActive: true,
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.supplierId ? { preferredSupplierId: filters.supplierId } : {}),
  };

  const dateFilter =
    filters.dateFrom || filters.dateTo
      ? {
          ...(filters.dateFrom ? { gte: new Date(`${filters.dateFrom}T00:00:00.000Z`) } : {}),
          ...(filters.dateTo ? { lte: new Date(`${filters.dateTo}T23:59:59.999Z`) } : {}),
        }
      : undefined;

  const [
    items,
    balances,
    pendingMaterialRequests,
    pendingPurchaseOrders,
    openIssueLines,
    recentGrns,
    recentMovements,
    recentIssues,
    pendingRequestList,
    recentActivities,
    allGrnsForCharts,
    allMovementsForCharts,
    departments,
    projects,
  ] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: itemWhere,
      include: { category: true, unit: true, preferredSupplier: true, defaultLocation: true },
    }),
    prisma.stockBalance.findMany({
      where: {
        companyId,
        ...(filters.locationId ? { locationId: filters.locationId } : {}),
        item: itemWhere,
      },
      include: { item: { include: { category: true } }, location: true },
    }),
    prisma.materialRequest.count({
      where: { companyId, status: { in: ['SUBMITTED', 'PENDING_APPROVAL'] } },
    }),
    prisma.purchaseOrder.count({
      where: { companyId, status: { in: ['PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'] } },
    }),
    prisma.itemIssueLine.findMany({
      where: {
        issue: { companyId },
        itemType: 'RETURNABLE',
        status: { in: ['ISSUED', 'RETURN_DUE_SOON', 'OVERDUE', 'PARTIALLY_RETURNED'] },
      },
      include: {
        item: { include: { unit: true } },
        issue: { include: { employee: { include: { department: true } }, project: true } },
      },
      orderBy: { expectedReturnDate: 'asc' },
    }),
    prisma.goodsReceipt.findMany({
      where: { companyId, ...(dateFilter ? { receiptDate: dateFilter } : {}) },
      orderBy: { receiptDate: 'desc' },
      take: 8,
      include: { supplier: true, location: true, receivedBy: { select: { email: true } }, lines: { include: { item: true } } },
    }),
    prisma.stockMovement.findMany({
      where: {
        companyId,
        ...(dateFilter ? { createdAt: dateFilter } : {}),
        ...(filters.locationId ? { locationId: filters.locationId } : {}),
        ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: {
        item: { include: { unit: true, category: true } },
        location: true,
        employee: { select: { firstName: true, lastName: true, employeeCode: true } },
        department: { select: { name: true } },
      },
    }),
    prisma.itemIssue.findMany({
      where: {
        companyId,
        ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
      },
      orderBy: { issueDate: 'desc' },
      take: 8,
      include: {
        employee: { select: { firstName: true, lastName: true, employeeCode: true } },
        department: { select: { name: true } },
        project: { select: { name: true } },
        lines: { include: { item: true } },
      },
    }),
    prisma.materialRequest.findMany({
      where: { companyId, status: { in: ['SUBMITTED', 'PENDING_APPROVAL'] } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        employee: { select: { firstName: true, lastName: true, employeeCode: true } },
        department: { select: { name: true } },
        items: { include: { item: true } },
      },
    }),
    prisma.activityLog.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.goodsReceipt.findMany({
      where: {
        companyId,
        receiptDate: { gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) },
      },
      select: { receiptDate: true, totalAcceptedAmount: true },
    }),
    prisma.stockMovement.findMany({
      where: {
        companyId,
        createdAt: { gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) },
      },
      include: {
        item: { include: { category: true } },
        department: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
    }),
    prisma.department.findMany({ where: { companyId }, select: { id: true, name: true } }),
    prisma.project.findMany({ where: { companyId }, select: { id: true, name: true } }),
  ]);

  // Aggregate per-item stock
  const itemStockMap = new Map();
  for (const b of balances) {
    const cur = itemStockMap.get(b.itemId) || { available: 0, issued: 0, damaged: 0, missing: 0 };
    cur.available += num(b.availableQty);
    cur.issued += num(b.issuedQty);
    cur.damaged += num(b.damagedQty);
    cur.missing += num(b.missingQty);
    itemStockMap.set(b.itemId, cur);
  }

  let totalAvailableStock = 0;
  let totalStockValue = 0;
  let currentlyIssuedItems = 0;
  let lowStockItems = 0;
  let outOfStockItems = 0;
  const lowStockAlerts = [];
  const categoryValueMap = new Map();

  for (const item of items) {
    const st = itemStockMap.get(item.id) || { available: 0, issued: 0, damaged: 0, missing: 0 };
    totalAvailableStock += st.available;
    currentlyIssuedItems += st.issued;
    const itemVal = st.available * num(item.purchasePrice);
    totalStockValue += itemVal;

    const catName = item.category?.name || 'Uncategorized';
    categoryValueMap.set(catName, (categoryValueMap.get(catName) || 0) + st.available);

    if (st.available <= 0) {
      outOfStockItems += 1;
      lowStockAlerts.push({ ...item, availableQty: st.available, alertType: 'OUT_OF_STOCK' });
    } else if (st.available <= num(item.reorderLevel)) {
      lowStockItems += 1;
      lowStockAlerts.push({ ...item, availableQty: st.available, alertType: 'LOW_STOCK' });
    }
  }

  const upcomingReturns = [];
  const overdueReturns = [];
  for (const line of openIssueLines) {
    const remaining = num(line.issuedQty) - num(line.returnedQty) - num(line.damagedQty) - num(line.lostQty);
    if (remaining <= 0) continue;
    const due = line.expectedReturnDate ? new Date(line.expectedReturnDate) : null;
    if (due && due < now) {
      overdueReturns.push({ ...line, remainingQty: remaining });
    } else if (due && due <= in7Days) {
      upcomingReturns.push({ ...line, remainingQty: remaining });
    }
  }

  const monthlyPurchaseExpenditure = recentGrns
    .filter((g) => new Date(g.receiptDate) >= monthStart)
    .reduce((acc, g) => acc + num(g.totalAcceptedAmount), 0);

  // 6-month series
  const monthBuckets = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    monthBuckets.push({
      key,
      month: d.toLocaleString('en-IN', { month: 'short' }),
      expenditure: 0,
      stockIn: 0,
      stockOut: 0,
    });
  }
  const bucketMap = new Map(monthBuckets.map((b) => [b.key, b]));

  for (const g of allGrnsForCharts) {
    const d = new Date(g.receiptDate);
    const b = bucketMap.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (b) b.expenditure += num(g.totalAcceptedAmount);
  }

  const deptMap = new Map();
  const projMap = new Map();
  const topItemMap = new Map();

  for (const m of allMovementsForCharts) {
    const d = new Date(m.createdAt);
    const b = bucketMap.get(`${d.getFullYear()}-${d.getMonth()}`);
    const qty = num(m.quantity);
    if (['STOCK_IN', 'PURCHASE_RECEIPT', 'RETURN_ACCEPTED', 'ADJUSTMENT_ADD'].includes(m.movementType)) {
      if (b) b.stockIn += qty;
    } else if (['ISSUE_CONSUMABLE', 'ISSUE_RETURNABLE', 'ADJUSTMENT_SUB', 'PURCHASE_RETURN'].includes(m.movementType)) {
      if (b) b.stockOut += qty;
    }

    if (['ISSUE_CONSUMABLE', 'ISSUE_RETURNABLE'].includes(m.movementType)) {
      if (m.department?.name) {
        deptMap.set(m.department.name, (deptMap.get(m.department.name) || 0) + qty);
      }
      if (m.project?.name) {
        projMap.set(m.project.name, (projMap.get(m.project.name) || 0) + qty);
      }
      if (m.item?.name) {
        topItemMap.set(m.item.name, (topItemMap.get(m.item.name) || 0) + qty);
      }
    }
  }

  const [damagedItemsCount, itemsUnderMaintenance, totalVendors] = await Promise.all([
    Promise.resolve(balances.reduce((acc, b) => acc + num(b.damagedQty), 0)),
    prisma.maintenanceRecord.count({
      where: { companyId, repairStatus: { in: ['REPORTED', 'UNDER_INSPECTION', 'IN_REPAIR'] } },
    }),
    prisma.supplier.count({ where: { companyId, isActive: true } }),
  ]);

  return {
    kpis: {
      totalActiveItems: items.length,
      totalAvailableStock: Number(totalAvailableStock.toFixed(2)),
      totalStockValue: Number(totalStockValue.toFixed(2)),
      currentlyIssuedItems: Number(currentlyIssuedItems.toFixed(2)),
      damagedItems: Number(damagedItemsCount.toFixed(2)),
      itemsUnderMaintenance,
      totalVendors,
      lowStockItems,
      outOfStockItems,
      pendingMaterialRequests,
      pendingPurchaseOrders,
      returnsDueSoon: upcomingReturns.length,
      overdueReturns: overdueReturns.length,
      monthlyPurchaseExpenditure: Number(monthlyPurchaseExpenditure.toFixed(2)),
    },
    charts: {
      monthlyExpenditure: monthBuckets.map(({ month, expenditure }) => ({ month, expenditure: Number(expenditure.toFixed(2)) })),
      monthlyStockInOut: monthBuckets.map(({ month, stockIn, stockOut }) => ({ month, stockIn, stockOut })),
      categoryDistribution: Array.from(categoryValueMap.entries()).map(([name, value]) => ({ name, value })),
      departmentConsumption: Array.from(deptMap.entries()).map(([name, value]) => ({ name, value })).slice(0, 8),
      projectConsumption: Array.from(projMap.entries()).map(([name, value]) => ({ name, value })).slice(0, 8),
      topConsumedItems: Array.from(topItemMap.entries())
        .map(([name, quantity]) => ({ name, quantity }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 6),
    },
    tables: {
      recentPurchases: recentGrns,
      recentStockIn: recentMovements.filter((m) => ['STOCK_IN', 'PURCHASE_RECEIPT', 'RETURN_ACCEPTED'].includes(m.movementType)).slice(0, 6),
      recentStockOut: recentMovements.filter((m) => ['ISSUE_CONSUMABLE', 'ISSUE_RETURNABLE'].includes(m.movementType)).slice(0, 6),
      recentIssues,
      upcomingReturns: upcomingReturns.slice(0, 8),
      overdueReturns: overdueReturns.slice(0, 8),
      pendingApprovals: pendingRequestList,
      lowStockAlerts: lowStockAlerts.slice(0, 10),
      recentActivities,
    },
    meta: { departments, projects },
  };
}

// ============================================================================
// CATEGORIES, UNITS, LOCATIONS, SUPPLIERS
// ============================================================================

export async function listCategories(companyId) {
  return prisma.itemCategory.findMany({
    where: { companyId },
    orderBy: { name: 'asc' },
    include: { _count: { select: { items: true } } },
  });
}

export async function createCategory(companyId, data) {
  if (!data.name?.trim() || !data.code?.trim()) throw new ApiError(400, 'Category name and code are required.');
  return prisma.itemCategory.create({
    data: {
      companyId,
      name: data.name.trim(),
      code: data.code.trim().toUpperCase(),
      description: data.description || null,
      parentId: data.parentId || null,
      isActive: data.isActive ?? true,
    },
  });
}

export async function updateCategory(companyId, id, data) {
  const existing = await prisma.itemCategory.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Category not found.');
  return prisma.itemCategory.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
    },
  });
}

export async function deleteCategory(companyId, id) {
  const existing = await prisma.itemCategory.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Category not found.');
  return prisma.itemCategory.delete({ where: { id } });
}

export async function listUnits(companyId) {
  return prisma.unitOfMeasure.findMany({ where: { companyId }, orderBy: { name: 'asc' } });
}

export async function createUnit(companyId, data) {
  if (!data.name?.trim() || !data.code?.trim()) throw new ApiError(400, 'Unit name and code are required.');
  return prisma.unitOfMeasure.create({
    data: {
      companyId,
      name: data.name.trim(),
      code: data.code.trim().toUpperCase(),
      baseUnitCode: data.baseUnitCode || null,
      conversionFactor: data.conversionFactor ? Number(data.conversionFactor) : 1,
    },
  });
}

export async function listLocations(companyId) {
  return prisma.storeLocation.findMany({
    where: { companyId },
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { stockBalances: true } } },
  });
}

export async function createLocation(companyId, data) {
  if (!data.name?.trim() || !data.code?.trim()) throw new ApiError(400, 'Location name and code are required.');
  return prisma.storeLocation.create({
    data: {
      companyId,
      name: data.name.trim(),
      code: data.code.trim().toUpperCase(),
      type: data.type || 'MAIN_STORE',
      address: data.address || null,
      isDefault: Boolean(data.isDefault),
      isActive: data.isActive ?? true,
    },
  });
}

export async function updateLocation(companyId, id, data) {
  const existing = await prisma.storeLocation.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Store location not found.');
  return prisma.storeLocation.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.type !== undefined ? { type: data.type } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
    },
  });
}

export async function listSuppliers(companyId) {
  const suppliers = await prisma.supplier.findMany({
    where: { companyId },
    orderBy: { name: 'asc' },
    include: {
      goodsReceipts: { select: { totalAcceptedAmount: true } },
      _count: { select: { purchaseOrders: true, goodsReceipts: true } },
    },
  });
  return suppliers.map((s) => ({
    ...s,
    totalPurchaseAmount: s.goodsReceipts.reduce((acc, g) => acc + num(g.totalAcceptedAmount), 0),
  }));
}

export async function createSupplier(companyId, data) {
  if (!data.name?.trim()) throw new ApiError(400, 'Supplier name is required.');
  return prisma.supplier.create({
    data: {
      companyId,
      name: data.name.trim(),
      companyName: data.companyName || data.name.trim(),
      contactPerson: data.contactPerson || null,
      phone: data.phone || null,
      email: data.email || null,
      address: data.address || null,
      gstin: data.gstin || null,
      paymentTerms: data.paymentTerms || 'Net 30',
      category: data.category || null,
      notes: data.notes || null,
      isActive: data.isActive ?? true,
    },
  });
}

export async function updateSupplier(companyId, id, data) {
  const existing = await prisma.supplier.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Supplier not found.');
  return prisma.supplier.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.companyName !== undefined ? { companyName: data.companyName } : {}),
      ...(data.contactPerson !== undefined ? { contactPerson: data.contactPerson } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.gstin !== undefined ? { gstin: data.gstin } : {}),
      ...(data.paymentTerms !== undefined ? { paymentTerms: data.paymentTerms } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
    },
  });
}

// ============================================================================
// ITEM CATALOGUE
// ============================================================================

export async function listItems(companyId, filters = {}) {
  const items = await prisma.inventoryItem.findMany({
    where: {
      companyId,
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.itemType ? { itemType: filters.itemType } : {}),
      ...(filters.isActive !== undefined && filters.isActive !== ''
        ? { isActive: filters.isActive === 'true' || filters.isActive === true }
        : { isActive: true }),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { sku: { contains: filters.search, mode: 'insensitive' } },
              { brand: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      category: true,
      unit: true,
      preferredSupplier: true,
      defaultLocation: true,
      stockBalances: { include: { location: true } },
    },
  });

  return items.map((item) => {
    const totals = item.stockBalances.reduce(
      (acc, b) => {
        acc.availableQty += num(b.availableQty);
        acc.issuedQty += num(b.issuedQty);
        acc.damagedQty += num(b.damagedQty);
        acc.missingQty += num(b.missingQty);
        return acc;
      },
      { availableQty: 0, issuedQty: 0, damagedQty: 0, missingQty: 0 }
    );
    return {
      ...item,
      ...totals,
      isLowStock: totals.availableQty > 0 && totals.availableQty <= num(item.reorderLevel),
      isOutOfStock: totals.availableQty <= 0,
    };
  });
}

export async function createItem(companyId, userId, data) {
  if (!data.name?.trim() || !data.sku?.trim()) {
    throw new ApiError(400, 'Item name and SKU are required.');
  }

  return prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.create({
      data: {
        companyId,
        sku: data.sku.trim().toUpperCase(),
        barcode: data.barcode || data.sku.trim().toUpperCase(),
        name: data.name.trim(),
        description: data.description || null,
        imageUrl: data.imageUrl || null,
        categoryId: data.categoryId || null,
        subcategory: data.subcategory || null,
        brand: data.brand || null,
        model: data.model || null,
        serialNumber: data.serialNumber || null,
        purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
        warrantyExpiry: data.warrantyExpiry ? new Date(data.warrantyExpiry) : null,
        unitId: data.unitId || null,
        itemType: data.itemType || 'CONSUMABLE',
        purchasePrice: Number(data.purchasePrice || 0),
        gstRate: Number(data.gstRate ?? 18),
        hsnCode: data.hsnCode || null,
        reorderLevel: Number(data.reorderLevel ?? 5),
        minStock: Number(data.minStock ?? 2),
        maxStock: Number(data.maxStock ?? 100),
        preferredSupplierId: data.preferredSupplierId || null,
        defaultLocationId: data.defaultLocationId || null,
        isActive: data.isActive ?? true,
        createdById: userId,
      },
      include: { category: true, unit: true, preferredSupplier: true, defaultLocation: true },
    });

    const openingQty = Number(data.openingStock || 0);
    if (openingQty > 0 && item.defaultLocationId) {
      await tx.stockBalance.upsert({
        where: { itemId_locationId: { itemId: item.id, locationId: item.defaultLocationId } },
        update: { availableQty: { increment: openingQty } },
        create: {
          companyId,
          itemId: item.id,
          locationId: item.defaultLocationId,
          availableQty: openingQty,
        },
      });
      await tx.stockMovement.create({
        data: {
          companyId,
          itemId: item.id,
          locationId: item.defaultLocationId,
          movementType: 'STOCK_IN',
          quantity: openingQty,
          unitCost: Number(data.purchasePrice || 0),
          previousStock: 0,
          balanceAfter: openingQty,
          referenceType: 'OPENING_STOCK',
          referenceId: item.id,
          referenceNumber: item.sku,
          performedById: userId,
          remarks: 'Initial opening stock balance',
        },
      });
    }

    await tx.activityLog.create({
      data: {
        companyId,
        userId,
        actorName: 'Inventory Admin',
        action: 'CREATE_ITEM',
        entityType: 'InventoryItem',
        entityId: item.id,
        details: `Added item ${item.name} (${item.sku})`,
      },
    });

    return item;
  });
}

export async function updateItem(companyId, id, data) {
  const existing = await prisma.inventoryItem.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Item not found.');
  return prisma.inventoryItem.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.categoryId !== undefined ? { categoryId: data.categoryId || null } : {}),
      ...(data.subcategory !== undefined ? { subcategory: data.subcategory } : {}),
      ...(data.brand !== undefined ? { brand: data.brand } : {}),
      ...(data.model !== undefined ? { model: data.model } : {}),
      ...(data.serialNumber !== undefined ? { serialNumber: data.serialNumber } : {}),
      ...(data.purchaseDate !== undefined ? { purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null } : {}),
      ...(data.warrantyExpiry !== undefined ? { warrantyExpiry: data.warrantyExpiry ? new Date(data.warrantyExpiry) : null } : {}),
      ...(data.unitId !== undefined ? { unitId: data.unitId || null } : {}),
      ...(data.itemType !== undefined ? { itemType: data.itemType } : {}),
      ...(data.purchasePrice !== undefined ? { purchasePrice: Number(data.purchasePrice) } : {}),
      ...(data.gstRate !== undefined ? { gstRate: Number(data.gstRate) } : {}),
      ...(data.hsnCode !== undefined ? { hsnCode: data.hsnCode } : {}),
      ...(data.reorderLevel !== undefined ? { reorderLevel: Number(data.reorderLevel) } : {}),
      ...(data.minStock !== undefined ? { minStock: Number(data.minStock) } : {}),
      ...(data.maxStock !== undefined ? { maxStock: Number(data.maxStock) } : {}),
      ...(data.preferredSupplierId !== undefined ? { preferredSupplierId: data.preferredSupplierId || null } : {}),
      ...(data.defaultLocationId !== undefined ? { defaultLocationId: data.defaultLocationId || null } : {}),
      ...(data.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
    },
    include: { category: true, unit: true, preferredSupplier: true, defaultLocation: true },
  });
}

export async function deleteItem(companyId, id) {
  const existing = await prisma.inventoryItem.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Item not found.');
  const movementCount = await prisma.stockMovement.count({ where: { itemId: id } });
  if (movementCount > 0) {
    return prisma.inventoryItem.update({
      where: { id },
      data: { isActive: false },
    });
  }
  return prisma.inventoryItem.delete({ where: { id } });
}

// ============================================================================
// TRANSACTIONAL STOCK MANAGEMENT
// ============================================================================

export async function getStockBalances(companyId, filters = {}) {
  return prisma.stockBalance.findMany({
    where: {
      companyId,
      item: { isActive: true },
      ...(filters.locationId ? { locationId: filters.locationId } : {}),
      ...(filters.itemId ? { itemId: filters.itemId } : {}),
    },
    include: {
      item: {
        include: {
          category: true,
          unit: true,
          issueLines: {
            where: { status: 'ISSUED' },
            include: {
              issue: {
                include: {
                  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
                },
              },
            },
          },
        },
      },
      location: true,
    },
    orderBy: [{ item: { name: 'asc' } }],
  });
}

export async function updateStockBalanceLocation(companyId, balanceId, locationId) {
  const bal = await prisma.stockBalance.findFirst({ where: { id: balanceId, companyId } });
  if (!bal) throw new ApiError(404, 'Stock balance not found.');
  const loc = await prisma.storeLocation.findFirst({ where: { id: locationId, companyId } });
  if (!loc) throw new ApiError(404, 'Office not found.');

  return prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({
      where: { id: bal.itemId },
      data: { defaultLocationId: locationId },
    });
    const existingTarget = await tx.stockBalance.findFirst({
      where: { itemId: bal.itemId, locationId },
    });
    if (existingTarget && existingTarget.id !== bal.id) {
      const merged = await tx.stockBalance.update({
        where: { id: existingTarget.id },
        data: {
          availableQty: Number(existingTarget.availableQty) + Number(bal.availableQty),
          issuedQty: Number(existingTarget.issuedQty) + Number(bal.issuedQty),
          damagedQty: Number(existingTarget.damagedQty) + Number(bal.damagedQty),
          missingQty: Number(existingTarget.missingQty) + Number(bal.missingQty),
        },
      });
      await tx.stockBalance.delete({ where: { id: bal.id } });
      return merged;
    }
    return tx.stockBalance.update({
      where: { id: bal.id },
      data: { locationId },
    });
  });
}

export async function getStockLedger(companyId, filters = {}) {
  return prisma.stockMovement.findMany({
    where: {
      companyId,
      ...(filters.itemId ? { itemId: filters.itemId } : {}),
      ...(filters.locationId ? { locationId: filters.locationId } : {}),
      ...(filters.movementType ? { movementType: filters.movementType } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: Number(filters.limit || 100),
    include: {
      item: { include: { unit: true, category: true } },
      location: true,
      performedBy: { select: { email: true } },
      employee: { select: { firstName: true, lastName: true, employeeCode: true } },
      department: { select: { name: true } },
      project: { select: { name: true } },
    },
  });
}

export async function recordStockIn(companyId, userId, data) {
  const qty = Number(data.quantity);
  if (!data.itemId || !data.locationId || !qty || qty <= 0) {
    throw new ApiError(400, 'Valid item, location, and positive quantity are required.');
  }

  return prisma.$transaction(async (tx) => {
    const bal = await tx.stockBalance.upsert({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.locationId } },
      update: { availableQty: { increment: qty } },
      create: { companyId, itemId: data.itemId, locationId: data.locationId, availableQty: qty },
    });

    return tx.stockMovement.create({
      data: {
        companyId,
        itemId: data.itemId,
        locationId: data.locationId,
        movementType: 'STOCK_IN',
        quantity: qty,
        unitCost: data.unitCost ? Number(data.unitCost) : null,
        balanceAfter: bal.availableQty,
        referenceType: 'MANUAL_STOCK_IN',
        referenceNumber: data.referenceNumber || 'STOCK-IN',
        performedById: userId,
        remarks: data.remarks || 'Direct stock inward',
      },
      include: { item: true, location: true },
    });
  });
}

export async function adjustStock(companyId, userId, data) {
  const qty = Number(data.quantity);
  if (!data.itemId || !data.locationId || !qty || qty <= 0 || !data.reason?.trim()) {
    throw new ApiError(400, 'Item, location, positive quantity, and reason are required.');
  }

  const adjNo = await nextCode('ADJ', 'stockAdjustment', 'adjustmentNo', companyId);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.stockBalance.findUnique({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.locationId } },
    });
    const currentAvail = num(existing?.availableQty);

    let updateData = {};
    let movementType = 'ADJUSTMENT_ADD';

    if (data.adjustmentType === 'ADD') {
      updateData = { availableQty: { increment: qty } };
      movementType = 'ADJUSTMENT_ADD';
    } else if (data.adjustmentType === 'SUBTRACT') {
      if (currentAvail < qty) throw new ApiError(400, `Insufficient available stock (${currentAvail}). Negative stock is prevented.`);
      updateData = { availableQty: { decrement: qty } };
      movementType = 'ADJUSTMENT_SUB';
    } else if (data.adjustmentType === 'DAMAGED') {
      if (currentAvail < qty) throw new ApiError(400, `Insufficient available stock (${currentAvail}).`);
      updateData = { availableQty: { decrement: qty }, damagedQty: { increment: qty } };
      movementType = 'RETURN_DAMAGED';
    } else if (data.adjustmentType === 'MISSING') {
      if (currentAvail < qty) throw new ApiError(400, `Insufficient available stock (${currentAvail}).`);
      updateData = { availableQty: { decrement: qty }, missingQty: { increment: qty } };
      movementType = 'RETURN_LOST';
    } else {
      throw new ApiError(400, 'Invalid adjustment type.');
    }

    const bal = await tx.stockBalance.upsert({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.locationId } },
      update: updateData,
      create: {
        companyId,
        itemId: data.itemId,
        locationId: data.locationId,
        availableQty: data.adjustmentType === 'ADD' ? qty : 0,
      },
    });

    const adj = await tx.stockAdjustment.create({
      data: {
        companyId,
        adjustmentNo: adjNo,
        locationId: data.locationId,
        itemId: data.itemId,
        adjustmentType: data.adjustmentType,
        quantity: qty,
        reason: data.reason.trim(),
        authorizedById: userId,
      },
    });

    await tx.stockMovement.create({
      data: {
        companyId,
        itemId: data.itemId,
        locationId: data.locationId,
        movementType,
        quantity: qty,
        balanceAfter: bal.availableQty,
        referenceType: 'STOCK_ADJUSTMENT',
        referenceId: adj.id,
        referenceNumber: adjNo,
        performedById: userId,
        remarks: data.reason.trim(),
      },
    });

    return adj;
  });
}

export async function transferStock(companyId, userId, data) {
  const qty = Number(data.quantity);
  if (!data.itemId || !data.fromLocationId || !data.toLocationId || data.fromLocationId === data.toLocationId || !qty || qty <= 0) {
    throw new ApiError(400, 'Valid item, distinct source/destination stores, and positive quantity are required.');
  }

  const transferNo = await nextCode('TRF', 'stockTransfer', 'transferNo', companyId);

  return prisma.$transaction(async (tx) => {
    const src = await tx.stockBalance.findUnique({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.fromLocationId } },
    });
    if (!src || num(src.availableQty) < qty) {
      throw new ApiError(400, `Insufficient stock in source store (available: ${num(src?.availableQty)}).`);
    }

    const updatedSrc = await tx.stockBalance.update({
      where: { id: src.id },
      data: { availableQty: { decrement: qty } },
    });

    const updatedDst = await tx.stockBalance.upsert({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.toLocationId } },
      update: { availableQty: { increment: qty } },
      create: { companyId, itemId: data.itemId, locationId: data.toLocationId, availableQty: qty },
    });

    const trf = await tx.stockTransfer.create({
      data: {
        companyId,
        transferNo,
        fromLocationId: data.fromLocationId,
        toLocationId: data.toLocationId,
        itemId: data.itemId,
        quantity: qty,
        transferredById: userId,
        remarks: data.remarks || null,
      },
    });

    await tx.stockMovement.createMany({
      data: [
        {
          companyId,
          itemId: data.itemId,
          locationId: data.fromLocationId,
          movementType: 'TRANSFER_OUT',
          quantity: qty,
          balanceAfter: updatedSrc.availableQty,
          referenceType: 'STOCK_TRANSFER',
          referenceId: trf.id,
          referenceNumber: transferNo,
          performedById: userId,
          remarks: `Transferred out (${transferNo})`,
        },
        {
          companyId,
          itemId: data.itemId,
          locationId: data.toLocationId,
          movementType: 'TRANSFER_IN',
          quantity: qty,
          balanceAfter: updatedDst.availableQty,
          referenceType: 'STOCK_TRANSFER',
          referenceId: trf.id,
          referenceNumber: transferNo,
          performedById: userId,
          remarks: `Transferred in (${transferNo})`,
        },
      ],
    });

    return trf;
  });
}

export async function recordPhysicalCount(companyId, userId, data) {
  const countedQty = Number(data.countedQty);
  if (!data.itemId || !data.locationId || Number.isNaN(countedQty) || countedQty < 0) {
    throw new ApiError(400, 'Valid item, location, and non-negative counted quantity are required.');
  }

  const countNo = await nextCode('CNT', 'stockCount', 'countNo', companyId);

  return prisma.$transaction(async (tx) => {
    const bal = await tx.stockBalance.findUnique({
      where: { itemId_locationId: { itemId: data.itemId, locationId: data.locationId } },
    });
    const systemQty = num(bal?.availableQty);
    const varianceQty = countedQty - systemQty;

    const countRecord = await tx.stockCount.create({
      data: {
        companyId,
        countNo,
        locationId: data.locationId,
        itemId: data.itemId,
        systemQty,
        countedQty,
        varianceQty,
        countedById: userId,
        remarks: data.remarks || null,
      },
      include: { item: true, location: true },
    });

    if (data.applyVariance && varianceQty !== 0) {
      const updatedBal = await tx.stockBalance.upsert({
        where: { itemId_locationId: { itemId: data.itemId, locationId: data.locationId } },
        update: { availableQty: countedQty },
        create: { companyId, itemId: data.itemId, locationId: data.locationId, availableQty: countedQty },
      });

      await tx.stockMovement.create({
        data: {
          companyId,
          itemId: data.itemId,
          locationId: data.locationId,
          movementType: 'PHYSICAL_COUNT',
          quantity: Math.abs(varianceQty),
          balanceAfter: updatedBal.availableQty,
          referenceType: 'STOCK_COUNT',
          referenceId: countRecord.id,
          referenceNumber: countNo,
          performedById: userId,
          remarks: `Physical count variance (${varianceQty > 0 ? '+' : ''}${varianceQty})`,
        },
      });
    }

    return countRecord;
  });
}

export async function listStockCounts(companyId) {
  return prisma.stockCount.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    include: { item: { include: { unit: true } }, location: true, countedBy: { select: { email: true } } },
  });
}

export async function listStockAdjustments(companyId) {
  return prisma.stockAdjustment.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    include: { item: { include: { unit: true } }, location: true, authorizedBy: { select: { email: true } } },
  });
}

export async function listStockTransfers(companyId) {
  return prisma.stockTransfer.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    include: {
      item: { include: { unit: true } },
      fromLocation: true,
      toLocation: true,
      transferredBy: { select: { email: true } },
    },
  });
}

// ============================================================================
// MAINTENANCE & DAMAGE TRACKING
// ============================================================================

export async function listMaintenance(companyId, filters = {}) {
  return prisma.maintenanceRecord.findMany({
    where: {
      companyId,
      ...(filters.repairStatus ? { repairStatus: filters.repairStatus } : {}),
    },
    orderBy: { reportedAt: 'desc' },
    include: {
      item: { include: { category: true, unit: true } },
      location: true,
      reportedBy: { select: { email: true } },
    },
  });
}

export async function createMaintenance(companyId, userId, data) {
  if (!data.itemId || !data.locationId || !data.issueDescription?.trim()) {
    throw new ApiError(400, 'Item, store location, and issue description are required.');
  }
  const ticketNo = await nextCode('MNT', 'maintenanceRecord', 'ticketNo', companyId);
  return prisma.maintenanceRecord.create({
    data: {
      companyId,
      ticketNo,
      itemId: data.itemId,
      locationId: data.locationId,
      quantity: Number(data.quantity || 1),
      issueDescription: data.issueDescription.trim(),
      repairStatus: data.repairStatus || 'REPORTED',
      estimatedCost: Number(data.estimatedCost || 0),
      actualCost: Number(data.actualCost || 0),
      vendorName: data.vendorName || null,
      reportedById: userId,
      remarks: data.remarks || null,
    },
    include: { item: true, location: true },
  });
}

export async function updateMaintenanceStatus(companyId, id, data) {
  const existing = await prisma.maintenanceRecord.findFirst({ where: { id, companyId } });
  if (!existing) throw new ApiError(404, 'Maintenance ticket not found.');
  return prisma.maintenanceRecord.update({
    where: { id },
    data: {
      ...(data.repairStatus !== undefined ? { repairStatus: data.repairStatus } : {}),
      ...(data.actualCost !== undefined ? { actualCost: Number(data.actualCost) } : {}),
      ...(data.vendorName !== undefined ? { vendorName: data.vendorName } : {}),
      ...(data.remarks !== undefined ? { remarks: data.remarks } : {}),
      ...(data.repairStatus === 'REPAIRED' || data.repairStatus === 'SCRAPPED' ? { completedAt: new Date() } : {}),
    },
    include: { item: true, location: true },
  });
}


export async function getItemDetails(companyId, itemId) {
  const item = await prisma.inventoryItem.findFirst({
    where: { id: itemId, companyId },
    include: {
      category: { select: { id: true, code: true, name: true } },
      unit: { select: { id: true, code: true, name: true } },
      defaultLocation: { select: { id: true, code: true, name: true } },
      preferredSupplier: { select: { id: true, name: true } },
      stockBalances: { include: { location: { select: { id: true, name: true } } } },
      issueLines: {
        include: {
          issue: {
            include: {
              employee: {
                select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true, department: { select: { name: true } } },
              },
              location: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { issue: { issueDate: 'desc' } },
      },
      returns: {
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { returnDate: 'desc' },
      },
      maintenanceRecords: {
        orderBy: { reportedAt: 'desc' },
      },
    },
  });
  if (!item) throw new ApiError(404, 'Inventory item not found.');

  const activeIssueLine =
    (item.issueLines || []).find(
      (l) =>
        (l.custodyStatus === 'ISSUED' || !l.custodyStatus) &&
        Number(l.issuedQty || 0) - Number(l.returnedQty || 0) > 0
    ) ||
    (item.issueLines || []).find(
      (l) => Number(l.issuedQty || 0) - Number(l.returnedQty || 0) > 0
    ) ||
    null;
  const availableQty = (item.stockBalances || []).reduce((s, b) => s + Number(b.availableQty || 0), 0);

  return {
    ...item,
    availableQty,
    allocationHistory: item.issueLines || [],
    currentAssignment: activeIssueLine
      ? {
          issueId: activeIssueLine.issueId,
          issueNo: activeIssueLine.issue?.issueNo,
          issueDate: activeIssueLine.issue?.issueDate,
          expectedReturnDate: activeIssueLine.expectedReturnDate,
          purpose: activeIssueLine.issue?.purpose,
          employee: activeIssueLine.issue?.employee,
        }
      : null,
  };
}

export async function getCategoryDetails(companyId, categoryId) {
  const category = await prisma.itemCategory.findFirst({
    where: { id: categoryId, companyId },
    include: {
      items: {
        where: { isActive: true },
        include: {
          unit: { select: { code: true, name: true } },
          defaultLocation: { select: { id: true, name: true } },
          stockBalances: { select: { availableQty: true } },
          issueLines: {
            where: { status: 'ISSUED' },
            include: {
              issue: {
                include: {
                  employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
              },
            },
          },
          maintenanceRecords: {
            where: { repairStatus: { in: ['REPORTED', 'UNDER_INSPECTION', 'IN_REPAIR'] } },
            select: { id: true, repairStatus: true },
          },
        },
        orderBy: { name: 'asc' },
      },
    },
  });
  if (!category) throw new ApiError(404, 'Category not found.');

  const items = (category.items || []).map((it) => {
    const availableQty = (it.stockBalances || []).reduce((s, b) => s + Number(b.availableQty || 0), 0);
    const activeLine = (it.issueLines || []).find((l) => Number(l.issuedQty || 0) - Number(l.returnedQty || 0) > 0) || null;
    return {
      ...it,
      availableQty,
      assignedTo: activeLine?.issue?.employee || null,
      issueNo: activeLine?.issue?.issueNo || null,
      underMaintenance: (it.maintenanceRecords || []).length > 0,
    };
  });

  return {
    category: { id: category.id, code: category.code, name: category.name, description: category.description },
    summary: {
      totalItems: items.length,
      availableItems: items.filter((i) => i.availableQty > 0).length,
      assignedItems: items.filter((i) => Boolean(i.assignedTo)).length,
      underMaintenanceItems: items.filter((i) => i.underMaintenance).length,
    },
    items,
  };
}
