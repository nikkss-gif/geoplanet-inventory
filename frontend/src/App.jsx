import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CompanyProvider } from '@/contexts/CompanyContext';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';

import { InventoryDashboardPage } from '@/pages/admin/InventoryDashboardPage';
import { ItemsCataloguePage } from '@/pages/admin/ItemsCataloguePage';
import { ItemDetailsPage } from '@/pages/admin/ItemDetailsPage';
import { CategoriesPage } from '@/pages/admin/CategoriesPage';
import { CategoryDetailsPage } from '@/pages/admin/CategoryDetailsPage';
import { StockManagementPage } from '@/pages/admin/StockManagementPage';
import { AssetAllocationsPage } from '@/pages/admin/AssetAllocationsPage';
import { EmployeeCustodyPage } from '@/pages/admin/EmployeeCustodyPage';
import { EmployeeDetailsPage } from '@/pages/admin/EmployeeDetailsPage';
import { MaintenancePage } from '@/pages/admin/MaintenancePage';
import { ProcurementPage } from '@/pages/admin/ProcurementPage';
import { ExpenditurePage } from '@/pages/admin/ExpenditurePage';
import { InventoryReportsPage } from '@/pages/admin/InventoryReportsPage';
import { InventorySettingsPage } from '@/pages/admin/InventorySettingsPage';
import { LowStockPage } from '@/pages/admin/LowStockPage';

import { EmployeeInventoryDashboardPage } from '@/pages/employee/EmployeeInventoryDashboardPage';
import { CatalogueRequestPage } from '@/pages/employee/CatalogueRequestPage';
import { MyRequestsPage } from '@/pages/employee/MyRequestsPage';
import { MyIssuedItemsPage } from '@/pages/employee/MyIssuedItemsPage';
import { MyProfilePage } from '@/pages/employee/MyProfilePage';
import { NotificationsPage } from '@/pages/employee/NotificationsPage';

function FullPageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        <span>Loading GeoPlanet Inventory...</span>
      </div>
    </div>
  );
}

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function getHomeRoute(user) {
  return user?.role === 'EMPLOYEE' ? '/portal/dashboard' : '/admin/dashboard';
}

function RequireRole({ role }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    return <Navigate to={getHomeRoute(user)} replace />;
  }
  return <Outlet />;
}

function PublicOnly() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (user) {
    return <Navigate to={getHomeRoute(user)} replace />;
  }
  return <Outlet />;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomeRoute(user)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <CompanyProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<HomeRedirect />} />

                <Route element={<PublicOnly />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>

                {/* Inventory Management Portal */}
                <Route element={<RequireAuth />}>
                  <Route element={<RequireRole role="ADMIN" />}>
                    <Route element={<AppLayout />}>
                      <Route path="/admin/dashboard" element={<InventoryDashboardPage />} />
                      <Route path="/admin/items" element={<ItemsCataloguePage />} />
                      <Route path="/admin/items/:id" element={<ItemDetailsPage />} />
                      <Route path="/admin/categories" element={<CategoriesPage />} />
                      <Route path="/admin/categories/:id" element={<CategoryDetailsPage />} />
                      <Route path="/admin/stock" element={<StockManagementPage />} />
                      <Route path="/admin/allocations" element={<AssetAllocationsPage />} />
                      <Route path="/admin/employees" element={<EmployeeCustodyPage />} />
                      <Route path="/admin/employees/:id" element={<EmployeeDetailsPage />} />
                      <Route path="/admin/maintenance" element={<MaintenancePage />} />
                      <Route path="/admin/purchases" element={<ProcurementPage />} />
                      <Route path="/admin/expenditure" element={<ExpenditurePage />} />
                      <Route path="/admin/reports" element={<InventoryReportsPage />} />
                      <Route path="/admin/notifications" element={<NotificationsPage />} />
                      <Route path="/admin/low-stock" element={<LowStockPage />} />
                      <Route path="/admin/settings" element={<InventorySettingsPage />} />
                    </Route>
                  </Route>

                  {/* Employee Material & Custody Portal */}
                  <Route element={<RequireRole role="EMPLOYEE" />}>
                    <Route element={<AppLayout />}>
                      <Route path="/portal/dashboard" element={<EmployeeInventoryDashboardPage />} />
                      <Route path="/portal/catalogue" element={<CatalogueRequestPage />} />
                      <Route path="/portal/requests" element={<MyRequestsPage />} />
                      <Route path="/portal/issued" element={<MyIssuedItemsPage />} />
                      <Route path="/portal/profile" element={<MyProfilePage />} />
                      <Route path="/portal/notifications" element={<NotificationsPage />} />
                    </Route>
                  </Route>
                </Route>

                <Route path="*" element={<HomeRedirect />} />
              </Routes>
            </BrowserRouter>
          </CompanyProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
