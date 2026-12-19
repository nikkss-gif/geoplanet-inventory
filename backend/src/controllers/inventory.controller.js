import { asyncHandler } from '../utils/asyncHandler.js';
import * as invService from '../services/inventory.service.js';
import * as lowStockService from '../services/lowStock.service.js';
import * as custodyService from '../services/custody.service.js';
import * as procService from '../services/procurement.service.js';
import * as reportService from '../services/inventoryReport.service.js';
import * as invoiceService from '../services/invoice.service.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const data = await invService.getInventoryDashboard(req.companyId, req.query);
  res.json({ success: true, data });
});

// Categories, Units, Locations, Suppliers
export const listCategories = asyncHandler(async (req, res) => {
  const data = await invService.listCategories(req.companyId);
  res.json({ success: true, data });
});
export const createCategory = asyncHandler(async (req, res) => {
  const data = await invService.createCategory(req.companyId, req.body);
  res.status(201).json({ success: true, data });
});
export const updateCategory = asyncHandler(async (req, res) => {
  const data = await invService.updateCategory(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});
export const deleteCategory = asyncHandler(async (req, res) => {
  await invService.deleteCategory(req.companyId, req.params.id);
  res.json({ success: true, message: 'Category deleted.' });
});

export const listUnits = asyncHandler(async (req, res) => {
  const data = await invService.listUnits(req.companyId);
  res.json({ success: true, data });
});
export const createUnit = asyncHandler(async (req, res) => {
  const data = await invService.createUnit(req.companyId, req.body);
  res.status(201).json({ success: true, data });
});

export const listLocations = asyncHandler(async (req, res) => {
  const data = await invService.listLocations(req.companyId);
  res.json({ success: true, data });
});
export const createLocation = asyncHandler(async (req, res) => {
  const data = await invService.createLocation(req.companyId, req.body);
  res.status(201).json({ success: true, data });
});
export const updateLocation = asyncHandler(async (req, res) => {
  const data = await invService.updateLocation(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});

export const listSuppliers = asyncHandler(async (req, res) => {
  const data = await invService.listSuppliers(req.companyId);
  res.json({ success: true, data });
});
export const createSupplier = asyncHandler(async (req, res) => {
  const data = await invService.createSupplier(req.companyId, req.body);
  res.status(201).json({ success: true, data });
});
export const updateSupplier = asyncHandler(async (req, res) => {
  const data = await invService.updateSupplier(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});

// Items & Stock
export const listItems = asyncHandler(async (req, res) => {
  const data = await invService.listItems(req.companyId, req.query);
  res.json({ success: true, data });
});
export const createItem = asyncHandler(async (req, res) => {
  const data = await invService.createItem(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const updateItem = asyncHandler(async (req, res) => {
  const data = await invService.updateItem(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});
export const deleteItem = asyncHandler(async (req, res) => {
  const data = await invService.deleteItem(req.companyId, req.params.id);
  res.json({ success: true, data });
});

export const getStockBalances = asyncHandler(async (req, res) => {
  const data = await invService.getStockBalances(req.companyId, req.query);
  res.json({ success: true, data });
});
export const getStockLedger = asyncHandler(async (req, res) => {
  const data = await invService.getStockLedger(req.companyId, req.query);
  res.json({ success: true, data });
});
export const recordStockIn = asyncHandler(async (req, res) => {
  const data = await invService.recordStockIn(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const adjustStock = asyncHandler(async (req, res) => {
  const data = await invService.adjustStock(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const transferStock = asyncHandler(async (req, res) => {
  const data = await invService.transferStock(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const recordPhysicalCount = asyncHandler(async (req, res) => {
  const data = await invService.recordPhysicalCount(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const listStockCounts = asyncHandler(async (req, res) => {
  const data = await invService.listStockCounts(req.companyId);
  res.json({ success: true, data });
});
export const listStockAdjustments = asyncHandler(async (req, res) => {
  const data = await invService.listStockAdjustments(req.companyId);
  res.json({ success: true, data });
});
export const listStockTransfers = asyncHandler(async (req, res) => {
  const data = await invService.listStockTransfers(req.companyId);
  res.json({ success: true, data });
});

// Requests, Issues, Returns, Handovers, Custody, Clearance
export const listMaterialRequests = asyncHandler(async (req, res) => {
  const data = await custodyService.listMaterialRequests(req.companyId, req.query, req.user);
  res.json({ success: true, data });
});
export const createMaterialRequest = asyncHandler(async (req, res) => {
  const data = await custodyService.createMaterialRequest(
    req.companyId,
    req.user.id,
    req.user.employee?.id,
    req.body
  );
  res.status(201).json({ success: true, data });
});
export const reviewMaterialRequest = asyncHandler(async (req, res) => {
  const data = await custodyService.reviewMaterialRequest(req.companyId, req.user.id, req.params.id, req.body);
  res.json({ success: true, data });
});

export const listIssues = asyncHandler(async (req, res) => {
  const data = await custodyService.listIssues(req.companyId, req.query, req.user);
  res.json({ success: true, data });
});
export const issueMaterial = asyncHandler(async (req, res) => {
  const data = await custodyService.issueMaterial(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const acknowledgeIssue = asyncHandler(async (req, res) => {
  const data = await custodyService.acknowledgeIssue(req.companyId, req.user.employee?.id, req.params.id);
  res.json({ success: true, data });
});

export const listReturns = asyncHandler(async (req, res) => {
  const data = await custodyService.listReturns(req.companyId, req.query, req.user);
  res.json({ success: true, data });
});
export const processReturn = asyncHandler(async (req, res) => {
  const data = await custodyService.processReturn(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const listHandovers = asyncHandler(async (req, res) => {
  const data = await custodyService.listHandovers(req.companyId);
  res.json({ success: true, data });
});
export const handoverMaterial = asyncHandler(async (req, res) => {
  const data = await custodyService.handoverMaterial(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const getEmployeeMaterialProfile = asyncHandler(async (req, res) => {
  const targetId = req.params.employeeId === 'me' ? req.user.employee?.id : req.params.employeeId;
  const data = await custodyService.getEmployeeMaterialProfile(req.companyId, targetId);
  res.json({ success: true, data });
});

export const listClearances = asyncHandler(async (req, res) => {
  const data = await custodyService.listClearances(req.companyId);
  res.json({ success: true, data });
});
export const verifyClearance = asyncHandler(async (req, res) => {
  const data = await custodyService.verifyClearance(req.companyId, req.user.id, req.params.employeeId, req.body);
  res.status(201).json({ success: true, data });
});

// Procurement
export const listRequisitions = asyncHandler(async (req, res) => {
  const data = await procService.listRequisitions(req.companyId);
  res.json({ success: true, data });
});
export const createRequisition = asyncHandler(async (req, res) => {
  const data = await procService.createRequisition(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const reviewRequisition = asyncHandler(async (req, res) => {
  const data = await procService.reviewRequisition(req.companyId, req.user.id, req.params.id, req.body.status);
  res.json({ success: true, data });
});

export const listPurchaseOrders = asyncHandler(async (req, res) => {
  const data = await procService.listPurchaseOrders(req.companyId, req.query);
  res.json({ success: true, data });
});
export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const data = await procService.createPurchaseOrder(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const listGoodsReceipts = asyncHandler(async (req, res) => {
  const data = await procService.listGoodsReceipts(req.companyId);
  res.json({ success: true, data });
});
export const createGoodsReceipt = asyncHandler(async (req, res) => {
  const data = await procService.createGoodsReceipt(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const listPurchaseReturns = asyncHandler(async (req, res) => {
  const data = await procService.listPurchaseReturns(req.companyId);
  res.json({ success: true, data });
});
export const createPurchaseReturn = asyncHandler(async (req, res) => {
  const data = await procService.createPurchaseReturn(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});

export const getExpenditureAnalytics = asyncHandler(async (req, res) => {
  const data = await procService.getExpenditureAnalytics(req.companyId);
  res.json({ success: true, data });
});

// Reports
export const getInventoryReport = asyncHandler(async (req, res) => {
  const rows = await reportService.generateInventoryReport(req.companyId, req.query.type, req.query);
  res.json({ success: true, data: rows });
});

export const exportInventoryReportCsv = asyncHandler(async (req, res) => {
  const rows = await reportService.generateInventoryReport(req.companyId, req.query.type, req.query);
  const csv = reportService.rowsToCsv(rows);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="geoplanet-${req.query.type || 'inventory'}-report.csv"`);
  res.send(csv);
});

// Maintenance & Damage
export const listMaintenance = asyncHandler(async (req, res) => {
  const data = await invService.listMaintenance(req.companyId, req.query);
  res.json({ success: true, data });
});
export const createMaintenance = asyncHandler(async (req, res) => {
  const data = await invService.createMaintenance(req.companyId, req.user.id, req.body);
  res.status(201).json({ success: true, data });
});
export const updateMaintenanceStatus = asyncHandler(async (req, res) => {
  const data = await invService.updateMaintenanceStatus(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});
export const updateReceiptPayment = asyncHandler(async (req, res) => {
  const data = await procService.updateGoodsReceiptPayment(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});


export const deleteGoodsReceipt = asyncHandler(async (req, res) => {
  const data = await procService.deleteGoodsReceipt(req.companyId, req.params.id);
  res.json({ success: true, data });
});


export const uploadInvoiceFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No invoice file uploaded.' });
  }
  res.status(201).json({
    success: true,
    data: {
      fileName: req.file.originalname,
      filePath: req.file.path,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
    },
  });
});

export const saveInvoiceStatus = asyncHandler(async (req, res) => {
  const data = await invoiceService.recordInvoiceAttachment({
    companyId: req.companyId,
    entityType: req.body.entityType,
    entityId: req.body.entityId,
    invoiceStatus: req.body.invoiceStatus,
    fileMeta: req.body.fileMeta,
    userId: req.user?.id,
  });
  res.status(201).json({ success: true, data });
});

export const listInvoices = asyncHandler(async (req, res) => {
  const data = await invoiceService.listInvoices(req.companyId, req.query);
  res.json({ success: true, data });
});

export const downloadInvoice = asyncHandler(async (req, res) => {
  const rec = await invoiceService.getInvoiceForDownload(req.companyId, req.params.id);
  res.setHeader('Content-Type', rec.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(rec.fileName || 'invoice')}"`);
  res.sendFile(rec.filePath);
});


export const getItemDetails = asyncHandler(async (req, res) => {
  const data = await invService.getItemDetails(req.companyId, req.params.id);
  res.json({ success: true, data });
});

export const getCategoryDetails = asyncHandler(async (req, res) => {
  const data = await invService.getCategoryDetails(req.companyId, req.params.id);
  res.json({ success: true, data });
});

export const getLowStockOverview = asyncHandler(async (req, res) => {
  const data = await lowStockService.getLowStockOverview(req.companyId);
  res.json({ success: true, data });
});

export const updateCategoryLowStock = asyncHandler(async (req, res) => {
  const data = await lowStockService.updateCategoryLowStock(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});

export const updateItemLowStock = asyncHandler(async (req, res) => {
  const data = await lowStockService.updateItemLowStock(req.companyId, req.params.id, req.body);
  res.json({ success: true, data });
});

export const syncLowStockAlerts = asyncHandler(async (req, res) => {
  const data = await lowStockService.syncLowStockNotifications(req.companyId);
  res.json({ success: true, data });
});

export const updateIssuedLine = asyncHandler(async (req, res) => {
  const data = await custodyService.updateIssuedLine(req.companyId, req.params.lineId, req.body);
  res.json({ success: true, data });
});

export const updateStockBalanceLocation = asyncHandler(async (req, res) => {
  const data = await invService.updateStockBalanceLocation(req.companyId, req.params.id, req.body.locationId);
  res.json({ success: true, data });
});
