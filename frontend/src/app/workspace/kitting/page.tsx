'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  CheckCircle2,
  CirclePlus,
  ClipboardList,
  Layers,
  Play,
  RefreshCw,
  Trash2,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'kits' | 'components' | 'assemblies' | 'events';
type Action =
  | 'kit'
  | 'activate'
  | 'component'
  | 'remove_component'
  | 'availability'
  | 'assembly'
  | 'start'
  | 'complete'
  | 'cancel';

const KIT_STATUSES = ['draft', 'active', 'inactive'];
const PRICING_MODES = ['fixed', 'sum_components', 'discount_pct'];
const ASSEMBLY_STATUSES = ['draft', 'in_progress', 'completed', 'cancelled'];

const tone = (status: string): any => {
  if (['active', 'completed'].includes(status)) return 'default';
  if (['draft', 'in_progress'].includes(status)) return 'secondary';
  if (['cancelled', 'inactive'].includes(status)) return 'destructive';
  return 'outline';
};
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

interface Form { [key: string]: string }
const emptyForm = (): Form => ({
  code: '', name: '', description: '', pricing_mode: 'sum_components',
  fixed_price: '0', discount_pct: '0', currency: 'INR', uom: 'EA',
  component_sku: '', component_name: '', quantity: '1', wastage_pct: '0',
  optional: 'false', unit_cost: '0', build_qty: '1', stock: '',
});

export default function KittingPage() {
  const [summary, setSummary] = useState<any>(null);
  const [kits, setKits] = useState<any[]>([]);
  const [components, setComponents] = useState<any[]>([]);
  const [assemblies, setAssemblies] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [availability, setAvailability] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, k, a, e] = await Promise.all([
        apiGet<any>('/private/kitting/summary'),
        apiGet<any[]>('/private/kitting/kits'),
        apiGet<any[]>('/private/kitting/assemblies'),
        apiGet<any[]>('/private/kitting/events'),
      ]);
      setSummary(s);
      setKits(k || []);
      setAssemblies(a || []);
      setEvents(e || []);
      if (!selectedKit && k && k.length > 0) setSelectedKit(k[0].id);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load kitting data'));
    } finally {
      setLoading(false);
    }
  }, [selectedKit]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedKit) {
      setComponents([]);
      return;
    }
    apiGet<any[]>(`/private/kitting/kits/${selectedKit}/components`)
      .then((rows) => setComponents(rows || []))
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load components')));
  }, [selectedKit]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setAvailability(null);
    setSaving(false);
  };

  const parseStock = (): Record<string, number> => {
    const stock: Record<string, number> = {};
    for (const line of form.stock.split(/[\n,]/)) {
      const match = line.trim().match(/^([^:=]+)[:=]\s*([\d.]+)$/);
      if (match) stock[match[1].trim()] = Number(match[2]);
    }
    return stock;
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'kit':
          await apiPost('/private/kitting/kits', {
            code: form.code,
            name: form.name,
            description: form.description,
            pricing_mode: form.pricing_mode,
            fixed_price: Number(form.fixed_price),
            discount_pct: Number(form.discount_pct),
            currency: form.currency,
            uom: form.uom,
          });
          break;
        case 'activate':
          await apiPost(`/private/kitting/kits/${targetId}/status`, { status: 'active' });
          break;
        case 'component':
          await apiPost(`/private/kitting/kits/${selectedKit}/components`, {
            component_sku: form.component_sku,
            component_name: form.component_name,
            quantity: Number(form.quantity),
            wastage_pct: Number(form.wastage_pct),
            optional: form.optional === 'true',
            unit_cost: Number(form.unit_cost),
          });
          break;
        case 'remove_component':
          await apiPost(`/private/kitting/kits/${selectedKit}/components/${targetId}/remove`, {});
          break;
        case 'availability': {
          const result = await apiPost<any>(`/private/kitting/kits/${selectedKit}/availability`, {
            build_qty: Number(form.build_qty),
            stock: parseStock(),
          });
          setAvailability(result);
          break;
        }
        case 'assembly':
          await apiPost(`/private/kitting/kits/${selectedKit}/assemblies`, {
            quantity: Number(form.build_qty),
            stock: parseStock(),
          });
          break;
        case 'start':
          await apiPost(`/private/kitting/assemblies/${targetId}/start`, {});
          break;
        case 'complete':
          await apiPost(`/private/kitting/assemblies/${targetId}/complete`, {});
          break;
        case 'cancel':
          await apiPost(`/private/kitting/assemblies/${targetId}/cancel`, {});
          break;
      }
      if (action !== 'availability') {
        toast.success('Action completed');
        setAction(null);
        await load();
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: string, label: string, type: 'text' | 'number' | 'select' | 'textarea' = 'text', options: string[] = []) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ) : (
        <Input type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'kit':
        return (
          <>
            {field('code', 'Code')}
            {field('name', 'Name')}
            {field('pricing_mode', 'Pricing mode', 'select', PRICING_MODES)}
            {field('fixed_price', 'Fixed price', 'number')}
            {field('discount_pct', 'Discount %', 'number')}
            {field('currency', 'Currency')}
            {field('uom', 'Unit of measure')}
            {field('description', 'Description', 'textarea')}
          </>
        );
      case 'component':
        return (
          <>
            {field('component_sku', 'Component SKU')}
            {field('component_name', 'Component name')}
            {field('quantity', 'Quantity per kit', 'number')}
            {field('wastage_pct', 'Wastage %', 'number')}
            {field('unit_cost', 'Unit cost', 'number')}
            {field('optional', 'Optional', 'select', ['false', 'true'])}
          </>
        );
      case 'availability':
      case 'assembly':
        return (
          <>
            {field('build_qty', 'Build quantity', 'number')}
            {field('stock', 'Declared stock (SKU:qty, one per line)', 'textarea')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    kit: 'New kit',
    activate: 'Activate kit',
    component: 'Add component',
    remove_component: 'Remove component',
    availability: 'Check availability',
    assembly: 'Create assembly order',
    start: 'Start assembly',
    complete: 'Complete assembly',
    cancel: 'Cancel assembly',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'kits', label: 'Kits', icon: <Box className="h-4 w-4" /> },
    { id: 'components', label: 'Bill of materials', icon: <Layers className="h-4 w-4" /> },
    { id: 'assemblies', label: 'Assemblies', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'events', label: 'Event log', icon: <CheckCircle2 className="h-4 w-4" /> },
  ];

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => <th className="p-2 text-left font-medium" key={header}>{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length}>
              <EmptyState title="No records yet" description="Create a record to get started." />
            </td></tr>
          ) : rows.map((row, index) => <tr className="border-b last:border-0" key={index}>{row}</tr>)}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Kitting &amp; Bundles</h1>
          <p className="text-muted-foreground text-sm">
            Governed bills of material, wastage-aware feasibility and assembly execution.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
          <Button onClick={() => open('kit')}><CirclePlus className="mr-2 h-4 w-4" /> New kit</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-4"><p className="text-muted-foreground text-xs">Active kits</p><p className="text-xl font-semibold">{num(summary?.kit_counts?.active)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Components</p><p className="text-xl font-semibold">{num(summary?.component_count)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">In progress</p><p className="text-xl font-semibold">{num(summary?.assembly_counts?.in_progress)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Assembled value</p><p className="text-xl font-semibold">{money(summary?.assembled_value)}</p></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <Button key={entry.id} variant={tab === entry.id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(entry.id)}>
            {entry.icon}<span className="ml-2">{entry.label}</span>
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
      ) : (
        <Card className="p-4">
          {tab === 'overview' && (
            <div className="space-y-4">
              <h2 className="font-semibold">Assembly pipeline</h2>
              {table(['Status', 'Orders'], ASSEMBLY_STATUSES.map((status) => [
                <td className="p-2" key="status"><Badge variant={tone(status)}>{status}</Badge></td>,
                <td className="p-2" key="count">{num(summary?.assembly_counts?.[status])}</td>,
              ]))}
              <p className="text-muted-foreground text-sm">
                Availability checks use stock declared by the caller; assemblies are advisory and never post inventory receipts.
              </p>
            </div>
          )}

          {tab === 'kits' && (
            <div className="space-y-4">
              <div className="flex justify-end"><Button size="sm" onClick={() => open('kit')}><CirclePlus className="mr-2 h-4 w-4" /> New kit</Button></div>
              {table(['Code', 'Name', 'Pricing', 'Currency', 'Status', 'Actions'], kits.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="pricing">{row.pricing_mode}</td>,
                <td className="p-2" key="currency">{row.currency}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => { setSelectedKit(row.id); setTab('components'); }}>BOM</Button>
                    {row.status !== 'active' && <Button size="sm" variant="outline" onClick={() => open('activate', row.id)}>Activate</Button>}
                  </div>
                </td>,
              ]))}
            </div>
          )}

          {tab === 'components' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Select value={selectedKit} onValueChange={(value) => setSelectedKit(value)}>
                  <option value="">— select a kit —</option>
                  {kits.map((kit) => <option key={kit.id} value={kit.id}>{kit.code} — {kit.name}</option>)}
                </Select>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" disabled={!selectedKit} onClick={() => open('availability')}>Check availability</Button>
                  <Button size="sm" disabled={!selectedKit} onClick={() => open('assembly')}>New assembly</Button>
                  <Button size="sm" disabled={!selectedKit} onClick={() => open('component')}><CirclePlus className="mr-2 h-4 w-4" /> Add component</Button>
                </div>
              </div>
              {availability && (
                <div className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">Feasibility: {availability.can_build ? 'buildable' : 'short'}</p>
                  <p className="text-muted-foreground">
                    Feasible {availability.feasible_qty} · component cost {money(availability.component_cost)} ·
                    selling {money(availability.pricing?.selling_price)} · margin {money(availability.pricing?.margin)}
                  </p>
                </div>
              )}
              {table(['SKU', 'Name', 'Qty/kit', 'Wastage', 'Optional', 'Unit cost', 'Actions'], components.map((row) => [
                <td className="p-2 font-mono" key="sku">{row.component_sku}</td>,
                <td className="p-2" key="name">{row.component_name}</td>,
                <td className="p-2" key="qty">{row.quantity}</td>,
                <td className="p-2" key="waste">{row.wastage_pct}%</td>,
                <td className="p-2" key="optional">{row.optional ? 'yes' : 'no'}</td>,
                <td className="p-2" key="cost">{money(row.unit_cost)}</td>,
                <td className="p-2" key="actions">
                  <Button size="sm" variant="outline" onClick={() => open('remove_component', row.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </td>,
              ]))}
            </div>
          )}

          {tab === 'assemblies' && (
            <div className="space-y-4">
              {table(['Order', 'Kit', 'Qty', 'Feasible', 'Cost', 'Status', 'Actions'], assemblies.map((row) => [
                <td className="p-2 font-mono" key="number">{row.order_number}</td>,
                <td className="p-2" key="kit">{row.kit_code}</td>,
                <td className="p-2" key="qty">{row.quantity}</td>,
                <td className="p-2" key="feasible">{row.feasible_qty}</td>,
                <td className="p-2" key="cost">{money(row.total_cost, row.currency)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {row.status === 'draft' && <Button size="sm" variant="outline" onClick={() => open('start', row.id)}><Play className="h-3 w-3" /> Start</Button>}
                    {row.status === 'in_progress' && <Button size="sm" variant="outline" onClick={() => open('complete', row.id)}><CheckCircle2 className="h-3 w-3" /> Complete</Button>}
                    {['draft', 'in_progress'].includes(row.status) && <Button size="sm" variant="outline" onClick={() => open('cancel', row.id)}>Cancel</Button>}
                  </div>
                </td>,
              ]))}
            </div>
          )}

          {tab === 'events' && (
            table(['When', 'Type', 'Summary', 'Detail'], events.map((row) => [
              <td className="p-2" key="when">{new Date(row.created_at).toLocaleString()}</td>,
              <td className="p-2" key="type">{row.event_type}</td>,
              <td className="p-2" key="summary">{row.summary}</td>,
              <td className="p-2" key="detail">{row.detail}</td>,
            ]))
          )}
        </Card>
      )}

      <Modal isOpen={action !== null} onClose={() => setAction(null)} title={action ? modalTitle[action] : ''}>
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Submit'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
