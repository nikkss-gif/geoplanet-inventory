import React, { useEffect, useState } from 'react';
import { IndianRupee, Search, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { inventoryApi } from '@/api/services';
import { useCompany } from '@/contexts/CompanyContext';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';
import { InvoiceBadge } from '@/components/shared/InvoiceField';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function ExpenditurePage() {
  const { currency } = useCompany();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [invoiceMap, setInvoiceMap] = useState({});

  const load = () => {
    Promise.all([
      inventoryApi.getExpenditure(),
      inventoryApi.listInvoices({ entityType: 'GOODS_RECEIPT' }).catch(() => []),
    ])
      .then(([exp, invs]) => {
        setData(exp);
        const map = {};
        (invs || []).forEach((inv) => { map[inv.entityId] = inv; });
        setInvoiceMap(map);
      })
      .catch((err) => toast({ title: 'Error', description: err.message, variant: 'error' }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await inventoryApi.deleteGoodsReceipt(deleteTarget.id);
      toast({ title: 'Purchase record deleted', description: `${deleteTarget.grnNo} removed.`, variant: 'success' });
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast({ title: 'Delete failed', description: err.message, variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const supplierOptions = Array.from(new Set((data?.recentReceipts || []).map((g) => g.supplier?.name).filter(Boolean)));
  const filteredReceipts = (data?.recentReceipts || []).filter((g) => {
    const q = search.trim().toLowerCase();
    const matchesQ = !q ||
      (g.grnNo || '').toLowerCase().includes(q) ||
      (g.invoiceNumber || '').toLowerCase().includes(q) ||
      (g.supplier?.name || '').toLowerCase().includes(q);
    const matchesSup = !supplierFilter || g.supplier?.name === supplierFilter;
    const d = g.receiptDate ? new Date(g.receiptDate) : null;
    const matchesFrom = !dateFrom || (d && d >= new Date(`${dateFrom}T00:00:00`));
    const matchesTo = !dateTo || (d && d <= new Date(`${dateTo}T23:59:59`));
    return matchesQ && matchesSup && matchesFrom && matchesTo;
  });

  const { page, setPage, pageSize, setPageSize, paginatedItems: pagedReceipts, pagination } = usePagination(filteredReceipts, 10);

  useEffect(() => {
    setPage(1);
  }, [search, supplierFilter, dateFrom, dateTo]);

  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Expenses"
        title="Purchase Expenses"
        description="Track purchase spending in INR by supplier and category."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5"><p className="text-xs text-muted-foreground">Today&apos;s Purchase</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(data.summary.todaySpend, currency)}</p></Card>
        <Card className="p-5"><p className="text-xs text-muted-foreground">Monthly Expenditure</p><p className="mt-1 text-2xl font-bold tabular-nums text-[#0C7C49]">{formatCurrency(data.summary.monthSpend, currency)}</p></Card>
        <Card className="p-5"><p className="text-xs text-muted-foreground">Yearly Expenditure</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(data.summary.yearSpend, currency)}</p></Card>
        <Card className="p-5"><p className="text-xs text-muted-foreground">Total Accepted Value</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(data.summary.totalSpend, currency)}</p></Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5 min-w-0 overflow-hidden">
          <h3 className="text-sm font-semibold mb-3">Supplier-wise Spending</h3>
          <div className="h-[240px]">
            {(data.bySupplier || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No supplier spending recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.bySupplier}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => [formatCurrency(v, currency), 'Total Spent']} cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }} />
                  <Bar dataKey="amount" fill="#0C7C49" radius={[12, 12, 12, 12]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-5 min-w-0 overflow-hidden">
          <h3 className="text-sm font-semibold mb-3">Category-wise Spending</h3>
          <div className="h-[240px]">
            {(data.byCategory || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No category spending recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...(data.byCategory || [])].sort((a, b) => b.amount - a.amount).slice(0, 6)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => [formatCurrency(v, currency), 'Total Spent']} cursor={{ fill: 'rgba(12, 124, 73, 0.08)' }} />
                  <Bar dataKey="amount" fill="#0C7C49" radius={[12, 12, 12, 12]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Recent Accepted Purchase Register</h3>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {filteredReceipts.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search expenses..." className="pl-9" />
            </div>
            <Select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} className="w-full sm:w-44">
              <option value="">All Suppliers</option>
              {supplierOptions.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="Select date" className="w-full sm:w-40" title="Date" />
            {(search || supplierFilter || dateFrom || dateTo) && (
              <Button size="sm" variant="outline" onClick={() => { setSearch(''); setSupplierFilter(''); setDateFrom(''); setDateTo(''); }}>Reset</Button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="px-3 py-2">GRN #</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Supplier</th>
              <th className="px-3 py-2">Invoice</th>
              <th className="px-3 py-2 text-right">Accepted Total</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {pagedReceipts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  No accepted purchase receipts found.
                </td>
              </tr>
            ) : pagedReceipts.map((g) => (
              <tr key={g.id}>
                <td className="px-3 py-2 font-mono font-semibold text-[#0C7C49]">{g.grnNo}</td>
                <td className="px-3 py-2">{formatDate(g.receiptDate)}</td>
                <td className="px-3 py-2">{g.supplier?.name}</td>
                <td className="px-3 py-2"><InvoiceBadge invoice={invoiceMap[g.id]} /></td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatCurrency(g.totalAcceptedAmount, currency)}</td>
                <td className="px-3 py-2 text-right">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => setDeleteTarget(g)}
                    aria-label={`Delete ${g.grnNo}`}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Purchase Record"
        description={`Are you sure you want to delete ${deleteTarget?.grnNo || 'this record'}? This will remove the purchase receipt from expenditure tracking.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
