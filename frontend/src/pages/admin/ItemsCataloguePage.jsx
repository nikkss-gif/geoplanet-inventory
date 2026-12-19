import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Package, Plus, Search, Tag, MapPin, Ruler, Pencil, Trash2, RotateCcw } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { inventoryApi } from '@/api/services';
import { useCompany } from '@/contexts/CompanyContext';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function ItemsCataloguePage() {
  const { currency } = useCompany();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [locations, setLocations] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [itemModal, setItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editingCat, setEditingCat] = useState(null);
  const [itemForm, setItemForm] = useState({
    sku: '',
    name: '',
    description: '',
    categoryId: '',
    brand: '',
    model: '',
    serialNumber: '',
    purchaseDate: '',
    warrantyExpiry: '',
    unitId: '',
    itemType: 'CONSUMABLE',
    purchasePrice: 0,
    gstRate: 18,
    hsnCode: '',
    reorderLevel: 5,
    minStock: 2,
    maxStock: 100,
    preferredSupplierId: '',
    defaultLocationId: '',
    openingStock: 0,
  });

  const [catForm, setCatForm] = useState({ name: '', code: '', description: '' });
  const [locForm, setLocForm] = useState({ name: '', code: '', type: 'MAIN_STORE', address: '' });
  const [showMoreItemFields, setShowMoreItemFields] = useState(false);
  const [unitForm, setUnitForm] = useState({ name: '', code: '', conversionFactor: 1 });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [it, cats, un, locs, sups] = await Promise.all([
        inventoryApi.listItems({ search, categoryId: categoryFilter, itemType: typeFilter }),
        inventoryApi.listCategories(),
        inventoryApi.listUnits(),
        inventoryApi.listLocations(),
        inventoryApi.listSuppliers(),
      ]);
      setItems(it || []);
      setCategories(cats || []);
      setUnits(un || []);
      setLocations(locs || []);
      setSuppliers(sups || []);
    } catch (err) {
      toast({ title: 'Failed to load catalogue', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [categoryFilter, typeFilter]);

  useEffect(() => {
    if (searchParams.get('add') === '1' && !loading) {
      openCreateItem();
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, loading]);

  const openCreateItem = () => {
    const piecesUnit = units.find((u) => u.code === 'PCS') || units[0];
    setEditingItem(null);
    setItemForm({
      sku: '',
      name: '',
      description: '',
      categoryId: categories[0]?.id || '',
      brand: '',
      model: '',
      serialNumber: '',
      purchaseDate: '',
      warrantyExpiry: '',
      unitId: piecesUnit?.id || '',
      itemType: 'CONSUMABLE',
      purchasePrice: 0,
      gstRate: 18,
      hsnCode: '',
      reorderLevel: 5,
      minStock: 2,
      maxStock: 100,
      preferredSupplierId: suppliers[0]?.id || '',
      defaultLocationId: locations[0]?.id || '',
      openingStock: 0,
    });
    setItemModal(true);
  };

  const openEditItem = (item) => {
    setEditingItem(item);
    setItemForm({
      sku: item.sku,
      name: item.name,
      description: item.description || '',
      categoryId: item.categoryId || '',
      brand: item.brand || '',
      model: item.model || '',
      serialNumber: item.serialNumber || '',
      purchaseDate: item.purchaseDate ? new Date(item.purchaseDate).toISOString().slice(0, 10) : '',
      warrantyExpiry: item.warrantyExpiry ? new Date(item.warrantyExpiry).toISOString().slice(0, 10) : '',
      unitId: item.unitId || '',
      itemType: item.itemType,
      purchasePrice: Number(item.purchasePrice || 0),
      gstRate: Number(item.gstRate ?? 18),
      hsnCode: item.hsnCode || '',
      reorderLevel: Number(item.reorderLevel ?? 5),
      minStock: Number(item.minStock ?? 2),
      maxStock: Number(item.maxStock ?? 100),
      preferredSupplierId: item.preferredSupplierId || '',
      defaultLocationId: item.defaultLocationId || '',
      openingStock: Number(item.availableQty || 0),
    });
    setItemModal(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await inventoryApi.updateItem(editingItem.id, itemForm);
        const prevQty = Number(editingItem.availableQty || 0);
        const nextQty = Number(itemForm.openingStock || 0);
        const diff = nextQty - prevQty;
        if (diff !== 0) {
          const locId = itemForm.defaultLocationId || editingItem.defaultLocationId || locations[0]?.id;
          if (locId) {
            await inventoryApi.adjustStock({
              itemId: editingItem.id,
              locationId: locId,
              adjustmentType: diff > 0 ? 'ADD' : 'SUBTRACT',
              quantity: Math.abs(diff),
              reason: 'Updated from Edit Item',
            });
          }
        }
        toast({ title: 'Item updated', variant: 'success' });
      } else {
        await inventoryApi.createItem(itemForm);
        toast({ title: 'Item created', variant: 'success' });
      }
      setItemModal(false);
      loadAll();
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.createCategory(catForm);
      setCatForm({ name: '', code: '', description: '' });
      toast({ title: 'Category created', variant: 'success' });
      loadAll();
    } catch (err) {
      toast({ title: 'Failed', description: err.message, variant: 'error' });
    }
  };

  const handleAddLocation = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.createLocation(locForm);
      setLocForm({ name: '', code: '', type: 'PROJECT_STORE', address: '' });
      toast({ title: 'Store location added', variant: 'success' });
      loadAll();
    } catch (err) {
      toast({ title: 'Failed', description: err.message, variant: 'error' });
    }
  };

  const handleAddUnit = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.createUnit(unitForm);
      setUnitForm({ name: '', code: '', conversionFactor: 1 });
      toast({ title: 'Unit added', variant: 'success' });
      loadAll();
    } catch (err) {
      toast({ title: 'Failed', description: err.message, variant: 'error' });
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      const q = search.trim().toLowerCase();
      if (q && !i.name.toLowerCase().includes(q) && !i.sku.toLowerCase().includes(q) && !(i.brand || '').toLowerCase().includes(q) && !(i.description || '').toLowerCase().includes(q)) return false;
      if (stockFilter === 'LOW_STOCK' && !i.isLowStock) return false;
      if (stockFilter === 'OUT_OF_STOCK' && !i.isOutOfStock) return false;
      if (stockFilter === 'IN_STOCK' && (i.isLowStock || i.isOutOfStock)) return false;
      if (locationFilter && i.defaultLocationId !== locationFilter) return false;
      const created = i.createdAt ? new Date(i.createdAt).toISOString().slice(0, 10) : '';
      if (dateFrom && created < dateFrom) return false;
      if (dateTo && created > dateTo) return false;
      return true;
    });
  }, [items, search, stockFilter, locationFilter, dateFrom, dateTo]);

  const categoryValuation = useMemo(() => {
    const map = new Map();
    for (const i of filteredItems) {
      const name = i.category?.name || 'Uncategorized';
      const cur = map.get(name) || { name, value: 0, units: 0, count: 0 };
      const qty = Number(i.availableQty || 0) + Number(i.issuedQty || 0);
      cur.value += qty * Number(i.purchasePrice || 0);
      cur.units += qty;
      cur.count += 1;
      map.set(name, cur);
    }
    return Array.from(map.values())
      .map((r) => ({ ...r, value: Number(r.value.toFixed(0)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [filteredItems]);

  const typeBreakdown = useMemo(() => {
    const cons = filteredItems.filter((i) => i.itemType === 'CONSUMABLE').length;
    const ret = filteredItems.filter((i) => i.itemType === 'RETURNABLE').length;
    return [
      { name: 'Consumable', value: cons },
      { name: 'Returnable', value: ret },
    ];
  }, [filteredItems]);

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setTypeFilter('');
    setStockFilter('');
    setLocationFilter('');
    setDateFrom('');
    setDateTo('');
  };

  const { page, setPage, pageSize, setPageSize, paginatedItems: pagedItems, pagination } = usePagination(filteredItems, 10);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Office Inventory"
        description="Manage items, categories, and units."
        actions={
          <Button size="sm" onClick={openCreateItem}>
            <Plus className="h-4 w-4" />
            Add Item
          </Button>
        }
      />

      <Tabs defaultValue="items" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="items">Items ({items.length})</TabsTrigger>
          <TabsTrigger value="categories">Categories ({categories.length})</TabsTrigger>
          <TabsTrigger value="units">Units ({units.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search items..."
                  className="pl-10"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
                <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-36">
                  <option value="">All Types</option>
                  <option value="CONSUMABLE">Consumable</option>
                  <option value="RETURNABLE">Returnable</option>
                </Select>
                <Select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="w-36">
                  <option value="">All Stock</option>
                  <option value="IN_STOCK">Healthy Stock</option>
                  <option value="LOW_STOCK">Low Stock</option>
                  <option value="OUT_OF_STOCK">Out of Stock</option>
                </Select>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 pt-2 border-t border-border/50">
              <span className="text-xs font-medium text-muted-foreground">Created Date:</span>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                <div className="w-full sm:w-40"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
                <span className="text-xs text-muted-foreground text-center">to</span>
                <div className="w-full sm:w-40"><Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
              </div>
              <div className="flex items-center justify-between sm:justify-start gap-2 sm:ml-auto w-full sm:w-auto">
                {(search || categoryFilter || typeFilter || stockFilter || locationFilter || dateFrom || dateTo) && (
                  <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear Filters
                  </Button>
                )}
                <span className="text-xs text-muted-foreground ml-auto tabular-nums">Total: <strong>{filteredItems.length}</strong> of {items.length} items</span>
              </div>
            </div>
          </Card>

          {/* Detailed Charts Row */}
          {filteredItems.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card className="p-5 lg:col-span-2">
                {(() => {
                  const hasValuation = categoryValuation.some((c) => Number(c.value || 0) > 0);
                  return (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h3 className="text-sm font-semibold">
                            {hasValuation ? `Category Stock Valuation (${currency})` : 'Items by Category'}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {hasValuation
                              ? 'Total stock value & item breakdown across filtered categories'
                              : 'Count of inventory items across filtered categories'}
                          </p>
                        </div>
                      </div>
                      <div className="h-[200px]">
                        {categoryValuation.length === 0 ? (
                          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            No categories to display.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={categoryValuation} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                              <XAxis
                                dataKey="name"
                                interval={0}
                                tick={{ fontSize: 10 }}
                                tickFormatter={(v) => (v && v.length > 12 ? v.replace(' Equipment', '') : v)}
                                axisLine={false}
                                tickLine={false}
                              />
                              <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                              <Tooltip
                                cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }}
                                formatter={
                                  hasValuation
                                    ? (val, _n, props) => [`${formatCurrency(val, currency)} (${props.payload.units} units, ${props.payload.count} items)`, 'Valuation']
                                    : (val, _n, props) => [`${val} items (${props.payload.units} units)`, 'Items']
                                }
                              />
                              <Bar dataKey={hasValuation ? 'value' : 'count'} fill="#0C7C49" radius={[10, 10, 10, 10]} maxBarSize={32} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </>
                  );
                })()}
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-semibold">Item Type Split</h3>
                <p className="text-xs text-muted-foreground mb-2">Consumables vs Returnable Assets</p>
                <div className="h-[160px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={typeBreakdown} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={4}>
                        <Cell fill="#0C7C49" />
                        <Cell fill="#94B9A6" />
                      </Pie>
                      <Tooltip formatter={(v, n) => [`${v} items`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-center gap-4 text-xs mt-1">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0C7C49]" />Consumable ({typeBreakdown[0].value})</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#94B9A6]" />Returnable ({typeBreakdown[1].value})</span>
                </div>
              </Card>
            </div>
          )}

          {filteredItems.length === 0 && !loading ? (
            <EmptyState icon={Package} title="No items found" description="Add your first office consumable or returnable material." actionLabel="Add Item" onAction={openCreateItem} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">SKU &amp; Item</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold text-right">Available</th>
                    <th className="px-4 py-3 font-semibold text-right">In Custody</th>
                    <th className="px-4 py-3 font-semibold text-right">Purchase Price</th>
                    <th className="px-4 py-3 font-semibold">Added</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {pagedItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 text-left" style={{ textAlign: 'left' }}>
                        <Link to={`/admin/items/${item.id}`} className="font-semibold text-foreground hover:text-[#0C7C49] hover:underline">
                          {item.name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground font-mono">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{item.category?.name || 'Other'}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={item.itemType === 'RETURNABLE' ? 'bg-[#EBF5F0] text-[#0C7C49] dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}>
                          {item.itemType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        <span className={item.isOutOfStock ? 'text-rose-600' : item.isLowStock ? 'text-amber-600' : 'text-foreground'}>
                          {item.availableQty} {item.unit?.code || 'PCS'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                        {item.issuedQty} {item.unit?.code || 'PCS'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatCurrency(item.purchasePrice, currency)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground tabular-nums">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditItem(item)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-rose-500"
                          onClick={() => {
                            setItems((prev) => prev.filter((x) => x.id !== item.id));
                            inventoryApi.deleteItem(item.id)
                              .then(() => {
                                toast({ title: 'Item removed', variant: 'success' });
                                loadAll();
                              })
                              .catch((err) => {
                                toast({ title: 'Delete failed', description: err.message, variant: 'error' });
                                loadAll();
                              });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          <PaginationBar pagination={pagination} onPageChange={setPage} pageSize={pageSize} onPageSizeChange={setPageSize} />
            </Card>
          )}
        </TabsContent>

        <TabsContent value="categories">
          <Card className="p-5 space-y-4">
            <form onSubmit={handleAddCategory} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1"><Label>Category Name</Label><Input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required /></div>
              <div className="sm:w-40 space-y-1"><Label>Code</Label><Input value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value })} placeholder="CAT-CODE" required /></div>
              <div className="flex gap-2"><Button type="submit"><Tag className="h-4 w-4" />{editingCat ? "Update Category" : "Add Category"}</Button>{editingCat && <Button type="button" variant="outline" onClick={() => { setEditingCat(null); setCatForm({ name: "", code: "" }); }}>Cancel</Button>}</div>
            </form>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-2xl border border-border/70 p-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-foreground">{c.name}</p>
                    <p className="text-muted-foreground">{c.code} · {c._count?.items || 0} items</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-500" onClick={() => inventoryApi.deleteCategory(c.id).then(loadAll)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="units">
          <Card className="p-5 space-y-4">
            <form onSubmit={handleAddUnit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1"><Label>Unit Name</Label><Input value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="e.g. Cartons" required /></div>
              <div className="sm:w-36 space-y-1"><Label>Code</Label><Input value={unitForm.code} onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })} placeholder="CTN" required /></div>
              <Button type="submit"><Ruler className="h-4 w-4" />Add Unit</Button>
            </form>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {units.map((u) => {
                const unitItems = items.filter((it) => it.unitId === u.id || it.unit?.id === u.id);
                return (
                  <div key={u.id} className="rounded-2xl border border-border/70 p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{u.name} ({u.code})</span>
                      <Badge variant="outline" className="bg-[#EBF5F0] text-[#0C7C49] border-[#CBE4D6]">
                        {unitItems.length} {unitItems.length === 1 ? 'item' : 'items'}
                      </Badge>
                    </div>
                    {unitItems.length === 0 ? (
                      <p className="text-muted-foreground">No items in this unit.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {unitItems.map((it) => (
                          <Badge key={it.id} variant="outline" className="text-[11px] font-normal">
                            {it.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={itemModal} onOpenChange={setItemModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveItem} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>SKU *</Label>
                <Input value={itemForm.sku} disabled={Boolean(editingItem)} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} required />
                {!editingItem && (() => {
                  const catSkus = items
                    .filter((i) => !itemForm.categoryId || i.categoryId === itemForm.categoryId)
                    .map((i) => i.sku)
                    .filter(Boolean)
                    .sort();
                  const lastSku = catSkus[catSkus.length - 1];
                  if (!lastSku) return null;
                  const m = lastSku.match(/^(.*?)(\d+)$/);
                  const nextSku = m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}` : null;
                  return (
                    <p className="text-[11px] text-muted-foreground">
                      Last SKU: <span className="font-mono font-semibold text-foreground">{lastSku}</span>
                      {nextSku ? (
                        <>
                          {' '}· Next:{' '}
                          <button
                            type="button"
                            onClick={() => setItemForm({ ...itemForm, sku: nextSku })}
                            className="font-mono font-semibold text-[#0C7C49] hover:underline"
                          >
                            {nextSku}
                          </button>
                        </>
                      ) : null}
                    </p>
                  );
                })()}
              </div>
              <div className="space-y-1"><Label>Item Name *</Label><Input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} required /></div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={itemForm.categoryId} onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })}>
                  <option value="">Select Category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Item Type *</Label>
                <Select value={itemForm.itemType} onChange={(e) => setItemForm({ ...itemForm, itemType: e.target.value })}>
                  <option value="CONSUMABLE">Consumable</option>
                  <option value="RETURNABLE">Returnable</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Unit of Measure</Label>
                <Select value={itemForm.unitId} onChange={(e) => setItemForm({ ...itemForm, unitId: e.target.value })}>
                  {[...units]
                    .sort((a, b) => (a.code === 'PCS' ? -1 : b.code === 'PCS' ? 1 : a.name.localeCompare(b.name)))
                    .map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                </Select>
              </div>
              <div className="space-y-1"><Label>Purchase Price ({currency})</Label><Input type="number" step="0.01" value={itemForm.purchasePrice} onChange={(e) => setItemForm({ ...itemForm, purchasePrice: e.target.value })} /></div>
              <div className="space-y-1">
                <Label>{editingItem ? 'Available Stock (PCS)' : 'Opening Stock'}</Label>
                <Input type="number" min="0" value={itemForm.openingStock} onChange={(e) => setItemForm({ ...itemForm, openingStock: e.target.value })} />
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowMoreItemFields((v) => !v)}
                className="text-xs font-semibold text-[#0C7C49] hover:underline"
              >
                {showMoreItemFields ? '− Hide optional details' : '+ More details (Brand, Serial, Warranty, Reorder)'}
              </button>
              {showMoreItemFields && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label>Brand / Model</Label><Input value={itemForm.brand} onChange={(e) => setItemForm({ ...itemForm, brand: e.target.value })} placeholder="e.g. Lenovo ThinkPad" /></div>
                  <div className="space-y-1"><Label>Serial Number</Label><Input value={itemForm.serialNumber} onChange={(e) => setItemForm({ ...itemForm, serialNumber: e.target.value })} placeholder="Optional asset serial" /></div>
                  <div className="space-y-1"><Label>Warranty Expiry</Label><Input type="date" value={itemForm.warrantyExpiry} onChange={(e) => setItemForm({ ...itemForm, warrantyExpiry: e.target.value })} /></div>
                  {!editingItem && (
                    <div className="space-y-1"><Label>Reorder Level</Label><Input type="number" value={itemForm.reorderLevel} onChange={(e) => setItemForm({ ...itemForm, reorderLevel: e.target.value })} /></div>
                  )}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setItemModal(false)}>Cancel</Button>
              <Button type="submit">{editingItem ? 'Save Changes' : 'Create Item'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
