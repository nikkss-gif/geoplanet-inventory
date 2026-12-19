import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Search, Printer, RotateCcw, Pencil } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { departmentApi, employeeApi, inventoryApi, orgApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatDate } from '@/utils/formatters';

export function AssetAllocationsPage() {
  const { toast } = useToast();
  const [allocations, setAllocations] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editAlloc, setEditAlloc] = useState(null);
  const [editForm, setEditForm] = useState({ purpose: 'Office Work', expectedReturnDate: '', remarks: '' });

  const [form, setForm] = useState({
    employeeId: '',
    departmentId: '',
    projectId: '',
    locationId: '',
    expectedReturnDate: '',
    purpose: 'Office Work',
    customPurpose: '',
    remarks: '',
    lines: [{ itemId: '', issuedQty: 1, serialNumber: '', conditionAtIssue: 'GOOD' }],
  });

  const load = async () => {
    try {
      const [iss, emp, depts, projs, it, locs] = await Promise.all([
        inventoryApi.listIssues(),
        employeeApi.list({ limit: 100 }),
        departmentApi.list(),
        orgApi.listProjects(),
        inventoryApi.listItems(),
        inventoryApi.listLocations(),
      ]);
      setAllocations(iss || []);
      setEmployees(Array.isArray(emp) ? emp : (emp?.items || emp?.data || []));
      setDepartments(depts || []);
      setProjects(projs || []);
      setItems(it || []);
      setLocations(locs || []);
    } catch (err) {
      toast({ title: 'Failed to load allocations', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openAllocate = () => {
    setForm({
      employeeId: employees[0]?.id || '',
      departmentId: departments[0]?.id || '',
      projectId: '',
      locationId: locations[0]?.id || '',
      expectedReturnDate: '',
      purpose: 'Office Work',
      customPurpose: '',
      remarks: '',
      lines: [{ itemId: items[0]?.id || '', issuedQty: 1, serialNumber: '', conditionAtIssue: 'GOOD' }],
    });
    setModalOpen(true);
  };

  const handleAllocate = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.issueMaterial({
        ...form,
        purpose: form.purpose === 'Other' ? form.customPurpose : form.purpose,
        departmentId: form.departmentId || null,
        projectId: form.projectId || null,
      });
      toast({ title: 'Asset allocated & stock updated', variant: 'success' });
      setModalOpen(false);
      load();
    } catch (err) {
      toast({ title: 'Allocation failed', description: err.message, variant: 'error' });
    }
  };

  const now = new Date();
  const filtered = useMemo(() => {
    return allocations.filter((a) => {
      if (deptFilter && a.departmentId !== deptFilter) return false;
      const dt = a.issueDate ? new Date(a.issueDate).toISOString().slice(0, 10) : '';
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      const recipient = `${a.employee?.firstName || ''} ${a.employee?.lastName || ''} ${a.department?.name || ''} ${a.issueNo}`.toLowerCase();
      if (search.trim() && !recipient.includes(search.toLowerCase())) return false;
      if (statusFilter === 'OVERDUE') {
        const hasOverdue = (a.lines || []).some((l) => l.itemType === 'RETURNABLE' && l.expectedReturnDate && new Date(l.expectedReturnDate) < now && (Number(l.issuedQty) - Number(l.returnedQty) - Number(l.damagedQty) - Number(l.lostQty)) > 0);
        if (!hasOverdue) return false;
      } else if (statusFilter && !(a.lines || []).some((l) => l.status === statusFilter)) {
        return false;
      }
      return true;
    });
  }, [allocations, deptFilter, dateFrom, dateTo, search, statusFilter]);

  const deptChart = useMemo(() => {
    const map = new Map();
    for (const a of filtered) {
      const name = a.department?.name || 'General Office';
      const qty = (a.lines || []).reduce((acc, l) => acc + Number(l.issuedQty || 0), 0);
      const cur = map.get(name) || { name, quantity: 0, slips: 0 };
      cur.quantity += qty;
      cur.slips += 1;
      map.set(name, cur);
    }
    return Array.from(map.values());
  }, [filtered]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Allocations"
        title="Asset Allocation"
        description="Assign office items to employees."
        actions={
          <Button size="sm" onClick={openAllocate}>
            <Plus className="h-4 w-4" />
            Allocate Asset
          </Button>
        }
      />

      <Card className="p-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search allocations..." className="pl-10" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="">All Statuses</option>
          <option value="ISSUED">Issued</option>
          <option value="OVERDUE">Overdue</option>
          <option value="PARTIALLY_RETURNED">Partially Returned</option>
          <option value="RETURNED">Returned</option>
        </Select>
        <div className="w-full sm:w-40"><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="Date" /></div>
        {(search || deptFilter || statusFilter || dateFrom || dateTo) && (
          <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setDeptFilter(''); setStatusFilter(''); setDateFrom(''); setDateTo(''); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title="No allocations found" description="Allocate office equipment or consumables to a department or recipient." actionLabel="Allocate Asset" onAction={openAllocate} />
      ) : (
        <div className="space-y-4">
          {filtered.filter((alloc) => (alloc.lines || []).length > 0).map((alloc) => (
            <Card key={alloc.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#0C7C49]">Slip: {alloc.issueNo}</span>
                    <Badge variant="outline">{formatDate(alloc.issueDate)}</Badge>
                    {alloc.purpose && <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">{alloc.purpose}</Badge>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {alloc.employee?.firstName} {alloc.employee?.lastName}
                  </p>
                  {alloc.remarks && (
                    <p className="text-xs text-muted-foreground">{alloc.remarks}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditAlloc(alloc);
                      setEditForm({
                        purpose: alloc.purpose || 'Office Work',
                        expectedReturnDate: alloc.expectedReturnDate ? new Date(alloc.expectedReturnDate).toISOString().split('T')[0] : '',
                        remarks: alloc.remarks || '',
                      });
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full min-w-[680px] table-fixed text-xs">
                  <colgroup>
                    <col className="w-[36%]" />
                    <col className="w-[13%]" />
                    <col className="w-[9%]" />
                    <col className="w-[10%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                  </colgroup>
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Qty</th>
                      <th className="px-3 py-2">Returned</th>
                      <th className="px-3 py-2">Due Date</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(alloc.lines || []).map((line) => {
                      const rem = Number(line.issuedQty) - Number(line.returnedQty) - Number(line.damagedQty) - Number(line.lostQty);
                      const isOverdue = line.itemType === 'RETURNABLE' && rem > 0 && line.expectedReturnDate && new Date(line.expectedReturnDate) < now;
                      const effectiveStatus = isOverdue ? 'OVERDUE' : line.status;
                      const statusLabel = {
                        ISSUED: 'Issued',
                        RETURN_DUE_SOON: 'Return Due Soon',
                        OVERDUE: 'Overdue',
                        PARTIALLY_RETURNED: 'Partially Returned',
                        RETURNED: 'Returned',
                        DAMAGED: 'Damaged',
                        LOST: 'Lost',
                      }[effectiveStatus] || effectiveStatus.replace(/_/g, ' ');
                      const statusTone =
                        effectiveStatus === 'OVERDUE' || effectiveStatus === 'LOST' || effectiveStatus === 'DAMAGED'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : effectiveStatus === 'RETURN_DUE_SOON' || effectiveStatus === 'PARTIALLY_RETURNED'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-[#EBF5F0] text-[#0C7C49] border-[#CBE4D6]';
                      return (
                        <tr key={line.id}>
                          <td className="px-3 py-2 font-medium">{line.item?.name} {line.serialNumber ? `(${line.serialNumber})` : ''}</td>
                          <td className="px-3 py-2 text-muted-foreground">{line.itemType === 'RETURNABLE' ? 'Returnable' : 'Consumable'}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold">{Number(line.issuedQty)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{Number(line.returnedQty)}</td>
                          <td className="px-3 py-2">{line.expectedReturnDate ? formatDate(line.expectedReturnDate) : 'Consumable'}</td>
                          <td className="px-3 py-2">
                            <Badge variant="outline" className={statusTone}>
                              {statusLabel}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editAlloc)} onOpenChange={(v) => !v && setEditAlloc(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit Allocation ({editAlloc?.issueNo})</DialogTitle></DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAllocations((prev) =>
                prev.map((a) =>
                  a.id === editAlloc.id
                    ? { ...a, purpose: editForm.purpose, expectedReturnDate: editForm.expectedReturnDate || null, remarks: editForm.remarks }
                    : a
                )
              );
              toast({ title: `Allocation ${editAlloc.issueNo} updated`, variant: 'success' });
              setEditAlloc(null);
            }}
            className="space-y-3"
          >
            <div>
              <Label>Purpose</Label>
              <Select value={editForm.purpose} onChange={(e) => setEditForm({ ...editForm, purpose: e.target.value })}>
                <option value="Development Work">Development Work</option>
                <option value="Office Work">Office Work</option>
                <option value="Client Project">Client Project</option>
                <option value="Field Work">Field Work</option>
                <option value="Work From Home">Work From Home</option>
                <option value="Temporary Usage">Temporary Usage</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div>
              <Label>Return Due Date</Label>
              <Input type="date" value={editForm.expectedReturnDate} onChange={(e) => setEditForm({ ...editForm, expectedReturnDate: e.target.value })} />
            </div>
            <div>
              <Label>Remarks</Label>
              <Input value={editForm.remarks} onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })} placeholder="Optional notes" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditAlloc(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Allocate Office Asset / Material</DialogTitle></DialogHeader>
          <form onSubmit={handleAllocate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Assigned Person *</Label><Select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>{employees.map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}</Select></div>
              <div><Label>Expected Return Date (Returnables)</Label><Input type="date" value={form.expectedReturnDate} onChange={(e) => setForm({ ...form, expectedReturnDate: e.target.value })} /></div>
              <div>
                <Label>Purpose of Issue *</Label>
                <Select value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required>
                  <option value="Development Work">Development Work</option>
                  <option value="Office Work">Office Work</option>
                  <option value="Client Project">Client Project</option>
                  <option value="Field Work">Field Work</option>
                  <option value="Work From Home">Work From Home</option>
                  <option value="Temporary Usage">Temporary Usage</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
              {form.purpose === 'Other' && (
                <div><Label>Custom Purpose *</Label><Input value={form.customPurpose} onChange={(e) => setForm({ ...form, customPurpose: e.target.value })} placeholder="Specify purpose..." required /></div>
              )}
            </div>
            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="flex justify-between"><Label>Items to Allocate</Label><Button type="button" size="sm" variant="outline" onClick={() => setForm({ ...form, lines: [...form.lines, { itemId: items[0]?.id || '', issuedQty: 1, serialNumber: '', conditionAtIssue: 'GOOD' }] })}>+ Add Item</Button></div>
              {form.lines.map((ln, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Select value={ln.itemId} onChange={(e) => { const n = [...form.lines]; n[idx].itemId = e.target.value; setForm({ ...form, lines: n }); }}>{items.map((i) => <option key={i.id} value={i.id}>{i.name} (Avail: {i.availableQty})</option>)}</Select>
                  <Input type="number" min="1" value={ln.issuedQty} onChange={(e) => { const n = [...form.lines]; n[idx].issuedQty = e.target.value; setForm({ ...form, lines: n }); }} placeholder="Qty" />
                  <Input value={ln.serialNumber} onChange={(e) => { const n = [...form.lines]; n[idx].serialNumber = e.target.value; setForm({ ...form, lines: n }); }} placeholder="Asset Tag / Serial" />
                </div>
              ))}
            </div>
            <Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Allocation purpose / remarks" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Confirm Allocation</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
