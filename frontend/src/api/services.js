import { apiClient } from './client';

export const authApi = {
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data.data),
  changePassword: (payload) => apiClient.put('/auth/change-password', payload).then((r) => r.data),
  updateNotificationPrefs: (payload) =>
    apiClient.put('/auth/notification-preferences', payload).then((r) => r.data.data),
};

export const dashboardApi = {
  getAdmin: () => apiClient.get('/dashboard/admin').then((r) => r.data.data),
  getEmployee: () => apiClient.get('/dashboard/employee').then((r) => r.data.data),
  getActivities: (params) => apiClient.get('/dashboard/activities', { params }).then((r) => r.data.data),
};

export const employeeApi = {
  list: (params) => apiClient.get('/employees', { params }).then((r) => r.data.data),
  getOne: (id) => apiClient.get(`/employees/${id}`).then((r) => r.data.data),
  create: (payload) => apiClient.post('/employees', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/employees/${id}`, payload).then((r) => r.data.data),
  remove: (id, mode = 'deactivate') =>
    apiClient.delete(`/employees/${id}`, { params: { mode } }).then((r) => r.data),
  updateMyProfile: (payload) => apiClient.put('/employees/me/profile', payload).then((r) => r.data.data),
  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return apiClient
      .post('/employees/me/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.data);
  },
  designations: () => apiClient.get('/employees/designations').then((r) => r.data.data),
};

export const departmentApi = {
  list: () => apiClient.get('/departments').then((r) => r.data.data),
  create: (payload) => apiClient.post('/departments', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/departments/${id}`, payload).then((r) => r.data.data),
  remove: (id) => apiClient.delete(`/departments/${id}`).then((r) => r.data),
  assignEmployees: (id, employeeIds) =>
    apiClient.post(`/departments/${id}/assign`, { employeeIds }).then((r) => r.data),
};

export const notificationApi = {
  list: (unreadOnly = false) =>
    apiClient.get('/notifications', { params: unreadOnly ? { unreadOnly: 'true' } : {} }).then((r) => r.data.data),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`).then((r) => r.data.data),
  markAllRead: () => apiClient.patch('/notifications/read-all').then((r) => r.data),
  announce: (payload) => apiClient.post('/notifications/announce', payload).then((r) => r.data),
};

export const reportApi = {
  preview: (params) => apiClient.get('/reports/preview', { params }).then((r) => r.data.data),
  exportCsvBlob: (params) =>
    apiClient.get('/reports/export', { params, responseType: 'blob' }).then((r) => r.data),
};

export const settingsApi = {
  getCompany: () => apiClient.get('/settings/company').then((r) => r.data.data),
  updateCompany: (payload) => apiClient.put('/settings/company', payload).then((r) => r.data.data),
};

export const orgApi = {
  listCompanies: () => apiClient.get('/org/companies').then((r) => r.data.data),
  getActiveCompany: () => apiClient.get('/org/companies/active').then((r) => r.data.data),
  updateCompany: (id, payload) => apiClient.put(`/org/companies/${id}`, payload).then((r) => r.data.data),
  listDesignations: () => apiClient.get('/org/designations').then((r) => r.data.data),
  createDesignation: (payload) => apiClient.post('/org/designations', payload).then((r) => r.data.data),
  updateDesignation: (id, payload) => apiClient.put(`/org/designations/${id}`, payload).then((r) => r.data.data),
  deleteDesignation: (id) => apiClient.delete(`/org/designations/${id}`).then((r) => r.data),
  listAdvisors: () => apiClient.get('/org/advisors').then((r) => r.data.data),
  createAdvisor: (payload) => apiClient.post('/org/advisors', payload).then((r) => r.data.data),
  verifyAdvisor: (id, verificationStatus) =>
    apiClient.patch(`/org/advisors/${id}/verify`, { verificationStatus }).then((r) => r.data.data),
  getPermissions: () => apiClient.get('/org/roles/permissions').then((r) => r.data.data),
  updatePermission: (payload) => apiClient.put('/org/roles/permissions', payload).then((r) => r.data.data),
  getOrgChart: () => apiClient.get('/org/org-chart').then((r) => r.data.data),
  listProjects: () => apiClient.get('/org/projects').then((r) => r.data.data),
  createProject: (payload) => apiClient.post('/org/projects', payload).then((r) => r.data.data),
  updateProject: (id, payload) => apiClient.put(`/org/projects/${id}`, payload).then((r) => r.data.data),
  assignProjectMembers: (id, employeeIds, role = 'Contributor') =>
    apiClient.post(`/org/projects/${id}/members`, { employeeIds, role }).then((r) => r.data.data),
  deleteProject: (id) => apiClient.delete(`/org/projects/${id}`).then((r) => r.data),
  listJobs: () => apiClient.get('/org/recruitment/jobs').then((r) => r.data.data),
  createJob: (payload) => apiClient.post('/org/recruitment/jobs', payload).then((r) => r.data.data),
  updateJob: (id, payload) => apiClient.put(`/org/recruitment/jobs/${id}`, payload).then((r) => r.data.data),
  addCandidate: (jobId, payload) =>
    apiClient.post(`/org/recruitment/jobs/${jobId}/candidates`, payload).then((r) => r.data.data),
  updateCandidate: (id, payload) =>
    apiClient.patch(`/org/recruitment/candidates/${id}`, payload).then((r) => r.data.data),
};

export const inventoryApi = {
  dashboard: (params) => apiClient.get('/inventory/dashboard', { params }).then((r) => r.data.data),
  // Masters
  listCategories: () => apiClient.get('/inventory/categories').then((r) => r.data.data),
  getCategoryDetails: (id) => apiClient.get(`/inventory/categories/${id}/details`).then((r) => r.data.data),
  getLowStockSettings: () => apiClient.get('/inventory/low-stock/settings').then((r) => r.data.data),
  updateCategoryLowStock: (id, payload) => apiClient.patch(`/inventory/low-stock/categories/${id}`, payload).then((r) => r.data.data),
  updateItemLowStock: (id, payload) => apiClient.patch(`/inventory/low-stock/items/${id}`, payload).then((r) => r.data.data),
  syncLowStockAlerts: () => apiClient.post('/inventory/low-stock/sync').then((r) => r.data.data),
  createCategory: (payload) => apiClient.post('/inventory/categories', payload).then((r) => r.data.data),
  updateCategory: (id, payload) => apiClient.put(`/inventory/categories/${id}`, payload).then((r) => r.data.data),
  deleteCategory: (id) => apiClient.delete(`/inventory/categories/${id}`).then((r) => r.data),
  listUnits: () => apiClient.get('/inventory/units').then((r) => r.data.data),
  createUnit: (payload) => apiClient.post('/inventory/units', payload).then((r) => r.data.data),
  listLocations: () => apiClient.get('/inventory/locations').then((r) => r.data.data),
  createLocation: (payload) => apiClient.post('/inventory/locations', payload).then((r) => r.data.data),
  updateLocation: (id, payload) => apiClient.put(`/inventory/locations/${id}`, payload).then((r) => r.data.data),
  listSuppliers: () => apiClient.get('/inventory/suppliers').then((r) => r.data.data),
  createSupplier: (payload) => apiClient.post('/inventory/suppliers', payload).then((r) => r.data.data),
  updateSupplier: (id, payload) => apiClient.put(`/inventory/suppliers/${id}`, payload).then((r) => r.data.data),
  listItems: (params) => apiClient.get('/inventory/items', { params }).then((r) => r.data.data),
  getItemDetails: (id) => apiClient.get(`/inventory/items/${id}/details`).then((r) => r.data.data),
  createItem: (payload) => apiClient.post('/inventory/items', payload).then((r) => r.data.data),
  updateItem: (id, payload) => apiClient.put(`/inventory/items/${id}`, payload).then((r) => r.data.data),
  deleteItem: (id) => apiClient.delete(`/inventory/items/${id}`).then((r) => r.data),
  // Stock
  getStockBalances: (params) => apiClient.get('/inventory/stock/balances', { params }).then((r) => r.data.data),
  getStockLedger: (params) => apiClient.get('/inventory/stock/ledger', { params }).then((r) => r.data.data),
  recordStockIn: (payload) => apiClient.post('/inventory/stock/in', payload).then((r) => r.data.data),
  adjustStock: (payload) => apiClient.post('/inventory/stock/adjust', payload).then((r) => r.data.data),
  transferStock: (payload) => apiClient.post('/inventory/stock/transfer', payload).then((r) => r.data.data),
  listStockCounts: () => apiClient.get('/inventory/stock/counts').then((r) => r.data.data),
  recordPhysicalCount: (payload) => apiClient.post('/inventory/stock/counts', payload).then((r) => r.data.data),
  listStockAdjustments: () => apiClient.get('/inventory/stock/adjustments').then((r) => r.data.data),
  listStockTransfers: () => apiClient.get('/inventory/stock/transfers').then((r) => r.data.data),
  // Requests, Issues, Returns, Handovers, Custody, Clearance
  listRequests: (params) => apiClient.get('/inventory/requests', { params }).then((r) => r.data.data),
  createRequest: (payload) => apiClient.post('/inventory/requests', payload).then((r) => r.data.data),
  reviewRequest: (id, payload) => apiClient.patch(`/inventory/requests/${id}/review`, payload).then((r) => r.data.data),
  listIssues: (params) => apiClient.get('/inventory/issues', { params }).then((r) => r.data.data),
  issueMaterial: (payload) => apiClient.post('/inventory/issues', payload).then((r) => r.data.data),
  acknowledgeIssue: (id) => apiClient.patch(`/inventory/issues/${id}/acknowledge`).then((r) => r.data.data),
  updateIssueLine: (lineId, payload) => apiClient.patch(`/inventory/issues/lines/${lineId}`, payload).then((r) => r.data.data),
  updateStockBalanceLocation: (id, locationId) => apiClient.patch(`/inventory/stock/balances/${id}/location`, { locationId }).then((r) => r.data.data),
  listReturns: (params) => apiClient.get('/inventory/returns', { params }).then((r) => r.data.data),
  processReturn: (payload) => apiClient.post('/inventory/returns', payload).then((r) => r.data.data),
  listHandovers: () => apiClient.get('/inventory/handovers').then((r) => r.data.data),
  handoverMaterial: (payload) => apiClient.post('/inventory/handovers', payload).then((r) => r.data.data),
  myMaterialProfile: () => apiClient.get('/inventory/employees/me/material-profile').then((r) => r.data.data),
  employeeMaterialProfile: (employeeId) =>
    apiClient.get(`/inventory/employees/${employeeId}/material-profile`).then((r) => r.data.data),
  listClearances: () => apiClient.get('/inventory/clearances').then((r) => r.data.data),
  verifyClearance: (employeeId, payload) =>
    apiClient.post(`/inventory/clearances/${employeeId}/verify`, payload).then((r) => r.data.data),
  // Procurement
  listRequisitions: () => apiClient.get('/inventory/procurement/requisitions').then((r) => r.data.data),
  createRequisition: (payload) => apiClient.post('/inventory/procurement/requisitions', payload).then((r) => r.data.data),
  reviewRequisition: (id, status) =>
    apiClient.patch(`/inventory/procurement/requisitions/${id}/review`, { status }).then((r) => r.data.data),
  listPurchaseOrders: (params) => apiClient.get('/inventory/procurement/orders', { params }).then((r) => r.data.data),
  createPurchaseOrder: (payload) => apiClient.post('/inventory/procurement/orders', payload).then((r) => r.data.data),
  listGoodsReceipts: () => apiClient.get('/inventory/procurement/receipts').then((r) => r.data.data),
  createGoodsReceipt: (payload) => apiClient.post('/inventory/procurement/receipts', payload).then((r) => r.data.data),
  updateReceiptPayment: (id, payload) =>
    apiClient.patch(`/inventory/procurement/receipts/${id}/payment`, payload).then((r) => r.data.data),
  deleteGoodsReceipt: (id) =>
    apiClient.delete(`/inventory/procurement/receipts/${id}`).then((r) => r.data.data),
  listMaintenance: (params) => apiClient.get('/inventory/maintenance', { params }).then((r) => r.data.data),
  createMaintenance: (payload) => apiClient.post('/inventory/maintenance', payload).then((r) => r.data.data),
  updateMaintenance: (id, payload) => apiClient.patch(`/inventory/maintenance/${id}`, payload).then((r) => r.data.data),
  listPurchaseReturns: () => apiClient.get('/inventory/procurement/returns').then((r) => r.data.data),
  createPurchaseReturn: (payload) => apiClient.post('/inventory/procurement/returns', payload).then((r) => r.data.data),
  getExpenditure: () => apiClient.get('/inventory/procurement/expenditure').then((r) => r.data.data),
  // Reports
  getReport: (params) => apiClient.get('/inventory/reports', { params }).then((r) => r.data.data),
  exportReportCsv: (params) =>
    apiClient.get('/inventory/reports/export', { params, responseType: 'blob' }).then((r) => r.data),
  // Centralized Invoices
  listInvoices: (params) => apiClient.get('/inventory/invoices', { params }).then((r) => r.data.data),
  uploadInvoice: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiClient
      .post('/inventory/invoices/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.data);
  },
  saveInvoiceStatus: (payload) => apiClient.post('/inventory/invoices', payload).then((r) => r.data.data),
  downloadInvoiceBlob: (id) =>
    apiClient.get(`/inventory/invoices/${id}/download`, { responseType: 'blob' }).then((r) => r.data),
};

export function triggerBlobDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
