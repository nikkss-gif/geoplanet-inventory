import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tag, Plus, Pencil, Trash2, Search } from 'lucide-react';
import { inventoryApi } from '@/api/services';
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

export function CategoriesPage() {
  const { toast } = useToast();
  const [categories, setCategories] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [itemFilter, setItemFilter] = useState('');
  const [search, setSearch] = useState('');
  const [usageFilter, setUsageFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NAME');
  const [modalOpen, setModalOpen] = useState(false);
  const [linkedCat, setLinkedCat] = useState(null);
  const [linkedItems, setLinkedItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const openLinkedItems = async (cat) => {
    setLinkedCat(cat);
    setLoadingItems(true);
    try {
      const res = await inventoryApi.getCategoryDetails(cat.id);
      setLinkedItems(res?.items || []);
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
      setLinkedItems([]);
    } finally {
      setLoadingItems(false);
    }
  };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', description: '' });

  const load = async () => {
    try {
      const [res, its] = await Promise.all([inventoryApi.listCategories(), inventoryApi.listItems({ limit: 500 }).catch(() => [])]);
      setAllItems(its || []);
      setCategories(res || []);
    } catch (err) {
      toast({ title: 'Failed to load categories', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', code: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({ name: cat.name, code: cat.code, description: cat.description || '' });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await inventoryApi.updateCategory(editing.id, form);
        toast({ title: 'Category updated', variant: 'success' });
      } else {
        await inventoryApi.createCategory(form);
        toast({ title: 'Category created', variant: 'success' });
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    }
  };

  const handleDelete = async (cat) => {
    try {
      await inventoryApi.deleteCategory(cat.id);
      toast({ title: 'Category deleted', variant: 'success' });
      load();
    } catch (err) {
      toast({ title: 'Delete failed', description: err.message, variant: 'error' });
    }
  };

  const selectedFilterItem = itemFilter ? allItems.find((it) => it.id === itemFilter) : null;
  const filtered = categories
    .filter((c) => {
      const q = search.trim().toLowerCase();
      const okQ = !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q);
      const count = c._count?.items || 0;
      const okUsage = usageFilter === 'ALL' || (usageFilter === 'LINKED' ? count > 0 : count === 0);
      const okItem = !itemFilter || (selectedFilterItem && selectedFilterItem.categoryId === c.id);
      return okQ && okUsage && okItem;
    })
    .sort((a, b) => {
      if (sortBy === 'ITEMS_DESC') return (b._count?.items || 0) - (a._count?.items || 0);
      if (sortBy === 'CODE') return a.code.localeCompare(b.code);
      return a.name.localeCompare(b.name);
    });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Categories"
        title="Categories"
        description="Organize office items into clear categories."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Category
          </Button>
        }
      />

      <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
              className="pl-10"
            />
          </div>
          <Select value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} className="w-full sm:w-44">
            <option value="">All Items</option>
            {allItems.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
          </Select>
          <Select value={usageFilter} onChange={(e) => setUsageFilter(e.target.value)} className="w-full sm:w-48">
            <option value="ALL">All Categories</option>
            <option value="LINKED">With Linked Items</option>
            <option value="EMPTY">Empty (0 Items)</option>
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-44">
            <option value="NAME">Name (A–Z)</option>
            <option value="ITEMS_DESC">Most Items</option>
            <option value="CODE">Code (A–Z)</option>
          </Select>
          {(search || usageFilter !== 'ALL' || sortBy !== 'NAME') && (
            <Button size="sm" variant="outline" onClick={() => { setSearch(''); setUsageFilter('ALL'); setSortBy('NAME'); }}>
              Reset
            </Button>
          )}
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          Total: <strong>{filtered.length}</strong> of {categories.length}
        </span>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={Tag} title="No categories found" description="Create an inventory category to organize office assets." actionLabel="Add Category" onAction={openCreate} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((cat) => (
            <Card key={cat.id} className="p-4 flex flex-col justify-between h-full gap-3 hover-lift">
              <div className="flex flex-col flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Badge variant="outline" className="font-mono text-[10px] text-[#0C7C49] bg-[#EBF5F0] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                      {cat.code}
                    </Badge>
                    <h3 className="mt-2 text-sm font-semibold text-foreground truncate">{cat.name}</h3>
                  </div>
                  <div className="flex gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(cat)} title="Edit Category">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-500" onClick={() => handleDelete(cat)} title="Delete Category">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                  {cat.description || 'Office inventory category'}
                </p>
              </div>
              <div className="pt-2.5 border-t border-border/60 flex items-center justify-between text-xs">
                <span className="font-medium text-foreground tabular-nums">
                  {cat._count?.items || 0} <span className="font-normal text-muted-foreground">items</span>
                </span>
                <button
                  type="button"
                  onClick={() => openLinkedItems(cat)}
                  className="rounded-full bg-[#EBF5F0] px-2.5 py-1 text-[11px] font-semibold text-[#0C7C49] hover:bg-[#0C7C49] hover:text-white transition-colors dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-700 dark:hover:text-white cursor-pointer"
                >
                  View Items →
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? 'Edit Category' : 'Add Category'}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div><Label>Category Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div><Label>Category Code *</Label><Input value={form.code} disabled={Boolean(editing)} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></div>
            <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">{editing ? 'Save Changes' : 'Create Category'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(linkedCat)} onOpenChange={(v) => !v && setLinkedCat(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{linkedCat?.name} — Linked Items ({linkedItems.length})</DialogTitle>
          </DialogHeader>
          {loadingItems ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading items...</p>
          ) : linkedItems.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No items linked to this category yet.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto rounded-xl border border-border/60">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 font-medium text-left" style={{ textAlign: 'left' }}>Item</th>
                    <th className="px-3 py-2.5 font-medium text-left" style={{ textAlign: 'left' }}>Assigned To</th>
                    <th className="px-3 py-2.5 font-medium text-right" style={{ textAlign: 'right' }}>Available</th>
                    <th className="px-3 py-2.5 font-medium text-right" style={{ textAlign: 'right' }}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {linkedItems.map((it) => (
                    <tr key={it.id} className="hover:bg-muted/20">
                      <td className="px-3 py-2.5 text-left" style={{ textAlign: 'left' }}>
                        <Link to={`/admin/items/${it.id}`} className="font-semibold text-[#0C7C49] hover:underline">
                          {it.name}
                        </Link>
                        <p className="text-[11px] font-mono text-muted-foreground">{it.sku}</p>
                      </td>
                      <td className="px-3 py-2.5 text-left" style={{ textAlign: 'left' }}>
                        {it.assignedTo ? (
                          <Link to={`/admin/employees/${it.assignedTo.id}`} className="font-medium text-foreground hover:underline">
                            {it.assignedTo.firstName} {it.assignedTo.lastName}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-foreground" style={{ textAlign: 'right' }}>
                        {it.availableQty ?? 0}
                      </td>
                      <td className="px-3 py-2.5 text-right" style={{ textAlign: 'right' }}>
                        {it.underMaintenance ? (
                          <Badge variant="outline" className="text-amber-600 border-amber-300">Repair</Badge>
                        ) : it.assignedTo ? (
                          <Badge variant="outline">Assigned</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[#0C7C49] border-[#0C7C49]/40">Available</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
