import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, User, Package, Pencil, Trash2 } from 'lucide-react';
import { inventoryApi } from '@/api/services';
import { useCompany } from '@/contexts/CompanyContext';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function ItemDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currency } = useCompany();
  const { toast } = useToast();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({ name: '', brand: '', model: '', serialNumber: '', purchasePrice: 0, description: '' });

  const load = () => {
    setLoading(true);
    inventoryApi
      .getItemDetails(id)
      .then((res) => {
        setItem(res);
        setForm({
          name: res?.name || '',
          brand: res?.brand || '',
          model: res?.model || '',
          serialNumber: res?.serialNumber || '',
          purchasePrice: Number(res?.purchasePrice || 0),
          description: res?.description || '',
        });
      })
      .catch((err) => toast({ title: 'Failed to load item', description: err.message, variant: 'error' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.updateItem(item.id, form);
      toast({ title: 'Item updated', variant: 'success' });
      setEditOpen(false);
      load();
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading item details...</p>;
  if (!item) return <p className="p-6 text-sm text-muted-foreground">Item not found.</p>;

  const specParts = (item.description || '').split('|').map((p) => p.trim()).filter(Boolean);
  const monitorSpecs = [];
  const cpuSpecs = [];
  specParts.forEach((p) => {
    const idx = p.indexOf(':');
    const key = idx >= 0 ? p.slice(0, idx).trim() : 'Note';
    const val = idx >= 0 ? p.slice(idx + 1).trim() : p;
    if (/monitor|screen/i.test(key)) monitorSpecs.push({ key, val });
    else cpuSpecs.push({ key, val });
  });

  return (
    <div className="space-y-6">
      <Button variant="outline" size="sm" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/admin/items'))}>
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Button>

      <PageHeader
        eyebrow={item.itemCode || item.sku}
        title={item.name}
        description={`${item.category?.name || 'Other'} · ${item.itemType}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="outline">Available: {item.availableQty} {item.unit?.code || 'PCS'}</Badge>
            <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" /> Edit Item
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-800 dark:hover:bg-rose-950/40"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5 space-y-2 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Package className="h-4 w-4 text-[#0C7C49]" /> Asset Details</h3>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <div><span className="text-muted-foreground">SKU:</span> <span className="font-mono font-medium">{item.sku}</span></div>
            <div><span className="text-muted-foreground">Category:</span> <span className="font-medium">{item.category?.name || 'Other'}</span></div>
            <div><span className="text-muted-foreground">Brand:</span> <span className="font-medium">{item.brand || '—'}</span></div>
            <div><span className="text-muted-foreground">Model:</span> <span className="font-medium">{item.model || '—'}</span></div>
            <div><span className="text-muted-foreground">Serial #:</span> <span className="font-mono font-medium">{item.serialNumber || '—'}</span></div>
            <div><span className="text-muted-foreground">Unit Price:</span> <span className="font-semibold">{formatCurrency(item.purchasePrice, currency)}</span></div>
          </div>
        </Card>

        <Card className="p-5 space-y-2 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-2"><User className="h-4 w-4 text-[#0C7C49]" /> Current Assignment</h3>
          {item.currentAssignment?.employee ? (
            <div className="space-y-2 pt-2">
              <p>
                Assigned to:{' '}
                <Link to={`/admin/employees/${item.currentAssignment.employee.id}`} className="font-semibold text-[#0C7C49] hover:underline">
                  {item.currentAssignment.employee.firstName} {item.currentAssignment.employee.lastName} ({item.currentAssignment.employee.employeeCode})
                </Link>
              </p>
              <p className="text-muted-foreground">Slip: <span className="font-mono">{item.currentAssignment.issueNo}</span> · Issued: {formatDate(item.currentAssignment.issueDate)}</p>
              <p className="text-muted-foreground">Purpose: {item.currentAssignment.purpose || '—'}</p>
            </div>
          ) : (
            <p className="pt-2 text-muted-foreground">Currently unassigned (in store).</p>
          )}
        </Card>
      </div>

      {specParts.length > 0 && (
        <div className={`grid grid-cols-1 gap-4 ${monitorSpecs.length > 0 ? 'md:grid-cols-3' : ''}`}>
          {monitorSpecs.length > 0 && (
            <Card className="p-5 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-[#0C7C49]">Monitor Details</h3>
              <div className="space-y-2 pt-1">
                {monitorSpecs.map((s, i) => (
                  <div key={i} className="rounded-xl bg-muted/40 px-3 py-2.5">
                    <p className="text-[11px] text-muted-foreground">{s.key}</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">{s.val}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <Card className={`p-5 space-y-2.5 text-xs ${monitorSpecs.length > 0 ? 'md:col-span-2' : ''}`}>
            <h3 className="text-sm font-semibold text-[#0C7C49]">
              {monitorSpecs.length > 0 ? 'CPU Specifications' : 'Specifications & Notes'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {cpuSpecs.map((s, i) => (
                <div key={i} className="rounded-xl bg-muted/30 px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">{s.key}</p>
                  <p className="mt-0.5 font-medium text-foreground break-words">{s.val}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Card className="p-5 space-y-3">
        <h3 className="text-sm font-semibold">Allocation History ({item.allocationHistory?.length || 0})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Slip #</th>
                <th className="px-4 py-2.5 font-medium">Employee</th>
                <th className="px-4 py-2.5 font-medium">Issue Date</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {(item.allocationHistory || []).length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">No allocation history yet.</td></tr>
              ) : (
                item.allocationHistory.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-[#0C7C49]">{l.issue?.issueNo || '—'}</td>
                    <td className="px-4 py-2.5">
                      {l.issue?.employee ? (
                        <Link to={`/admin/employees/${l.issue.employee.id}`} className="font-medium text-foreground hover:text-[#0C7C49] hover:underline">
                          {l.issue.employee.firstName} {l.issue.employee.lastName}
                        </Link>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDate(l.issue?.issueDate)}</td>
                    <td className="px-4 py-2.5"><Badge variant="outline">{l.status}</Badge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit Item ({item.sku})</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div><Label>Item Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Brand</Label><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div>
              <div><Label>Model</Label><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Serial #</Label><Input value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} /></div>
              <div><Label>Unit Price ({currency})</Label><Input type="number" min="0" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} /></div>
            </div>
            <div><Label>Specifications / Notes</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Item?"
        description={`Delete "${item.name}"? You cannot undo this.`}
        confirmLabel="Delete"
        variant="destructive"
        loading={deleting}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await inventoryApi.deleteItem(item.id);
            toast({ title: 'Item deleted', variant: 'success' });
            navigate('/admin/items', { replace: true });
          } catch (err) {
            toast({ title: 'Delete failed', description: err.message, variant: 'error' });
          } finally {
            setDeleting(false);
            setDeleteOpen(false);
          }
        }}
      />
    </div>
  );
}
