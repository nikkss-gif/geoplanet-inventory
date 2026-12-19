import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, ShieldCheck, Package, Plus, UserPlus, Search, Printer, RotateCcw, X, RefreshCw, Download, LayoutGrid, List, Pencil } from 'lucide-react';
import { departmentApi, employeeApi, inventoryApi } from '@/api/services';
import { useToast } from '@/contexts/ToastContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate } from '@/utils/formatters';

export function EmployeeCustodyPage() {
  const { toast } = useToast();
  const [employees, setEmployees] = useState([]);
  const [clearances, setClearances] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState(null);

  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [empForm, setEmpForm] = useState({ firstName: '', lastName: '', email: '', designation: '', departmentId: '', systemRole: 'EMPLOYEE', password: '' });

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ employeeId: '', itemMode: 'STOCK', itemId: '', customItemName: '', itemType: 'CONSUMABLE', locationId: '', issuedQty: 1, expectedReturnDate: '', noReturnDate: false, remarks: '' });
  const [empSearch, setEmpSearch] = useState('');
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);
  const [empLocked, setEmpLocked] = useState(false);
  const [editLineTarget, setEditLineTarget] = useState(null);
  const [editLineForm, setEditLineForm] = useState({ itemName: '', serialNumber: '', purpose: '', issuedQty: 1, expectedReturnDate: '', noReturnDate: false });
  const [savingEditLine, setSavingEditLine] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [categories, setCategories] = useState([]);
  const [sortBy, setSortBy] = useState('NAME');
  const [viewMode, setViewMode] = useState('grid');
  const [deptFilter, setDeptFilter] = useState('');
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnForm, setReturnForm] = useState({ returnQty: 1, condition: 'GOOD', remarks: '' });
  const [empAssetsMap, setEmpAssetsMap] = useState({});
  const [repairItemIds, setRepairItemIds] = useState(new Set());

  const load = async () => {
    try {
      const [empRes, clrRes, deptRes, itRes, locRes, issRes, maintRes, catRes] = await Promise.all([
        employeeApi.list({ limit: 100 }),
        inventoryApi.listClearances(),
        departmentApi.list(),
        inventoryApi.listItems(),
        inventoryApi.listLocations(),
        inventoryApi.listIssues({ limit: 100 }).catch(() => []),
        inventoryApi.listMaintenance().catch(() => []),
        inventoryApi.listCategories().catch(() => []),
      ]);
      const empList = Array.isArray(empRes) ? empRes : (empRes?.items || empRes?.data || []);
      setEmployees(empList);
      setClearances(clrRes || []);
      setDepartments(deptRes || []);
      setItems(itRes || []);
      setLocations(locRes || []);
      setCategories(catRes || []);

      const profiles = await Promise.all(
        empList.map((e) => inventoryApi.employeeMaterialProfile(e.id).catch(() => null))
      );
      const assetMap = {};
      profiles.forEach((p, idx) => {
        const empId = empList[idx]?.id;
        if (!empId || !p) return;
        const held = p.returnableHeld || [];
        if (held.length > 0) {
          assetMap[empId] = held.map((h) => ({
            id: h.itemId || h.item?.id,
            name: h.itemName || h.item?.name || 'Item',
            categoryId: h.categoryId || h.item?.categoryId || '',
            qty: h.remainingQty || h.quantity || 1,
          }));
        }
      });
      setEmpAssetsMap(assetMap);

      const repSet = new Set();
      (maintRes || []).forEach((m) => {
        if (['REPORTED', 'UNDER_INSPECTION', 'IN_REPAIR'].includes(m.repairStatus) && m.itemId) {
          repSet.add(m.itemId);
        }
      });
      setRepairItemIds(repSet);
    } catch (err) {
      toast({ title: 'Failed to load custody records', description: err.message, variant: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openProfile = async (empId) => {
    try {
      const p = await inventoryApi.employeeMaterialProfile(empId);
      setProfile(p);
      setProfileOpen(true);
    } catch (err) {
      toast({ title: 'Failed to load employee profile', description: err.message, variant: 'error' });
    }
  };

  const handleClearance = async (empId, status) => {
    try {
      await inventoryApi.verifyClearance(empId, { status, remarks: `Verified as ${status}` });
      toast({ title: `Clearance marked ${status}`, variant: 'success' });
      load();
      if (profile?.employee?.id === empId) openProfile(empId);
    } catch (err) {
      toast({ title: 'Clearance blocked', description: err.message, variant: 'error' });
    }
  };

  const openAssignModal = (emp = null) => {
    setAssignForm({
      employeeId: emp?.id || '',
      itemMode: 'STOCK',
      itemId: '',
      customItemName: '',
      itemType: 'CONSUMABLE',
      locationId: locations[0]?.id || '',
      issuedQty: 1,
      expectedReturnDate: '',
      noReturnDate: false,
      remarks: '',
    });
    setEmpSearch('');
    setEmpLocked(Boolean(emp));
    setEmpDropdownOpen(false);
    setAssignOpen(true);
  };

  const handleAssignMaterial = async (e) => {
    e.preventDefault();
    if (!assignForm.employeeId) {
      toast({ title: 'Select an employee', description: 'Please select an employee before assigning material.', variant: 'error' });
      return;
    }
    const isManual = assignForm.itemMode === 'MANUAL';
    if (!isManual && !assignForm.itemId) {
      toast({ title: 'Select an item', description: 'Please select an inventory item or switch to Manual Item.', variant: 'error' });
      return;
    }
    if (isManual && !assignForm.customItemName.trim()) {
      toast({ title: 'Enter item name', description: 'Please type the item name.', variant: 'error' });
      return;
    }
    if (!assignForm.locationId) {
      toast({ title: 'Select a store location', variant: 'error' });
      return;
    }
    if (!assignForm.noReturnDate && !assignForm.expectedReturnDate) {
      toast({ title: 'Expected Return Date required', description: 'Select a return date or check No Return Date (Permanent).', variant: 'error' });
      return;
    }
    const selectedItem = !isManual ? items.find((i) => i.id === assignForm.itemId) : null;
    const qty = Number(assignForm.issuedQty);
    if (!qty || qty < 1) {
      toast({ title: 'Invalid quantity', description: 'Quantity must be at least 1.', variant: 'error' });
      return;
    }
    if (!isManual && selectedItem && qty > Number(selectedItem.availableQty)) {
      toast({ title: 'Insufficient stock', description: `Only ${selectedItem.availableQty} available for ${selectedItem.name}.`, variant: 'error' });
      return;
    }
    try {
      const linePayload = isManual
        ? { customItemName: assignForm.customItemName.trim(), itemType: assignForm.itemType, issuedQty: qty }
        : { itemId: assignForm.itemId, issuedQty: qty };
      const res = await inventoryApi.issueMaterial({
        employeeId: assignForm.employeeId,
        locationId: assignForm.locationId,
        expectedReturnDate: assignForm.noReturnDate ? null : (assignForm.expectedReturnDate || null),
        purpose: assignForm.remarks.trim() || 'Office Work',
        remarks: assignForm.remarks.trim() || null,
        lines: [linePayload],
      });
      const assignedEmp = employees.find((x) => x.id === assignForm.employeeId);
      const itemLabel = isManual ? assignForm.customItemName.trim() : (selectedItem?.name || 'Item');
      toast({
        title: 'Material assigned successfully',
        description: `${itemLabel} (×${qty}) assigned to ${assignedEmp ? `${assignedEmp.firstName} ${assignedEmp.lastName}` : 'employee'}${res?.issueNo ? ` · ${res.issueNo}` : ''}.`,
        variant: 'success',
      });
      setAssignOpen(false);
      await load();
      if (profile?.employee?.id === assignForm.employeeId) {
        await openProfile(assignForm.employeeId);
      }
    } catch (err) {
      toast({ title: 'Assignment failed', description: err.message, variant: 'error' });
    }
  };

  const openEditEmp = (emp) => {
    setEditingEmp(emp);
    setEmpForm({
      firstName: emp.firstName || '',
      lastName: emp.lastName || '',
      email: emp.email || '',
      designation: emp.designation || '',
      departmentId: emp.departmentId || '',
      systemRole: emp.user?.systemRole || 'EMPLOYEE',
      password: '',
    });
    setAddEmpOpen(true);
  };

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    try {
      if (editingEmp) {
        await employeeApi.update(editingEmp.id, {
          firstName: empForm.firstName,
          lastName: empForm.lastName,
          email: empForm.email,
          designation: empForm.designation,
          departmentId: empForm.departmentId || null,
        });
        toast({ title: 'Employee updated', variant: 'success' });
        setEditingEmp(null);
        setAddEmpOpen(false);
        setEmpForm({ firstName: '', lastName: '', email: '', designation: '', departmentId: '', systemRole: 'EMPLOYEE', password: '' });
        load();
        return;
      }
      await employeeApi.create({
        ...empForm,
        departmentId: empForm.departmentId || null,
        joiningDate: new Date().toISOString().split('T')[0],
      });
      toast({ title: 'Employee created', variant: 'success' });
      setAddEmpOpen(false);
      setEmpForm({ firstName: '', lastName: '', email: '', designation: '', departmentId: '', systemRole: 'EMPLOYEE', password: '' });
      load();
    } catch (err) {
      toast({ title: 'Failed to create employee', description: err.message, variant: 'error' });
    }
  };

  const handleQuickReturn = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;
    const qty = Number(returnForm.returnQty || 1);
    const cond = returnForm.condition;
    try {
      await inventoryApi.processReturn({
        issueLineId: returnTarget.id,
        locationId: returnTarget.location?.id || locations[0]?.id,
        returnQty: qty,
        acceptedQty: cond === 'GOOD' ? qty : 0,
        damagedQty: cond === 'DAMAGED' || cond === 'NEEDS_REPAIR' ? qty : 0,
        missingQty: cond === 'LOST' ? qty : 0,
        rejectedQty: 0,
        condition: cond,
        remarks: returnForm.remarks || `Returned via Employee Material Statement (${cond})`,
      });
      toast({ title: 'Material return recorded', variant: 'success' });
      setReturnTarget(null);
      await load();
      if (profile?.employee?.id) await openProfile(profile.employee.id);
    } catch (err) {
      toast({ title: 'Return failed', description: err.message, variant: 'error' });
    }
  };

  const filteredEmployees = employees
    .filter((emp) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${emp.firstName} ${emp.lastName}`.toLowerCase().includes(q) ||
        (emp.employeeCode || '').toLowerCase().includes(q);
      const matchesStatus = !statusFilter || emp.status === statusFilter;
      const held = empAssetsMap[emp.id] || [];
      const matchesCat = !categoryFilter || held.some((h) => h.categoryId === categoryFilter || (items.find((it) => it.id === h.id)?.categoryId === categoryFilter));
      const matchesItem = !itemFilter || held.some((h) => h.id === itemFilter);
      return matchesSearch && matchesStatus && matchesCat && matchesItem;
    })
    .sort((a, b) => {
      if (sortBy === 'CODE') return (a.employeeCode || '').localeCompare(b.employeeCode || '');
      return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
    });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Staff Inventory"
        title="Employee Inventory"
        description="View assigned items, issue materials, and verify employee returns."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={load}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const csv = [
                  ['Employee ID', 'Name', 'Email', 'Status'].join(','),
                  ...filteredEmployees.map((e) =>
                    [e.employeeCode, `"${e.firstName} ${e.lastName}"`, e.email || '', e.status].join(',')
                  ),
                ].join('\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'employees-inventory.csv';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
            <Button size="sm" variant="outline" onClick={() => openAssignModal(null)}>
              <Plus className="h-4 w-4" />
              Assign Material
            </Button>
            <Button size="sm" onClick={() => { setEditingEmp(null); setEmpForm({ firstName: "", lastName: "", email: "", designation: "", departmentId: "", systemRole: "EMPLOYEE", password: "" }); setAddEmpOpen(true); }}>
              <UserPlus className="h-4 w-4" />
              Add Employee
            </Button>
          </div>
        }
      />

      <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or Employee ID..."
              className="pl-10 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} className="w-48">
            <option value="">All Items</option>
            {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-48">
            <option value="NAME">Sort: Name (A–Z)</option>
            <option value="CODE">Sort: ID (A–Z)</option>
          </Select>
          {(search || statusFilter || sortBy !== 'NAME') && (
            <Button size="sm" variant="outline" onClick={() => { setSearch(''); setStatusFilter(''); setCategoryFilter(''); setItemFilter(''); setSortBy('NAME'); }}>
              Reset
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-full border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-full p-1.5 transition-colors ${viewMode === 'grid' ? 'bg-[#0C7C49] text-white' : 'text-muted-foreground hover:text-foreground'}`}
              title="Grid View"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-full p-1.5 transition-colors ${viewMode === 'table' ? 'bg-[#0C7C49] text-white' : 'text-muted-foreground hover:text-foreground'}`}
              title="Table View"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            Total: <strong>{filteredEmployees.length}</strong> of {employees.length}
          </span>
        </div>
      </Card>

      {filteredEmployees.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <div>
            <p className="text-sm font-semibold text-foreground">No employees found</p>
            <p className="text-xs text-muted-foreground mt-1">
              No employee matched your search or filter. Try another name or employee ID.
            </p>
          </div>
          {(search || statusFilter) && (
            <Button size="sm" variant="outline" onClick={() => { setSearch(''); setStatusFilter(''); setCategoryFilter(''); setItemFilter(''); setSortBy('NAME'); }}>
              Clear Filters
            </Button>
          )}
        </Card>
      ) : viewMode === 'table' ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0C7C49]">{emp.employeeCode}</td>
                  <td className="px-4 py-3 font-medium">{emp.firstName} {emp.lastName}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{emp.status}</Badge>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEditEmp(emp)} aria-label="Edit employee"><Pencil className="h-3.5 w-3.5" /></Button></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5" style={{ textAlign: 'right' }}>
                    <Button size="sm" className="h-7 px-3 text-xs" onClick={() => openProfile(emp.id)}>View Items</Button>
                    <Button size="sm" variant="outline" className="h-7 px-3 text-xs" onClick={() => openAssignModal(emp)}>+ Assign</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredEmployees.map((emp) => {
            const held = empAssetsMap[emp.id] || [];
            const repairCount = held.filter((h) => repairItemIds.has(h.id)).length;
            return (
              <Card key={emp.id} className="p-5 flex flex-col justify-between gap-4 hover-lift">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0C7C49]">{emp.employeeCode}</span>
                    <div className="flex items-center gap-1.5">
                      {repairCount > 0 && (
                        <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                          Repair: {repairCount}
                        </Badge>
                      )}
                      <Badge variant="outline">{emp.status}</Badge>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEditEmp(emp)} aria-label="Edit employee">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <Link to={`/admin/employees/${emp.id}`} className="text-base font-semibold text-foreground hover:text-[#0C7C49] hover:underline">
                      {emp.firstName} {emp.lastName}
                    </Link>
                    {emp.department?.name ? (
                      <p className="text-xs text-muted-foreground">{emp.department.name}</p>
                    ) : null}
                  </div>
                  <div className="flex-1 min-h-[76px] rounded-xl bg-muted/30 p-3 text-xs flex flex-col">
                    <p className="text-[11px] font-medium text-muted-foreground mb-1.5">
                      Assigned Items ({held.length})
                    </p>
                    {held.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground/80">No items assigned</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {held.slice(0, 3).map((h, idx) => (
                          <Badge key={`${h.id}-${idx}`} variant="secondary" className="text-[10px] font-normal">
                            {h.name}
                          </Badge>
                        ))}
                        {held.length > 3 && (
                          <Badge variant="outline" className="text-[10px]">+{held.length - 3} more</Badge>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button size="sm" className="flex-1" onClick={() => openProfile(emp.id)}>
                    <Package className="h-3.5 w-3.5" />
                    View Items
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openAssignModal(emp)}>
                    <Plus className="h-3.5 w-3.5" />
                    Assign
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Assign Material to Employee</DialogTitle></DialogHeader>
          <form onSubmit={handleAssignMaterial} className="space-y-3">
            <div className="relative">
              <Label>Employee *</Label>
              {(() => {
                const selectedEmp = employees.find((e) => e.id === assignForm.employeeId);
                const empQuery = empSearch.trim().toLowerCase();
                const empMatches = employees.filter((e) => {
                  if (!empQuery) return true;
                  return (
                    `${e.firstName} ${e.lastName}`.toLowerCase().includes(empQuery) ||
                    (e.employeeCode || '').toLowerCase().includes(empQuery) ||
                    (e.department?.name || '').toLowerCase().includes(empQuery)
                  );
                });
                return (
                  <div className="mt-1">
                    <button
                      type="button"
                      disabled={empLocked}
                      onClick={() => { if (!empLocked) setEmpDropdownOpen((o) => !o); }}
                      className={`flex w-full items-center justify-between rounded-full border border-border px-4 py-2 text-left text-xs transition-colors ${empLocked ? 'bg-muted/60 cursor-not-allowed opacity-85' : 'bg-background hover:border-[#0C7C49]/50'}`}
                    >
                      <span className={selectedEmp ? 'text-foreground font-medium truncate' : 'text-muted-foreground'}>
                        {selectedEmp
                          ? `${selectedEmp.firstName} ${selectedEmp.lastName} (${selectedEmp.employeeCode})`
                          : 'Search & select employee...'}
                      </span>
                      {!empLocked && <span className="ml-2 text-[10px] text-muted-foreground">▼</span>}
                    </button>
                    {!empLocked && empDropdownOpen && (
                      <div className="mt-1.5 rounded-2xl border border-border bg-card p-2 shadow-lg">
                        <Input
                          value={empSearch}
                          onChange={(e) => setEmpSearch(e.target.value)}
                          placeholder="Search employee..."
                          className="mb-2 h-8 text-xs"
                          autoFocus
                        />
                        <div className="max-h-44 overflow-y-auto space-y-1">
                          {empMatches.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-muted-foreground">No matching employees.</p>
                          ) : viewMode === 'table' ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0C7C49]">{emp.employeeCode}</td>
                  <td className="px-4 py-3 font-medium">{emp.firstName} {emp.lastName}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{emp.status}</Badge></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5" style={{ textAlign: 'right' }}>
                    <Button size="sm" className="h-7 px-3 text-xs" onClick={() => openProfile(emp.id)}>View Items</Button>
                    <Button size="sm" variant="outline" className="h-7 px-3 text-xs" onClick={() => openAssignModal(emp)}>+ Assign</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
                            empMatches.map((emp) => (
                              <button
                                key={emp.id}
                                type="button"
                                onClick={() => {
                                  setAssignForm({ ...assignForm, employeeId: emp.id });
                                  setEmpDropdownOpen(false);
                                }}
                                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-[#EBF5F0] dark:hover:bg-muted ${
                                  assignForm.employeeId === emp.id ? 'bg-[#EBF5F0] font-semibold text-[#0C7C49]' : ''
                                }`}
                              >
                                <span className="truncate">
                                  {emp.firstName} {emp.lastName} <span className="font-mono text-[11px] text-muted-foreground">({emp.employeeCode})</span>
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>Item *</Label>
                <div className="inline-flex rounded-full border border-border bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAssignForm({ ...assignForm, itemMode: 'STOCK' })}
                    className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${assignForm.itemMode === 'STOCK' ? 'bg-[#0C7C49] text-white' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    From Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignForm({ ...assignForm, itemMode: 'MANUAL' })}
                    className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${assignForm.itemMode === 'MANUAL' ? 'bg-[#0C7C49] text-white' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    Manual Item
                  </button>
                </div>
              </div>
              {assignForm.itemMode === 'STOCK' ? (
                <Select
                  value={assignForm.itemId}
                  onChange={(e) => setAssignForm({ ...assignForm, itemId: e.target.value })}
                  className="max-h-56"
                  required
                >
                  <option value="">Select inventory item...</option>
                  {items
                    .filter((i) => Number(i.availableQty) > 0)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Avail: {i.availableQty} {i.unit?.code || 'PCS'})
                      </option>
                    ))}
                </Select>
              ) : viewMode === 'table' ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0C7C49]">{emp.employeeCode}</td>
                  <td className="px-4 py-3 font-medium">{emp.firstName} {emp.lastName}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{emp.status}</Badge></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5" style={{ textAlign: 'right' }}>
                    <Button size="sm" className="h-7 px-3 text-xs" onClick={() => openProfile(emp.id)}>View Items</Button>
                    <Button size="sm" variant="outline" className="h-7 px-3 text-xs" onClick={() => openAssignModal(emp)}>+ Assign</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <Input
                      value={assignForm.customItemName}
                      onChange={(e) => setAssignForm({ ...assignForm, customItemName: e.target.value })}
                      placeholder="Enter item name"
                      required
                    />
                  </div>
                  <Select value={assignForm.itemType} onChange={(e) => setAssignForm({ ...assignForm, itemType: e.target.value })}>
                    <option value="CONSUMABLE">Consumable</option>
                    <option value="RETURNABLE">Returnable</option>
                  </Select>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <Label>Quantity *</Label>
                <Input
                  type="number"
                  min="1"
                  max={assignForm.itemMode === 'STOCK' ? (items.find((i) => i.id === assignForm.itemId)?.availableQty || undefined) : undefined}
                  value={assignForm.issuedQty}
                  onChange={(e) => setAssignForm({ ...assignForm, issuedQty: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label>Expected Return Date *</Label>
                <Input
                  type="date"
                  value={assignForm.noReturnDate ? '' : assignForm.expectedReturnDate}
                  disabled={assignForm.noReturnDate}
                  required={!assignForm.noReturnDate}
                  onChange={(e) => setAssignForm({ ...assignForm, expectedReturnDate: e.target.value })}
                />
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignForm.noReturnDate}
                    onChange={(e) => setAssignForm({ ...assignForm, noReturnDate: e.target.checked, expectedReturnDate: e.target.checked ? '' : assignForm.expectedReturnDate })}
                    className="accent-[#0C7C49]"
                  />
                  No Return Date (Permanent)
                </label>
              </div>
            </div>
            <div>
              <Label>Purpose / Task Remarks</Label>
              <Input
                value={assignForm.remarks}
                onChange={(e) => setAssignForm({ ...assignForm, remarks: e.target.value })}
                placeholder="Enter purpose or notes (optional)"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>Cancel</Button>
              <Button type="submit">Assign Material</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addEmpOpen} onOpenChange={setAddEmpOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editingEmp ? `Edit Employee (${editingEmp.employeeCode})` : "Add Internal Employee"}</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateEmployee} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>First Name *</Label><Input value={empForm.firstName} onChange={(e) => setEmpForm({ ...empForm, firstName: e.target.value })} required /></div>
              <div><Label>Last Name *</Label><Input value={empForm.lastName} onChange={(e) => setEmpForm({ ...empForm, lastName: e.target.value })} required /></div>
            </div>
            <DialogFooter><Button type="submit">Create Employee</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pr-8">
              <div>
                <DialogTitle>
                  {profile?.employee?.firstName} {profile?.employee?.lastName} ({profile?.employee?.employeeCode})
                </DialogTitle>
                {profile?.employee && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {profile.employee.email}
                  </p>
                )}
              </div>
              {profile?.employee && null}
            </div>
          </DialogHeader>
          {profile && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-4 rounded-xl bg-muted/30 px-4 py-2.5 text-xs">
                <div><span className="text-muted-foreground">Assigned:</span> <span className="font-bold text-[#0C7C49]">{profile.summary.returnablesHeldCount}</span></div>
                <div><span className="text-muted-foreground">Overdue:</span> <span className="font-bold text-rose-600">{profile.summary.overdueCount}</span></div>
                <div><span className="text-muted-foreground">Due Soon:</span> <span className="font-bold text-amber-600">{profile.summary.upcomingReturnsCount}</span></div>
                <div><span className="text-muted-foreground">Consumables:</span> <span className="font-bold">{profile.summary.totalConsumablesIssued}</span></div>
              </div>

              <Tabs defaultValue="assigned" className="space-y-3">
                <TabsList className="w-full justify-start">
                  <TabsTrigger value="assigned">Assigned Items ({profile.returnableHeld.length})</TabsTrigger>
                  <TabsTrigger value="issues">Issue History ({profile.issueHistory?.length || 0})</TabsTrigger>
                  <TabsTrigger value="returns">Return History ({profile.returnHistory?.length || 0})</TabsTrigger>
                </TabsList>

                <TabsContent value="assigned" className="mt-0">
                {profile.returnableHeld.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border/70 p-6 text-center text-muted-foreground">No assigned items.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border/60 max-h-[320px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2.5 font-medium">Item</th>
                          <th className="px-3 py-2.5 font-medium">Serial #</th>
                          <th className="px-3 py-2.5 font-medium">Due Date</th>
                          <th className="px-3 py-2.5 font-medium text-center">Qty</th>
                          <th className="px-3 py-2.5 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {profile.returnableHeld.map((l) => {
                          const isOverdue = l.expectedReturnDate && new Date(l.expectedReturnDate) < new Date();
                          return (
                            <tr key={l.id} className="hover:bg-muted/20">
                              <td className="px-3 py-2.5">
                                <Link
                                  to={`/admin/items/${l.itemId || l.item?.id}`}
                                  onClick={() => setProfileOpen(false)}
                                  className="font-semibold text-[#0C7C49] hover:underline"
                                >
                                  {l.item?.name}
                                </Link>
                                <p className="text-[11px] text-muted-foreground">
                                  <span className="font-mono text-[#0C7C49]">{l.issueNo}</span>
                                  {l.purpose ? ` · ${l.purpose}` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 font-mono text-muted-foreground">{l.serialNumber || '—'}</td>
                              <td className="px-3 py-2.5">
                                {l.expectedReturnDate ? (
                                  <span className={isOverdue ? 'font-semibold text-rose-600' : 'text-foreground'}>
                                    {formatDate(l.expectedReturnDate)}
                                    {isOverdue ? ' (Overdue)' : ''}
                                  </span>
                                ) : (
                                  <span className="font-medium text-[#0C7C49]">Permanent</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center font-semibold tabular-nums">{l.remainingQty}</td>
                              <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  title="Edit assigned item"
                                  onClick={() => {
                                    setEditLineTarget(l);
                                    setEditLineForm({
                                      itemName: l.item?.name || '',
                                      serialNumber: l.serialNumber || '',
                                      purpose: l.purpose || '',
                                      issuedQty: Number(l.issuedQty ?? l.remainingQty ?? 1),
                                      expectedReturnDate: l.expectedReturnDate ? String(l.expectedReturnDate).slice(0, 10) : '',
                                      noReturnDate: !l.expectedReturnDate,
                                    });
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  onClick={() => {
                                    setReturnTarget(l);
                                    setReturnForm({ returnQty: l.remainingQty, condition: 'GOOD', remarks: '' });
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Return
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                </TabsContent>

                <TabsContent value="issues" className="mt-0">
                {profile.issueHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border/70 p-6 text-center text-muted-foreground">No issue history recorded.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border/60 max-h-[320px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Slip #</th>
                          <th className="px-3 py-2">Items</th>
                          <th className="px-3 py-2">Purpose</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {profile.issueHistory.map((ih) => (
                          <tr key={ih.id}>
                            <td className="px-3 py-2.5 font-mono font-semibold text-[#0C7C49] whitespace-nowrap">{ih.issueNo}</td>
                            <td className="px-3 py-2.5">
                              {ih.lines?.map((x) => `${x.item?.name} (${Number(x.issuedQty)})${x.serialNumber ? ` [${x.serialNumber}]` : ''}`).join(', ')}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground">{ih.purpose || 'Office Work'}</td>
                            <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{formatDate(ih.issueDate)}</td>
                            <td className="px-3 py-2.5">
                              <Badge variant="outline">{ih.employeeAcknowledged ? 'Acknowledged' : 'Issued'}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </TabsContent>

                <TabsContent value="returns" className="mt-0">
                {profile.returnHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border/70 p-6 text-center text-muted-foreground">No returns recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border/60 max-h-[320px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Return #</th>
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2">Accepted / Damaged / Lost</th>
                          <th className="px-3 py-2">Condition</th>
                          <th className="px-3 py-2">Returned On</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {profile.returnHistory.map((rh) => (
                          <tr key={rh.id}>
                            <td className="px-3 py-2.5 font-mono font-semibold text-[#0C7C49] whitespace-nowrap">{rh.returnNo}</td>
                            <td className="px-3 py-2.5 font-medium">{rh.item?.name}</td>
                            <td className="px-3 py-2.5">{Number(rh.acceptedQty)} / {Number(rh.damagedQty)} / {Number(rh.missingQty || 0)}</td>
                            <td className="px-3 py-2.5"><Badge variant="outline">{rh.condition}</Badge></td>
                            <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{formatDate(rh.returnDate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(returnTarget)} onOpenChange={(v) => { if (!v) setReturnTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Return Item</DialogTitle></DialogHeader>
          {returnTarget && (
            <form onSubmit={handleQuickReturn} className="space-y-3">
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{returnTarget.item?.name}</span> ({returnTarget.issueNo})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    min="1"
                    max={returnTarget.remainingQty}
                    value={returnForm.returnQty}
                    onChange={(e) => setReturnForm({ ...returnForm, returnQty: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Condition *</Label>
                  <Select value={returnForm.condition} onChange={(e) => setReturnForm({ ...returnForm, condition: e.target.value })}>
                    <option value="GOOD">Good</option>
                    <option value="DAMAGED">Damaged</option>
                    <option value="NEEDS_REPAIR">Needs Repair</option>
                    <option value="LOST">Lost</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Remarks</Label>
                <Input
                  value={returnForm.remarks}
                  onChange={(e) => setReturnForm({ ...returnForm, remarks: e.target.value })}
                  placeholder="Add return notes (optional)"
                  maxLength={200}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setReturnTarget(null)}>Cancel</Button>
                <Button type="submit">Confirm</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editLineTarget)} onOpenChange={(open) => { if (!open) setEditLineTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit Assigned Item</DialogTitle></DialogHeader>
          {editLineTarget && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingEditLine(true);
                try {
                  await inventoryApi.updateIssueLine(editLineTarget.id, {
                    itemName: editLineForm.itemName,
                    serialNumber: editLineForm.serialNumber,
                    purpose: editLineForm.purpose,
                    issuedQty: Number(editLineForm.issuedQty),
                    expectedReturnDate: editLineForm.noReturnDate ? null : (editLineForm.expectedReturnDate || null),
                    noReturnDate: Boolean(editLineForm.noReturnDate),
                  });
                  toast({ title: 'Assigned item updated everywhere', variant: 'success' });
                  setEditLineTarget(null);
                  await load();
                  if (profile?.employee?.id) await openProfile(profile.employee.id);
                } catch (err) {
                  toast({ title: 'Update failed', description: err.message, variant: 'error' });
                } finally {
                  setSavingEditLine(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <Label>Item Name *</Label>
                <Input
                  value={editLineForm.itemName}
                  onChange={(e) => setEditLineForm({ ...editLineForm, itemName: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Serial Number</Label>
                  <Input
                    value={editLineForm.serialNumber}
                    onChange={(e) => setEditLineForm({ ...editLineForm, serialNumber: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    min="1"
                    value={editLineForm.issuedQty}
                    onChange={(e) => setEditLineForm({ ...editLineForm, issuedQty: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div>
                <Label>Setup / Purpose Label</Label>
                <Input
                  value={editLineForm.purpose}
                  onChange={(e) => setEditLineForm({ ...editLineForm, purpose: e.target.value })}
                  placeholder="e.g. Computer Setup 2"
                />
              </div>
              <div>
                <Label>Expected Return Date</Label>
                <Input
                  type="date"
                  disabled={editLineForm.noReturnDate}
                  value={editLineForm.expectedReturnDate}
                  onChange={(e) => setEditLineForm({ ...editLineForm, expectedReturnDate: e.target.value })}
                />
                <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editLineForm.noReturnDate}
                    onChange={(e) => setEditLineForm({ ...editLineForm, noReturnDate: e.target.checked, expectedReturnDate: e.target.checked ? '' : editLineForm.expectedReturnDate })}
                  />
                  No Return Date (Permanent)
                </label>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Changes automatically sync to Stock Management, Items Catalogue, Categories, and Reports.
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditLineTarget(null)}>Cancel</Button>
                <Button type="submit" disabled={savingEditLine}>{savingEditLine ? 'Saving...' : 'Save Changes'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
