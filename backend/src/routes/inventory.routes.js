import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import * as invCtrl from '../controllers/inventory.controller.js';
import { INVOICE_UPLOAD_DIR, ALLOWED_INVOICE_MIMES } from '../services/invoice.service.js';
import { authenticate, authorizeSystemRoles } from '../middlewares/auth.middleware.js';
import { resolveCompanyContext } from '../middlewares/company.middleware.js';

const router = Router();
router.use(authenticate, resolveCompanyContext);

const MGMT_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER', 'PURCHASE_MANAGER', 'DEPT_MANAGER', 'PROJECT_MANAGER', 'ACCOUNTANT', 'AUDITOR_VIEWER'];
const STOCK_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'STOREKEEPER'];
const PROC_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'PURCHASE_MANAGER', 'STOREKEEPER', 'ACCOUNTANT'];
const APPROVE_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER', 'DEPT_MANAGER', 'PROJECT_MANAGER'];

const invoiceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, INVOICE_UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `inv-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_INVOICE_MIMES.has(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF, JPG, and PNG files are allowed for invoices.'));
  },
});

// Dashboard (Management / Auditors)
router.get('/dashboard', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getDashboard);

// Catalogue, Categories, Units, Locations, Suppliers (Viewable by all internal users for browsing & requesting)
router.get('/categories', invCtrl.listCategories);
router.get('/categories/:id/details', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getCategoryDetails);
router.post('/categories', authorizeSystemRoles(...STOCK_ROLES), invCtrl.createCategory);
router.put('/categories/:id', authorizeSystemRoles(...STOCK_ROLES), invCtrl.updateCategory);
router.delete('/categories/:id', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.deleteCategory);

router.get('/units', invCtrl.listUnits);
router.post('/units', authorizeSystemRoles(...STOCK_ROLES), invCtrl.createUnit);

router.get('/locations', invCtrl.listLocations);
router.post('/locations', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.createLocation);
router.put('/locations/:id', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.updateLocation);

router.get('/suppliers', authorizeSystemRoles(...PROC_ROLES, 'AUDITOR_VIEWER'), invCtrl.listSuppliers);
router.post('/suppliers', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER'), invCtrl.createSupplier);
router.put('/suppliers/:id', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER'), invCtrl.updateSupplier);

router.get('/items', invCtrl.listItems);
router.get('/items/:id/details', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getItemDetails);
router.post('/items', authorizeSystemRoles(...STOCK_ROLES, 'PURCHASE_MANAGER'), invCtrl.createItem);
router.put('/items/:id', authorizeSystemRoles(...STOCK_ROLES, 'PURCHASE_MANAGER'), invCtrl.updateItem);
router.delete('/items/:id', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.deleteItem);

// Stock Management
router.get('/stock/balances', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getStockBalances);
router.get('/stock/ledger', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getStockLedger);
router.post('/stock/in', authorizeSystemRoles(...STOCK_ROLES), invCtrl.recordStockIn);
router.post('/stock/adjust', authorizeSystemRoles(...STOCK_ROLES), invCtrl.adjustStock);
router.post('/stock/transfer', authorizeSystemRoles(...STOCK_ROLES), invCtrl.transferStock);
router.get('/stock/counts', authorizeSystemRoles(...STOCK_ROLES, 'AUDITOR_VIEWER'), invCtrl.listStockCounts);
router.post('/stock/counts', authorizeSystemRoles(...STOCK_ROLES), invCtrl.recordPhysicalCount);
router.get('/stock/adjustments', authorizeSystemRoles(...STOCK_ROLES, 'AUDITOR_VIEWER'), invCtrl.listStockAdjustments);
router.get('/stock/transfers', authorizeSystemRoles(...STOCK_ROLES, 'AUDITOR_VIEWER'), invCtrl.listStockTransfers);

// Material Requests (Employees can list/create their own; Managers review)
router.get('/requests', invCtrl.listMaterialRequests);
router.post('/requests', invCtrl.createMaterialRequest);
router.patch('/requests/:id/review', authorizeSystemRoles(...APPROVE_ROLES), invCtrl.reviewMaterialRequest);

// Material Issues & Returns & Handovers
router.get('/issues', invCtrl.listIssues);
router.post('/issues', authorizeSystemRoles(...STOCK_ROLES), invCtrl.issueMaterial);
router.patch('/issues/:id/acknowledge', invCtrl.acknowledgeIssue);
router.patch('/issues/lines/:lineId', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.updateIssuedLine);
router.patch('/stock/balances/:id/location', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.updateStockBalanceLocation);

router.get('/returns', invCtrl.listReturns);
router.post('/returns', authorizeSystemRoles(...STOCK_ROLES), invCtrl.processReturn);

router.get('/handovers', authorizeSystemRoles(...STOCK_ROLES, 'AUDITOR_VIEWER'), invCtrl.listHandovers);
router.post('/handovers', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.handoverMaterial);

// Employee Custody Profile & Clearance
router.get('/employees/me/material-profile', (req, res, next) => {
  req.params.employeeId = 'me';
  return invCtrl.getEmployeeMaterialProfile(req, res, next);
});
router.get('/employees/:employeeId/material-profile', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getEmployeeMaterialProfile);

router.get('/clearances', authorizeSystemRoles(...STOCK_ROLES, 'AUDITOR_VIEWER'), invCtrl.listClearances);
router.post('/clearances/:employeeId/verify', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.verifyClearance);

// Procurement
router.get('/procurement/requisitions', authorizeSystemRoles(...PROC_ROLES, ...APPROVE_ROLES), invCtrl.listRequisitions);
router.post('/procurement/requisitions', authorizeSystemRoles(...PROC_ROLES, ...APPROVE_ROLES), invCtrl.createRequisition);
router.patch('/procurement/requisitions/:id/review', authorizeSystemRoles(...APPROVE_ROLES, 'PURCHASE_MANAGER'), invCtrl.reviewRequisition);

router.get('/procurement/orders', authorizeSystemRoles(...PROC_ROLES, 'AUDITOR_VIEWER'), invCtrl.listPurchaseOrders);
router.post('/procurement/orders', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER'), invCtrl.createPurchaseOrder);

router.get('/procurement/receipts', authorizeSystemRoles(...PROC_ROLES, 'AUDITOR_VIEWER'), invCtrl.listGoodsReceipts);
router.post('/procurement/receipts', authorizeSystemRoles(...STOCK_ROLES, 'PURCHASE_MANAGER'), invCtrl.createGoodsReceipt);
router.patch('/procurement/receipts/:id/payment', authorizeSystemRoles(...PROC_ROLES), invCtrl.updateReceiptPayment);
router.delete('/procurement/receipts/:id', authorizeSystemRoles(...PROC_ROLES), invCtrl.deleteGoodsReceipt);

// Maintenance & Damage
router.get('/maintenance', authorizeSystemRoles(...MGMT_ROLES), invCtrl.listMaintenance);
router.post('/maintenance', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.createMaintenance);
router.patch('/maintenance/:id', authorizeSystemRoles(...STOCK_ROLES, 'INVENTORY_MANAGER'), invCtrl.updateMaintenanceStatus);

router.get('/procurement/returns', authorizeSystemRoles(...PROC_ROLES, 'AUDITOR_VIEWER'), invCtrl.listPurchaseReturns);
router.post('/procurement/returns', authorizeSystemRoles(...STOCK_ROLES, 'PURCHASE_MANAGER'), invCtrl.createPurchaseReturn);

router.get('/procurement/expenditure', authorizeSystemRoles(...PROC_ROLES, 'AUDITOR_VIEWER'), invCtrl.getExpenditureAnalytics);

// Reports & CSV Export
router.get('/reports', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getInventoryReport);
router.get('/reports/export', authorizeSystemRoles(...MGMT_ROLES), invCtrl.exportInventoryReportCsv);

// Centralized Invoice Management
router.get('/invoices', authorizeSystemRoles(...MGMT_ROLES), invCtrl.listInvoices);
router.post('/invoices/upload', authorizeSystemRoles(...STOCK_ROLES, ...PROC_ROLES), invoiceUpload.single('file'), invCtrl.uploadInvoiceFile);
router.post('/invoices', authorizeSystemRoles(...STOCK_ROLES, ...PROC_ROLES), invCtrl.saveInvoiceStatus);
router.get('/invoices/:id/download', authorizeSystemRoles(...MGMT_ROLES), invCtrl.downloadInvoice);

// Low Stock Alert Settings (Admin Controlled)
router.get('/low-stock/settings', authorizeSystemRoles(...MGMT_ROLES), invCtrl.getLowStockOverview);
router.patch('/low-stock/categories/:id', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.updateCategoryLowStock);
router.patch('/low-stock/items/:id', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.updateItemLowStock);
router.post('/low-stock/sync', authorizeSystemRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'INVENTORY_MANAGER'), invCtrl.syncLowStockAlerts);

export default router;
