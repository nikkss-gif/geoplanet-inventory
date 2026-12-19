import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

const num = (v) => Number(v || 0);

async function nextSeq(prefix, modelName, companyId) {
  const fieldMap = {
    materialRequest: 'requestNo',
    itemIssue: 'issueNo',
    itemReturn: 'returnNo',
    itemHandover: 'handoverNo',
  };
  const field = fieldMap[modelName];
  if (field) {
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
  const count = await prisma[modelName].count({ where: { companyId } });
  return `${prefix}-${String(count + 1).padStart(4, '0')}`;
}

async function notifyUser(userId, title, message, link = null) {
  if (!userId) return;
  try {
    await prisma.notification.create({
      data: { userId, title, message, type: 'SYSTEM', link },
    });
  } catch {
    // non-fatal
  }
}

// ============================================================================
// MATERIAL REQUESTS & APPROVALS
// ============================================================================

export async function listMaterialRequests(companyId, filters = {}, currentUser = null) {
  const isSelfOnly =
    currentUser &&
    currentUser.role !== 'ADMIN' &&
    !['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER', 'DEPT_MANAGER', 'PROJECT_MANAGER', 'AUDITOR_VIEWER'].includes(
      currentUser.systemRole
    );

  return prisma.materialRequest.findMany({
    where: {
      companyId,
      ...(isSelfOnly ? { requestedById: currentUser.id } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, designation: true } },
      requestedBy: { select: { id: true, email: true } },
      reviewedBy: { select: { id: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
      project: { select: { id: true, name: true, code: true } },
      items: {
        include: {
          item: { include: { unit: true, category: true } },
        },
      },
    },
  });
}

export async function createMaterialRequest(companyId, userId, employeeId, data) {
  if (!data.purpose?.trim() || !Array.isArray(data.items) || data.items.length === 0) {
    throw new ApiError(400, 'Purpose and at least one requested item are required.');
  }

  const requestNo = await nextSeq('REQ', 'materialRequest', companyId);

  const created = await prisma.materialRequest.create({
    data: {
      companyId,
      requestNo,
      requestedById: userId,
      employeeId: data.employeeId || employeeId || null,
      departmentId: data.departmentId || null,
      projectId: data.projectId || null,
      requiredDate: data.requiredDate ? new Date(data.requiredDate) : null,
      priority: data.priority || 'NORMAL',
      purpose: data.purpose.trim(),
      remarks: data.remarks || null,
      status: 'PENDING_APPROVAL',
      items: {
        create: data.items.map((line) => ({
          itemId: line.itemId,
          requestedQty: Number(line.requestedQty),
          approvedQty: 0,
          issuedQty: 0,
        })),
      },
    },
    include: {
      employee: { select: { firstName: true, lastName: true, employeeCode: true } },
      items: { include: { item: true } },
    },
  });

  // Notify admins/inventory managers
  const managers = await prisma.user.findMany({
    where: {
      companyId,
      OR: [{ role: 'ADMIN' }, { systemRole: { in: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER'] } }],
    },
    select: { id: true },
  });
  for (const m of managers) {
    await notifyUser(
      m.id,
      'New Material Request',
      `${created.requestNo} submitted for ${created.purpose}.`,
      '/admin/allocations'
    );
  }

  return created;
}

export async function reviewMaterialRequest(companyId, userId, requestId, data) {
  const existing = await prisma.materialRequest.findFirst({
    where: { id: requestId, companyId },
    include: { items: true },
  });
  if (!existing) throw new ApiError(404, 'Material request not found.');

  if (!['APPROVED', 'REJECTED', 'CANCELLED'].includes(data.status)) {
    throw new ApiError(400, 'Status must be APPROVED, REJECTED, or CANCELLED.');
  }

  // Note: Approving a request does NOT automatically issue stock.
  const updated = await prisma.$transaction(async (tx) => {
    if (data.status === 'APPROVED') {
      const approvedMap = new Map(
        (data.items || []).map((i) => [i.id || i.itemId, Number(i.approvedQty)])
      );
      for (const line of existing.items) {
        const qty = approvedMap.has(line.id)
          ? approvedMap.get(line.id)
          : approvedMap.has(line.itemId)
            ? approvedMap.get(line.itemId)
            : num(line.requestedQty);
        await tx.materialRequestItem.update({
          where: { id: line.id },
          data: { approvedQty: qty },
        });
      }
    }

    return tx.materialRequest.update({
      where: { id: requestId },
      data: {
        status: data.status,
        reviewedById: userId,
        reviewedAt: new Date(),
        reviewComment: data.reviewComment || null,
      },
      include: {
        employee: true,
        items: { include: { item: true } },
      },
    });
  });

  await notifyUser(
    existing.requestedById,
    `Material Request ${data.status}`,
    `Your request ${existing.requestNo} has been ${data.status.toLowerCase()}.`,
    '/portal/requests'
  );

  return updated;
}

// ============================================================================
// MATERIAL ISSUE MANAGEMENT
// ============================================================================

export async function listIssues(companyId, filters = {}, currentUser = null) {
  const isSelfOnly =
    currentUser &&
    currentUser.role !== 'ADMIN' &&
    !['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER', 'DEPT_MANAGER', 'PROJECT_MANAGER', 'AUDITOR_VIEWER'].includes(
      currentUser.systemRole
    );

  const empId = isSelfOnly ? currentUser.employee?.id : filters.employeeId;

  return prisma.itemIssue.findMany({
    where: {
      companyId,
      ...(empId ? { employeeId: empId } : {}),
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
    },
    orderBy: { issueDate: 'desc' },
    include: {
      employee: { include: { department: true } },
      department: true,
      project: true,
      location: true,
      request: { select: { requestNo: true } },
      issuedBy: { select: { email: true } },
      lines: {
        include: {
          item: { include: { category: true, unit: true } },
        },
      },
    },
  });
}

export async function issueMaterial(companyId, userId, data) {
  if (!data.employeeId || !data.locationId || !Array.isArray(data.lines) || data.lines.length === 0) {
    throw new ApiError(400, 'Employee, store location, and at least one item line are required.');
  }

  const issueNo = await nextSeq('ISS', 'itemIssue', companyId);

  const created = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.findFirst({ where: { id: data.employeeId, companyId } });
    if (!emp) throw new ApiError(404, 'Employee not found in company.');

    const lineCreates = [];

    for (const line of data.lines) {
      const qty = Number(line.issuedQty);
      const customName = (line.customItemName || '').trim();
      if ((!line.itemId && !customName) || !qty || qty <= 0) {
        throw new ApiError(400, 'Each issue line requires a valid item (or manual item name) and positive quantity.');
      }

      let item = null;
      const isManual = !line.itemId && Boolean(customName);
      if (line.itemId) {
        item = await tx.inventoryItem.findFirst({ where: { id: line.itemId, companyId } });
        if (!item) throw new ApiError(404, 'Inventory item not found.');
      } else {
        item = await tx.inventoryItem.findFirst({
          where: { companyId, name: { equals: customName, mode: 'insensitive' } },
        });
        if (!item) {
          const defaultUnit = await tx.unitOfMeasure.findFirst({ where: { companyId } });
          item = await tx.inventoryItem.create({
            data: {
              companyId,
              sku: `MAN-${Date.now().toString().slice(-6)}`,
              name: customName,
              itemType: line.itemType === 'RETURNABLE' ? 'RETURNABLE' : 'CONSUMABLE',
              unitId: defaultUnit?.id || null,
              defaultLocationId: data.locationId,
              purchasePrice: 0,
              reorderLevel: 0,
              isActive: true,
              createdById: userId,
            },
          });
        }
      }

      if (line.serialNumber?.trim()) {
        const activeSerial = await tx.itemIssueLine.findFirst({
          where: {
            itemId: item.id,
            serialNumber: line.serialNumber.trim(),
            status: { in: ['ISSUED', 'RETURN_DUE_SOON', 'OVERDUE', 'PARTIALLY_RETURNED'] },
          },
        });
        if (activeSerial) {
          throw new ApiError(400, `Serial number ${line.serialNumber.trim()} is already actively allocated.`);
        }
      }

      let bal = await tx.stockBalance.findUnique({
        where: { itemId_locationId: { itemId: item.id, locationId: data.locationId } },
      });

      const available = num(bal?.availableQty);
      if (!isManual && available < qty) {
        throw new ApiError(
          400,
          `Insufficient stock for ${item.name} (${item.sku}). Available: ${available}, Requested: ${qty}.`
        );
      }

      const isReturnable = item.itemType === 'RETURNABLE';
      const deductQty = isManual ? Math.min(available, qty) : qty;
      let updatedBal = bal;
      if (!bal) {
        updatedBal = await tx.stockBalance.create({
          data: {
            companyId,
            itemId: item.id,
            locationId: data.locationId,
            availableQty: 0,
            issuedQty: isReturnable ? qty : 0,
          },
        });
      } else {
        updatedBal = await tx.stockBalance.update({
          where: { id: bal.id },
          data: {
            ...(deductQty > 0 ? { availableQty: { decrement: deductQty } } : {}),
            ...(isReturnable ? { issuedQty: { increment: qty } } : {}),
          },
        });
      }

      const expectedRet = line.expectedReturnDate
        ? new Date(line.expectedReturnDate)
        : data.expectedReturnDate
          ? new Date(data.expectedReturnDate)
          : null;

      lineCreates.push({
        itemId: item.id,
        itemType: item.itemType,
        serialNumber: line.serialNumber || null,
        requestedQty: Number(line.requestedQty || qty),
        issuedQty: qty,
        conditionAtIssue: line.conditionAtIssue || 'GOOD',
        status: 'ISSUED',
        expectedReturnDate: isReturnable ? expectedRet : null,
      });

      await tx.stockMovement.create({
        data: {
          companyId,
          itemId: item.id,
          locationId: data.locationId,
          movementType: isReturnable ? 'ISSUE_RETURNABLE' : 'ISSUE_CONSUMABLE',
          quantity: qty,
          unitCost: item.purchasePrice,
          previousStock: available,
          balanceAfter: updatedBal.availableQty,
          referenceType: 'ITEM_ISSUE',
          referenceNumber: issueNo,
          performedById: userId,
          employeeId: emp.id,
          departmentId: data.departmentId || emp.departmentId || null,
          projectId: data.projectId || null,
          remarks: `${data.purpose || 'Office Work'} — ${data.remarks || `Issued to ${emp.firstName} ${emp.lastName} (${issueNo})`}`,
        },
      });
    }

    const issue = await tx.itemIssue.create({
      data: {
        companyId,
        issueNo,
        requestId: data.requestId || null,
        employeeId: emp.id,
        departmentId: data.departmentId || emp.departmentId || null,
        projectId: data.projectId || null,
        locationId: data.locationId,
        issuedById: userId,
        approvedById: data.approvedById || userId,
        expectedReturnDate: data.expectedReturnDate ? new Date(data.expectedReturnDate) : null,
        purpose: data.purpose?.trim() || 'Office Work',
        employeeAcknowledged: Boolean(data.employeeAcknowledged),
        acknowledgedAt: data.employeeAcknowledged ? new Date() : null,
        remarks: data.remarks || null,
        lines: { create: lineCreates },
      },
      include: {
        employee: true,
        location: true,
        lines: { include: { item: { include: { unit: true } } } },
      },
    });

    if (data.requestId) {
      const reqRecord = await tx.materialRequest.findUnique({
        where: { id: data.requestId },
        include: { items: true },
      });
      if (reqRecord) {
        let allFulfilled = true;
        for (const reqItem of reqRecord.items) {
          const issuedLine = data.lines.find((l) => l.itemId === reqItem.itemId);
          const addQty = issuedLine ? Number(issuedLine.issuedQty) : 0;
          const nextIssued = num(reqItem.issuedQty) + addQty;
          await tx.materialRequestItem.update({
            where: { id: reqItem.id },
            data: { issuedQty: nextIssued },
          });
          if (nextIssued < num(reqItem.approvedQty || reqItem.requestedQty)) {
            allFulfilled = false;
          }
        }
        await tx.materialRequest.update({
          where: { id: reqRecord.id },
          data: { status: allFulfilled ? 'ISSUED' : 'PARTIALLY_FULFILLED' },
        });
      }
    }

    await tx.activityLog.create({
      data: {
        companyId,
        userId,
        actorName: 'Storekeeper',
        action: 'ISSUE_ITEM',
        entityType: 'ItemIssue',
        entityId: issue.id,
        details: `Issued ${issueNo} to ${emp.firstName} ${emp.lastName} (${data.purpose?.trim() || 'Office Work'})`,
      },
    });

    return issue;
  });

  if (created.employee?.userId) {
    await notifyUser(
      created.employee.userId,
      'Material Issued',
      `Issue Slip ${created.issueNo} has been recorded for your custody.`,
      '/portal/issued'
    );
  }

  return created;
}

export async function acknowledgeIssue(companyId, employeeId, issueId) {
  const issue = await prisma.itemIssue.findFirst({ where: { id: issueId, companyId } });
  if (!issue) throw new ApiError(404, 'Issue slip not found.');
  if (employeeId && issue.employeeId !== employeeId) {
    throw new ApiError(403, 'You can only acknowledge your own material issues.');
  }
  return prisma.itemIssue.update({
    where: { id: issueId },
    data: { employeeAcknowledged: true, acknowledgedAt: new Date() },
  });
}

// ============================================================================
// MATERIAL RETURN MANAGEMENT
// ============================================================================

export async function listReturns(companyId, filters = {}, currentUser = null) {
  const isSelfOnly =
    currentUser &&
    currentUser.role !== 'ADMIN' &&
    !['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER', 'AUDITOR_VIEWER'].includes(
      currentUser.systemRole
    );

  const empId = isSelfOnly ? currentUser.employee?.id : filters.employeeId;

  return prisma.itemReturn.findMany({
    where: {
      companyId,
      ...(empId ? { employeeId: empId } : {}),
    },
    orderBy: { returnDate: 'desc' },
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      item: { include: { unit: true, category: true } },
      issue: { select: { issueNo: true, issueDate: true } },
      location: true,
      receivedBy: { select: { email: true } },
    },
  });
}

export async function processReturn(companyId, userId, data) {
  const returnQty = Number(data.returnQty || 0);
  const acceptedQty = Number(data.acceptedQty || 0);
  const damagedQty = Number(data.damagedQty || 0);
  const missingQty = Number(data.missingQty || 0);
  const rejectedQty = Number(data.rejectedQty || 0);

  if (!data.issueLineId || !data.locationId || returnQty <= 0) {
    throw new ApiError(400, 'Issue line, return store location, and positive return quantity are required.');
  }
  if (Math.abs(acceptedQty + damagedQty + missingQty + rejectedQty - returnQty) > 0.001) {
    throw new ApiError(400, 'Accepted + Damaged + Missing + Rejected quantities must equal Return Quantity.');
  }

  const returnNo = await nextSeq('RET', 'itemReturn', companyId);

  const retRecord = await prisma.$transaction(async (tx) => {
    const line = await tx.itemIssueLine.findUnique({
      where: { id: data.issueLineId },
      include: { issue: true, item: true },
    });
    if (!line || line.issue.companyId !== companyId) {
      throw new ApiError(404, 'Issued item line not found.');
    }
    if (line.itemType !== 'RETURNABLE') {
      throw new ApiError(400, 'Only returnable items can be processed through material returns.');
    }

    const remaining = num(line.issuedQty) - num(line.returnedQty) - num(line.damagedQty) - num(line.lostQty);
    const settledNow = acceptedQty + damagedQty + missingQty;
    if (settledNow > remaining + 0.001) {
      throw new ApiError(400, `Return quantity exceeds remaining custody balance (${remaining}).`);
    }

    // Update stock balance: ONLY accepted usable quantity returns to availableQty!
    if (settledNow > 0) {
      const bal = await tx.stockBalance.upsert({
        where: { itemId_locationId: { itemId: line.itemId, locationId: data.locationId } },
        update: {
          availableQty: { increment: acceptedQty },
          issuedQty: { decrement: settledNow },
          damagedQty: { increment: damagedQty },
          missingQty: { increment: missingQty },
        },
        create: {
          companyId,
          itemId: line.itemId,
          locationId: data.locationId,
          availableQty: acceptedQty,
          damagedQty,
          missingQty,
        },
      });

      if (acceptedQty > 0) {
        await tx.stockMovement.create({
          data: {
            companyId,
            itemId: line.itemId,
            locationId: data.locationId,
            movementType: 'RETURN_ACCEPTED',
            quantity: acceptedQty,
            balanceAfter: bal.availableQty,
            referenceType: 'ITEM_RETURN',
            referenceNumber: returnNo,
            performedById: userId,
            employeeId: line.issue.employeeId,
            remarks: `Accepted usable return (${returnNo})`,
          },
        });
      }
      if (damagedQty > 0) {
        await tx.stockMovement.create({
          data: {
            companyId,
            itemId: line.itemId,
            locationId: data.locationId,
            movementType: 'RETURN_DAMAGED',
            quantity: damagedQty,
            balanceAfter: bal.availableQty,
            referenceType: 'ITEM_RETURN',
            referenceNumber: returnNo,
            performedById: userId,
            employeeId: line.issue.employeeId,
            remarks: `Damaged return moved to damaged stock (${returnNo})`,
          },
        });
      }
      if (missingQty > 0) {
        await tx.stockMovement.create({
          data: {
            companyId,
            itemId: line.itemId,
            locationId: data.locationId,
            movementType: 'RETURN_LOST',
            quantity: missingQty,
            balanceAfter: bal.availableQty,
            referenceType: 'ITEM_RETURN',
            referenceNumber: returnNo,
            performedById: userId,
            employeeId: line.issue.employeeId,
            remarks: `Reported missing/lost on return (${returnNo})`,
          },
        });
      }
    }

    const newReturned = num(line.returnedQty) + acceptedQty;
    const newDamaged = num(line.damagedQty) + damagedQty;
    const newLost = num(line.lostQty) + missingQty;
    const newRemaining = num(line.issuedQty) - newReturned - newDamaged - newLost;

    let nextStatus = line.status;
    if (newRemaining <= 0) {
      if (newLost > 0 && newReturned === 0 && newDamaged === 0) nextStatus = 'LOST';
      else if (newDamaged > 0 && newReturned === 0) nextStatus = 'DAMAGED';
      else nextStatus = 'RETURNED';
    } else if (newReturned > 0 || newDamaged > 0 || newLost > 0) {
      nextStatus = 'PARTIALLY_RETURNED';
    }

    await tx.itemIssueLine.update({
      where: { id: line.id },
      data: {
        returnedQty: newReturned,
        damagedQty: newDamaged,
        lostQty: newLost,
        status: nextStatus,
        ...(newRemaining <= 0 ? { actualReturnDate: new Date() } : {}),
      },
    });

    return tx.itemReturn.create({
      data: {
        companyId,
        returnNo,
        issueId: line.issueId,
        issueLineId: line.id,
        employeeId: line.issue.employeeId,
        itemId: line.itemId,
        locationId: data.locationId,
        returnQty,
        acceptedQty,
        damagedQty,
        missingQty,
        rejectedQty,
        condition: data.condition || (damagedQty > 0 ? 'DAMAGED' : 'GOOD'),
        receivedById: userId,
        rejectionReason: data.rejectionReason || null,
        remarks: data.remarks || null,
      },
      include: {
        employee: true,
        item: true,
        location: true,
        issue: true,
      },
    });
  });

  return retRecord;
}

// ============================================================================
// HANDOVER & EMPLOYEE MATERIAL PROFILE & CLEARANCE
// ============================================================================

export async function handoverMaterial(companyId, userId, data) {
  const qty = Number(data.quantity || 0);
  if (!data.issueLineId || !data.toEmployeeId || qty <= 0) {
    throw new ApiError(400, 'Issued line, receiving employee, and positive quantity are required.');
  }

  const handoverNo = await nextSeq('HND', 'itemHandover', companyId);
  const newIssueNo = await nextSeq('ISS', 'itemIssue', companyId);

  return prisma.$transaction(async (tx) => {
    const line = await tx.itemIssueLine.findUnique({
      where: { id: data.issueLineId },
      include: { issue: true, item: true },
    });
    if (!line || line.issue.companyId !== companyId) throw new ApiError(404, 'Issued item line not found.');
    if (line.itemType !== 'RETURNABLE') throw new ApiError(400, 'Only returnable items can be handed over.');

    const remaining = num(line.issuedQty) - num(line.returnedQty) - num(line.damagedQty) - num(line.lostQty);
    if (qty > remaining) throw new ApiError(400, `Cannot handover ${qty}; remaining custody is ${remaining}.`);

    const toEmp = await tx.employee.findFirst({ where: { id: data.toEmployeeId, companyId } });
    if (!toEmp) throw new ApiError(404, 'Receiving employee not found.');

    // Mark transferred quantity as returned/closed on previous line without altering stock balance
    const newReturned = num(line.returnedQty) + qty;
    const remAfter = num(line.issuedQty) - newReturned - num(line.damagedQty) - num(line.lostQty);
    await tx.itemIssueLine.update({
      where: { id: line.id },
      data: {
        returnedQty: newReturned,
        status: remAfter <= 0 ? 'RETURNED' : 'PARTIALLY_RETURNED',
        ...(remAfter <= 0 ? { actualReturnDate: new Date() } : {}),
      },
    });

    // Create new custody issue for receiving employee
    await tx.itemIssue.create({
      data: {
        companyId,
        issueNo: newIssueNo,
        employeeId: toEmp.id,
        departmentId: toEmp.departmentId || null,
        projectId: line.issue.projectId || null,
        locationId: line.issue.locationId,
        issuedById: userId,
        approvedById: userId,
        expectedReturnDate: data.expectedReturnDate ? new Date(data.expectedReturnDate) : line.expectedReturnDate,
        employeeAcknowledged: Boolean(data.toAck ?? true),
        remarks: `Handover from previous custodian (${handoverNo})`,
        lines: {
          create: [
            {
              itemId: line.itemId,
              itemType: 'RETURNABLE',
              serialNumber: line.serialNumber,
              requestedQty: qty,
              issuedQty: qty,
              conditionAtIssue: line.conditionAtIssue,
              status: 'ISSUED',
              expectedReturnDate: data.expectedReturnDate ? new Date(data.expectedReturnDate) : line.expectedReturnDate,
            },
          ],
        },
      },
    });

    return tx.itemHandover.create({
      data: {
        companyId,
        handoverNo,
        issueLineId: line.id,
        itemId: line.itemId,
        fromEmployeeId: line.issue.employeeId,
        toEmployeeId: toEmp.id,
        quantity: qty,
        fromAck: Boolean(data.fromAck ?? true),
        toAck: Boolean(data.toAck ?? true),
        approvedById: userId,
        remarks: data.remarks || null,
      },
      include: {
        item: true,
        fromEmployee: { select: { firstName: true, lastName: true, employeeCode: true } },
        toEmployee: { select: { firstName: true, lastName: true, employeeCode: true } },
      },
    });
  });
}

export async function listHandovers(companyId) {
  return prisma.itemHandover.findMany({
    where: { companyId },
    orderBy: { handoverDate: 'desc' },
    include: {
      item: { include: { unit: true } },
      fromEmployee: { select: { firstName: true, lastName: true, employeeCode: true } },
      toEmployee: { select: { firstName: true, lastName: true, employeeCode: true } },
    },
  });
}

export async function getEmployeeMaterialProfile(companyId, employeeId) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId },
    include: { department: true },
  });
  if (!employee) throw new ApiError(404, 'Employee not found.');

  const [issues, returns, handoversFrom, handoversTo, clearances] = await Promise.all([
    prisma.itemIssue.findMany({
      where: { companyId, employeeId },
      orderBy: { issueDate: 'desc' },
      include: {
        department: true,
        project: true,
        location: true,
        issuedBy: { select: { email: true } },
        lines: { include: { item: { include: { category: true, unit: true } } } },
      },
    }),
    prisma.itemReturn.findMany({
      where: { companyId, employeeId },
      orderBy: { returnDate: 'desc' },
      include: { item: { include: { unit: true } }, issue: { select: { issueNo: true } }, location: true },
    }),
    prisma.itemHandover.findMany({
      where: { companyId, fromEmployeeId: employeeId },
      include: { item: true, toEmployee: { select: { firstName: true, lastName: true } } },
    }),
    prisma.itemHandover.findMany({
      where: { companyId, toEmployeeId: employeeId },
      include: { item: true, fromEmployee: { select: { firstName: true, lastName: true } } },
    }),
    prisma.employeeClearance.findMany({
      where: { companyId, employeeId },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const currentlyIssued = [];
  const returnableHeld = [];
  const upcomingReturns = [];
  const overdueItems = [];
  const partiallyReturned = [];
  const damagedItems = [];
  const lostItems = [];
  let totalConsumablesIssued = 0;

  for (const issue of issues) {
    for (const line of issue.lines) {
      const enriched = {
        ...line,
        issueNo: issue.issueNo,
        issueDate: issue.issueDate,
        purpose: issue.purpose,
        remarks: issue.remarks,
        department: issue.department,
        project: issue.project,
        location: issue.location,
        employeeAcknowledged: issue.employeeAcknowledged,
      };
      if (line.itemType === 'CONSUMABLE') {
        totalConsumablesIssued += num(line.issuedQty);
        currentlyIssued.push(enriched);
      } else {
        const remaining = num(line.issuedQty) - num(line.returnedQty) - num(line.damagedQty) - num(line.lostQty);
        if (num(line.damagedQty) > 0) damagedItems.push(enriched);
        if (num(line.lostQty) > 0) lostItems.push(enriched);
        if (line.status === 'PARTIALLY_RETURNED') partiallyReturned.push(enriched);

        if (remaining > 0) {
          const withRem = { ...enriched, remainingQty: remaining };
          currentlyIssued.push(withRem);
          returnableHeld.push(withRem);
          const due = line.expectedReturnDate ? new Date(line.expectedReturnDate) : null;
          if (due && due < now) overdueItems.push(withRem);
          else if (due && due <= in7Days) upcomingReturns.push(withRem);
        }
      }
    }
  }

  return {
    employee,
    summary: {
      totalConsumablesIssued,
      returnablesHeldCount: returnableHeld.length,
      upcomingReturnsCount: upcomingReturns.length,
      overdueCount: overdueItems.length,
      damagedCount: damagedItems.length,
      lostCount: lostItems.length,
    },
    currentlyIssued,
    returnableHeld,
    upcomingReturns,
    overdueItems,
    partiallyReturned,
    damagedItems,
    lostItems,
    issueHistory: issues,
    returnHistory: returns,
    handovers: { from: handoversFrom, to: handoversTo },
    clearances,
  };
}

export async function listClearances(companyId) {
  return prisma.employeeClearance.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    include: {
      employee: { include: { department: true } },
      verifiedBy: { select: { email: true } },
    },
  });
}

export async function verifyClearance(companyId, userId, employeeId, data) {
  const profile = await getEmployeeMaterialProfile(companyId, employeeId);
  const unreturnedCount = profile.returnableHeld.length;
  const overdueCount = profile.overdueItems.length;
  const damagedCount = profile.damagedItems.length;
  const lostCount = profile.lostItems.length;

  // Do not automatically mark unresolved items as returned
  if (data.status === 'CLEARED' && unreturnedCount > 0) {
    throw new ApiError(
      400,
      `Cannot clear employee: ${unreturnedCount} returnable item(s) are still unreturned. Process returns or handovers first.`
    );
  }

  return prisma.employeeClearance.create({
    data: {
      companyId,
      employeeId,
      status: data.status || (unreturnedCount > 0 ? 'HOLD' : 'CLEARED'),
      unreturnedCount,
      overdueCount,
      damagedCount,
      lostCount,
      verifiedById: userId,
      verifiedAt: new Date(),
      remarks: data.remarks || null,
    },
    include: {
      employee: { include: { department: true } },
      verifiedBy: { select: { email: true } },
    },
  });
}

export async function updateIssuedLine(companyId, lineId, payload) {
  return prisma.$transaction(async (tx) => {
    const line = await tx.itemIssueLine.findFirst({
      where: { id: lineId, issue: { companyId } },
      include: { issue: true, item: true },
    });
    if (!line) throw new ApiError(404, 'Assigned item record not found.');

    const nextSerial = payload.serialNumber !== undefined ? (payload.serialNumber?.trim() || null) : line.serialNumber;
    const nextReturnDate =
      payload.noReturnDate
        ? null
        : payload.expectedReturnDate !== undefined
          ? (payload.expectedReturnDate ? new Date(payload.expectedReturnDate) : null)
          : line.expectedReturnDate;
    const nextQty = payload.issuedQty !== undefined ? Number(payload.issuedQty) : Number(line.issuedQty);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      throw new ApiError(400, 'Quantity must be greater than 0.');
    }

    const qtyDiff = nextQty - Number(line.issuedQty);
    if (qtyDiff !== 0) {
      const bal = await tx.stockBalance.findFirst({
        where: { companyId, itemId: line.itemId, locationId: line.issue.locationId },
      });
      if (bal) {
        const nextAvail = Number(bal.availableQty) - qtyDiff;
        const nextIssued = Number(bal.issuedQty) + qtyDiff;
        if (nextAvail < 0) {
          throw new ApiError(400, `Not enough available stock to increase quantity (available: ${Number(bal.availableQty)}).`);
        }
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: {
            availableQty: nextAvail,
            issuedQty: Math.max(0, nextIssued),
          },
        });
      }
    }

    if (payload.itemName !== undefined && payload.itemName.trim() && payload.itemName.trim() !== line.item.name) {
      await tx.inventoryItem.update({
        where: { id: line.itemId },
        data: { name: payload.itemName.trim() },
      });
    }
    if (payload.serialNumber !== undefined && nextSerial !== line.item.serialNumber) {
      await tx.inventoryItem.update({
        where: { id: line.itemId },
        data: { serialNumber: nextSerial },
      });
    }
    if (payload.purpose !== undefined && payload.purpose.trim() !== (line.issue.purpose || '')) {
      await tx.itemIssue.update({
        where: { id: line.issueId },
        data: { purpose: payload.purpose.trim() || 'Office Work' },
      });
    }

    const updated = await tx.itemIssueLine.update({
      where: { id: lineId },
      data: {
        serialNumber: nextSerial,
        expectedReturnDate: nextReturnDate,
        issuedQty: nextQty,
      },
      include: { issue: true, item: { include: { unit: true } } },
    });

    return updated;
  });
}
