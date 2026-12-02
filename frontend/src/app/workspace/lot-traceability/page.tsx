'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  ClipboardList,
  GitBranch,
  Layers,
  Plus,
  RefreshCw,
  ShieldAlert,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'lots' | 'movements' | 'genealogy' | 'serials' | 'alerts';
type Action =
  | 'lot'
  | 'transition'
  | 'quality'
  | 'move'
  | 'fefo'
  | 'link'
  | 'serial'
  | 'serial_status'
  | 'alerts'
  | 'alert_status';

const LOT_STATUSES = ['quarantined', 'available', 'blocked', 'recalled', 'expired', 'consumed'];
const MOVEMENT_TYPES = ['receive', 'adjust_in', 'adjust_out', 'consume', 'transfer', 'quarantine', 'release', 'block', 'recall'];
const SERIAL_STATUSES = ['in_stock', 'shipped', 'sold', 'returned', 'scrapped'];

const tone = (status: string): any => {
  if (['available', 'passed', 'resolved', 'in_stock'].includes(status)) return 'default';
  if (['quarantined', 'pending', 'acknowledged', 'open', 'shipped'].includes(status)) return 'secondary';
  if (['blocked', 'recalled', 'expired', 'failed', 'critical', 'dismissed', 'scrapped'].includes(status))
    return 'destructive';
  return 'outline';
};

interface Form { [key: string]: string }
const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = (): Form => ({
  lot_number: '', product_sku: '', product_name: '', quantity: '0', uom: 'EA',
  mfg_date: '', expiry_date: '', site_code: 'MAIN', location: '', supplier_lot_ref: '',
  status: 'available', quality_status: 'passed', note: '', movement_type: 'receive',
  reference_type: '', to_site: '', product_sku_fefo: '', quantity_fefo: '1',
  parent_lot_id: '', child_lot_id: '', link_type: 'transform', link_quantity: '1',
  serial_number: '', lot_id: '', serial_status: 'in_stock', customer_ref: '',
  warning_days: '30', critical_days: '7', alert_status: 'acknowledged',
});

export default function LotTraceabilityPage() {
  const [summary, setSummary] = useState<any>(null);
  const [lots, setLots] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [serials, setSerials] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [trace, setTrace] = useState<any>(null);
  const [fefo, setFefo] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l, m, k, se, al] = await Promise.all([
        apiGet<any>('/private/lots/summary'),
        apiGet<any[]>('/private/lots/lots'),
        apiGet<any[]>('/private/lots/movements'),
        apiGet<any[]>('/private/lots/links'),
        apiGet<any[]>('/private/lots/serials'),
        apiGet<any[]>('/private/lots/alerts'),
      ]);
      setSummary(s);
      setLots(l || []);
      setMovements(m || []);
      setLinks(k || []);
      setSerials(se || []);
      setAlerts(al || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load lot data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm({ ...emptyForm(), lot_id: id });
    setSaving(false);
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'lot':
          await apiPost('/private/lots/lots', {
            lot_number: form.lot_number,
            product_sku: form.product_sku,
            product_name: form.product_name,
            quantity: Number(form.quantity),
            uom: form.uom,
            mfg_date: form.mfg_date || undefined,
            expiry_date: form.expiry_date || undefined,
            site_code: form.site_code,
            location: form.location,
            supplier_lot_ref: form.supplier_lot_ref,
          });
          break;
        case 'transition':
          await apiPost(`/private/lots/lots/${targetId}/transition`, { status: form.status, note: form.note });
          break;
        case 'quality':
          await apiPost(`/private/lots/lots/${targetId}/quality`, { quality_status: form.quality_status });
          break;
        case 'move':
          await apiPost(`/private/lots/lots/${targetId}/move`, {
            movement_type: form.movement_type,
            quantity: Number(form.quantity),
            note: form.note,
            reference_type: form.reference_type,
            to_site: form.to_site || undefined,
          });
          break;
        case 'fefo':
          setFefo(await apiPost<any>('/private/lots/fefo/proposal', {
            product_sku: form.product_sku_fefo,
            quantity: Number(form.quantity_fefo),
          }));
          toast.success('FEFO proposal ready');
          break;
        case 'link':
          await apiPost('/private/lots/links', {
            parent_lot_id: form.parent_lot_id,
            child_lot_id: form.child_lot_id,
            link_type: form.link_type,
            quantity: Number(form.link_quantity),
          });
          break;
        case 'serial':
          await apiPost('/private/lots/serials', {
            serial_number: form.serial_number,
            lot_id: form.lot_id || form.parent_lot_id,
            customer_ref: form.customer_ref,
          });
          break;
        case 'serial_status':
          await apiPatch(`/private/lots/serials/${targetId}/status`, {
            status: form.serial_status,
            customer_ref: form.customer_ref,
          });
          break;
        case 'alerts':
          await apiPost('/private/lots/alerts/generate', {
            warning_days: Number(form.warning_days),
            critical_days: Number(form.critical_days),
          });
          break;
        case 'alert_status':
          await apiPost(`/private/lots/alerts/${targetId}/status`, { status: form.alert_status });
          break;
      }
      toast.success('Lot action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Lot action failed'));
    } finally {
      setSaving(false);
    }
  };

  const runTrace = async (id: string, direction: 'forward' | 'backward') => {
    try {
      setTrace(await apiGet<any>(`/private/lots/lots/${id}/trace/${direction}`));
      setTab('genealogy');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to trace lot'));
    }
  };

  const field = (
    key: string, label: string,
    type: 'text' | 'number' | 'date' | 'select' | 'textarea' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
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
      case 'lot':
        return (
          <>
            {field('lot_number', 'Lot number')}
            {field('product_sku', 'Product SKU')}
            {field('product_name', 'Product name')}
            {field('quantity', 'Opening quantity', 'number')}
            {field('uom', 'UOM')}
            {field('mfg_date', 'Manufacturing date', 'date')}
            {field('expiry_date', 'Expiry date', 'date')}
            {field('site_code', 'Site')}
            {field('location', 'Location')}
            {field('supplier_lot_ref', 'Supplier lot reference')}
          </>
        );
      case 'transition':
        return (
          <>
            {field('status', 'New status', 'select', LOT_STATUSES)}
            {field('note', 'Note', 'textarea')}
          </>
        );
      case 'quality':
        return field('quality_status', 'Quality status', 'select', ['pending', 'passed', 'failed']);
      case 'move':
        return (
          <>
            {field('movement_type', 'Movement type', 'select', MOVEMENT_TYPES)}
            {field('quantity', 'Quantity', 'number')}
            {field('to_site', 'To site (transfer)')}
            {field('reference_type', 'Reference type')}
            {field('note', 'Note', 'textarea')}
          </>
        );
      case 'fefo':
        return (
          <>
            {field('product_sku_fefo', 'Product SKU')}
            {field('quantity_fefo', 'Quantity required', 'number')}
          </>
        );
      case 'link':
        return (
          <>
            {field('parent_lot_id', 'Parent lot ID (UUID)')}
            {field('child_lot_id', 'Child lot ID (UUID)')}
            {field('link_type', 'Link type', 'select', ['split', 'merge', 'transform'])}
            {field('link_quantity', 'Quantity', 'number')}
          </>
        );
      case 'serial':
        return (
          <>
            {field('serial_number', 'Serial number')}
            {field('lot_id', 'Lot ID (UUID)')}
            {field('customer_ref', 'Customer reference')}
          </>
        );
      case 'serial_status':
        return (
          <>
            {field('serial_status', 'Status', 'select', SERIAL_STATUSES)}
            {field('customer_ref', 'Customer reference')}
          </>
        );
      case 'alerts':
        return (
          <>
            {field('warning_days', 'Warning window (days)', 'number')}
            {field('critical_days', 'Critical window (days)', 'number')}
          </>
        );
      case 'alert_status':
        return field('alert_status', 'Status', 'select', ['acknowledged', 'dismissed', 'resolved', 'open']);
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    lot: 'Register a lot', transition: 'Change lot status', quality: 'Set quality status',
    move: 'Post a lot movement', fefo: 'FEFO allocation proposal', link: 'Add genealogy link',
    serial: 'Register a serial number', serial_status: 'Update serial status',
    alerts: 'Generate lot alerts', alert_status: 'Update alert status',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'lots', label: 'Lots', icon: <Boxes className="h-4 w-4" /> },
    { id: 'movements', label: 'Ledger', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'genealogy', label: 'Genealogy', icon: <GitBranch className="h-4 w-4" /> },
    { id: 'serials', label: 'Serials', icon: <Layers className="h-4 w-4" /> },
    { id: 'alerts', label: 'Alerts', icon: <AlertTriangle className="h-4 w-4" /> },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Lot &amp; Serial Traceability</h1>
          <p className="text-muted-foreground text-sm">
            FEFO allocation, append-only lot ledger, genealogy and recall scope.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {[
          ['Lots', summary?.lot_count],
          ['On hand', summary?.total_quantity],
          ['Expiring / expired', (summary?.expiry?.warning ?? 0) + (summary?.expiry?.critical ?? 0) + (summary?.expiry?.expired ?? 0)],
          ['Open alerts', summary?.open_alerts],
          ['Serials', summary?.serial_count],
        ].map(([label, value]) => (
          <Card className="p-4" key={String(label)}>
            <div className="text-muted-foreground text-xs">{label}</div>
            {loading ? <Skeleton className="mt-2 h-6 w-20" /> : <div className="mt-1 text-lg font-semibold">{String(value ?? '—')}</div>}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button key={item.id} variant={tab === item.id ? 'default' : 'outline'} onClick={() => setTab(item.id)}>
            {item.icon}<span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      {loading ? <Skeleton className="h-64 w-full" /> : (
        <>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-3">
              <Card className="p-4">
                <h3 className="font-medium">Lot status</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(summary?.by_status ?? {}).map(([key, value]) => (
                    <Badge key={key} variant={tone(key)}>{key}: {String(value)}</Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Expiry bands</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(summary?.expiry ?? {}).map(([key, value]) => (
                    <Badge key={key} variant={tone(key)}>{key}: {String(value)}</Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Quick actions</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => open('fefo')}>FEFO proposal</Button>
                  <Button size="sm" variant="outline" onClick={() => open('alerts')}>Generate alerts</Button>
                </div>
              </Card>
              {fefo && (
                <Card className="p-4 md:col-span-3">
                  <h3 className="font-medium">FEFO proposal — {fefo.product_sku}</h3>
                  <p className="text-muted-foreground mt-2 text-sm">
                    Requested {fefo.requested} · Shortfall {fefo.shortfall}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(fefo.allocations ?? []).map((a: any) => (
                      <Badge key={a.lot_id} variant="secondary">{a.lot_id.slice(0, 8)}: {a.quantity}</Badge>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === 'lots' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Lots</h3>
                <Button size="sm" onClick={() => open('lot')}><Plus className="mr-2 h-4 w-4" /> Register lot</Button>
              </div>
              {lots.length === 0 ? (
                <EmptyState title="No lots" description="Register a lot to begin traceability." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Lot</th><th>SKU</th><th>Qty</th><th>Expiry</th>
                        <th>Days left</th><th>Status</th><th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lots.map((l) => (
                        <tr key={l.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{l.lot_number}</td>
                          <td>{l.product_sku}</td>
                          <td>{String(l.quantity)} {l.uom}</td>
                          <td>{l.expiry_date ?? '—'}</td>
                          <td>{l.days_to_expiry ?? '—'}</td>
                          <td><Badge variant={tone(l.status)}>{l.status}</Badge></td>
                          <td className="p-2">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" onClick={() => open('move', l.id)}>Move</Button>
                              <Button size="sm" variant="outline" onClick={() => open('transition', l.id)}>Status</Button>
                              <Button size="sm" variant="outline" onClick={() => open('quality', l.id)}>QC</Button>
                              <Button size="sm" variant="outline" onClick={() => void runTrace(l.id, 'forward')}>Forward</Button>
                              <Button size="sm" variant="outline" onClick={() => void runTrace(l.id, 'backward')}>Back</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'movements' && (
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Lot movement ledger</h3>
              {movements.length === 0 ? (
                <EmptyState title="No movements" description="Receipts and issues appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Movement</th><th>Type</th><th>Delta</th><th>Balance</th><th>Note</th></tr>
                    </thead>
                    <tbody>
                      {movements.slice(0, 100).map((m) => (
                        <tr key={m.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{m.movement_number}</td>
                          <td>{m.movement_type}</td>
                          <td>{String(m.quantity_delta)}</td>
                          <td>{String(m.balance_after)}</td>
                          <td className="max-w-md truncate">{m.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'genealogy' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Genealogy &amp; trace</h3>
                <Button size="sm" onClick={() => open('link')}><Plus className="mr-2 h-4 w-4" /> Add link</Button>
              </div>
              {trace && (
                <div className="mb-4 rounded-md border p-3 text-sm">
                  <div className="font-medium">Trace result — {trace.root.slice(0, 8)}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(trace.lots ?? []).map((l: any) => (
                      <Badge key={l.id} variant="secondary">{l.lot_number}: {String(l.quantity)}</Badge>
                    ))}
                  </div>
                  <p className="text-muted-foreground mt-2">
                    Serials in scope: {(trace.serials ?? []).length}
                  </p>
                </div>
              )}
              {links.length === 0 ? (
                <EmptyState title="No genealogy links" description="Link parent and child lots to enable trace." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Parent</th><th>Child</th><th>Type</th><th>Quantity</th></tr>
                    </thead>
                    <tbody>
                      {links.map((k) => (
                        <tr key={k.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{k.parent_lot_id.slice(0, 8)}</td>
                          <td className="font-mono text-xs">{k.child_lot_id.slice(0, 8)}</td>
                          <td>{k.link_type}</td>
                          <td>{String(k.quantity)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'serials' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Serial numbers</h3>
                <Button size="sm" onClick={() => open('serial')}><Plus className="mr-2 h-4 w-4" /> Register serial</Button>
              </div>
              {serials.length === 0 ? (
                <EmptyState title="No serials" description="Register serial numbers for tracked lots." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Serial</th><th>SKU</th><th>Status</th><th>Customer</th><th /></tr>
                    </thead>
                    <tbody>
                      {serials.map((s) => (
                        <tr key={s.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{s.serial_number}</td>
                          <td>{s.product_sku}</td>
                          <td><Badge variant={tone(s.status)}>{s.status}</Badge></td>
                          <td>{s.customer_ref || '—'}</td>
                          <td className="p-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => open('serial_status', s.id)}>Update</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'alerts' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Lot alerts</h3>
                <Button size="sm" onClick={() => open('alerts')}><ShieldAlert className="mr-2 h-4 w-4" /> Generate alerts</Button>
              </div>
              {alerts.length === 0 ? (
                <EmptyState title="No alerts" description="Generate expiry and quarantine alerts." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Alert</th><th>Lot</th><th>Type</th><th>Days</th><th>Status</th><th /></tr>
                    </thead>
                    <tbody>
                      {alerts.map((a) => (
                        <tr key={a.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{a.alert_number}</td>
                          <td>{a.lot_number}</td>
                          <td>{a.alert_type}</td>
                          <td>{a.days_to_expiry ?? '—'}</td>
                          <td><Badge variant={tone(a.status)}>{a.status}</Badge></td>
                          <td className="p-2 text-right">
                            {a.status === 'open' && (
                              <Button size="sm" variant="outline" onClick={() => open('alert_status', a.id)}>Acknowledge</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Modal open={action !== null} onClose={() => setAction(null)} title={action ? modalTitle[action] : ''}>
        <div className="flex flex-col gap-4">
          {modalFields()}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Working…' : 'Submit'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
