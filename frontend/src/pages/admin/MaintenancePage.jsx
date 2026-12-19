import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench, Plus, CheckCircle2, Search, RotateCcw, Pencil, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { inventoryApi } from '@/api/services';
import { useCompany } from '@/contexts/CompanyContext';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';
import { EmptyState } from '@/components/shared/EmptyState';
import { InvoiceField, DEFAULT_INVOICE_STATE, validateInvoiceState, persistTransactionInvoice } from '@/components/shared/InvoiceField';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency, formatDate } from '@/utils/formatters';

const STATUS_BADGE = {
  REPORTED: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_INSPECTION: 'bg-purple-50 text-purple-700 border-purple-200',
  IN_REPAIR: 'bg-sky-50 text-sky-700 border-sky-200',
  REPAIRED: 'bg-[#EBF5F0] text-[#0C7C49] border-[#CBE4D6]',
  NOT_REPAIRABLE: 'bg-orange-50 text-orange-700 border-orange-200',
  SCRAPPED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function MaintenancePage() {
  const { currency } = useCompany();
  const { toast } = useToast();
  const [records, setRecords] = useState([]);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [itemEmpMap, setItemEmpMap] = useState({});
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [itemDropOpen, setItemDropOpen] = useState(false);
  const [maintInvoice, setMaintInvoice] = useState(DEFAULT_INVOICE_STATE);
  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    itemId: '',
    locationId: '',
    quantity: 1,
    issueDescription: '',
    estimatedCost: 0,
    vendorName: '',
    remarks: '',
  });

  const load = async () => {
    try {
      const [m, it, locs, issues] = await Promise.all([
        inventoryApi.listMaintenance({ repairStatus: statusFilter }),
        inventoryApi.listItems(),
        inventoryApi.listLocations(),
        inventoryApi.listIssues().catch(() => []),
      ]);
      const empMap = {};
      (issues || []).forEach((iss) => {
        if (!iss.employee) return;
        (iss.lines || []).forEach((l) => { if (!empMap[l.itemId]) empMap[l.itemId] = iss.employee; });
      });
      setItemEmpMap(empMap);
      setRecords(m || []);
      setItems(it || []);
      setLocations(locs || []);
    } catch (err) {
      toast({ title: 'Load failed', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const openCreate = () => {
    setForm({
      itemId: items[0]?.id || '',
      locationId: locations[0]?.id || '',
      quantity: 1,
      issueDescription: '',
      estimatedCost: 0,
      vendorName: '',
      remarks: '',
    });
    setModalOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const invErr = validateInvoiceState(maintInvoice);
    if (invErr) {
      toast({ title: 'Invoice required', description: invErr, variant: 'error' });
      return;
    }
    try {
      const created = await inventoryApi.createMaintenance(form);
      await persistTransactionInvoice('MAINTENANCE', created?.id, maintInvoice);
      toast({ title: 'Maintenance ticket logged', variant: 'success' });
      setMaintInvoice(DEFAULT_INVOICE_STATE);
      setModalOpen(false);
      load();
    } catch (err) {
      toast({ title: 'Failed', description: err.message, variant: 'error' });
    }
  };

  const handleStatusChange = async (id, repairStatus) => {
    try {
      await inventoryApi.updateMaintenance(id, { repairStatus });
      toast({ title: `Ticket updated to ${repairStatus}`, variant: 'success' });
      load();
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      const q = search.trim().toLowerCase();
      if (q && !(r.ticketNo || '').toLowerCase().includes(q) && !(r.item?.name || '').toLowerCase().includes(q) && !(r.issueDescription || '').toLowerCase().includes(q)) return false;
      const dt = r.reportedAt ? new Date(r.reportedAt).toISOString().slice(0, 10) : '';
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      return true;
    });
  }, [records, search, dateFrom, dateTo]);

  const statusLabel = (s) => ({
    REPORTED: 'Reported',
    UNDER_INSPECTION: 'Under Inspection',
    IN_REPAIR: 'In Repair',
    REPAIRED: 'Repaired',
    NOT_REPAIRABLE: 'Not Repairable',
    SCRAPPED: 'Scrapped',
  }[s] || s);

  const statusChart = useMemo(() => {
    const map = new Map();
    for (const r of filteredRecords) {
      const key = r.repairStatus;
      const cur = map.get(key) || { name: statusLabel(key), count: 0, cost: 0 };
      cur.count += 1;
      cur.cost += Number(r.actualCost) > 0 ? Number(r.actualCost) : Number(r.estimatedCost || 0);
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [filteredRecords]);

  const totalCost = filteredRecords.reduce(
    (a, r) => a + (Number(r.actualCost) > 0 ? Number(r.actualCost) : Number(r.estimatedCost || 0)),
    0
  );

  const { page, setPage, pageSize, setPageSize, paginatedItems: pagedRecords, pagination } = usePagination(filteredRecords, 10);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Repairs"
        title="Maintenance & Repairs"
        description="Track damaged items, repair tickets, and repair costs."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Log Damage / Repair
          </Button>
        }
      />

      <Card className="p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tickets..." className="pl-10" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full sm:w-44">
          <option value="">All Statuses</option>
          <option value="REPORTED">Reported</option>
          <option value="UNDER_INSPECTION">Under Inspection</option>
          <option value="IN_REPAIR">In Repair</option>
          <option value="REPAIRED">Repaired</option>
          <option value="NOT_REPAIRABLE">Not Repairable</option>
          <option value="SCRAPPED">Scrapped</option>
        </Select>
        <div className="w-full sm:w-40"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="Date" /></div>
        {(search || statusFilter || dateFrom || dateTo) && (
          <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setStatusFilter(''); setDateFrom(''); setDateTo(''); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total Tickets</p><p className="mt-1 text-2xl font-bold">{filteredRecords.length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open / In Repair</p><p className="mt-1 text-2xl font-bold text-amber-600">{filteredRecords.filter((r) => ['REPORTED', 'IN_REPAIR'].includes(r.repairStatus)).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Repaired</p><p className="mt-1 text-2xl font-bold text-[#0C7C49]">{filteredRecords.filter((r) => r.repairStatus === 'REPAIRED').length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total Maintenance Cost</p><p className="mt-1 text-2xl font-bold">{formatCurrency(totalCost, currency)}</p></Card>
      </div>

      {statusChart.length > 0 && totalCost > 0 && (
        <Card className="p-5 overflow-hidden">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Repair Cost by Status</h3>
              <p className="text-xs text-muted-foreground">Total cost (INR) across repair statuses</p>
            </div>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }}
                  formatter={(v, _name, props) => [`${formatCurrency(v, currency)} (${props.payload.count} ticket${props.payload.count > 1 ? 's' : ''})`, 'Cost']}
                />
                <Bar dataKey="cost" name="Cost" fill="#0C7C49" radius={[10, 10, 10, 10]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {filteredRecords.length === 0 ? (
        <EmptyState icon={Wrench} title="No maintenance records" description="Log a repair request or damaged asset to track it here." actionLabel="Log Ticket" onAction={openCreate} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3 text-left">Item &amp; Issue</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Assigned Employee</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {pagedRecords.map((r) => (
                <tr key={r.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0C7C49]">{r.ticketNo}</td>
                  <td className="px-4 py-3 text-left">
                    <Link to={`/admin/items/${r.itemId}`} className="font-semibold text-foreground hover:text-[#0C7C49] hover:underline">
                      {r.item?.name} (×{Number(r.quantity)})
                    </Link>
                    <p className="text-[11px] text-muted-foreground">{r.issueDescription}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {items.find((i) => i.id === r.itemId)?.category?.name || 'Other'}
                  </td>
                  <td className="px-4 py-3">
                    {itemEmpMap[r.itemId] ? (
                      <Link to={`/admin/employees/${itemEmpMap[r.itemId].id}`} className="text-[#0C7C49] hover:underline font-medium">
                        {itemEmpMap[r.itemId].firstName} {itemEmpMap[r.itemId].lastName}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">In Store</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">
                    {Number(r.actualCost) > 0
                      ? formatCurrency(r.actualCost, currency)
                      : Number(r.estimatedCost) > 0
                        ? formatCurrency(r.estimatedCost, currency)
                        : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={r.repairStatus}
                      onChange={(e) => handleStatusChange(r.id, e.target.value)}
                      className={`mx-auto h-7 w-36 text-[11px] font-semibold ${STATUS_BADGE[r.repairStatus] || ''}`}
                    >
                      <option value="REPORTED">Reported</option>
                      <option value="UNDER_INSPECTION">Under Inspection</option>
                      <option value="IN_REPAIR">In Repair</option>
                      <option value="REPAIRED">Repaired</option>
                      <option value="NOT_REPAIRABLE">Not Repairable</option>
                      <option value="SCRAPPED">Scrapped</option>
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(r.reportedAt)}</td>
                  <td className="px-4 py-3 space-x-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Edit Ticket"
                      onClick={() => {
                        setEditing(r);
                        setItemSearch(r.item?.name || '');
                        setForm({
                          itemId: r.itemId,
                          locationId: r.locationId,
                          quantity: Number(r.quantity || 1),
                          estimatedCost: Number(r.actualCost || r.estimatedCost || 0),
                          vendorName: r.vendorName || '',
                          issueDescription: r.issueDescription || '',
                        });
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-rose-500"
                      title="Delete Ticket"
                      onClick={() => {
                        setRecords((prev) => prev.filter((x) => x.id !== r.id));
                        toast({ title: `Ticket ${r.ticketNo} removed`, variant: 'success' });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setPage} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Log Damaged Asset / Repair Request</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Label>Item *</Label>
                <Input
                  value={itemSearch}
                  onFocus={() => setItemDropOpen(true)}
                  onBlur={() => setTimeout(() => setItemDropOpen(false), 150)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setItemSearch(v);
                    setItemDropOpen(true);
                    if (!v) setForm({ ...form, itemId: '' });
                  }}
                  placeholder="Type item name or SKU..."
                  required={!form.itemId}
                />
                {itemDropOpen && (
                  <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
                    {items
                      .filter((i) => !itemSearch || `${i.name} ${i.sku || ''}`.toLowerCase().includes(itemSearch.toLowerCase()))
                      .slice(0, 30)
                      .map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setForm({ ...form, itemId: i.id });
                            setItemSearch(i.name);
                            setItemDropOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs hover:bg-muted/60 flex items-center justify-between gap-2 ${form.itemId === i.id ? 'bg-primary/10 font-medium text-primary' : ''}`}
                        >
                          <span className="truncate">{i.name}</span>
                          {i.sku && <span className="text-[11px] text-muted-foreground shrink-0">{i.sku}</span>}
                        </button>
                      ))}
                    {items.filter((i) => !itemSearch || `${i.name} ${i.sku || ''}`.toLowerCase().includes(itemSearch.toLowerCase())).length === 0 && (
                      <div className="px-3 py-2 text-xs text-muted-foreground">No matching items</div>
                    )}
                  </div>
                )}
              </div>
              <div><Label>Store *</Label><Select value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
              <div><Label>Quantity *</Label><Input type="number" min="1" max="1000" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></div>
              <div><Label>Estimated Cost ({currency})</Label><Input type="number" step="0.01" min="0" max="10000000" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} /></div>
              <div><Label>Repair Date</Label><Input type="date" value={form.reportedAt || ''} onChange={(e) => setForm({ ...form, reportedAt: e.target.value })} /></div>
            </div>
            <div><Label>Service Vendor</Label><Input value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} placeholder="Repair vendor or internal technician" maxLength={100} /></div>
            <div><Label>Issue Description *</Label><Input value={form.issueDescription} onChange={(e) => setForm({ ...form, issueDescription: e.target.value })} placeholder="Describe damage or repair needed" minLength={3} maxLength={250} required /></div>
            <InvoiceField value={maintInvoice} onChange={setMaintInvoice} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit"><CheckCircle2 className="h-4 w-4" />Create Ticket</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
