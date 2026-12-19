import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, RotateCcw, Pencil, Upload } from 'lucide-react';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { InvoiceField, InvoiceBadge, DEFAULT_INVOICE_STATE, validateInvoiceState, persistTransactionInvoice } from '@/components/shared/InvoiceField';

export function ProcurementPage() {
  const { currency } = useCompany();
  const { toast } = useToast();

  const [receipts, setReceipts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [items, setItems] = useState([]);

  const [addOpen, setAddOpen] = useState(false);
  const [grnInvoice, setGrnInvoice] = useState(DEFAULT_INVOICE_STATE);
  const [invoiceMap, setInvoiceMap] = useState({});
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [form, setForm] = useState({
    itemId: '',
    locationId: '',
    quantity: 1,
    unitPrice: 0,
    receiptDate: new Date().toISOString().split('T')[0],
    invoiceNumber: '',
    invoiceFileName: '',
    remarks: '',
  });

  const loadAll = async () => {
    try {
      const [grnRes, supRes, locRes, itRes, invs] = await Promise.all([
        inventoryApi.listGoodsReceipts(),
        inventoryApi.listSuppliers(),
        inventoryApi.listLocations(),
        inventoryApi.listItems(),
        inventoryApi.listInvoices({ entityType: 'GOODS_RECEIPT' }).catch(() => []),
      ]);
      const map = {};
      (invs || []).forEach((inv) => { map[inv.entityId] = inv; });
      setInvoiceMap(map);
      setReceipts(grnRes || []);
      setSuppliers(supRes || []);
      setLocations(locRes || []);
      setItems(itRes || []);
    } catch (err) {
      toast({ title: 'Failed to load purchases', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openAddModal = () => {
    setEditing(null);
    setForm({
      itemId: '',
      locationId: locations[0]?.id || '',
      quantity: 1,
      unitPrice: '',
      receiptDate: new Date().toISOString().split('T')[0],
      invoiceNumber: '',
      invoiceFileName: '',
      remarks: '',
    });
    setAddOpen(true);
  };

  const openEditModal = (g) => {
    const firstLine = g.lines?.[0];
    setEditing(g);
    setForm({
      itemId: firstLine?.itemId || items[0]?.id || '',
      locationId: g.locationId || locations[0]?.id || '',
      quantity: Number(firstLine?.acceptedQty || firstLine?.receivedQty || 1),
      unitPrice: Number(firstLine?.unitPrice || g.totalAcceptedAmount || 0),
      receiptDate: g.receiptDate ? new Date(g.receiptDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      invoiceNumber: g.invoiceNumber || '',
      invoiceFileName: g.invoiceFileName || '',
      remarks: g.remarks || '',
    });
    setAddOpen(true);
  };

  const handleAddPurchase = async (e) => {
    e.preventDefault();
    const qty = Number(form.quantity);
    const price = Number(form.unitPrice);
    if (!form.itemId || !form.locationId || qty <= 0) {
      toast({ title: 'Please select item, store, and valid quantity', variant: 'error' });
      return;
    }
    const invErr = validateInvoiceState(grnInvoice);
    if (invErr) {
      toast({ title: 'Invoice required', description: invErr, variant: 'error' });
      return;
    }
    try {
      const created = await inventoryApi.createGoodsReceipt({
        supplierId: suppliers[0]?.id || '',
        locationId: form.locationId,
        receiptDate: form.receiptDate || undefined,
        invoiceNumber: form.invoiceNumber.trim() || undefined,
        deliveredBy: 'Office Purchase',
        remarks: form.remarks.trim() || 'Direct office purchase',
        lines: [
          {
            itemId: form.itemId,
            orderedQty: qty,
            receivedQty: qty,
            acceptedQty: qty,
            rejectedQty: 0,
            unitPrice: price,
            gstRate: 0,
          },
        ],
      });
      if (created?.id) {
        await persistTransactionInvoice('GOODS_RECEIPT', created.id, grnInvoice);
      }
      setGrnInvoice(DEFAULT_INVOICE_STATE);
      toast({ title: 'Purchase added & stock updated', variant: 'success' });
      setAddOpen(false);
      loadAll();
    } catch (err) {
      toast({ title: 'Failed to add purchase', description: err.message, variant: 'error' });
    }
  };

  const filtered = useMemo(() => {
    return receipts.filter((g) => {
      const q = search.trim().toLowerCase();
      const itemMatch = (g.lines || []).some((l) => (l.item?.name || '').toLowerCase().includes(q));
      if (q && !(g.grnNo || '').toLowerCase().includes(q) && !(g.invoiceNumber || '').toLowerCase().includes(q) && !itemMatch) {
        return false;
      }
      const dt = g.receiptDate ? new Date(g.receiptDate).toISOString().slice(0, 10) : '';
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      return true;
    });
  }, [receipts, search, dateFrom, dateTo]);

  const { page, setPage, pageSize, setPageSize, paginatedItems: pagedReceipts, pagination } = usePagination(filtered, 10);

  useEffect(() => {
    setPage(1);
  }, [search, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Purchases"
        title="Purchases"
        description="Record office purchases and track stock additions."
        actions={
          <Button size="sm" onClick={openAddModal}>
            <Plus className="h-3.5 w-3.5" />
            Add Purchase
          </Button>
        }
      />

      <Card className="p-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search purchases..." className="pl-10" />
        </div>
        <div className="w-full sm:w-40"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="Date" /></div>
        {(search || dateFrom || dateTo) && (
          <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setDateFrom(''); setDateTo(''); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="No purchases found"
          description="Add your first office purchase to update stock."
          actionLabel="Add Purchase"
          onAction={openAddModal}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Purchase #</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Total Price</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {pagedReceipts.map((g) => {
                const totalQty = (g.lines || []).reduce((s, l) => s + Number(l.acceptedQty || l.receivedQty || 0), 0);
return (
                  <tr key={g.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0C7C49] whitespace-nowrap">{g.grnNo}</td>
                    <td className="px-4 py-3 font-medium">
                      {(g.lines || []).map((l) => l.item?.name || 'Item').join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{totalQty || '—'}</td>
                    <td className="px-4 py-3">
                      <InvoiceBadge invoice={invoiceMap[g.id]} />
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatCurrency(g.totalAcceptedAmount, currency)}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(g.receiptDate)}</td>
                    <td className="px-4 py-3">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditModal(g)} title="Edit Purchase">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar pagination={pagination} onPageChange={setPage} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </Card>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? `Edit Purchase (${editing.grnNo})` : 'Add Purchase'}</DialogTitle></DialogHeader>
          <form onSubmit={handleAddPurchase} className="space-y-3">
            <div>
              <Label>Item *</Label>
              <Select
                value={form.itemId}
                onChange={(e) => {
                  const it = items.find((i) => i.id === e.target.value);
                  setForm({ ...form, itemId: e.target.value, unitPrice: Number(it?.purchasePrice || 0) });
                }}
                required
              >
                {items.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Quantity *</Label>
                <Input type="number" min="1" max="10000" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
              </div>
              <div>
                <Label>Price ({currency}) *</Label>
                <Input type="number" step="0.01" min="0" max="10000000" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} required />
              </div>
            </div>
            <div>
              <Label>Purchase Date *</Label>
              <Input type="date" value={form.receiptDate} onChange={(e) => setForm({ ...form, receiptDate: e.target.value })} required />
            </div>
            <div>
              <Label>Upload Invoice (PDF / Image)</Label>
              <label className="mt-1 flex cursor-pointer items-center justify-between rounded-full border border-dashed border-border bg-muted/30 px-4 py-2 text-xs transition-colors hover:border-[#0C7C49]/50 hover:bg-[#EBF5F0]/40">
                <span className="flex items-center gap-2 truncate text-muted-foreground">
                  <Upload className="h-3.5 w-3.5 shrink-0 text-[#0C7C49]" />
                  {form.invoiceFileName || 'Choose invoice file...'}
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setForm({ ...form, invoiceFileName: file.name });
                    }
                  }}
                />
              </label>
            </div>
            <div>
              <Label>Remarks</Label>
              <Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Add purchase notes (optional)" maxLength={200} />
            </div>
            <InvoiceField value={grnInvoice} onChange={setGrnInvoice} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit">{editing ? 'Save Changes' : 'Add Purchase'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
