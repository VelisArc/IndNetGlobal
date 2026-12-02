'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  FileText,
  Gauge,
  Plus,
  Receipt,
  RefreshCw,
  Radio,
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

type Tab = 'overview' | 'meters' | 'events' | 'aggregates' | 'invoice-lines';
type Action =
  | 'meter'
  | 'active'
  | 'event'
  | 'batch'
  | 'recompute'
  | 'close'
  | 'generate'
  | 'line-status';

const AGGREGATIONS = ['sum', 'count', 'max', 'last', 'unique_count'];
const PERIODS = ['daily', 'weekly', 'monthly'];
const LINE_STATUSES = ['draft', 'issued', 'void'];

const tone = (status: string): any => {
  if (['active', 'issued', 'invoiced', 'open'].includes(status)) return 'default';
  if (['draft', 'closed', 'pending'].includes(status)) return 'secondary';
  if (['void', 'inactive', 'failed'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form { [key: string]: string }
const emptyForm = (): Form => ({
  meter_code: '', name: '', event_name: '', aggregation: 'sum', unit: 'units',
  billing_period: 'monthly', unit_price: '0', currency: 'INR', quota_per_period: '0',
  notes: '', active: 'true', event_id: '', meter_id: '', subject_id: '',
  subject_type: 'organization', quantity: '1', occurred_at: '', metadata: '{}',
  events: '[{"event_id":"evt-1","meter_id":"","subject_id":"","quantity":1}]',
  window_start: '', metadata_field: '', period: '', status: 'issued',
});

export default function UsageBillingPage() {
  const [summary, setSummary] = useState<any>(null);
  const [meters, setMeters] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [aggregates, setAggregates] = useState<any[]>([]);
  const [lines, setLines] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, m, e, a, l] = await Promise.all([
        apiGet<any>('/private/usage/summary'),
        apiGet<any[]>('/private/usage/meters'),
        apiGet<any[]>('/private/usage/events'),
        apiGet<any[]>('/private/usage/aggregates'),
        apiGet<any[]>('/private/usage/invoice-lines'),
      ]);
      setSummary(s);
      setMeters(m || []);
      setEvents(e || []);
      setAggregates(a || []);
      setLines(l || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load usage data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm({ ...emptyForm(), meter_id: id });
    setSaving(false);
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'meter':
          await apiPost('/private/usage/meters', {
            meter_code: form.meter_code,
            name: form.name,
            event_name: form.event_name,
            aggregation: form.aggregation,
            unit: form.unit,
            billing_period: form.billing_period,
            unit_price: Number(form.unit_price),
            currency: form.currency,
            quota_per_period: Number(form.quota_per_period),
            notes: form.notes,
          });
          break;
        case 'active':
          await apiPost(`/private/usage/meters/${targetId}/active`, { active: form.active === 'true' });
          break;
        case 'event':
          await apiPost('/private/usage/events', {
            event_id: form.event_id,
            meter_id: form.meter_id,
            subject_id: form.subject_id,
            subject_type: form.subject_type,
            quantity: Number(form.quantity),
            occurred_at: form.occurred_at || undefined,
          });
          break;
        case 'batch': {
          const parsed = JSON.parse(form.events);
          const result = await apiPost<any>('/private/usage/events/batch', { events: parsed });
          toast.info(`Accepted ${result.accepted}, duplicates ${result.duplicates}, skipped ${result.skipped}`);
          break;
        }
        case 'recompute':
          await apiPost('/private/usage/aggregates/recompute', {
            meter_id: form.meter_id,
            subject_id: form.subject_id,
            subject_type: form.subject_type,
            window_start: form.window_start || undefined,
            metadata_field: form.metadata_field || undefined,
          });
          break;
        case 'close':
          await apiPost(`/private/usage/aggregates/${targetId}/close`, {});
          break;
        case 'generate': {
          const result = await apiPost<any>('/private/usage/invoice-lines/generate', {
            meter_id: form.meter_id || undefined,
          });
          toast.info(`Generated ${result.generated} invoice lines`);
          break;
        }
        case 'line-status':
          await apiPatch(`/private/usage/invoice-lines/${targetId}/status`, { status: form.status });
          break;
      }
      toast.success('Usage action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Usage action failed'));
    } finally {
      setSaving(false);
    }
  };

  const showReport = async (period = '') => {
    try {
      setReport(await apiGet<any>(`/private/usage/report${period ? `?period=${period}` : ''}`));
      setTab('overview');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load usage report'));
    }
  };

  const field = (
    key: string, label: string,
    type: 'text' | 'number' | 'select' | 'textarea' = 'text',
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
      case 'meter':
        return (
          <>
            {field('meter_code', 'Meter code')}
            {field('name', 'Name')}
            {field('event_name', 'Event name')}
            {field('aggregation', 'Aggregation', 'select', AGGREGATIONS)}
            {field('unit', 'Unit')}
            {field('billing_period', 'Billing period', 'select', PERIODS)}
            {field('unit_price', 'Unit price', 'number')}
            {field('quota_per_period', 'Quota / period', 'number')}
            {field('currency', 'Currency')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'active':
        return field('active', 'Active', 'select', ['true', 'false']);
      case 'event':
        return (
          <>
            {field('event_id', 'Event ID (unique)')}
            {field('meter_id', 'Meter ID (UUID)')}
            {field('subject_id', 'Subject ID (UUID)')}
            {field('subject_type', 'Subject type')}
            {field('quantity', 'Quantity', 'number')}
            {field('occurred_at', 'Occurred at (ISO date, optional)')}
          </>
        );
      case 'batch':
        return field('events', 'Events (JSON array)', 'textarea');
      case 'recompute':
        return (
          <>
            {field('meter_id', 'Meter ID (UUID)')}
            {field('subject_id', 'Subject ID (UUID)')}
            {field('subject_type', 'Subject type')}
            {field('window_start', 'Window start (ISO date, optional)')}
            {field('metadata_field', 'Metadata field (optional)')}
          </>
        );
      case 'generate':
        return field('meter_id', 'Meter ID (optional UUID)');
      case 'line-status':
        return field('status', 'Status', 'select', LINE_STATUSES);
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    meter: 'New usage meter', active: 'Toggle meter status', event: 'Ingest usage event',
    batch: 'Batch ingest events', recompute: 'Recompute aggregation window',
    close: 'Close aggregate', generate: 'Generate invoice lines', 'line-status': 'Update line status',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'meters', label: 'Meters', icon: <Gauge className="h-4 w-4" /> },
    { id: 'events', label: 'Events', icon: <Radio className="h-4 w-4" /> },
    { id: 'aggregates', label: 'Aggregates', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'invoice-lines', label: 'Invoice lines', icon: <Receipt className="h-4 w-4" /> },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Usage Metering &amp; Billing</h1>
          <p className="text-muted-foreground text-sm">
            Idempotent events, quota-aware windows and rated invoice lines.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {[
          ['Meters', summary?.meter_count],
          ['Active', summary?.active_meters],
          ['Events', summary?.event_count],
          ['Aggregates', summary?.aggregate_count],
          ['Invoiced', summary?.invoiced_amount],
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
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-4">
                <h3 className="font-medium">Meter snapshot</h3>
                <div className="mt-3 space-y-2">
                  {(summary?.by_meter ?? []).map((m: any) => (
                    <div key={m.meter_code} className="flex justify-between border-b pb-2 text-sm last:border-0">
                      <span>{m.meter_code}</span>
                      <span>{m.total} / {m.quota} · overage {m.overage} · {m.amount}</span>
                    </div>
                  ))}
                  {(summary?.by_meter ?? []).length === 0 && (
                    <p className="text-muted-foreground text-sm">No meters configured yet.</p>
                  )}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Usage report</h3>
                <p className="text-muted-foreground mt-2 text-sm">
                  Total rated amount: {report?.total_amount ?? 0}
                </p>
                <Button className="mt-3" size="sm" onClick={() => void showReport()}>
                  <BarChart3 className="mr-2 h-4 w-4" /> Load report
                </Button>
                {report && (
                  <div className="mt-3 space-y-1">
                    {report.meters.map((m: any) => (
                      <div key={m.meter_code} className="flex justify-between text-sm">
                        <span>{m.meter_code}</span>
                        <span>{m.total} {m.unit} · {m.amount}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {tab === 'meters' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Usage meters</h3>
                <Button size="sm" onClick={() => open('meter')}><Plus className="mr-2 h-4 w-4" /> New meter</Button>
              </div>
              {meters.length === 0 ? (
                <EmptyState title="No meters" description="Define a meter to start recording usage." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Code</th><th>Event</th><th>Aggregation</th>
                        <th>Period</th><th>Price</th><th>Quota</th><th>Status</th><th />
                      </tr>
                    </thead>
                    <tbody>
                      {meters.map((m) => (
                        <tr key={m.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{m.meter_code}</td>
                          <td>{m.event_name}</td>
                          <td>{m.aggregation}</td>
                          <td>{m.billing_period}</td>
                          <td>{String(m.unit_price)}</td>
                          <td>{String(m.quota_per_period)}</td>
                          <td><Badge variant={tone(m.is_active ? 'active' : 'inactive')}>{m.is_active ? 'active' : 'inactive'}</Badge></td>
                          <td className="p-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => open('active', m.id)}>Toggle</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'events' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Usage events</h3>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('batch')}>Batch ingest</Button>
                  <Button size="sm" onClick={() => open('event')}><Plus className="mr-2 h-4 w-4" /> Ingest event</Button>
                </div>
              </div>
              {events.length === 0 ? (
                <EmptyState title="No events" description="Ingest a usage event to populate the ledger." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Event ID</th><th>Meter</th><th>Subject</th><th>Qty</th><th>Occurred</th></tr>
                    </thead>
                    <tbody>
                      {events.slice(0, 100).map((e) => (
                        <tr key={e.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{e.event_id}</td>
                          <td className="font-mono text-xs">{e.meter_id.slice(0, 8)}</td>
                          <td className="font-mono text-xs">{e.subject_id.slice(0, 8)}</td>
                          <td>{String(e.quantity)}</td>
                          <td>{e.occurred_at ? new Date(e.occurred_at).toLocaleString() : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'aggregates' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Aggregation windows</h3>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('recompute')}>Recompute</Button>
                  <Button size="sm" onClick={() => open('generate')}><FileText className="mr-2 h-4 w-4" /> Generate lines</Button>
                </div>
              </div>
              {aggregates.length === 0 ? (
                <EmptyState title="No aggregates" description="Recompute a window to materialise usage." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Period</th><th>Meter</th><th>Total</th>
                        <th>Overage</th><th>Rated</th><th>Status</th><th />
                      </tr>
                    </thead>
                    <tbody>
                      {aggregates.map((a) => (
                        <tr key={a.id} className="border-t">
                          <td className="p-2">{a.period_label}</td>
                          <td className="font-mono text-xs">{a.meter_id.slice(0, 8)}</td>
                          <td>{String(a.total_quantity)}</td>
                          <td>{String(a.overage_quantity)}</td>
                          <td>{String(a.rated_amount)}</td>
                          <td><Badge variant={tone(a.status)}>{a.status}</Badge></td>
                          <td className="p-2 text-right">
                            {a.status === 'open' && (
                              <Button size="sm" variant="outline" onClick={() => open('close', a.id)}>Close</Button>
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

          {tab === 'invoice-lines' && (
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Rated invoice lines</h3>
              {lines.length === 0 ? (
                <EmptyState title="No invoice lines" description="Generate draft lines from closed windows." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Line</th><th>Period</th><th>Quantity</th>
                        <th>Unit price</th><th>Amount</th><th>Status</th><th />
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((l) => (
                        <tr key={l.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{l.line_number}</td>
                          <td>{l.period_label}</td>
                          <td>{String(l.quantity)}</td>
                          <td>{String(l.unit_price)}</td>
                          <td>{String(l.amount)} {l.currency}</td>
                          <td><Badge variant={tone(l.status)}>{l.status}</Badge></td>
                          <td className="p-2 text-right">
                            {l.status === 'draft' && (
                              <Button size="sm" variant="outline" onClick={() => open('line-status', l.id)}>Issue</Button>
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
