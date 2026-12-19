import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, Building2, MapPin, Package } from 'lucide-react';
import { inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/utils/formatters';

export function EmployeeDetailsPage() {
  const { id } = useParams();
  const { toast } = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    inventoryApi
      .employeeMaterialProfile(id)
      .then(setProfile)
      .catch((err) => toast({ title: 'Failed to load employee profile', description: err.message, variant: 'error' }))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading employee asset profile...</p>;
  if (!profile) return <p className="p-6 text-sm text-muted-foreground">Employee not found.</p>;

  const emp = profile.employee;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/admin/employees"><ArrowLeft className="h-3.5 w-3.5" /> Back to Staff Inventory</Link>
        </Button>
      </div>

      <PageHeader
        eyebrow={emp.employeeCode}
        title={`${emp.firstName} ${emp.lastName}`}
        description={`${emp.designation || 'Staff'} · ${emp.department?.name || 'Unassigned'}`}
        actions={<Badge variant="outline">{emp.status}</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Currently Assigned</p><p className="mt-1 text-2xl font-bold text-[#0C7C49]">{profile.summary.returnablesHeldCount}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Overdue</p><p className="mt-1 text-2xl font-bold text-rose-600">{profile.summary.overdueCount}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Due Soon</p><p className="mt-1 text-2xl font-bold text-amber-600">{profile.summary.upcomingReturnsCount}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Consumables Issued</p><p className="mt-1 text-2xl font-bold">{profile.summary.totalConsumablesIssued}</p></Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-border px-5 py-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Package className="h-4 w-4 text-[#0C7C49]" /> Assigned Assets ({profile.returnableHeld.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Item</th>
                <th className="px-4 py-3 font-medium">Serial #</th>
                <th className="px-4 py-3 font-medium">Issue Date</th>
                <th className="px-4 py-3 font-medium">Due Date</th>
                <th className="px-4 py-3 font-medium text-center">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {profile.returnableHeld.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No active assigned assets.</td></tr>
              ) : (
                profile.returnableHeld.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <Link to={`/admin/items/${l.itemId}`} className="font-semibold text-[#0C7C49] hover:underline">
                        {l.item?.name}
                      </Link>
                      <p className="text-[11px] font-mono text-muted-foreground">{l.issueNo}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">{l.serialNumber || '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(l.issueDate)}</td>
                    <td className="px-4 py-3">{l.expectedReturnDate ? formatDate(l.expectedReturnDate) : 'Permanent'}</td>
                    <td className="px-4 py-3 text-center font-semibold tabular-nums">{l.remainingQty}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
