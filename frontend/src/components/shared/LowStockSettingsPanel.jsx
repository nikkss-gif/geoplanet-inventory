import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, RefreshCw, Save, RotateCcw, Search } from 'lucide-react';
import { inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';

const STATUS_BADGE = {
  OUT_OF_STOCK: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  LOW_STOCK: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  IN_STOCK: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  DISABLED: 'bg-muted text-muted-foreground border-border',
};

const STATUS_LABEL = {
  OUT_OF_STOCK: 'Out of Stock',
  LOW_STOCK: 'Low Stock',
  IN_STOCK: 'In Stock',
  DISABLED: 'Disabled',
};

export function LowStockSettingsPanel() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ summary: {}, categories: [], items: [] });
  const [catEdits, setCatEdits] = useState({});
  const [itemEdits, setItemEdits] = useState({});
  const [savingId, setSavingId] = useState('');
  const [syncing, setSyncing] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.getLowStockSettings();
      setData(res || { summary: {}, categories: [], items: [] });
      const cMap = {};
      (res?.categories || []).forEach((c) => {
        cMap[c.id] = {
          lowStockAlertEnabled: Boolean(c.lowStockAlertEnabled),
          lowStockThreshold: c.lowStockThreshold ?? '',
        };
      });
      setCatEdits(cMap);
      const iMap = {};
      (res?.items || []).forEach((it) => {
        iMap[it.id] = {
          lowStockAlertEnabled:
            it.lowStockAlertEnabled === null || it.lowStockAlertEnabled === undefined
              ? 'INHERIT'
              : it.lowStockAlertEnabled
                ? 'ENABLED'
                : 'DISABLED',
          lowStockThreshold: it.lowStockThreshold ?? '',
        };
      });
      setItemEdits(iMap);
    } catch (err) {
      toast({ title: 'Failed to load low stock settings', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveCategory = async (catId) => {
    const edit = catEdits[catId];
    if (!edit) return;
    setSavingId(catId);
    try {
      await inventoryApi.updateCategoryLowStock(catId, {
        lowStockAlertEnabled: Boolean(edit.lowStockAlertEnabled),
        lowStockThreshold: edit.lowStockThreshold === '' ? null : Number(edit.lowStockThreshold),
      });
      toast({ title: 'Category alert setting saved', variant: 'success' });
      await load();
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingId('');
    }
  };

  const saveItem = async (itemId) => {
    const edit = itemEdits[itemId];
    if (!edit) return;
    setSavingId(itemId);
    try {
      const nextThreshold = edit.lowStockThreshold === '' ? null : Number(edit.lowStockThreshold);
      const nextEnabled =
        edit.lowStockAlertEnabled === 'INHERIT'
          ? (nextThreshold !== null ? true : null)
          : edit.lowStockAlertEnabled === 'ENABLED';
      await inventoryApi.updateItemLowStock(itemId, {
        lowStockAlertEnabled: nextEnabled,
        lowStockThreshold: nextThreshold,
      });
      toast({ title: 'Item alert setting saved', variant: 'success' });
      await load();
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingId('');
    }
  };

  const resetItemToInherit = async (itemId) => {
    setSavingId(itemId);
    try {
      await inventoryApi.updateItemLowStock(itemId, {
        lowStockAlertEnabled: null,
        lowStockThreshold: null,
      });
      toast({ title: 'Reset to category setting', variant: 'success' });
      await load();
    } catch (err) {
      toast({ title: 'Reset failed', description: err.message, variant: 'error' });
    } finally {
      setSavingId('');
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await inventoryApi.syncLowStockAlerts();
      toast({
        title: 'Low stock alerts synced',
        description: `${res?.created || 0} new notification(s) generated.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Sync failed', description: err.message, variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.items || []).filter((it) => {
      const okQ = !q || `${it.name} ${it.sku} ${it.categoryName}`.toLowerCase().includes(q);
      const okCat = !categoryFilter || it.categoryId === categoryFilter;
      const okSt = !statusFilter || it.alertStatus === statusFilter;
      return okQ && okCat && okSt;
    });
  }, [data.items, search, categoryFilter, statusFilter]);

  const { page, setPage, pageSize, setPageSize, paginatedItems, pagination } = usePagination(filteredItems, 10);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Enabled Categories</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{data.summary?.enabledCategories || 0} / {data.summary?.totalCategories || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Low Stock Items</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">{data.summary?.lowStockCount || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Out of Stock</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600">{data.summary?.outOfStockCount || 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Custom Item Rules</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#0C7C49]">{data.summary?.customItemCount || 0}</p>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Category Low Stock Alert Settings</h3>
            <p className="text-xs text-muted-foreground">Items without custom settings inherit their category threshold.</p>
          </div>
          <Button size="sm" variant="outline" onClick={handleSync} disabled={syncing}>
            <BellRing className="h-4 w-4" />
            {syncing ? 'Checking...' : 'Check & Notify'}
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left" style={{ textAlign: 'left' }}>Category</th>
                <th className="px-3 py-2 text-center">Alert Enabled</th>
                <th className="px-3 py-2 text-center">Min Threshold</th>
                <th className="px-3 py-2 text-right" style={{ textAlign: 'right' }}>Available</th>
                <th className="px-3 py-2 text-center">Status</th>
                <th className="px-3 py-2 text-right" style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loading ? (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Loading...</td></tr>
              ) : (data.categories || []).map((cat) => {
                const edit = catEdits[cat.id] || { lowStockAlertEnabled: false, lowStockThreshold: '' };
                return (
                  <tr key={cat.id} className="hover:bg-muted/20">
                    <td className="px-3 py-2.5 text-left" style={{ textAlign: 'left' }}>
                      <p className="font-semibold text-foreground">{cat.name}</p>
                      <p className="text-[11px] text-muted-foreground">{cat.code} · {cat.itemCount} item(s)</p>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Switch
                        checked={Boolean(edit.lowStockAlertEnabled)}
                        disabled={savingId === cat.id}
                        onCheckedChange={async (v) => {
                          const next = { ...edit, lowStockAlertEnabled: v };
                          setCatEdits((p) => ({ ...p, [cat.id]: next }));
                          setSavingId(cat.id);
                          try {
                            await inventoryApi.updateCategoryLowStock(cat.id, {
                              lowStockAlertEnabled: Boolean(v),
                              lowStockThreshold: next.lowStockThreshold === '' ? null : Number(next.lowStockThreshold),
                            });
                            toast({ title: `${cat.name} alert ${v ? 'enabled' : 'disabled'}`, variant: 'success' });
                            await load();
                          } catch (err) {
                            toast({ title: 'Save failed', description: err.message, variant: 'error' });
                          } finally {
                            setSavingId('');
                          }
                        }}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Input
                        type="number"
                        min="0"
                        className="mx-auto h-8 w-24 text-center"
                        placeholder="—"
                        value={edit.lowStockThreshold}
                        onChange={(e) => setCatEdits((p) => ({ ...p, [cat.id]: { ...edit, lowStockThreshold: e.target.value } }))}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums" style={{ textAlign: 'right' }}>{cat.availableStock}</td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[cat.alertStatus]}`}>
                        {STATUS_LABEL[cat.alertStatus]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right" style={{ textAlign: 'right' }}>
                      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={savingId === cat.id} onClick={() => saveCategory(cat.id)}>
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-semibold">Item Alert Settings</h3>
            <p className="text-xs text-muted-foreground">By default each item uses its category rule. Change it here only if you want a custom limit.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search items..." className="pl-9 h-9" />
            </div>
            <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="w-full sm:w-40 h-9">
              <option value="">All Categories</option>
              {(data.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="w-full sm:w-36 h-9">
              <option value="">All Statuses</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="DISABLED">Disabled</option>
            </Select>
            <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={load} title="Refresh">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left" style={{ textAlign: 'left' }}>Item</th>
                <th className="px-3 py-2 text-left" style={{ textAlign: 'left' }}>Category</th>
                <th className="px-3 py-2 text-center">Rule</th>
                <th className="px-3 py-2 text-center">Alert</th>
                <th className="px-3 py-2 text-center">Min Stock</th>
                <th className="px-3 py-2 text-right" style={{ textAlign: 'right' }}>In Store</th>
                <th className="px-3 py-2 text-center">Status</th>
                <th className="px-3 py-2 text-right" style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {paginatedItems.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">No items match the current filters.</td></tr>
              ) : paginatedItems.map((it) => {
                const edit = itemEdits[it.id] || { lowStockAlertEnabled: 'INHERIT', lowStockThreshold: '' };
                return (
                  <tr key={it.id} className="hover:bg-muted/20">
                    <td className="px-3 py-2.5 text-left" style={{ textAlign: 'left' }}>
                      <Link to={`/admin/items/${it.id}`} className="font-semibold text-foreground hover:text-[#0C7C49] hover:underline">
                        {it.name}
                      </Link>
                      <p className="text-[11px] font-mono text-muted-foreground">{it.sku}</p>
                    </td>
                    <td className="px-3 py-2.5 text-left text-muted-foreground" style={{ textAlign: 'left' }}>{it.categoryName}</td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge variant="outline" className="text-[10px]">
                        {it.settingSource === 'CUSTOM' ? 'Custom' : it.settingSource === 'INHERITED' ? 'Category' : 'None'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Select
                        value={edit.lowStockAlertEnabled}
                        onChange={(e) => setItemEdits((p) => ({ ...p, [it.id]: { ...edit, lowStockAlertEnabled: e.target.value } }))}
                        className="mx-auto h-8 w-44 text-xs"
                      >
                        <option value="INHERIT">Same as Category</option>
                        <option value="ENABLED">On</option>
                        <option value="DISABLED">Off</option>
                      </Select>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Input
                        type="number"
                        min="0"
                        className="mx-auto h-8 w-20 text-center"
                        placeholder={it.effectiveThreshold !== null ? `${it.effectiveThreshold}` : '—'}
                        value={edit.lowStockThreshold}
                        onChange={(e) => setItemEdits((p) => ({ ...p, [it.id]: { ...edit, lowStockThreshold: e.target.value } }))}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums" style={{ textAlign: 'right' }}>
                      {it.availableStock} {it.unitCode}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[it.alertStatus]}`}>
                        {STATUS_LABEL[it.alertStatus]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1" style={{ textAlign: 'right' }}>
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" disabled={savingId === it.id} onClick={() => saveItem(it.id)}>
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                      {it.settingSource === 'CUSTOM' && (
                        <Button size="sm" variant="ghost" className="h-7 text-xs" title="Reset to Category rule" disabled={savingId === it.id} onClick={() => resetItemToInherit(it.id)}>
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar pagination={pagination} onPageChange={setPage} pageSize={pageSize} onPageSizeChange={setPageSize} />
      </Card>
    </div>
  );
}
