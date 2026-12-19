import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Package, Users, Wrench, AlertTriangle, Plus } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { DashboardSkeleton } from '@/components/shared/Skeletons';
import { ErrorState } from '@/components/shared/ErrorState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

export function InventoryDashboardPage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ categoryId: '', itemId: '', dateFrom: '', dateTo: '' });
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [lowStockSummary, setLowStockSummary] = useState({ lowStockCount: 0, outOfStockCount: 0 });

  const load = async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const [dash, cats, its, lsRes] = await Promise.all([
        inventoryApi.dashboard(activeFilters),
        inventoryApi.listCategories(),
        inventoryApi.listItems({ limit: 500 }).catch(() => []),
        inventoryApi.getLowStockSettings().catch(() => null),
      ]);
      setData(dash);
      setCategories(cats || []);
      setItems(its || []);
      setLowStockSummary(lsRes?.summary || { lowStockCount: 0, outOfStockCount: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load inventory dashboard.');
      toast({ title: 'Dashboard error', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={() => load()} />;
  if (!data) return null;

  const kpis = data.kpis || {};
  const categoryMap = {};
  (items || []).forEach((it) => {
    const cname = it.category?.name || 'Other';
    if (!categoryMap[cname]) categoryMap[cname] = { id: it.category?.id || it.categoryId || '', value: 0 };
    categoryMap[cname].value += Number(it.availableQty || 0);
  });
  const categoryStock = Object.entries(categoryMap).map(([name, info]) => ({ name, id: info.id, value: info.value }));
  const lowStockItems = data.tables?.lowStockAlerts || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Inventory Dashboard</h1>
          <p className="text-sm text-muted-foreground">Live overview of company assets, staff assignments, and repairs.</p>
        </div>
        <Button size="sm" onClick={() => navigate('/admin/items?add=1')}>
          <Plus className="h-4 w-4" />
          Add Item
        </Button>
      </div>

      {/* Essential Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground mb-1.5 block">Category</label>
            <Select
              className="h-10 w-full"
              value={filters.categoryId}
              onChange={(e) => {
                const next = { ...filters, categoryId: e.target.value };
                setFilters(next);
                load(next);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground mb-1.5 block">Item</label>
            <Select
              className="h-10 w-full"
              value={filters.itemId}
              onChange={(e) => {
                const next = { ...filters, itemId: e.target.value };
                setFilters(next);
                load(next);
              }}
            >
              <option value="">All Items</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>{it.name}</option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground mb-1.5 block">From Date</label>
            <Input
              className="h-10 w-full"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => {
                const next = { ...filters, dateFrom: e.target.value };
                setFilters(next);
                load(next);
              }}
            />
          </div>
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground mb-1.5 block">To Date</label>
            <Input
              className="h-10 w-full"
              type="date"
              value={filters.dateTo}
              onChange={(e) => {
                const next = { ...filters, dateTo: e.target.value };
                setFilters(next);
                load(next);
              }}
            />
          </div>
        </div>
        {(filters.categoryId || filters.itemId || filters.dateFrom || filters.dateTo) && (
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const cleared = { categoryId: '', itemId: '', dateFrom: '', dateTo: '' };
                setFilters(cleared);
                load(cleared);
              }}
            >
              Reset Filters
            </Button>
          </div>
        )}
      </Card>

      {/* 4 Essential KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/admin/items" className="block">
          <Card className="p-5 hover-lift bg-[#0C7C49] text-white border-[#0C7C49]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-100">Total Items</p>
              <Package className="h-4 w-4 text-emerald-100" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">{kpis.totalActiveItems ?? 0}</p>
            <p className="mt-2 text-xs text-emerald-100">Available in store: <strong>{kpis.totalAvailableStock ?? 0}</strong></p>
          </Card>
        </Link>

        <Link to="/admin/employees" className="block">
          <Card className="p-5 hover-lift">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Items Assigned</p>
              <Users className="h-4 w-4 text-[#0C7C49]" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">{kpis.currentlyIssuedItems ?? 0}</p>
            <p className="mt-2 text-xs text-muted-foreground">Units currently with staff</p>
          </Card>
        </Link>

        <Link to="/admin/maintenance" className="block">
          <Card className="p-5 hover-lift">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Under Repair / Damaged</p>
              <Wrench className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-amber-600">{kpis.itemsUnderMaintenance ?? 0}</p>
            <p className="mt-2 text-xs text-muted-foreground">Damaged units: {kpis.damagedItems ?? 0}</p>
          </Card>
        </Link>

        <Link to="/admin/low-stock" className="block">
          <Card className="p-5 hover-lift">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Low / Out of Stock</p>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-rose-600">{lowStockSummary.lowStockCount ?? 0}</p>
            <p className="mt-2 text-xs text-muted-foreground">Out of stock: {lowStockSummary.outOfStockCount ?? 0}</p>
          </Card>
        </Link>
      </div>

      {/* Category Stock Chart */}
      <div className="grid grid-cols-1 gap-4">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Available Stock by Category</h3>
                <p className="text-xs text-muted-foreground">Units currently available in store · Click any bar to view items</p>
            </div>
            <Link to="/admin/categories" className="text-xs font-semibold text-[#0C7C49] hover:underline">
              View categories →
            </Link>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryStock || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} axisLine={false} tickLine={false} tickFormatter={(v) => (v && v.length > 13 ? v.replace(' Equipment', '') : v)} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }} />
                <Bar
                  dataKey="value"
                  name="Available Units"
                  fill="#0C7C49"
                  radius={[10, 10, 10, 10]}
                  maxBarSize={36}
                  cursor="pointer"
                  onClick={(barData) => {
                    if (barData?.id) navigate(`/admin/categories/${barData.id}`);
                    else navigate('/admin/categories');
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

      </div>
    </div>
  );
}
