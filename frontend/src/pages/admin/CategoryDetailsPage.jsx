import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function CategoryDetailsPage() {
  const { id } = useParams();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    inventoryApi
      .getCategoryDetails(id)
      .then(setData)
      .catch((err) => toast({ title: 'Failed to load category', description: err.message, variant: 'error' }))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading category details...</p>;
  if (!data) return <p className="p-6 text-sm text-muted-foreground">Category not found.</p>;

  return (
    <div className="space-y-6">
      <Button asChild variant="outline" size="sm">
        <Link to="/admin/categories"><ArrowLeft className="h-3.5 w-3.5" /> Back to Categories</Link>
      </Button>

      <PageHeader
        eyebrow={data.category.code}
        title={data.category.name}
        description={data.category.description || 'Category items and current assignments.'}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total Items</p><p className="mt-1 text-2xl font-bold">{data.summary.totalItems}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Available</p><p className="mt-1 text-2xl font-bold text-[#0C7C49]">{data.summary.availableItems}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Assigned</p><p className="mt-1 text-2xl font-bold">{data.summary.assignedItems}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Under Maintenance</p><p className="mt-1 text-2xl font-bold text-amber-600">{data.summary.underMaintenanceItems}</p></Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Item</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">Available</th>
                <th className="px-4 py-3 font-medium">Assigned To</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data.items.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">No items in this category yet.</td></tr>
              ) : (
                data.items.map((it) => (
                  <tr key={it.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <Link to={`/admin/items/${it.id}`} className="font-semibold text-[#0C7C49] hover:underline">{it.name}</Link>
                      <p className="text-[11px] font-mono text-muted-foreground">{it.itemCode || it.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{it.itemType}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{it.availableQty} {it.unit?.code || 'PCS'}</td>
                    <td className="px-4 py-3">
                      {it.assignedTo ? (
                        <Link to={`/admin/employees/${it.assignedTo.id}`} className="text-[#0C7C49] hover:underline">
                          {it.assignedTo.firstName} {it.assignedTo.lastName} ({it.assignedTo.employeeCode})
                        </Link>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">In Store</Badge>
                      )}
                    </td>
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
