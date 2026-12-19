import React, { useEffect, useState } from 'react';
import { Download, Printer, Search, ArrowUpDown } from 'lucide-react';
import { inventoryApi, triggerBlobDownload } from '@/api/services';
import { useCompany } from '@/contexts/CompanyContext';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationBar, usePagination } from '@/components/shared/PaginationBar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatCurrency } from '@/utils/formatters';

const REPORT_TYPES = [
  { value: 'available_inventory', label: 'Available Stock' },
  { value: 'item_stock', label: 'Item Stock' },
  { value: 'stock_ledger', label: 'Stock History' },
  { value: 'employee_issued', label: 'Assigned to Staff' },
  { value: 'pending_returns', label: 'Pending Returns' },
  { value: 'return_history', label: 'Returned Items' },
  { value: 'project_consumption', label: 'Project Usage' },
  { value: 'purchase_register', label: 'All Purchases' },
  { value: 'monthly_expenditure', label: 'Monthly Spending' },
  { value: 'supplier_history', label: 'Supplier Purchases' },
  { value: 'goods_receipt', label: 'Goods Receipt Report' },
  { value: 'damaged_lost', label: 'Damaged & Lost Items' },
  { value: 'maintenance_report', label: 'Maintenance & Repair Report' },
  { value: 'lost_disposed', label: 'Lost & Disposed Assets' },
  { value: 'low_stock', label: 'Low Stock & Reorder' },
  { value: 'adjustments', label: 'Stock Adjustments' },
  { value: 'physical_variance', label: 'Physical Stock Variance' },
  { value: 'overdue_returns', label: 'Overdue Returns' },
];

export function InventoryReportsPage() {
  const { currency } = useCompany();
  const { toast } = useToast();
  const [type, setType] = useState('available_inventory');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const pageSize = 15;

  const load = async (reportType = type, from = dateFrom, to = dateTo) => {
    setLoading(true);
    try {
      const data = await inventoryApi.getReport({ type: reportType, dateFrom: from || undefined, dateTo: to || undefined });
      setRows(data || []);
    } catch (err) {
      toast({ title: 'Report failed', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCategoryFilter('');
    setTypeFilter('');
    setItemFilter('');
    setEmployeeFilter('');
    setSortCol('');
    setPage(1);
    load();
  }, [type, dateFrom, dateTo]);

  const handleExport = async () => {
    try {
      const blob = await inventoryApi.exportReportCsv({ type, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined });
      triggerBlobDownload(blob, `geoplanet-${type}-report.csv`);
      toast({ title: 'CSV exported', variant: 'success' });
    } catch (err) {
      toast({ title: 'Export failed', description: err.message, variant: 'error' });
    }
  };

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const hasCategory = headers.includes('Category');
  const hasType = headers.includes('Type');
  const categoryOptions = hasCategory ? Array.from(new Set(rows.map((r) => r.Category).filter(Boolean))).sort() : [];
  const typeOptions = hasType ? Array.from(new Set(rows.map((r) => r.Type).filter(Boolean))).sort() : [];
  const itemOptions = Array.from(new Set(rows.map((r) => r.Item).filter(Boolean))).sort();
  const employeeOptions = Array.from(new Set(rows.map((r) => r.Employee).filter(Boolean))).sort();

  const filteredRows = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    const okQ = !q || Object.values(r).some((val) => String(val ?? '').toLowerCase().includes(q));
    const okCat = !categoryFilter || r.Category === categoryFilter;
    const okType = !typeFilter || r.Type === typeFilter;
    const okItem = !itemFilter || r.Item === itemFilter;
    const okEmp = !employeeFilter || r.Employee === employeeFilter;
    return okQ && okCat && okType && okItem && okEmp;
  });

  const sortedRows = sortCol
    ? [...filteredRows].sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        const an = Number(av);
        const bn = Number(bv);
        const cmp = !Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== ''
          ? an - bn
          : String(av ?? '').localeCompare(String(bv ?? ''));
        return sortDir === 'asc' ? cmp : -cmp;
      })
    : filteredRows;

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const formatHeader = (h) => h.replace(/([a-z])([A-Z])/g, '$1 $2');
  const isCurrencyCol = (h) => /price|value|amount|cost|spent|spend/i.test(h);
  const isBadgeCol = (h) => /^(type|status|condition|alert|paymentstatus)$/i.test(h);

  const totalAvailable = headers.includes('Available') ? filteredRows.reduce((s, r) => s + Number(r.Available || 0), 0) : null;
  const totalIssued = headers.includes('Issued') ? filteredRows.reduce((s, r) => s + Number(r.Issued || 0), 0) : null;
  const moneyKey = ['StockValue', 'TotalAmount', 'Amount', 'TotalValue', 'Spent', 'Cost'].find((k) => headers.includes(k));
  const totalMoney = moneyKey ? filteredRows.reduce((s, r) => s + Number(r[moneyKey] || 0), 0) : null;
  const pagination = { page, totalPages: Math.max(1, Math.ceil(filteredRows.length / pageSize)), total: filteredRows.length, limit: pageSize };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reports"
        title="Reports & Analytics"
        description="View and export stock, purchase, allocation, and expense reports."
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={type} onChange={(e) => setType(e.target.value)} className="w-64">
              {REPORT_TYPES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </Select>
            <Button size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search reports..." className="pl-10" />
        </div>
        {categoryOptions.length > 0 && (
          <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="w-full sm:w-40">
            <option value="">All Categories</option>
            {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        )}
        {itemOptions.length > 0 && (
          <Select value={itemFilter} onChange={(e) => { setItemFilter(e.target.value); setPage(1); }} className="w-full sm:w-44">
            <option value="">All Items</option>
            {itemOptions.map((i) => <option key={i} value={i}>{i}</option>)}
          </Select>
        )}
        {employeeOptions.length > 0 && (
          <Select value={employeeFilter} onChange={(e) => { setEmployeeFilter(e.target.value); setPage(1); }} className="w-full sm:w-44">
            <option value="">All Employees</option>
            {employeeOptions.map((emp) => <option key={emp} value={emp}>{emp}</option>)}
          </Select>
        )}
        {hasType && (
          <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="w-full sm:w-40">
            <option value="">All Types</option>
            {typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        )}
        <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setDateTo(''); setPage(1); }} className="w-full sm:w-40" title="Date" />
        {(search || categoryFilter || itemFilter || employeeFilter || typeFilter || dateFrom || dateTo) && (
          <Button size="sm" variant="outline" onClick={() => { setSearch(''); setCategoryFilter(''); setItemFilter(''); setEmployeeFilter(''); setTypeFilter(''); setDateFrom(''); setDateTo(''); setPage(1); }}>Reset</Button>
        )}
      </div>

      {!loading && rows.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-4"><p className="text-xs text-muted-foreground">Matching Records</p><p className="mt-1 text-xl font-bold tabular-nums">{filteredRows.length}</p></Card>
          {totalAvailable !== null && <Card className="p-4"><p className="text-xs text-muted-foreground">Total Available Units</p><p className="mt-1 text-xl font-bold text-[#0C7C49] tabular-nums">{totalAvailable}</p></Card>}
          {totalIssued !== null && <Card className="p-4"><p className="text-xs text-muted-foreground">Total Issued Units</p><p className="mt-1 text-xl font-bold tabular-nums">{totalIssued}</p></Card>}
          {totalMoney !== null && <Card className="p-4"><p className="text-xs text-muted-foreground">Total Value ({formatHeader(moneyKey)})</p><p className="mt-1 text-xl font-bold text-[#0C7C49] tabular-nums">{formatCurrency(totalMoney, currency)}</p></Card>}
        </div>
      )}

      <Card className="overflow-x-auto">
        {loading ? (
          <p className="p-8 text-center text-xs text-muted-foreground">Generating report...</p>
        ) : filteredRows.length === 0 ? (
          <p className="p-8 text-center text-xs text-muted-foreground">No records found for this report.</p>
        ) : (
          <>
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  {headers.map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (sortCol === h) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                          else { setSortCol(h); setSortDir('asc'); }
                        }}
                        className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                      >
                        {formatHeader(h)}
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {pagedRows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-muted/20">
                    {headers.map((h) => {
                      const val = r[h];
                      if (isCurrencyCol(h) && val !== null && val !== undefined && !Number.isNaN(Number(val))) {
                        return <td key={h} className="px-4 py-2.5 tabular-nums font-medium">{formatCurrency(val, currency)}</td>;
                      }
                      if (isBadgeCol(h) && val) {
                        return (
                          <td key={h} className="px-4 py-2.5">
                            <Badge variant="outline" className={val === 'RETURNABLE' || val === 'PAID' || val === 'GOOD' ? 'bg-[#EBF5F0] text-[#0C7C49]' : ''}>{String(val)}</Badge>
                          </td>
                        );
                      }
                      return <td key={h} className={`px-4 py-2.5 tabular-nums ${/sku|code|no|date/i.test(h) ? 'whitespace-nowrap' : ''}`}>{String(val ?? '—')}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          <PaginationBar pagination={pagination} onPageChange={setPage} />
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border/50 px-4 py-3 text-xs text-muted-foreground">
                <span>Page {safePage} of {totalPages} ({sortedRows.length} rows)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                  <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
