'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Code2,
  Link2,
  Package,
  RefreshCw,
  Send,
  ShoppingBasket,
  Timer,
  Trash2,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'endpoints' | 'sessions' | 'returns' | 'events';
type Action =
  | 'endpoint'
  | 'session'
  | 'browse'
  | 'item'
  | 'cancel'
  | 'return'
  | 'send'
  | 'reject'
  | 'sweep'
  | 'status';

const PROTOCOLS = ['oci', 'cxml'];
const SESSION_STATUSES = ['open', 'browsing', 'returned', 'expired', 'cancelled'];
const RETURN_STATUSES = ['draft', 'sent', 'acknowledged', 'rejected'];
const TTL_OPTIONS = ['15', '30', '60', '120', '480', '1440'];

const tone = (status: string): any => {
  if (['active', 'returned', 'acknowledged', 'sent'].includes(status)) return 'default';
  if (['draft', 'open', 'browsing', 'issued'].includes(status)) return 'secondary';
  if (['suspended', 'rejected', 'expired', 'cancelled'].includes(status)) return 'destructive';
  return 'outline';
};
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

interface Form { [key: string]: string }
const emptyForm = (): Form => ({
  code: '', name: '', protocol: 'cxml', buyer_identity: '', secret_ref: '',
  return_url: '', network_id: '', from_domain: 'IndNetGlobal', to_domain: 'DUNS',
  session_ttl_minutes: '60', notes: '',
  requester_id: '', requester_name: '', cost_centre: '',
  endpoint_id: '', supplier_part_id: '', description: '', quantity: '1',
  unit_price: '', unit: 'EA', buyer_part_id: '', reason: '',
  response_note: '', status: 'active',
});

const summariseLifetime = (session: any): string => {
  const life = session?.lifetime || {};
  if (life.state === 'expired') return 'expired';
  if (life.state === 'expiring') return `expiring (${num(life.seconds_left)}s)`;
  return `live (${num(life.seconds_left)}s left)`;
};

export default function PunchoutPage() {
  const [summary, setSummary] = useState<any>(null);
  const [endpoints, setEndpoints] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [basket, setBasket] = useState<any[]>([]);
  const [payload, setPayload] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, e, ss, r, ev] = await Promise.all([
        apiGet<any>('/private/punchout/summary'),
        apiGet<any[]>('/private/punchout/endpoints?limit=200'),
        apiGet<any[]>('/private/punchout/sessions?limit=200'),
        apiGet<any[]>('/private/punchout/returns?limit=200'),
        apiGet<any[]>('/private/punchout/events?limit=200'),
      ]);
      setSummary(s);
      setEndpoints(e || []);
      setSessions(ss || []);
      setReturns(r || []);
      setEvents(ev || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load punchout data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadBasket = async (sessionId: string) => {
    try {
      const rows = await apiGet<any[]>(`/private/punchout/sessions/${sessionId}`);
      setBasket(rows || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load the basket'));
    }
  };

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
    setPayload(null);
    setBasket([]);
    if (id && (next === 'item' || next === 'browse')) void loadBasket(id);
  };

  const close = () => {
    setAction(null);
    setTargetId('');
    setPayload(null);
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'endpoint':
          await apiPost('/private/punchout/endpoints', {
            code: form.code,
            name: form.name,
            protocol: form.protocol,
            buyer_identity: form.buyer_identity,
            secret_ref: form.secret_ref,
            return_url: form.return_url,
            network_id: form.network_id,
            from_domain: form.from_domain,
            to_domain: form.to_domain,
            session_ttl_minutes: Number(form.session_ttl_minutes),
            notes: form.notes,
          });
          break;
        case 'session':
          await apiPost('/private/punchout/sessions', {
            endpoint_id: form.endpoint_id,
            requester_id: form.requester_id,
            requester_name: form.requester_name,
            cost_centre: form.cost_centre,
          });
          break;
        case 'browse':
          await apiPost(`/private/punchout/sessions/${targetId}/browse`, {});
          break;
        case 'item':
          await apiPost(`/private/punchout/sessions/${targetId}/items`, {
            supplier_part_id: form.supplier_part_id,
            description: form.description,
            quantity: Number(form.quantity),
            unit_price: Number(form.unit_price),
            unit: form.unit,
            buyer_part_id: form.buyer_part_id,
          });
          break;
        case 'cancel':
          await apiPost(`/private/punchout/sessions/${targetId}/cancel`, {
            reason: form.reason,
          });
          break;
        case 'return':
          await apiPost(`/private/punchout/sessions/${targetId}/return`, {});
          break;
        case 'send':
          await apiPost(`/private/punchout/returns/${targetId}/send`, {});
          break;
        case 'reject':
          await apiPatch(`/private/punchout/returns/${targetId}/status`, {
            status: 'rejected',
            response_note: form.response_note,
          });
          break;
        case 'status':
          await apiPatch(`/private/punchout/endpoints/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'sweep':
          await apiPost('/private/punchout/sweep-expired', {});
          break;
      }
      toast.success('Action completed');
      close();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const viewReturn = async (id: string) => {
    try {
      const row = await apiGet<any>(`/private/punchout/returns/${id}`);
      setPayload(row);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load the return payload'));
    }
  };

  const viewBasket = async (sessionId: string) => {
    open('item', sessionId);
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' | 'password' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="font-medium text-slate-700">{label}</span>
      {type === 'select' ? (
        <Select
          value={form[key] ?? ''}
          onChange={(event: any) =>
            setForm((prev) => ({ ...prev, [key]: event.target.value }))
          }
        >
          <option value="">Select...</option>
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea
          value={form[key] ?? ''}
          onChange={(event: any) =>
            setForm((prev) => ({ ...prev, [key]: event.target.value }))
          }
        />
      ) : (
        <Input
          type={type === 'password' ? 'password' : type}
          value={form[key] ?? ''}
          onChange={(event: any) =>
            setForm((prev) => ({ ...prev, [key]: event.target.value }))
          }
        />
      )}
    </label>
  );

  const activeEndpointId = endpoints.find((e) => e.status === 'active')?.id ?? '';

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Punchout & e-Procurement</h1>
          <p className="text-sm text-slate-500">
            Buyer punchout endpoints, catalogue session lifetime, baskets and protocol return payloads.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => open('sweep')}>
            <RefreshCw className="mr-1 h-4 w-4" /> Sweep expired
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-4 w-4" /> Refresh
          </Button>
          <Button size="sm" onClick={() => open('endpoint')}>
            <Link2 className="mr-1 h-4 w-4" /> New endpoint
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-24" />)}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs uppercase text-slate-500">Active endpoints</p>
            <p className="mt-1 text-2xl font-semibold">{num(summary?.endpoints?.active)}</p>
            <p className="text-xs text-slate-400">of {num(summary?.endpoints?.total)} configured</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase text-slate-500">Live sessions</p>
            <p className="mt-1 text-2xl font-semibold">{num(summary?.sessions?.live)}</p>
            <p className="text-xs text-slate-400">
              return rate {num(summary?.sessions?.return_rate_pct)}%
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase text-slate-500">Accepted return value</p>
            <p className="mt-1 text-2xl font-semibold">
              {money(summary?.returns?.accepted_value)}
            </p>
            <p className="text-xs text-slate-400">{num(summary?.returns?.accepted_count)} returns</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase text-slate-500">Basket lines</p>
            <p className="mt-1 text-2xl font-semibold">{num(summary?.basket_rows)}</p>
            <p className="text-xs text-slate-400">
              expired {num(summary?.sessions?.expired)} / cancelled {num(summary?.sessions?.cancelled)}
            </p>
          </Card>
        </div>
      )}

      <div className="flex gap-2 border-b pb-2 text-sm">
        {(['overview', 'endpoints', 'sessions', 'returns', 'events'] as Tab[]).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setTab(entry)}
            className={`rounded px-3 py-1 capitalize ${tab === entry ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {entry}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Session mix</h2>
          <div className="grid gap-3 md:grid-cols-5">
            {SESSION_STATUSES.map((status) => (
              <div key={status} className="rounded border p-3">
                <p className="text-xs uppercase text-slate-500">{status}</p>
                <p className="text-xl font-semibold">{num(summary?.sessions?.by_status?.[status])}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Payloads are generated and stored locally. Delivery to a buyer system is a separate,
            explicit action recorded here; nothing is transmitted from this workspace.
          </p>
        </Card>
      )}

      {tab === 'endpoints' && (
        <Card className="p-0">
          {endpoints.length === 0 ? (
            <EmptyState
              title="No punchout endpoints"
              description="Register a buyer endpoint to open punchout sessions."
              action={<Button size="sm" onClick={() => open('endpoint')}>Add endpoint</Button>}
            />
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Code</th>
                  <th className="px-4 py-2">Protocol</th>
                  <th className="px-4 py-2">Buyer identity</th>
                  <th className="px-4 py-2">TTL</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {endpoints.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-4 py-2 font-medium">{row.code}</td>
                    <td className="px-4 py-2 uppercase">{row.protocol}</td>
                    <td className="px-4 py-2">{row.buyer_identity}</td>
                    <td className="px-4 py-2">{num(row.session_ttl_minutes)} min</td>
                    <td className="px-4 py-2"><Badge variant={tone(row.status)}>{row.status}</Badge></td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => open('status', row.id)}
                      >
                        <Activity className="mr-1 h-3 w-3" /> Status
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'sessions' && (
        <Card className="p-0">
          <div className="flex items-center justify-between border-b p-3">
            <h2 className="text-sm font-semibold text-slate-800">Catalogue sessions</h2>
            <Button size="sm" onClick={() => open('session')} disabled={!activeEndpointId}>
              <Timer className="mr-1 h-4 w-4" /> Open session
            </Button>
          </div>
          {sessions.length === 0 ? (
            <EmptyState title="No sessions yet" description="Open a session against an active endpoint." />
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Session</th>
                  <th className="px-4 py-2">Requester</th>
                  <th className="px-4 py-2">Lines</th>
                  <th className="px-4 py-2">Basket</th>
                  <th className="px-4 py-2">Lifetime</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-4 py-2 font-medium">{row.session_number}</td>
                    <td className="px-4 py-2">{row.requester_id || row.requester_name || '—'}</td>
                    <td className="px-4 py-2">{num(row.item_count)}</td>
                    <td className="px-4 py-2">{money(row.total_amount, row.currency)}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{summariseLifetime(row)}</td>
                    <td className="px-4 py-2"><Badge variant={tone(row.status)}>{row.status}</Badge></td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => viewBasket(row.id)}>
                          <ShoppingBasket className="h-3 w-3" />
                        </Button>
                        {['open', 'browsing'].includes(row.status) && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => open('browse', row.id)}>
                              <ArrowLeftRight className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => open('item', row.id)}>
                              <Package className="h-3 w-3" />
                            </Button>
                            <Button size="sm" onClick={() => open('return', row.id)}>
                              <Code2 className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => open('cancel', row.id)}>
                              <XCircle className="h-3 w-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'returns' && (
        <Card className="p-0">
          {returns.length === 0 ? (
            <EmptyState title="No returns yet" description="Generate a return from a basket to see payloads." />
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Return</th>
                  <th className="px-4 py-2">Protocol</th>
                  <th className="px-4 py-2">Lines</th>
                  <th className="px-4 py-2">Value</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-4 py-2 font-medium">{row.return_number}</td>
                    <td className="px-4 py-2 uppercase">{row.protocol}</td>
                    <td className="px-4 py-2">{num(row.item_count)}</td>
                    <td className="px-4 py-2">{money(row.total_amount, row.currency)}</td>
                    <td className="px-4 py-2"><Badge variant={tone(row.status)}>{row.status}</Badge></td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => void viewReturn(row.id)}>
                          <Code2 className="h-3 w-3" />
                        </Button>
                        {row.status === 'draft' && (
                          <Button size="sm" onClick={() => open('send', row.id)}>
                            <Send className="mr-1 h-3 w-3" /> Send
                          </Button>
                        )}
                        {['draft', 'sent'].includes(row.status) && (
                          <Button size="sm" variant="outline" onClick={() => open('reject', row.id)}>
                            <XCircle className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'events' && (
        <Card className="p-0">
          {events.length === 0 ? (
            <EmptyState title="No punchout events" description="Endpoint, session and return activity appears here." />
          ) : (
            <ul className="divide-y">
              {events.map((row) => (
                <li key={row.id} className="flex items-start gap-3 p-3 text-sm">
                  <Activity className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-800">{row.summary}</p>
                    <p className="text-xs text-slate-500">
                      {row.event_type} · {new Date(row.created_at).toLocaleString()}
                    </p>
                    {row.detail ? <p className="text-xs text-slate-400">{row.detail}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {action && (
        <Modal
          open
          onClose={close}
          title={
            action === 'endpoint' ? 'New punchout endpoint'
              : action === 'session' ? 'Open catalogue session'
              : action === 'browse' ? 'Browse session'
              : action === 'item' ? (targetId ? 'Basket' : 'Add basket line')
              : action === 'cancel' ? 'Cancel session'
              : action === 'return' ? 'Generate return payload'
              : action === 'send' ? 'Mark return sent'
              : action === 'reject' ? 'Reject return'
              : action === 'status' ? 'Change endpoint status'
              : 'Sweep expired sessions'
          }
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={close}>Close</Button>
              {action !== 'browse' && (
                <Button onClick={() => void submit()} disabled={saving}>
                  {saving ? 'Working…' : 'Confirm'}
                </Button>
              )}
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            {action === 'endpoint' && (
              <>
                {field('code', 'Code')}
                {field('name', 'Name')}
                {field('protocol', 'Protocol', 'select', PROTOCOLS)}
                {field('buyer_identity', 'Buyer identity')}
                {field('secret_ref', 'Secret reference', 'password')}
                {field('return_url', 'Return URL (https)')}
                {field('network_id', 'Network id')}
                {field('from_domain', 'From domain')}
                {field('to_domain', 'To domain')}
                {field('session_ttl_minutes', 'Session TTL (minutes)', 'select', TTL_OPTIONS)}
                {field('notes', 'Notes', 'textarea')}
              </>
            )}
            {action === 'session' && (
              <>
                {field('requester_id', 'Requester id')}
                {field('requester_name', 'Requester name')}
                {field('cost_centre', 'Cost centre')}
                <p className="text-xs text-slate-500">
                  The session is opened against {activeEndpointId ? 'the active endpoint' : 'an endpoint'} selected server side;
                  the correlation token is generated by the server and never reused.
                </p>
              </>
            )}
            {action === 'item' && (
              <>
                {targetId ? (
                  <div className="md:col-span-2">
                    <h3 className="mb-2 text-sm font-semibold text-slate-800">Basket lines</h3>
                    {basket.length === 0 ? (
                      <p className="text-sm text-slate-500">This basket is empty.</p>
                    ) : (
                      <ul className="divide-y rounded border">
                        {basket.map((line) => (
                          <li key={line.id} className="flex items-center justify-between p-2 text-sm">
                            <span>
                              {line.supplier_part_id} · {num(line.quantity)} @ {money(line.unit_price, line.currency)}
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                try {
                                  await apiDelete(`/private/punchout/sessions/${targetId}/items/${line.id}`);
                                  toast.success('Line removed');
                                  await loadBasket(targetId);
                                  await load();
                                } catch (error) {
                                  toast.error(apiErrorMessage(error, 'Unable to remove the line'));
                                }
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <>
                    {field('supplier_part_id', 'Supplier part id')}
                    {field('description', 'Description')}
                    {field('quantity', 'Quantity', 'number')}
                    {field('unit_price', 'Unit price', 'number')}
                    {field('unit', 'Unit of measure')}
                    {field('buyer_part_id', 'Buyer part id')}
                  </>
                )}
              </>
            )}
            {action === 'cancel' && field('reason', 'Reason', 'textarea')}
            {action === 'return' && (
              <p className="text-sm text-slate-600">
                A protocol-accurate payload is generated for the whole basket. The session moves to{' '}
                <Badge variant="secondary">returned</Badge> and can no longer be edited.
              </p>
            )}
            {action === 'send' && (
              <p className="text-sm text-slate-600">
                Records the delivery decision for this payload. The HTTP delivery itself happens outside this
                workspace and is not performed here.
              </p>
            )}
            {action === 'reject' && field('response_note', 'Response note', 'textarea')}
            {action === 'status' && (
              field('status', 'New status', 'select', ['draft', 'active', 'suspended'])
            )}
            {action === 'sweep' && (
              <p className="text-sm text-slate-600">
                Closes every session whose lifetime has elapsed and records an expiry event for each.
              </p>
            )}
          </div>
        </Modal>
      )}

      {payload && (
        <Modal
          open
          onClose={() => setPayload(null)}
          title={`Return payload ${payload.return_number ?? ''}`}
          footer={<div className="flex justify-end"><Button variant="outline" onClick={() => setPayload(null)}>Close</Button></div>}
        >
          <div className="space-y-2 text-sm">
            <p className="text-slate-600">
              {payload.protocol?.toUpperCase()} · {num(payload.item_count)} lines ·{' '}
              {money(payload.total_amount, payload.currency)} · status {payload.status}
            </p>
            {payload.response_note ? (
              <p className="text-xs text-slate-500">Note: {payload.response_note}</p>
            ) : null}
            <pre className="max-h-80 overflow-auto rounded bg-slate-900 p-3 text-xs text-slate-100">
              {payload.payload}
            </pre>
          </div>
        </Modal>
      )}
    </div>
  );
}