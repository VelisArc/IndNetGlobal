'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, AlertTriangle, ShieldAlert, Truck, Download, ClipboardList, FileText, Activity } from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost, apiPatch } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'register' | 'sds' | 'declarations' | 'zones';

const UN_NUMBER_PLACEHOLDER = 'Enter UN number (4 digits)';

const CLASS_OPTIONS = [
  { value: '1.1', label: 'Class 1.1 - Explosive (mass explosion)' },
  { value: '1.2', label: 'Class 1.2 - Explosive (projection)' },
  { value: '1.3', label: 'Class 1.3 - Explosive (fire)' },
  { value: '1.4', label: 'Class 1.4 - Explosive (minor blast)' },
  { value: '2.1', label: 'Class 2.1 - Flammable gas' },
  { value: '2.2', label: 'Class 2.2 - Non-flammable gas' },
  { value: '2.3', label: 'Class 2.3 - Toxic gas' },
  { value: '3', label: 'Class 3 - Flammable liquid' },
  { value: '4.1', label: 'Class 4.1 - Flammable solid' },
  { value: '4.2', label: 'Class 4.2 - Spontaneously combustible' },
  { value: '4.3', label: 'Class 4.3 - Dangerous when wet' },
  { value: '5.1', label: 'Class 5.1 - Oxidizer' },
  { value: '5.2', label: 'Class 5.2 - Organic peroxide' },
  { value: '6.1', label: 'Class 6.1 - Toxic substance' },
  { value: '6.2', label: 'Class 6.2 - Infectious substance' },
  { value: '7', label: 'Class 7 - Radioactive' },
  { value: '8', label: 'Class 8 - Corrosive' },
  { value: '9', label: 'Class 9 - Miscellaneous dangerous goods' },
];

const PACKING_GROUP_OPTIONS = [
  { value: 'I', label: 'Packing Group I - Great danger' },
  { value: 'II', label: 'Packing Group II - Medium danger' },
  { value: 'III', label: 'Packing Group III - Minor danger' },
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'retired', label: 'Retired' },
];

const MODE_OPTIONS = [
  { value: 'road', label: 'Road' },
  { value: 'rail', label: 'Rail' },
  { value: 'sea', label: 'Sea' },
  { value: 'air', label: 'Air' },
];

const DECLARATION_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
];

interface HazMatRegister {
  id: string;
  un_number: string;
  proper_shipping_name: string;
  hazmat_class: string;
  division: string | null;
  packing_group: string;
  labels: string[];
  emergency_phone: string | null;
  handling_instructions: string;
  status: string;
  notes: string;
  created_at: string;
  version: number;
}

interface HazMatDeclaration {
  id: string;
  declaration_code: string;
  consignment_reference: string | null;
  status: string;
  transport_mode: string;
  items: any[];
  total_quantity_kg: number;
  created_at: string;
}

interface HazMatSummary {
  registers: { total: number; active: number; retired: number };
  sds: { total: number; current: number };
  declarations: { total: number; draft: number; submitted: number };
  storage_zones: { active: number };
}

interface HazMatStorageZone {
  id: string;
  zone_code: string;
  zone_type: string;
  allowed_classes: string[];
  prohibited_classes: string[];
  max_quantity_kg: number | null;
  active: boolean;
}

export default function HazmatPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<HazMatSummary | null>(null);
  const [registers, setRegisters] = useState<HazMatRegister[]>([]);
  const [declarations, setDeclarations] = useState<HazMatDeclaration[]>([]);
  const [zones, setZones] = useState<HazMatStorageZone[]>([]);
  const [search, setSearch] = useState('');
  const [registerStatus, setRegisterStatus] = useState('');
  const [declarationStatus, setDeclarationStatus] = useState('');

  const [busy, setBusy] = useState(false);
  const [registerModal, setRegisterModal] = useState(false);
  const [declarationModal, setDeclarationModal] = useState(false);
  const [editingRegister, setEditingRegister] = useState<HazMatRegister | null>(null);

  const [registerForm, setRegisterForm] = useState({
    un_number: '',
    proper_shipping_name: '',
    hazmat_class: '3',
    division: '',
    packing_group: 'III',
    labels: [] as string[],
    emergency_phone: '',
    handling_instructions: '',
    status: 'active' as string,
    notes: '',
  });

  const [declarationForm, setDeclarationForm] = useState({
    consignment_reference: '',
    transport_mode: 'road' as string,
    items: '' as string,
    emergency_response_instructions: '',
    notes: '',
  });

  const filteredRegisters = useMemo(() => {
    const term = search.trim().toLowerCase();
    return registers.filter((r) => {
      if (registerStatus && r.status !== registerStatus) return false;
      if (!term) return true;
      return [r.un_number, r.proper_shipping_name, r.hazmat_class]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term));
    });
  }, [registers, search, registerStatus]);

  const filteredDeclarations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return declarations.filter((d) => {
      if (declarationStatus && d.status !== declarationStatus) return false;
      if (!term) return true;
      return [d.declaration_code, d.consignment_reference || '', d.transport_mode]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term));
    });
  }, [declarations, search, declarationStatus]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, regRes, declRes, zoneRes] = await Promise.allSettled([
      apiGet<HazMatSummary>('/private/hazmat/summary'),
      apiGet<HazMatRegister[]>('/private/hazmat/register'),
      apiGet<HazMatDeclaration[]>('/private/hazmat/declarations'),
      apiGet<HazMatStorageZone[]>('/private/hazmat/storage-zones'),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (regRes.status === 'fulfilled' && Array.isArray(regRes.value)) setRegisters(regRes.value);
    if (declRes.status === 'fulfilled' && Array.isArray(declRes.value)) setDeclarations(declRes.value);
    if (zoneRes.status === 'fulfilled' && Array.isArray(zoneRes.value)) setZones(zoneRes.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const createRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await apiPost<HazMatRegister>('/private/hazmat/register', {
        un_number: registerForm.un_number.trim() || undefined,
        proper_shipping_name: registerForm.proper_shipping_name.trim(),
        hazmat_class: registerForm.hazmat_class,
        division: registerForm.division.trim() || undefined,
        packing_group: registerForm.packing_group,
        labels: registerForm.labels,
        emergency_phone: registerForm.emergency_phone.trim() || undefined,
        handling_instructions: registerForm.handling_instructions.trim(),
        status: registerForm.status,
        notes: registerForm.notes.trim() || undefined,
      });
      toast.success(`Register entry ${created.un_number} created`);
      setRegisterModal(false);
      setRegisterForm({
        un_number: '', proper_shipping_name: '', hazmat_class: '3', division: '',
        packing_group: 'III', labels: [], emergency_phone: '', handling_instructions: '',
        status: 'active', notes: '',
      });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create register entry'));
    } finally {
      setBusy(false);
    }
  };

  const retireRegister = async (id: string) => {
    setBusy(true);
    try {
      await apiPost(`/private/hazmat/register/${id}/retire`, {});
      toast.success('Register entry retired');
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to retire register entry'));
    } finally {
      setBusy(false);
    }
  };

  const createDeclaration = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const items = declarationForm.items
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [unNumber, name, className, pg, qty, unit] = line.split('|').map((s) => s.trim());
          return {
            un_number: unNumber,
            proper_shipping_name: name,
            hazmat_class: className,
            packing_group: pg,
            quantity: Number(qty),
            unit: unit as 'kg' | 'l',
            mode: declarationForm.transport_mode,
          };
        });
      const created = await apiPost<HazMatDeclaration>('/private/hazmat/declarations', {
        consignment_reference: declarationForm.consignment_reference.trim() || undefined,
        transport_mode: declarationForm.transport_mode,
        items,
        emergency_response_instructions: declarationForm.emergency_response_instructions.trim() || undefined,
        notes: declarationForm.notes.trim() || undefined,
      });
      toast.success(`Declaration ${created.declaration_code} created`);
      setDeclarationModal(false);
      setDeclarationForm({ consignment_reference: '', transport_mode: 'road', items: '', emergency_response_instructions: '', notes: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create declaration'));
    } finally {
      setBusy(false);
    }
  };

  const submitDeclaration = async (id: string) => {
    setBusy(true);
    try {
      await apiPost(`/private/hazmat/declarations/${id}/submit`, {});
      toast.success('Declaration submitted');
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to submit declaration'));
    } finally {
      setBusy(false);
    }
  };

  const exportRegister = () => {
    exportCsv('hazmat-register.csv', [
      ['UN Number', 'Proper Shipping Name', 'Class', 'Division', 'Packing Group', 'Status', 'Emergency Phone'],
      ...filteredRegisters.map((r) => [
        r.un_number, r.proper_shipping_name, r.hazmat_class, r.division || '', r.packing_group, r.status, r.emergency_phone || '',
      ]),
    ]);
  };

  const exportDeclarations = () => {
    exportCsv('hazmat-declarations.csv', [
      ['Declaration Code', 'Consignment Reference', 'Status', 'Transport Mode', 'Total Quantity (kg)', 'Items', 'Created'],
      ...filteredDeclarations.map((d) => [
        d.declaration_code, d.consignment_reference || '', d.status, d.transport_mode, d.total_quantity_kg, d.items.length, d.created_at,
      ]),
    ]);
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: ShieldAlert, count: summary?.registers.total },
    { id: 'register', label: 'Dangerous Goods Register', icon: ClipboardList, count: registers.length },
    { id: 'sds', label: 'Safety Data Sheets', icon: FileText },
    { id: 'declarations', label: 'Shipping Declarations', icon: Truck, count: declarations.length },
    { id: 'zones', label: 'Storage Zones', icon: Activity, count: zones.length },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Hazardous Materials & Dangerous Goods</h2>
          <p className="mt-1 text-sm text-text-muted">
            UN dangerous goods register, SDS library, transport-mode shipping declarations and
            segregated warehouse storage zones.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void fetchAll()} leftIcon={<Activity className="h-4 w-4" />}>
            Refresh
          </Button>
          <Button variant="outline" onClick={exportRegister} leftIcon={<Download className="h-4 w-4" />}>
            Export Register
          </Button>
          <Button onClick={() => setRegisterModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Register Entry
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Register Entries</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.registers.total}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.registers.active} active · {summary.registers.retired} retired
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Safety Data Sheets</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.sds.total}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.sds.current} current version
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Declarations</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {summary.declarations.draft}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.declarations.submitted} submitted · {summary.declarations.total} total
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Active Storage Zones</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.storage_zones.active}</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setTab(entry.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === entry.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <entry.icon className="h-4 w-4" />
              {entry.label}
            </button>
          ))}
        </div>
        <input
          className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
          placeholder="Search UN number, shipping name, class…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((index) => (
            <Card key={index}><Skeleton variant="text" className="w-2/3" /></Card>
          ))}
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-4">
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">UN Number</th>
                  <th className="px-4 py-3">Proper Shipping Name</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Packing Group</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRegisters.slice(0, 10).map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-mono text-text-muted">{r.un_number}</td>
                    <td className="px-4 py-3 text-text">{r.proper_shipping_name}</td>
                    <td className="px-4 py-3 uppercase text-text-muted">{r.hazmat_class}</td>
                    <td className="px-4 py-3 text-text-muted">{r.packing_group}</td>
                    <td className="px-4 py-3"><Badge variant={r.status === 'active' ? 'success' : 'default'}>{r.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-text-muted">
            Showing {Math.min(filteredRegisters.length, 10)} of {filteredRegisters.length} register entries. Use the Register tab for the full list.
          </p>
        </div>
      ) : tab === 'register' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[200px]">
              <Select label="Status" value={registerStatus} onChange={(e) => setRegisterStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" />
            </div>
            <Button variant="outline" onClick={exportRegister} leftIcon={<Download className="h-4 w-4" />}>
              Export CSV
            </Button>
            <Button onClick={() => setRegisterModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Entry
            </Button>
          </Card>
          {filteredRegisters.length === 0 ? (
            <EmptyState icon={<AlertTriangle className="h-8 w-8 text-text-light" />} title="No dangerous goods register entries" description="Add UN-numbered materials your organisation is authorised to handle, store or transport." action={{ label: 'New Register Entry', onClick: () => setRegisterModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">UN Number</th>
                    <th className="px-4 py-3">Proper Shipping Name</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Division</th>
                    <th className="px-4 py-3">Packing Group</th>
                    <th className="px-4 py-3 text-right">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRegisters.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{r.un_number}</td>
                      <td className="px-4 py-3 text-text">{r.proper_shipping_name}</td>
                      <td className="px-4 py-3 uppercase text-text-muted">{r.hazmat_class}</td>
                      <td className="px-4 py-3 text-text-muted">{r.division || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">{r.packing_group}</td>
                      <td className="px-4 py-3 text-right"><Badge variant={r.status === 'active' ? 'success' : r.status === 'retired' ? 'default' : 'warning'}>{r.status}</Badge></td>
                      <td className="px-4 py-3">
                        {r.status !== 'retired' ? (
                          <Button size="sm" variant="outline" onClick={() => retireRegister(r.id)}>Retire</Button>
                        ) : (
                          <span className="text-xs text-text-muted">Retired</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'sds' ? (
        <div className="space-y-4">
          <EmptyState icon={<FileText className="h-8 w-8 text-text-light" />} title="Safety Data Sheet library" description="Upload and version SDS documents for each register entry. Only one SDS per register entry may be current at a time." />
        </div>
      ) : tab === 'declarations' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[200px]">
              <Select label="Status" value={declarationStatus} onChange={(e) => setDeclarationStatus(e.target.value)} options={DECLARATION_STATUS_OPTIONS} placeholder="All statuses" />
            </div>
            <Button variant="outline" onClick={exportDeclarations} leftIcon={<Download className="h-4 w-4" />}>
              Export CSV
            </Button>
            <Button onClick={() => setDeclarationModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Declaration
            </Button>
          </Card>
          {filteredDeclarations.length === 0 ? (
            <EmptyState icon={<Truck className="h-8 w-8 text-text-light" />} title="No shipping declarations" description="Create dangerous goods shipping declarations for consignments. Declarations are validated against transport-mode quantity limits before submission." action={{ label: 'New Declaration', onClick: () => setDeclarationModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Declaration Code</th>
                    <th className="px-4 py-3">Consignment Reference</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Transport Mode</th>
                    <th className="px-4 py-3 text-right">Total Qty (kg)</th>
                    <th className="px-4 py-3 text-right">Items</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDeclarations.map((d) => (
                    <tr key={d.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{d.declaration_code}</td>
                      <td className="px-4 py-3 text-text-muted">{d.consignment_reference || '—'}</td>
                      <td className="px-4 py-3"><Badge variant={d.status === 'draft' ? 'warning' : d.status === 'accepted' ? 'success' : 'default'}>{d.status}</Badge></td>
                      <td className="px-4 py-3 uppercase text-text-muted">{d.transport_mode}</td>
                      <td className="px-4 py-3 text-right">{d.total_quantity_kg}</td>
                      <td className="px-4 py-3 text-right">{d.items.length}</td>
                      <td className="px-4 py-3">
                        {d.status === 'draft' ? (
                          <Button size="sm" onClick={() => submitDeclaration(d.id)}>Submit</Button>
                        ) : (
                          <span className="text-xs text-text-muted">{d.status}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Zone Code</th>
                  <th className="px-4 py-3">Zone Type</th>
                  <th className="px-4 py-3">Allowed Classes</th>
                  <th className="px-4 py-3">Max Qty (kg)</th>
                  <th className="px-4 py-3 text-right">Active</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-semibold">{z.zone_code}</td>
                    <td className="px-4 py-3 uppercase text-text-muted">{z.zone_type}</td>
                    <td className="px-4 py-3 text-text-muted">{z.allowed_classes.join(', ') || '—'}</td>
                    <td className="px-4 py-3 text-right">{z.max_quantity_kg ?? '—'}</td>
                    <td className="px-4 py-3 text-right"><Badge variant={z.active ? 'success' : 'default'}>{z.active ? 'Active' : 'Inactive'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-text-muted">Storage zones determine which dangerous goods classes may be stored where.</p>
        </div>
      )}

      {/* Register Modal */}
      <Modal open={registerModal} onOpenChange={setRegisterModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">New Dangerous Goods Register Entry</h3>
          <form onSubmit={createRegister} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Input label="UN Number (4 digits)" placeholder="1090" value={registerForm.un_number} onChange={(e) => setRegisterForm({ ...registerForm, un_number: e.target.value })} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="Proper Shipping Name" placeholder="Acetone" value={registerForm.proper_shipping_name} onChange={(e) => setRegisterForm({ ...registerForm, proper_shipping_name: e.target.value })} required />
            </div>
            <div>
              <Select label="Danger Class" value={registerForm.hazmat_class} onValueChange={(value) => setRegisterForm({ ...registerForm, hazmat_class: value as string })} options={CLASS_OPTIONS} required />
            </div>
            <div>
              <Input label="Division" placeholder="1.1" value={registerForm.division} onChange={(e) => setRegisterForm({ ...registerForm, division: e.target.value })} />
            </div>
            <div>
              <Select label="Packing Group" value={registerForm.packing_group} onValueChange={(value) => setRegisterForm({ ...registerForm, packing_group: value as string })} options={PACKING_GROUP_OPTIONS} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Select label="Labels" placeholder="e.g. Flammable liquid" value={registerForm.labels.join(', ')} onValueChange={(value) => setRegisterForm({ ...registerForm, labels: String(value).split(',').map((s) => s.trim()).filter(Boolean) })} multiple />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="Emergency Phone" placeholder="+91 98765 43210" value={registerForm.emergency_phone} onChange={(e) => setRegisterForm({ ...registerForm, emergency_phone: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Handling Instructions" value={registerForm.handling_instructions} onChange={(e) => setRegisterForm({ ...registerForm, handling_instructions: e.target.value })} />
            </div>
            <div>
              <Select label="Status" value={registerForm.status} onValueChange={(value) => setRegisterForm({ ...registerForm, status: value as string })} options={STATUS_OPTIONS} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Notes" value={registerForm.notes} onChange={(e) => setRegisterForm({ ...registerForm, notes: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRegisterModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Create Register Entry</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Declaration Modal */}
      <Modal open={declarationModal} onOpenChange={setDeclarationModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">New Shipping Declaration</h3>
          <p className="text-xs text-text-muted mb-4">Enter one item per line: UN Number | Proper Shipping Name | Class | Packing Group | Quantity | Unit (kg|l)</p>
          <form onSubmit={createDeclaration} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Input label="Consignment Reference" placeholder="CN-2026-0001" value={declarationForm.consignment_reference} onChange={(e) => setDeclarationForm({ ...declarationForm, consignment_reference: e.target.value })} />
            </div>
            <div>
              <Select label="Transport Mode" value={declarationForm.transport_mode} onValueChange={(value) => setDeclarationForm({ ...declarationForm, transport_mode: value as string })} options={MODE_OPTIONS} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Declaration Items" placeholder="1090|Acetone|3|II|25|l\n1830|Sulphuric acid|8|II|5|l" value={declarationForm.items} onChange={(e) => setDeclarationForm({ ...declarationForm, items: e.target.value })} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Emergency Response Instructions" value={declarationForm.emergency_response_instructions} onChange={(e) => setDeclarationForm({ ...declarationForm, emergency_response_instructions: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Notes" value={declarationForm.notes} onChange={(e) => setDeclarationForm({ ...declarationForm, notes: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeclarationModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Create Declaration</Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
