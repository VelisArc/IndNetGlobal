'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Boxes, ClipboardList, Package, Plus, RefreshCw, Truck } from 'lucide-react';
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

type Tab = 'overview' | 'agreements' | 'pools' | 'consumption' | 'signals' | 'settlements';
type Action = 'agreement' | 'pool' | 'receive' | 'consume' | 'adjust' | 'signal' | 'settlement';

const AGREEMENT_STATUSES = ['draft', 'active', 'suspended', 'terminated'];
const SIGNAL_STATUSES = ['sent', 'acknowledged', 'fulfilled', 'cancelled'];
const SETTLEMENT_STATUSES = ['approved', 'paid', 'disputed'];
const CONSUMPTION_SOURCES = ['production_issue', 'sales_order', 'manual', 'adjustment'];

const variant = (status: string): any => {
  if (['active', 'fulfilled', 'paid'].includes(status)) return 'default';
  if (['suspended', 'disputed', 'blocked'].includes(status)) return 'secondary';
  if (['terminated', 'cancelled', 'closed'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;

interface ActionForm {
  title: string;
  supplier_id: string;
  supplier_name: string;
  site_code: string;
  min_stock_qty: string;
  max_stock_qty: string;
  lead_time_days: string;
  tax_rate_pct: string;
  ownership_model: string;
  auto_replenishment: string;
  notes: string;
  agreement_id: string;
  product_sku: string;
  product_name: string;
  on_hand_qty: string;
  unit_cost: string;
  quantity: string;
  delta_qty: string;
  source_type: string;
  source_reference: string;
  consumed_on: string;
  period_start: string;
  period_end: string;
  status: string;
  po_reference: string;
}

const emptyForm = (): ActionForm => ({
  title: '',
  supplier_id: '',
  supplier_name: '',
  site_code: 'MAIN',
  min_stock_qty: '10',
  max_stock_qty: '100',
  lead_time_days: '7',
  tax_rate_pct: '18',
  ownership_model: 'consignment',
  auto_replenishment: 'false',
  notes: '',
  agreement_id: '',
  product_sku: '',
  product_name: '',
  on_hand_qty: '0',
  unit_cost: '0',
  quantity: '',
  delta_qty: '',
  source_type: 'manual',
  source_reference: '',
  consumed_on: today(),
  period_start: monthStart(),
  period_end: today(),
  status: '',
  po_reference: '',
});

export default function VmiPage() {
  const [summary, setSummary] = useState<any>(null);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [pools, setPools] = useState<any[]>([]);
  const [consumption, setConsumption] = useState<any[]>([]);
  const [signals, setSignals] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [selectedPool, setSelectedPool] = useState<string>('');
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState<string>('');
  const [form, setForm] = useState<ActionForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, a, p, c, g, t] = await Promise.all([
        apiGet<any>('/private/vmi/summary'),
        apiGet<any[]>('/private/vmi/agreements'),
        apiGet<any[]>('/private/vmi/pools'),
        apiGet<any[]>('/private/vmi/consumption'),
        apiGet<any[]>('/private/vmi/signals'),
        apiGet<any[]>('/private/vmi/settlements'),
      ]);
      setSummary(s);
      setAgreements(Array.isArray(a) ? a : []);
      setPools(Array.isArray(p) ? p : []);
      setConsumption(Array.isArray(c) ? c : []);
      setSignals(Array.isArray(g) ? g : []);
      setSettlements(Array.isArray(t) ? t : []);
      setSelectedPool((previous) => previous || (Array.isArray(p) ? p[0]?.id || '' : ''));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load vendor-managed inventory'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedPool) {
      setMovements([]);
      return;
    }
    apiGet<any[]>(`/private/vmi/pools/${selectedPool}/movements`)
      .then((rows) => setMovements(Array.isArray(rows) ? rows : []))
      .catch((error) => toast.error(apiErrorMessage(error, 'Failed to load stock ledger')));
  }, [selectedPool]);

  const open = (next: Action, id = '') => {
    setForm({ ...emptyForm(), agreement_id: id || agreements.find((a) => a.status === 'active')?.id || '' });
    setTargetId(id);
    setAction(next);
  };

  const close = () => {
    setAction(null);
    setTargetId('');
    setSaving(false);
  };

  const submit = async () => {
    setSaving(true);
    try {
      if (action === 'agreement') {
        await apiPost('/private/vmi/agreements', {
          title: form.title,
          supplier_id: form.supplier_id,
          supplier_name: form.supplier_name,
          site_code: form.site_code,
          ownership_model: form.ownership_model,
          min_stock_qty: Number(form.min_stock_qty),
          max_stock_qty: Number(form.max_stock_qty),
          lead_time_days: Number(form.lead_time_days),
          tax_rate_pct: Number(form.tax_rate_pct),
          auto_replenishment: form.auto_replenishment === 'true',
          notes: form.notes,
        });
      } else if (action === 'pool') {
        await apiPost('/private/vmi/pools', {
          agreement_id: form.agreement_id,
          product_sku: form.product_sku,
          product_name: form.product_name,
          site_code: form.site_code,
          on_hand_qty: Number(form.on_hand_qty),
          unit_cost: Number(form.unit_cost),
        });
      } else if (action === 'receive' || action === 'consume' || action === 'adjust') {
        const payload =
          action === 'receive'
            ? { quantity: Number(form.quantity), unit_cost: Number(form.unit_cost), reference: form.source_reference }
            : action === 'consume'
              ? {
                  quantity: Number(form.quantity),
                  source_type: form.source_type,
                  source_reference: form.source_reference,
                  consumed_on: form.consumed_on,
                  unit_cost: form.unit_cost ? Number(form.unit_cost) : undefined,
                }
              : { delta_qty: Number(form.delta_qty), reason: form.source_reference };
        await apiPost(`/private/vmi/pools/${targetId}/${action}`, payload);
      } else if (action === 'signal') {
        await apiPost(`/private/vmi/signals/${targetId}/status`, {
          status: form.status,
          po_reference: form.po_reference,
        });
      } else if (action === 'settlement') {
        if (targetId) {
          await apiPost(`/private/vmi/settlements/${targetId}/status`, { status: form.status });
        } else {
          await apiPost('/private/vmi/settlements', {
            agreement_id: form.agreement_id,
            period_start: form.period_start,
            period_end: form.period_end,
            notes: form.notes,
          });
        }
      }
      toast.success('Operation completed');
      close();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (url: string, message: string) => {
    try {
      await apiPost(url, {});
      toast.success(message);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    }
  };

  const set = (key: keyof ActionForm, value: string) => setForm((previous) => ({ ...previous, [key]: value }));

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { key: 'agreements', label: 'Agreements', icon: <ClipboardList className="h-4 w-4" /> },
    { key: 'pools', label: 'Stock Pools', icon: <Boxes className="h-4 w-4" /> },
    { key: 'consumption', label: 'Consumption', icon: <Package className="h-4 w-4" /> },
    { key: 'signals', label: 'Replenishment', icon: <Truck className="h-4 w-4" /> },
    { key: 'settlements', label: 'Settlements', icon: <ClipboardList className="h-4 w-4" /> },
  ];

  if (loading && !summary) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <Toaster richColors />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text">Vendor-Managed Inventory</h1>
          <p className="text-sm text-text-light">Supplier-owned stock, consumption settlement and min/max replenishment.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-4 w-4" /> Refresh
          </Button>
          <Button size="sm" onClick={() => open('agreement')}>
            <Plus className="mr-1 h-4 w-4" /> New agreement
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {[
          ['Agreements', summary?.agreements],
          ['Active pools', summary?.active_pools],
          ['On hand', num(summary?.on_hand_qty).toLocaleString('en-IN')],
          ['Open signals', summary?.open_signals],
          ['Unsettled draws', summary?.unsettled_consumption],
          ['Unsettled value', money(summary?.unsettled_value)],
          ['Draft settlements', summary?.draft_settlements],
        ].map(([label, value]) => (
          <Card key={String(label)} className="p-3">
            <div className="text-xs text-text-light">{label}</div>
            <div className="text-lg font-semibold text-text">{String(value ?? '—')}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium ${
              tab === item.key ? 'bg-primary-50 text-primary-700' : 'text-text-light hover:bg-surface'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Replenishment queue</h2>
            {signals.length === 0 ? (
              <EmptyState title="No replenishment signals" description="Signals appear when stock falls below contract limits." />
            ) : (
              <div className="space-y-2">
                {signals.slice(0, 8).map((signal: any) => (
                  <div key={signal.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
                    <span className="font-medium text-text">{signal.product_sku}</span>
                    <span className="text-text-light">Suggest {num(signal.suggested_qty).toLocaleString('en-IN')}</span>
                    <Badge variant={variant(signal.status)}>{signal.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Active agreements</h2>
            {agreements.filter((a: any) => a.status === 'active').length === 0 ? (
              <EmptyState title="No active agreements" description="Activate an agreement to register stock pools." />
            ) : (
              <div className="space-y-2">
                {agreements.filter((a: any) => a.status === 'active').slice(0, 8).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
                    <span className="font-medium text-text">{a.title}</span>
                    <span className="text-text-light">{a.supplier_name || 'Supplier'}</span>
                    <Badge variant={variant(a.status)}>{a.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'agreements' && (
        <Card className="overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-text">VMI agreements</h2>
            <Button size="sm" variant="outline" onClick={() => open('agreement')}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </div>
          {agreements.length === 0 ? (
            <EmptyState title="No agreements yet" description="Define a supplier, site and stock limits to begin." />
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light">
                <tr><th className="py-2">Code</th><th>Title</th><th>Supplier</th><th>Ownership</th><th>Min / Max</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {agreements.map((a: any) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs">{a.agreement_code}</td>
                    <td className="text-text">{a.title}</td>
                    <td className="text-text-light">{a.supplier_name || a.supplier_id}</td>
                    <td className="text-text-light">{a.ownership_model}</td>
                    <td className="text-text-light">{num(a.min_stock_qty)} / {num(a.max_stock_qty)}</td>
                    <td><Badge variant={variant(a.status)}>{a.status}</Badge></td>
                    <td className="text-right">
                      {AGREEMENT_STATUSES.filter((s) => s !== a.status).map((status) => (
                        <Button
                          key={status}
                          variant="ghost"
                          size="sm"
                          onClick={() => void apiPatch(`/private/vmi/agreements/${a.id}/status`, { status }).then(load).catch((e) => toast.error(apiErrorMessage(e, 'Transition failed')))}
                        >
                          {status}
                        </Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'pools' && (
        <div className="space-y-4">
          <Card className="overflow-hidden p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-text">Stock pools</h2>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => open('pool')}>
                  <Plus className="mr-1 h-4 w-4" /> Register SKU
                </Button>
                <Button size="sm" variant="outline" onClick={() => void runAction('/private/vmi/signals/generate', 'Replenishment evaluated')}>
                  Generate signals
                </Button>
              </div>
            </div>
            {pools.length === 0 ? (
              <EmptyState title="No stock pools" description="Register a SKU against an active agreement." />
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-text-light">
                  <tr><th className="py-2">SKU</th><th>Site</th><th>On hand</th><th>Reserved</th><th>Unit cost</th><th>Status</th><th /></tr>
                </thead>
                <tbody>
                  {pools.map((pool: any) => (
                    <tr key={pool.id} className="border-t border-border">
                      <td className="py-2 font-medium text-text">{pool.product_sku}</td>
                      <td className="text-text-light">{pool.site_code}</td>
                      <td className="font-medium text-text">{num(pool.on_hand_qty).toLocaleString('en-IN')}</td>
                      <td className="text-text-light">{num(pool.reserved_qty).toLocaleString('en-IN')}</td>
                      <td className="text-text-light">{money(pool.unit_cost, pool.currency)}</td>
                      <td><Badge variant={variant(pool.status)}>{pool.status}</Badge></td>
                      <td className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => { setSelectedPool(pool.id); open('consume', pool.id); }}>Consume</Button>
                        <Button variant="ghost" size="sm" onClick={() => open('receive', pool.id)}>Receive</Button>
                        <Button variant="ghost" size="sm" onClick={() => open('adjust', pool.id)}>Adjust</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Stock ledger {selectedPool ? `· ${pools.find((p: any) => p.id === selectedPool)?.product_sku || ''}` : ''}</h2>
            {movements.length === 0 ? (
              <EmptyState title="No movements" description="Receipts, consumption and adjustments are recorded here." />
            ) : (
              <div className="space-y-1">
                {movements.map((move: any) => (
                  <div key={move.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-xs">
                    <span className="font-mono text-text-light">{move.movement_number}</span>
                    <span className="text-text">{move.movement_type}</span>
                    <span className={num(move.quantity) < 0 ? 'text-danger-600' : 'text-success-600'}>{num(move.quantity)}</span>
                    <span className="text-text-light">balance {num(move.balance_after)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'consumption' && (
        <Card className="overflow-hidden p-4">
          <h2 className="mb-3 font-semibold text-text">Consumption events</h2>
          {consumption.length === 0 ? (
            <EmptyState title="No consumption recorded" description="Record a draw from a stock pool to drive settlement." />
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light">
                <tr><th className="py-2">Event</th><th>SKU</th><th>Quantity</th><th>Line cost</th><th>Source</th><th>Date</th><th>Settled</th></tr>
              </thead>
              <tbody>
                {consumption.map((event: any) => (
                  <tr key={event.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs">{event.event_number}</td>
                    <td className="text-text">{event.product_sku}</td>
                    <td className="text-text">{num(event.quantity)}</td>
                    <td className="text-text-light">{money(event.line_cost)}</td>
                    <td className="text-text-light">{event.source_type}</td>
                    <td className="text-text-light">{event.consumed_on}</td>
                    <td><Badge variant={event.settled ? 'default' : 'secondary'}>{event.settled ? 'settled' : 'open'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'signals' && (
        <Card className="overflow-hidden p-4">
          <h2 className="mb-3 font-semibold text-text">Replenishment signals</h2>
          {signals.length === 0 ? (
            <EmptyState title="No signals" description="Signals are computed from min/max stock, lead time and consumption velocity." />
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light">
                <tr><th className="py-2">Signal</th><th>SKU</th><th>Suggested</th><th>Reason</th><th>Cover</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {signals.map((signal: any) => (
                  <tr key={signal.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs">{signal.signal_number}</td>
                    <td className="text-text">{signal.product_sku}</td>
                    <td className="font-medium text-text">{num(signal.suggested_qty)}</td>
                    <td className="text-text-light">{signal.reason}</td>
                    <td className="text-text-light">{num(signal.days_of_cover)} days</td>
                    <td><Badge variant={variant(signal.status)}>{signal.status}</Badge></td>
                    <td className="text-right">
                      {SIGNAL_STATUSES.filter((s) => s !== signal.status).map((status) => (
                        <Button key={status} variant="ghost" size="sm" onClick={() => { setForm(emptyForm()); setForm((f) => ({ ...f, status })); setTargetId(signal.id); setAction('signal'); }}>
                          {status}
                        </Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'settlements' && (
        <Card className="overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-text">Consumption settlements</h2>
            <Button size="sm" onClick={() => open('settlement')}>
              <Plus className="mr-1 h-4 w-4" /> Create settlement
            </Button>
          </div>
          {settlements.length === 0 ? (
            <EmptyState title="No settlements" description="Freeze a period of unsettled consumption into a payable document." />
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light">
                <tr><th className="py-2">Number</th><th>Period</th><th>Quantity</th><th>Gross</th><th>Tax</th><th>Total</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {settlements.map((settlement: any) => (
                  <tr key={settlement.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs">{settlement.settlement_number}</td>
                    <td className="text-text-light">{settlement.period_start} → {settlement.period_end}</td>
                    <td className="text-text">{num(settlement.consumed_qty)}</td>
                    <td className="text-text-light">{money(settlement.gross_amount, settlement.currency)}</td>
                    <td className="text-text-light">{money(settlement.tax_amount, settlement.currency)}</td>
                    <td className="font-medium text-text">{money(settlement.total_amount, settlement.currency)}</td>
                    <td><Badge variant={variant(settlement.status)}>{settlement.status}</Badge></td>
                    <td className="text-right">
                      {SETTLEMENT_STATUSES.filter((s) => s !== settlement.status).map((status) => (
                        <Button key={status} variant="ghost" size="sm" onClick={() => void apiPost(`/private/vmi/settlements/${settlement.id}/status`, { status }).then(load).catch((e) => toast.error(apiErrorMessage(e, 'Transition failed')))}>
                          {status}
                        </Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Modal
        isOpen={action !== null}
        onClose={close}
        title={
          action === 'agreement' ? 'New VMI agreement'
            : action === 'pool' ? 'Register stock pool'
              : action === 'receive' ? 'Receive stock'
                : action === 'consume' ? 'Record consumption'
                  : action === 'adjust' ? 'Adjust stock'
                    : action === 'signal' ? 'Advance replenishment signal'
                      : 'Create settlement'
        }
      >
        <div className="space-y-3">
          {action === 'agreement' && (
            <>
              <Input label="Title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Consignment stock at assembly plant" />
              <Input label="Supplier ID (UUID)" value={form.supplier_id} onChange={(e) => set('supplier_id', e.target.value)} placeholder="00000000-0000-4000-8000-000000000000" />
              <Input label="Supplier name" value={form.supplier_name} onChange={(e) => set('supplier_name', e.target.value)} />
              <Input label="Site" value={form.site_code} onChange={(e) => set('site_code', e.target.value)} />
              <Select label="Ownership" value={form.ownership_model} onChange={(e) => set('ownership_model', e.target.value)} options={['consignment', 'vendor_owned', 'customer_owned'].map((v) => ({ value: v, label: v }))} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Min stock" type="number" value={form.min_stock_qty} onChange={(e) => set('min_stock_qty', e.target.value)} />
                <Input label="Max stock" type="number" value={form.max_stock_qty} onChange={(e) => set('max_stock_qty', e.target.value)} />
                <Input label="Lead time (days)" type="number" value={form.lead_time_days} onChange={(e) => set('lead_time_days', e.target.value)} />
                <Input label="Tax %" type="number" value={form.tax_rate_pct} onChange={(e) => set('tax_rate_pct', e.target.value)} />
              </div>
              <Select label="Automatic replenishment" value={form.auto_replenishment} onChange={(e) => set('auto_replenishment', e.target.value)} options={[{ value: 'true', label: 'Enabled' }, { value: 'false', label: 'Disabled' }]} />
              <Textarea label="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </>
          )}
          {action === 'pool' && (
            <>
              <Select label="Agreement" value={form.agreement_id} onChange={(e) => set('agreement_id', e.target.value)} options={agreements.filter((a: any) => a.status === 'active').map((a: any) => ({ value: a.id, label: a.title }))} />
              <Input label="SKU" value={form.product_sku} onChange={(e) => set('product_sku', e.target.value)} />
              <Input label="Product name" value={form.product_name} onChange={(e) => set('product_name', e.target.value)} />
              <Input label="Site" value={form.site_code} onChange={(e) => set('site_code', e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Initial stock" type="number" value={form.on_hand_qty} onChange={(e) => set('on_hand_qty', e.target.value)} />
                <Input label="Unit cost" type="number" value={form.unit_cost} onChange={(e) => set('unit_cost', e.target.value)} />
              </div>
            </>
          )}
          {(action === 'receive' || action === 'consume' || action === 'adjust') && (
            <>
              <div className="rounded-lg bg-surface p-3 text-sm text-text-light">Pool: {pools.find((p: any) => p.id === targetId)?.product_sku || '—'}</div>
              {action === 'adjust' ? (
                <Input label="Delta (+ / -)" type="number" value={form.delta_qty} onChange={(e) => set('delta_qty', e.target.value)} />
              ) : (
                <Input label="Quantity" type="number" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
              )}
              {action === 'consume' && (
                <>
                  <Select label="Source" value={form.source_type} onChange={(e) => set('source_type', e.target.value)} options={CONSUMPTION_SOURCES.map((v) => ({ value: v, label: v }))} />
                  <Input label="Consumed on" type="date" value={form.consumed_on} onChange={(e) => set('consumed_on', e.target.value)} />
                  <Input label="Unit cost override (optional)" type="number" value={form.unit_cost} onChange={(e) => set('unit_cost', e.target.value)} />
                </>
              )}
              {action === 'receive' && <Input label="Unit cost" type="number" value={form.unit_cost} onChange={(e) => set('unit_cost', e.target.value)} />}
              <Input label={action === 'adjust' ? 'Reason' : 'Reference'} value={form.source_reference} onChange={(e) => set('source_reference', e.target.value)} />
            </>
          )}
          {action === 'signal' && (
            <>
              <Select label="New status" value={form.status} onChange={(e) => set('status', e.target.value)} options={SIGNAL_STATUSES.map((v) => ({ value: v, label: v }))} />
              <Input label="PO reference" value={form.po_reference} onChange={(e) => set('po_reference', e.target.value)} placeholder="Required to fulfil" />
            </>
          )}
          {action === 'settlement' && (
            <>
              <Select label="Agreement" value={form.agreement_id} onChange={(e) => set('agreement_id', e.target.value)} options={agreements.map((a: any) => ({ value: a.id, label: a.title }))} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Period start" type="date" value={form.period_start} onChange={(e) => set('period_start', e.target.value)} />
                <Input label="Period end" type="date" value={form.period_end} onChange={(e) => set('period_end', e.target.value)} />
              </div>
              <Textarea label="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
