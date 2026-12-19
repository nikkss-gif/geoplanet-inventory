import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowLeftRight, SlidersHorizontal, ClipboardCheck, Search, RotateCcw, Plus, Pencil, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatDateTime } from '@/utils/formatters';

export function StockManagementPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'balances';
  const [balances, setBalances] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [categories, setCategories] = useState([]);

  const [stockIn, setStockIn] = useState({ itemId: '', locationId: '', quantity: 1, referenceNumber: '', remarks: '' });
  const [adj, setAdj] = useState({ itemId: '', locationId: '', adjustmentType: 'ADD', quantity: 1, reason: '' });
  const [trf, setTrf] = useState({ itemId: '', fromLocationId: '', toLocationId: '', quantity: 1, remarks: '' });
  const [cnt, setCnt] = useState({ itemId: '', locationId: '', countedQty: 0, applyVariance: true, remarks: '' });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [movementFilter, setMovementFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editBal, setEditBal] = useState(null);
  const [editName, setEditName] = useState('');
  const [editOfficeId, setEditOfficeId] = useState('');
  const [editQty, setEditQty] = useState(0);
  const [editReason, setEditReason] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const load = async () => {
    try {
      const [b, l, it, locs, cats] = await Promise.all([
        inventoryApi.getStockBalances(),
        inventoryApi.getStockLedger(),
        inventoryApi.listItems(),
        inventoryApi.listLocations(),
        inventoryApi.listCategories().catch(() => []),
      ]);
      setBalances(b || []);
      setLedger(l || []);
      setItems(it || []);
      setLocations(locs || []);
      setCategories(cats || []);
      if (it?.length && !stockIn.itemId) {
        const defItem = it[0].id;
        const defLoc = locs?.[0]?.id || '';
        setStockIn((s) => ({ ...s, itemId: defItem, locationId: defLoc }));
        setAdj((s) => ({ ...s, itemId: defItem, locationId: defLoc }));
        setTrf((s) => ({ ...s, itemId: defItem, fromLocationId: defLoc, toLocationId: locs?.[1]?.id || defLoc }));
        setCnt((s) => ({ ...s, itemId: defItem, locationId: defLoc }));
      }
    } catch (err) {
      toast({ title: 'Failed to load stock', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStockIn = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.recordStockIn(stockIn);
      toast({ title: 'Stock In recorded', variant: 'success' });
      load();
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    }
  };

  const handleAdjust = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.adjustStock(adj);
      toast({ title: 'Stock adjusted', variant: 'success' });
      setAdj((a) => ({ ...a, reason: '' }));
      load();
    } catch (err) {
      toast({ title: 'Adjustment rejected', description: err.message, variant: 'error' });
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.transferStock(trf);
      toast({ title: 'Stock transferred', variant: 'success' });
      load();
    } catch (err) {
      toast({ title: 'Transfer failed', description: err.message, variant: 'error' });
    }
  };

  const handleCount = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.recordPhysicalCount(cnt);
      toast({ title: 'Physical stock count recorded', variant: 'success' });
      load();
    } catch (err) {
      toast({ title: 'Count failed', description: err.message, variant: 'error' });
    }
  };

  const filteredBalances = useMemo(() => {
    return balances.filter((b) => {
      const q = search.trim().toLowerCase();
      if (q && !(b.item?.name || '').toLowerCase().includes(q) && !(b.item?.sku || '').toLowerCase().includes(q) && !(b.item?.description || '').toLowerCase().includes(q)) return false;
      if (locationFilter && b.locationId !== locationFilter) return false;
      if (categoryFilter && b.item?.categoryId !== categoryFilter && b.item?.category?.id !== categoryFilter) return false;
      return true;
    });
  }, [balances, search, locationFilter, categoryFilter]);

  const filteredLedger = useMemo(() => {
    return ledger.filter((m) => {
      const q = search.trim().toLowerCase();
      if (q && !(m.item?.name || '').toLowerCase().includes(q) && !(m.referenceNumber || '').toLowerCase().includes(q)) return false;
      if (locationFilter && m.locationId !== locationFilter) return false;
      if (categoryFilter && m.item?.categoryId !== categoryFilter && m.item?.category?.id !== categoryFilter) return false;
      if (movementFilter && m.movementType !== movementFilter) return false;
      const dt = m.createdAt ? new Date(m.createdAt).toISOString().slice(0, 10) : '';
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      return true;
    });
  }, [ledger, search, locationFilter, categoryFilter, movementFilter, dateFrom, dateTo]);

  const storeChart = useMemo(() => {
    const map = new Map();
    for (const b of filteredBalances) {
      const name = b.location?.name || 'Store';
      const cur = map.get(name) || { name, available: 0, issued: 0, damaged: 0 };
      cur.available += Number(b.availableQty || 0);
      cur.issued += Number(b.issuedQty || 0);
      cur.damaged += Number(b.damagedQty || 0);
      map.set(name, cur);
    }
    return Array.from(map.values());
  }, [filteredBalances]);

  const movementLabel = (t) => ({
    STOCK_IN: 'Stock In',
    PURCHASE_RECEIPT: 'Purchased',
    ISSUE_CONSUMABLE: 'Issued',
    ISSUE_RETURNABLE: 'Assigned',
    RETURN_ACCEPTED: 'Returned',
    RETURN_DAMAGED: 'Damaged',
    ADJUSTMENT_ADD: 'Added',
    ADJUSTMENT_SUB: 'Reduced',
    TRANSFER_IN: 'Transfer In',
    TRANSFER_OUT: 'Transfer Out',
    PURCHASE_RETURN: 'Vendor Return',
  }[t] || t.replace(/_/g, ' '));

  const movementChart = useMemo(() => {
    const map = new Map();
    for (const m of filteredLedger) {
      const name = movementLabel(m.movementType);
      const cur = map.get(name) || { name, quantity: 0, count: 0 };
      cur.quantity += Number(m.quantity || 0);
      cur.count += 1;
      map.set(name, cur);
    }
    return Array.from(map.values()).slice(0, 6);
  }, [filteredLedger]);

  const { page: balPage, setPage: setBalPage, pageSize: balSize, setPageSize: setBalSize, paginatedItems: pagedBalances, pagination: balPagination } = usePagination(filteredBalances, 10);
  const { page: ledPage, setPage: setLedPage, pageSize: ledSize, setPageSize: setLedSize, paginatedItems: pagedLedger, pagination: ledPagination } = usePagination(filteredLedger, 10);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stock"
        title="Stock Management"
        description="Track stock levels, transfers, and adjustments."
        actions={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Stock
          </Button>
        }
      />

      <Card className="p-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search stock..." className="pl-10" />
        </div>
        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-full sm:w-44">
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className="w-full sm:w-44">
          <option value="">All Offices</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </Select>
        <Select value={movementFilter} onChange={(e) => setMovementFilter(e.target.value)} className="w-full sm:w-44">
          <option value="">All Movements</option>
          <option value="STOCK_IN">Stock In</option>
          <option value="PURCHASE_RECEIPT">Purchase Receipt</option>
          <option value="ISSUE_CONSUMABLE">Issue Consumable</option>
          <option value="ISSUE_RETURNABLE">Issue Returnable</option>
          <option value="RETURN_ACCEPTED">Return Accepted</option>
          <option value="ADJUSTMENT_ADD">Adjustment (+)</option>
          <option value="ADJUSTMENT_SUB">Adjustment (-)</option>
        </Select>
        <div className="w-full sm:w-40"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="Date" /></div>
        {(search || categoryFilter || locationFilter || movementFilter || dateFrom || dateTo) && (
          <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setCategoryFilter(''); setLocationFilter(''); setMovementFilter(''); setDateFrom(''); setDateTo(''); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4">
        <Card className="p-5">
          <h3 className="text-sm font-semibold mb-2">Stock Activity</h3>
          <div className="h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={movementChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }} formatter={(v, _n, props) => [`${v} units (${props.payload.count} txns)`, 'Volume']} />
                <Bar dataKey="quantity" fill="#0C7C49" radius={[8, 8, 8, 8]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          const next = new URLSearchParams(searchParams);
          next.set('tab', val);
          setSearchParams(next, { replace: true });
        }}
        className="space-y-4"
      >
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="balances">Available Stock ({filteredBalances.length})</TabsTrigger>
          <TabsTrigger value="ledger">History ({filteredLedger.length})</TabsTrigger>
          <TabsTrigger value="operations">Update Stock</TabsTrigger>
        </TabsList>

        <TabsContent value="balances">
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold text-left" style={{ textAlign: 'left' }}>Item</th>
                  <th className="px-4 py-3 font-semibold text-left" style={{ textAlign: 'left' }}>Category</th>
                  <th className="px-4 py-3 font-semibold text-left" style={{ textAlign: 'left' }}>Office</th>
                  <th className="px-4 py-3 font-semibold text-left" style={{ textAlign: 'left' }}>Assigned To</th>
                  <th className="px-4 py-3 font-semibold text-right" style={{ textAlign: 'right' }}>Available</th>
                  <th className="px-4 py-3 font-semibold text-right" style={{ textAlign: 'right' }}>Assigned</th>
                  <th className="px-4 py-3 font-semibold text-right" style={{ textAlign: 'right' }}>Damaged</th>
                  <th className="px-4 py-3 font-semibold text-right" style={{ textAlign: 'right' }}>Missing</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {pagedBalances.map((b) => (
                  <tr key={b.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 text-left" style={{ textAlign: 'left' }}>
                      <Link to={`/admin/items/${b.itemId}`} className="font-semibold text-foreground hover:text-[#0C7C49] hover:underline">
                        {b.item?.name}
                      </Link>
                      <p className="text-[11px] text-muted-foreground font-mono">{b.item?.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-left text-muted-foreground" style={{ textAlign: 'left' }}>
                      {categories.find((c) => c.id === b.item?.categoryId)?.name || b.item?.category?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-left text-muted-foreground" style={{ textAlign: 'left' }}>
                      {locations.find((l) => l.id === b.locationId)?.name || b.location?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-left" style={{ textAlign: 'left' }}>
                      {(() => {
                        const activeLines = (b.item?.issueLines || []).filter(
                          (l) => Number(l.issuedQty || 0) - Number(l.returnedQty || 0) > 0 && l.issue?.employee
                        );
                        if (activeLines.length === 0) return <span className="text-muted-foreground">—</span>;
                        return activeLines.map((l) => (
                          <Link
                            key={l.id}
                            to={`/admin/employees/${l.issue.employee.id}`}
                            className="inline-block font-medium text-[#0C7C49] hover:underline mr-2"
                          >
                            {l.issue.employee.firstName} {l.issue.employee.lastName}
                          </Link>
                        ));
                      })()}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0C7C49] tabular-nums" style={{ textAlign: 'right' }}>{Number(b.availableQty)}</td>
                    <td className="px-4 py-3 text-right tabular-nums" style={{ textAlign: 'right' }}>{Number(b.issuedQty)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-600" style={{ textAlign: 'right' }}>{Number(b.damagedQty)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-600" style={{ textAlign: 'right' }}>{Number(b.missingQty)}</td>
                    <td className="px-4 py-3 space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Edit Stock"
                        onClick={() => {
                          setEditBal(b);
                          setEditName(b.item?.name || '');
                          setEditOfficeId(b.locationId || '');
                          setEditQty(Number(b.availableQty));
                          setEditReason('');
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-500"
                        title="Delete Item"
                        onClick={async () => {
                          try {
                            await inventoryApi.deleteItem(b.itemId);
                            toast({ title: 'Item removed from stock', variant: 'success' });
                            load();
                          } catch (err) {
                            toast({ title: 'Delete failed', description: err.message, variant: 'error' });
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar pagination={balPagination} onPageChange={setBalPage} pageSize={balSize} onPageSizeChange={setBalSize} />
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Ref</th>
                  <th className="px-4 py-3 font-semibold">Movement</th>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 font-semibold">Store</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty</th>
                  <th className="px-4 py-3 font-semibold text-right">Balance After</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {pagedLedger.map((m) => (
                  <tr key={m.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 text-muted-foreground">{formatDateTime(m.createdAt)}</td>
                    <td className="px-4 py-3 font-mono">{m.referenceNumber || '—'}</td>
                    <td className="px-4 py-3"><Badge variant="outline">{m.movementType}</Badge></td>
                    <td className="px-4 py-3 font-medium">{m.item?.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{m.location?.name}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{Number(m.quantity)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{Number(m.balanceAfter)}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{m.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar pagination={ledPagination} onPageChange={setLedPage} pageSize={ledSize} onPageSizeChange={setLedSize} />
          </Card>
        </TabsContent>

        <TabsContent value="operations">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><ArrowDownToLine className="h-4 w-4 text-[#0C7C49]" />Add New Stock</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Add newly received items to store.</p>
              </div>
              <form onSubmit={handleStockIn} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div><Label>Item</Label><Select value={stockIn.itemId} onChange={(e) => setStockIn({ ...stockIn, itemId: e.target.value })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></div>
                  <div><Label>Store</Label><Select value={stockIn.locationId} onChange={(e) => setStockIn({ ...stockIn, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
                  <div><Label>Quantity</Label><Input type="number" min="1" value={stockIn.quantity} onChange={(e) => setStockIn({ ...stockIn, quantity: e.target.value })} /></div>
                  <div><Label>Bill / Ref No.</Label><Input value={stockIn.referenceNumber} onChange={(e) => setStockIn({ ...stockIn, referenceNumber: e.target.value })} placeholder="Optional" /></div>
                </div>
                <Input value={stockIn.remarks} onChange={(e) => setStockIn({ ...stockIn, remarks: e.target.value })} placeholder="Optional note" />
                <Button type="submit" size="sm">Add Stock</Button>
              </form>
            </Card>

            <Card className="p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[#0C7C49]" />Fix Stock Count</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Add, remove, or mark items as damaged or missing.</p>
              </div>
              <form onSubmit={handleAdjust} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div><Label>Item</Label><Select value={adj.itemId} onChange={(e) => setAdj({ ...adj, itemId: e.target.value })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></div>
                  <div><Label>Store</Label><Select value={adj.locationId} onChange={(e) => setAdj({ ...adj, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
                  <div><Label>Action</Label><Select value={adj.adjustmentType} onChange={(e) => setAdj({ ...adj, adjustmentType: e.target.value })}><option value="ADD">Add (+)</option><option value="SUBTRACT">Remove (-)</option><option value="DAMAGED">Mark Damaged</option><option value="MISSING">Mark Missing</option></Select></div>
                  <div><Label>Quantity</Label><Input type="number" min="1" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: e.target.value })} /></div>
                </div>
                <Input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="Why are you changing stock?" required />
                <Button type="submit" size="sm">Update Stock</Button>
              </form>
            </Card>

            <Card className="p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><ArrowLeftRight className="h-4 w-4 text-[#0C7C49]" />Move Between Stores</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Shift items from one store to another.</p>
              </div>
              <form onSubmit={handleTransfer} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div><Label>Item</Label><Select value={trf.itemId} onChange={(e) => setTrf({ ...trf, itemId: e.target.value })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></div>
                  <div><Label>Quantity</Label><Input type="number" min="1" value={trf.quantity} onChange={(e) => setTrf({ ...trf, quantity: e.target.value })} /></div>
                  <div><Label>From Store</Label><Select value={trf.fromLocationId} onChange={(e) => setTrf({ ...trf, fromLocationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
                  <div><Label>To Store</Label><Select value={trf.toLocationId} onChange={(e) => setTrf({ ...trf, toLocationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
                </div>
                <Button type="submit" size="sm">Move Stock</Button>
              </form>
            </Card>

            <Card className="p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-[#0C7C49]" />Count Actual Stock</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Enter the actual quantity physically present in store.</p>
              </div>
              <form onSubmit={handleCount} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div><Label>Item</Label><Select value={cnt.itemId} onChange={(e) => setCnt({ ...cnt, itemId: e.target.value })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></div>
                  <div><Label>Store</Label><Select value={cnt.locationId} onChange={(e) => setCnt({ ...cnt, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
                  <div><Label>Actual Qty</Label><Input type="number" min="0" value={cnt.countedQty} onChange={(e) => setCnt({ ...cnt, countedQty: e.target.value })} /></div>
                </div>
                <Button type="submit" size="sm">Save Count</Button>
              </form>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Stock</DialogTitle></DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await inventoryApi.stockIn({ ...stockIn, quantity: Number(stockIn.quantity) });
                toast({ title: 'Stock added', variant: 'success' });
                setAddOpen(false);
                load();
              } catch (err) {
                toast({ title: 'Failed', description: err.message, variant: 'error' });
              }
            }}
            className="space-y-3"
          >
            <div>
              <Label>Item *</Label>
              <Select value={stockIn.itemId} onChange={(e) => setStockIn({ ...stockIn, itemId: e.target.value })} required>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Quantity *</Label>
              <Input type="number" min="1" max="10000" value={stockIn.quantity} onChange={(e) => setStockIn({ ...stockIn, quantity: e.target.value })} required />
            </div>
            <div>
              <Label>Remarks</Label>
              <Input value={stockIn.remarks} onChange={(e) => setStockIn({ ...stockIn, remarks: e.target.value })} placeholder="Add stock notes (optional)" maxLength={200} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit">Add Stock</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editBal)} onOpenChange={(v) => !v && setEditBal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit Item &amp; Stock</DialogTitle></DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmedName = editName.trim();
              const nameChanged = trimmedName && trimmedName !== (editBal.item?.name || '');
              const officeChanged = editOfficeId && editOfficeId !== editBal.locationId;
              const diff = Number(editQty) - Number(editBal.availableQty);
              if (!nameChanged && !officeChanged && diff === 0) {
                setEditBal(null);
                return;
              }
              try {
                if (nameChanged) {
                  await inventoryApi.updateItem(editBal.itemId, { name: trimmedName });
                }
                if (diff !== 0) {
                  await inventoryApi.adjustStock({
                    itemId: editBal.itemId,
                    locationId: editBal.locationId,
                    adjustmentType: diff > 0 ? 'ADD' : 'SUBTRACT',
                    quantity: Math.abs(diff),
                    reason: editReason.trim() || 'Manual stock edit',
                  });
                }
                if (officeChanged) {
                  await inventoryApi.updateStockBalanceLocation(editBal.id, editOfficeId);
                }
                toast({ title: 'Updated successfully', variant: 'success' });
                setEditBal(null);
                load();
              } catch (err) {
                toast({ title: 'Update failed', description: err.message, variant: 'error' });
              }
            }}
            className="space-y-3"
          >
            <div>
              <Label>Item Name *</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div>
              <Label>Office *</Label>
              <Select value={editOfficeId} onChange={(e) => setEditOfficeId(e.target.value)} required>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Available Quantity *</Label>
              <Input type="number" min="0" max="100000" value={editQty} onChange={(e) => setEditQty(e.target.value)} required />
            </div>
            <div>
              <Label>Reason</Label>
              <Input value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Reason for stock update (optional)" maxLength={200} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditBal(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
