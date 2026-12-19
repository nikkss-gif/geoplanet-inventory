import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Settings,
  UserCircle,
  Bell,
  X,
  AlertTriangle,
  LogOut,
  Package,
  Layers,
  ClipboardList,
  ArrowLeftRight,
  ShoppingCart,
  Truck,
  BarChart3,
  Tag,
  Wrench,
  RotateCcw,
  Users,
  IndianRupee,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export const ADMIN_NAV_GROUPS = [
  {
    group: 'Inventory',
    items: [
      { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
      { label: 'Inventory', path: '/admin/items', icon: Package },
      { label: 'Categories', path: '/admin/categories', icon: Tag },
      { label: 'Stock', path: '/admin/stock', icon: Layers },
      { label: 'Low Stock', path: '/admin/low-stock', icon: AlertTriangle },
    ],
  },
  {
    group: 'Operations',
    items: [
      { label: 'Staff Inventory', path: '/admin/employees', icon: Users },
      { label: 'Maintenance & Damage', path: '/admin/maintenance', icon: Wrench },
      { label: 'Purchases', path: '/admin/purchases', icon: ShoppingCart },
      { label: 'Purchase Expenses', path: '/admin/expenditure', icon: IndianRupee },
    ],
  },
  {
    group: 'System',
    items: [
      { label: 'Reports & Analytics', path: '/admin/reports', icon: BarChart3 },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ],
  },
];

export const EMPLOYEE_NAV_GROUPS = [
  {
    group: 'Workspace',
    items: [
      { label: 'My Dashboard', path: '/portal/dashboard', icon: LayoutDashboard },
      { label: 'Browse Catalogue', path: '/portal/catalogue', icon: Package },
      { label: 'My Requests', path: '/portal/requests', icon: ClipboardList },
      { label: 'My Issued Items', path: '/portal/issued', icon: ArrowLeftRight },
    ],
  },
  {
    group: 'Records',
    items: [
      { label: 'Notifications', path: '/portal/notifications', icon: Bell },
      { label: 'My Profile', path: '/portal/profile', icon: UserCircle },
    ],
  },
];

export const ADMIN_NAV = ADMIN_NAV_GROUPS.flatMap((g) => g.items);
export const EMPLOYEE_NAV = EMPLOYEE_NAV_GROUPS.flatMap((g) => g.items);

export function Sidebar({ mobileOpen, setMobileOpen }) {
  const { user, logout } = useAuth();
  const { company } = useCompany();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const groups = isAdmin ? ADMIN_NAV_GROUPS : EMPLOYEE_NAV_GROUPS;
  const desktopGroups = groups;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <TooltipProvider>
      {/* Desktop Floating Icon Rail (Quixotic-style 3 white pill capsules, no scroll) */}
      <aside className="hidden lg:flex flex-col items-center justify-center py-1 pl-4 pr-1 shrink-0 h-full overflow-hidden">
        <div className="flex flex-col items-center gap-2">
          {desktopGroups.map((grp) => (
            <div
              key={grp.group}
              className="flex flex-col items-center gap-0.5 rounded-full border border-border/80 bg-card p-1.5 shadow-card"
            >
              {grp.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Tooltip key={item.path} delayDuration={80}>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">
                        <NavLink
                          to={item.path}
                          className={({ isActive }) =>
                            cn(
                              'flex h-10 w-10 items-center justify-center rounded-full transition-all duration-150',
                              isActive
                                ? 'bg-[#0C7C49] text-white shadow-subtle'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-[#EBF5F0] hover:text-[#0C7C49] dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300'
                            )
                          }
                          aria-label={item.label}
                        >
                          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
                        </NavLink>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="right">{item.label}</TooltipContent>
                  </Tooltip>
                );
              })}

              {grp.group === 'System' || (!isAdmin && grp.group === 'Records') ? (
                <Tooltip delayDuration={80}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 transition-colors"
                      aria-label="Sign out"
                    >
                      <LogOut className="h-[18px] w-[18px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Sign out</TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          ))}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] animate-in fade-in-0"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-[272px] bg-card rounded-r-3xl border-r border-border shadow-elevated flex flex-col animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b border-border px-5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/geoplanet-logo.png"
                  alt="GeoPlanet Solution Logo"
                  className="h-8 w-8 rounded-full object-contain bg-white p-0.5 border border-border/70"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">GeoPlanet Inventory</p>
                  <p className="text-[11px] text-muted-foreground">Office Inventory System</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="h-8 w-8 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 py-4 space-y-5">
              {groups.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {grp.group}
                  </p>
                  <nav className="space-y-1">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors',
                              isActive
                                ? 'bg-[#0C7C49] text-white'
                                : 'text-muted-foreground hover:bg-[#EBF5F0] hover:text-[#0C7C49]'
                            )
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </nav>
                </div>
              ))}
            </div>

            <div className="border-t border-border p-4">
              <p className="text-xs font-medium text-foreground truncate">{company?.companyName}</p>
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {user?.employee?.employeeCode || 'HRMS'} · {isAdmin ? 'Administrator' : 'Member'}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </TooltipProvider>
  );
}
