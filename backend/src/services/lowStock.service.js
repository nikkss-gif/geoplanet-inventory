import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

function computeEffectiveSetting(item, category) {
  const hasCustomEnabled = item.lowStockAlertEnabled !== null && item.lowStockAlertEnabled !== undefined;
  const hasCustomThreshold = item.lowStockThreshold !== null && item.lowStockThreshold !== undefined;
  const isCustom = hasCustomEnabled || hasCustomThreshold;

  const effectiveEnabled = hasCustomEnabled
    ? Boolean(item.lowStockAlertEnabled)
    : Boolean(category?.lowStockAlertEnabled);

  const effectiveThreshold = hasCustomThreshold
    ? Number(item.lowStockThreshold)
    : category?.lowStockThreshold !== null && category?.lowStockThreshold !== undefined
      ? Number(category.lowStockThreshold)
      : null;

  return {
    settingSource: isCustom ? 'CUSTOM' : category ? 'INHERITED' : 'NONE',
    effectiveEnabled,
    effectiveThreshold,
  };
}

function computeAlertStatus(availableQty, effectiveEnabled, effectiveThreshold) {
  if (!effectiveEnabled || effectiveThreshold === null || effectiveThreshold === undefined) {
    return 'DISABLED';
  }
  if (availableQty <= 0) return 'OUT_OF_STOCK';
  if (availableQty <= effectiveThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export async function getLowStockOverview(companyId) {
  const [categories, items, maintenanceCounts] = await Promise.all([
    prisma.itemCategory.findMany({
      where: { companyId },
      include: {
        items: {
          where: { isActive: true },
          select: {
            id: true,
            stockBalances: { select: { availableQty: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.inventoryItem.findMany({
      where: { companyId, isActive: true },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            code: true,
            lowStockAlertEnabled: true,
            lowStockThreshold: true,
          },
        },
        stockBalances: { select: { availableQty: true } },
        unit: { select: { code: true, name: true } },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.maintenanceRecord.groupBy({
      by: ['itemId'],
      where: {
        companyId,
        repairStatus: { in: ['REPORTED', 'UNDER_INSPECTION', 'IN_REPAIR'] },
      },
      _sum: { quantity: true },
    }),
  ]);

  const repairMap = new Map();
  for (const m of maintenanceCounts) {
    repairMap.set(m.itemId, Number(m._sum?.quantity || 0));
  }

  const categoryRows = categories.map((cat) => {
    const availableStock = cat.items.reduce((sum, it) => {
      const bal = it.stockBalances.reduce((s, b) => s + Number(b.availableQty || 0), 0);
      const underRepair = repairMap.get(it.id) || 0;
      return sum + Math.max(0, bal - underRepair);
    }, 0);
    const alertStatus = computeAlertStatus(
      availableStock,
      Boolean(cat.lowStockAlertEnabled),
      cat.lowStockThreshold
    );
    return {
      id: cat.id,
      name: cat.name,
      code: cat.code,
      itemCount: cat.items.length,
      availableStock,
      lowStockAlertEnabled: Boolean(cat.lowStockAlertEnabled),
      lowStockThreshold: cat.lowStockThreshold,
      alertStatus,
    };
  });

  const itemRows = items.map((it) => {
    const rawAvailable = it.stockBalances.reduce((s, b) => s + Number(b.availableQty || 0), 0);
    const underRepair = repairMap.get(it.id) || 0;
    const availableStock = Math.max(0, rawAvailable - underRepair);
    const { settingSource, effectiveEnabled, effectiveThreshold } = computeEffectiveSetting(it, it.category);
    const alertStatus = computeAlertStatus(availableStock, effectiveEnabled, effectiveThreshold);
    return {
      id: it.id,
      name: it.name,
      sku: it.sku,
      categoryId: it.categoryId,
      categoryName: it.category?.name || 'Uncategorized',
      unitCode: it.unit?.code || 'PCS',
      availableStock,
      underRepairQty: underRepair,
      lowStockAlertEnabled: it.lowStockAlertEnabled,
      lowStockThreshold: it.lowStockThreshold,
      effectiveEnabled,
      effectiveThreshold,
      settingSource,
      alertStatus,
    };
  });

  const summary = {
    totalCategories: categoryRows.length,
    enabledCategories: categoryRows.filter((c) => c.lowStockAlertEnabled).length,
    totalItems: itemRows.length,
    lowStockCount: itemRows.filter((i) => i.alertStatus === 'LOW_STOCK').length,
    outOfStockCount: itemRows.filter((i) => i.alertStatus === 'OUT_OF_STOCK').length,
    customItemCount: itemRows.filter((i) => i.settingSource === 'CUSTOM').length,
  };

  return { summary, categories: categoryRows, items: itemRows };
}

export async function updateCategoryLowStock(companyId, categoryId, { lowStockAlertEnabled, lowStockThreshold }) {
  const existing = await prisma.itemCategory.findFirst({ where: { id: categoryId, companyId } });
  if (!existing) throw new ApiError(404, 'Category not found.');

  const threshold =
    lowStockThreshold === '' || lowStockThreshold === null || lowStockThreshold === undefined
      ? null
      : Math.max(0, Math.floor(Number(lowStockThreshold)));

  const updated = await prisma.itemCategory.update({
    where: { id: categoryId },
    data: {
      lowStockAlertEnabled: Boolean(lowStockAlertEnabled),
      lowStockThreshold: threshold,
    },
  });
  await syncLowStockNotifications(companyId).catch(() => {});
  return updated;
}

export async function updateItemLowStock(companyId, itemId, { lowStockAlertEnabled, lowStockThreshold }) {
  const existing = await prisma.inventoryItem.findFirst({ where: { id: itemId, companyId } });
  if (!existing) throw new ApiError(404, 'Inventory item not found.');

  const threshold =
    lowStockThreshold === '' || lowStockThreshold === null || lowStockThreshold === undefined
      ? null
      : Math.max(0, Math.floor(Number(lowStockThreshold)));
  const enabled =
    lowStockAlertEnabled === null || lowStockAlertEnabled === undefined
      ? (threshold !== null ? true : null)
      : Boolean(lowStockAlertEnabled);

  const updated = await prisma.inventoryItem.update({
    where: { id: itemId },
    data: {
      lowStockAlertEnabled: enabled,
      lowStockThreshold: threshold,
    },
  });
  await syncLowStockNotifications(companyId).catch(() => {});
  return updated;
}

export async function syncLowStockNotifications(companyId) {
  const overview = await getLowStockOverview(companyId);
  const alerted = overview.items.filter(
    (i) => i.alertStatus === 'LOW_STOCK' || i.alertStatus === 'OUT_OF_STOCK'
  );
  if (alerted.length === 0) return { created: 0 };

  const adminUsers = await prisma.user.findMany({
    where: { companyId, role: 'ADMIN' },
    select: { id: true },
  });
  if (adminUsers.length === 0) return { created: 0 };

  let created = 0;
  for (const item of alerted) {
    const isOut = item.alertStatus === 'OUT_OF_STOCK';
    const title = isOut
      ? `Out of Stock Alert: ${item.name}`
      : `Low Stock Alert: ${item.name}`;
    const message = isOut
      ? `${item.name} (${item.sku}) has 0 units available. Minimum required stock is ${item.effectiveThreshold}.`
      : `${item.name} (${item.sku}) has only ${item.availableStock} units available. Minimum required stock is ${item.effectiveThreshold}.`;

    for (const admin of adminUsers) {
      const exists = await prisma.notification.findFirst({
        where: {
          companyId,
          userId: admin.id,
          title,
          isRead: false,
        },
        select: { id: true },
      });
      if (!exists) {
        await prisma.notification.create({
          data: {
            companyId,
            userId: admin.id,
            title,
            message,
            type: isOut ? 'ERROR' : 'WARNING',
            link: `/admin/items/${item.id}`,
          },
        });
        created += 1;
      }
    }
  }
  return { created };
}
