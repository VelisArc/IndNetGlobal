'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Boxes,
  ClipboardCheck,
  CreditCard,
  Layers,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/private/order-management';

const ORDER_STATUSES = [
  'draft',
  'submitted',
  'confirmed',
  'allocated',
  'picking',
  'packed',
  'shipped',
  'delivered',
  'invoiced',
  'closed',
  'on_hold',
  'cancelled',
];

/** Legal lifecycle moves offered by the UI; the backend remains the authority. */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ['submit', 'cancel'],
  submitted: ['confirm', 'cancel'],
  confirmed: ['allocate', 'hold', 'cancel'],
  allocated: ['hold', 'cancel'],
  picking: ['hold', 'cancel'],
  packed: ['ship', 'hold', 'cancel'],
  shipped: ['deliver', 'cancel'],
  delivered: ['invoice', 'cancel'],
  invoiced: ['close'],
  on_hold: ['resume', 'cancel'],
  closed: [],
  cancelled: [],
};

const WAVE_STATUSES = [
  'planned',
  'released',
  'picking',
  'picked',
  'packed',
  'shipped',
  'closed',
  'cancelled',
];

const RETURN_STATUSES = [
  'requested',
  'authorized',
  'in_transit',
  'received',
  'inspected',
  'closed',
  'rejected',
  'cancelled',
];

const RETURN_DISPOSITIONS = [
  'pending',
  'refund',
  'replace',
  'repair',
  'return_to_stock',
  'reject',
];

const CHANNELS = ['portal', 'sales', 'api', 'partner', 'mobile'];
const PRIORITIES = ['standard', 'expedited', 'critical'];

type TabId = 'orders' | 'waves' | 'returns' | 'credit';

interface Summary {
  total_orders: number;
  total_value: number;
  open_value: number;
  by_status: Record<string, { count: number; value: number }>;
  returns_open: number;
  waves_open: number;
}

interface Order {
  id: string;
  order_number: string;
  customer_id: string | null;
  customer_name: string;
  channel: string;
  status: string;
  priority: string;
  currency: string;
  grand_total: number;
  payment_terms: string;
  incoterms: string | null;
  requested_delivery_date: string | null;
  promised_delivery_date: string | null;
  created_at: string;
  lines?: any[];
  events?: any[];
}

interface Wave {
  id: string;
  wave_number: string;
  status: string;
  order_count: number;
  total_units: number;
  warehouse_id: string | null;
  planned_ship_date: string | null;
  created_at: string;
}

interface CustomerReturn {
  id: string;
  rma_number: string;
  order_id: string | null;
  order_number: string | null;
  customer_name: string;
  status: string;
  disposition: string;
  reason: string | null;
  refund_amount: number | null;
  created_at: string;
}

interface CreditCheck {
  status: string;
  decision?: string;
  available_credit?: number;
  credit_limit?: number;
  outstanding?: number;
  reason?: string;
}

const money = (v: number | null | undefined) =>
  v === null || v === undefined
    ? '-'
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(v);

const statusTone = (status: string) => {
  if (['closed', 'invoiced', 'picked', 'packed', 'received', 'inspected'].includes(status)) return 'success';
  if (['cancelled', 'rejected'].includes(status)) return 'danger';
  if (['on_hold', 'requested', 'planned', 'draft'].includes(status)) return 'warning';
  return 'info';
};

export default function OrderManagementPage() {
  const [tab, setTab] = useState<TabId>('orders');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [waves, setWaves] = useState<Wave[]>([]);
  const [returns, setReturns] = useState<CustomerReturn[]>([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');

  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [shipForm, setShipForm] = useState({ carrier: '', tracking_number: '' });

  const [orderModal, setOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({
    customer_name: '',
    customer_id: '',
    channel: 'sales',
    priority: 'standard',
    currency: 'INR',
    payment_terms: 'advance',
    requested_delivery_date: '',
    notes: '',
  });
  const [orderLines, setOrderLines] = useState([
    { sku: '', description: '', quantity: '1', unit_price: '', uom: 'unit', discount_percent: '0', tax_percent: '0' },
  ]);

  const [waveModal, setWaveModal] = useState(false);
  const [waveForm, setWaveForm] = useState({ warehouse_id: '', planned_ship_date: '', order_ids: '' });

  const [returnModal, setReturnModal] = useState(false);
  const [returnForm, setReturnForm] = useState({
    order_id: '',
    customer_name: '',
    reason: '',
    disposition: 'pending',
    refund_amount: '0',
  });

  const [creditModal, setCreditModal] = useState(false);
  const [creditForm, setCreditForm] = useState({
    customer_id: '',
    customer_name: '',
    credit_limit: '0',
    outstanding_amount: '0',
    currency: 'INR',
    payment_terms: 'advance',
    notes: '',
  });
  const [creditCheck, setCreditCheck] = useState<CreditCheck | null>(null);
  const [creditCheckForm, setCreditCheckForm] = useState({ customer_id: '', order_value: '0' });

  const tabs = useMemo(
    () => [
      { id: 'orders', label: 'Orders', icon: <ClipboardCheck size={14} /> },
      { id: 'waves', label: 'Fulfilment Waves', icon: <Layers size={14} /> },
      { id: 'returns', label: 'Returns', icon: <RotateCcw size={14} /> },
      { id: 'credit', label: 'Credit Control', icon: <CreditCard size={14} /> },
    ],
    [],
  );

  const loadSummary = useCallback(async () => {
    const data = await apiGet<Summary>(`${BASE}/summary`);
    setSummary(data);
  }, []);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams({ limit: '200' });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (channelFilter !== 'all') params.set('channel', channelFilter);
    const data = await apiGet<{ orders: Order[]; total: number }>(`${BASE}/orders?${params.toString()}`);
    setOrders(data?.orders || []);
  }, [statusFilter, channelFilter]);

  const loadWaves = useCallback(async () => {
    const data = await apiGet<{ waves: Wave[] } | Wave[]>(`${BASE}/waves`);
    setWaves(Array.isArray(data) ? data : data?.waves || []);
  }, []);

  const loadReturns = useCallback(async () => {
    const data = await apiGet<{ returns: CustomerReturn[] } | CustomerReturn[]>(`${BASE}/returns`);
    setReturns(Array.isArray(data) ? data : data?.returns || []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadSummary(), loadOrders(), loadWaves(), loadReturns()]);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load order desk'));
    } finally {
      setLoading(false);
    }
  }, [loadSummary, loadOrders, loadWaves, loadReturns]);

  useEffect(() => {
    void load();
  }, [load]);

  const openOrder = async (order: Order) => {
    setDetailOrder(order);
    setShipForm({ carrier: '', tracking_number: '' });
    setDetailLoading(true);
    try {
      const [detail, events] = await Promise.all([
        apiGet<Order>(`${BASE}/orders/${order.id}`),
        apiGet<{ events: any[] } | any[]>(`${BASE}/orders/${order.id}/events`),
      ]);
      setDetailOrder({
        ...detail,
        events: Array.isArray(events) ? events : events?.events || [],
      });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load order detail'));
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const transitionOrder = async (orderId: string, action: string, body?: Record<string, any>) => {
    await runAction(async () => {
      await apiPost(`${BASE}/orders/${orderId}/${action}`, body || {});
    }, `Order ${action} completed`);
  };

  const createOrder = async () => {
    if (!orderForm.customer_name.trim()) {
      toast.error('Customer name is required');
      return;
    }
    const lines = orderLines
      .filter((l) => l.sku.trim() && Number(l.quantity) > 0)
      .map((l) => ({
        sku: l.sku.trim(),
        description: l.description || l.sku,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price) || 0,
        uom: l.uom || 'unit',
        discount_percent: Number(l.discount_percent) || 0,
        tax_percent: Number(l.tax_percent) || 0,
      }));
    if (lines.length === 0) {
      toast.error('Add at least one line with a SKU and quantity');
      return;
    }
    await runAction(async () => {
      const body: Record<string, any> = {
        customer_name: orderForm.customer_name.trim(),
        channel: orderForm.channel,
        priority: orderForm.priority,
        currency: orderForm.currency,
        payment_terms: orderForm.payment_terms,
        lines,
        notes: orderForm.notes || undefined,
      };
      if (orderForm.customer_id.trim()) body.customer_id = orderForm.customer_id.trim();
      if (orderForm.requested_delivery_date) {
        body.requested_delivery_date = orderForm.requested_delivery_date;
      }
      await apiPost(`${BASE}/orders`, body);
      setOrderModal(false);
      setOrderLines([{ sku: '', description: '', quantity: '1', unit_price: '', uom: 'unit', discount_percent: '0', tax_percent: '0' }]);
      setOrderForm({
        customer_name: '',
        customer_id: '',
        channel: 'sales',
        priority: 'standard',
        currency: 'INR',
        payment_terms: 'advance',
        requested_delivery_date: '',
        notes: '',
      });
    }, 'Order created');
  };

  const createWave = async () => {
    const ids = waveForm.order_ids
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0) {
      toast.error('Enter at least one order ID');
      return;
    }
    await runAction(async () => {
      await apiPost(`${BASE}/waves`, {
        order_ids: ids,
        warehouse_id: waveForm.warehouse_id || undefined,
        planned_ship_date: waveForm.planned_ship_date || undefined,
      });
      setWaveModal(false);
      setWaveForm({ warehouse_id: '', planned_ship_date: '', order_ids: '' });
    }, 'Fulfilment wave created');
  };

  const createReturn = async () => {
    if (!returnForm.customer_name.trim()) {
      toast.error('Customer name is required');
      return;
    }
    await runAction(async () => {
      const body: Record<string, any> = {
        customer_name: returnForm.customer_name.trim(),
        reason: returnForm.reason || undefined,
        disposition: returnForm.disposition,
        refund_amount: Number(returnForm.refund_amount) || 0,
      };
      if (returnForm.order_id.trim()) body.order_id = returnForm.order_id.trim();
      await apiPost(`${BASE}/returns`, body);
      setReturnModal(false);
      setReturnForm({
        order_id: '',
        customer_name: '',
        reason: '',
        disposition: 'pending',
        refund_amount: '0',
      });
    }, 'Return request created');
  };

  const saveCredit = async () => {
    if (!creditForm.customer_id.trim()) {
      toast.error('Customer ID is required');
      return;
    }
    await runAction(async () => {
      await apiPatch(`${BASE}/credit/${creditForm.customer_id.trim()}`, {
        customer_name: creditForm.customer_name || undefined,
        credit_limit: Number(creditForm.credit_limit) || 0,
        outstanding_amount: Number(creditForm.outstanding_amount) || 0,
        currency: creditForm.currency,
        payment_terms: creditForm.payment_terms,
        notes: creditForm.notes || undefined,
      });
      setCreditModal(false);
    }, 'Credit profile saved');
  };

  const runCreditCheck = async () => {
    if (!creditCheckForm.customer_id.trim()) {
      toast.error('Customer ID is required');
      return;
    }
    setBusy(true);
    try {
      const result = await apiPost<CreditCheck>(`${BASE}/credit/check`, {
        customer_id: creditCheckForm.customer_id.trim(),
        order_value: Number(creditCheckForm.order_value) || 0,
      });
      setCreditCheck(result);
      if (result?.decision) {
        const tone =
          result.decision === 'approved' ? 'success' : result.decision === 'rejected' ? 'error' : 'info';
        toast[tone === 'success' ? 'success' : tone === 'error' ? 'error' : 'info'](
          `Credit decision: ${result.decision}${result.reason ? ` — ${result.reason}` : ''}`,
        );
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Credit check failed'));
    } finally {
      setBusy(false);
    }
  };

  const renderOrders = () => (
    <div className="space-y-4">
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Total orders</div>
            <div className="text-lg font-semibold">{summary.total_orders}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Total value</div>
            <div className="text-lg font-semibold">{money(summary.total_value)}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Open value</div>
            <div className="text-lg font-semibold">{money(summary.open_value)}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Open waves / returns</div>
            <div className="text-lg font-semibold">
              {summary.waves_open} / {summary.returns_open}
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="all">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </Select>
        <Select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} className="w-40">
          <option value="all">All channels</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
        <Button variant="outline" onClick={() => void loadOrders()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
        <Button onClick={() => setOrderModal(true)}>
          <Plus size={14} className="mr-2" /> New order
        </Button>
        <Button variant="outline" onClick={() => setWaveModal(true)}>
          <Layers size={14} className="mr-2" /> Plan wave
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders found"
          description="Capture a customer order to start the fulfilment flow."
          action={<Button onClick={() => setOrderModal(true)}>New order</Button>}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const moves = ALLOWED_TRANSITIONS[order.status] || [];
                return (
                  <tr key={order.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-medium">{order.order_number}</td>
                    <td className="px-4 py-3">{order.customer_name}</td>
                    <td className="px-4 py-3">{order.channel}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(order.status)}>{order.status.replace(/_/g, ' ')}</Badge>
                    </td>
                    <td className="px-4 py-3">{order.priority}</td>
                    <td className="px-4 py-3 text-right">
                      {order.currency} {money(order.grand_total)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => void openOrder(order)}>Open</Button>
                        {moves.map((move) => (
                          <Button
                            key={move}
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              if (move === 'ship') {
                                setDetailOrder(order);
                                setShipForm({ carrier: '', tracking_number: '' });
                                return;
                              }
                              void transitionOrder(order.id, move);
                            }}
                          >
                            {move}
                          </Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  const renderOrderDetail = () => {
    if (!detailOrder) return null;
    const moves = ALLOWED_TRANSITIONS[detailOrder.status] || [];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{detailOrder.order_number}</h3>
            <p className="text-sm text-slate-500">
              {detailOrder.customer_name} &middot; {detailOrder.channel} &middot;{' '}
              {detailOrder.status.replace(/_/g, ' ')} &middot;{' '}
              {detailOrder.currency} {money(detailOrder.grand_total)}
            </p>
          </div>
          <div className="flex gap-2">
            {moves.map((move) => (
              <Button
                key={move}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void transitionOrder(detailOrder.id, move)}
              >
                {move}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setDetailOrder(null)}>Close</Button>
          </div>
        </div>

        {detailOrder.status === 'packed' && (
          <Card className="p-4">
            <CardTitle className="mb-3 text-sm">Ship order</CardTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs uppercase text-slate-500">Carrier</label>
                <Input
                  value={shipForm.carrier}
                  onChange={(e) => setShipForm({ ...shipForm, carrier: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs uppercase text-slate-500">Tracking number</label>
                <Input
                  value={shipForm.tracking_number}
                  onChange={(e) => setShipForm({ ...shipForm, tracking_number: e.target.value })}
                />
              </div>
            </div>
            <Button
              className="mt-3"
              disabled={busy}
              onClick={() =>
                void transitionOrder(detailOrder.id, 'ship', {
                  carrier: shipForm.carrier || undefined,
                  tracking_number: shipForm.tracking_number || undefined,
                })
              }
            >
              <Truck size={14} className="mr-2" /> Ship
            </Button>
          </Card>
        )}

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Order lines</CardTitle>
          {detailLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (detailOrder.lines || []).length === 0 ? (
            <p className="text-sm text-slate-500">No line detail loaded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2">#</th>
                    <th className="py-2">SKU</th>
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit price</th>
                    <th className="py-2 text-right">Line total</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailOrder.lines ?? []).map((line: any) => (
                    <tr key={line.id || line.line_number} className="border-t border-slate-100">
                      <td className="py-2">{line.line_number}</td>
                      <td className="py-2">{line.sku}</td>
                      <td className="py-2">{line.description}</td>
                      <td className="py-2 text-right">{line.quantity}</td>
                      <td className="py-2 text-right">{line.unit_price}</td>
                      <td className="py-2 text-right">{line.line_total}</td>
                      <td className="py-2">{line.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Event timeline</CardTitle>
          {(detailOrder.events || []).length === 0 ? (
            <p className="text-sm text-slate-500">No events recorded yet.</p>
          ) : (
            <ol className="space-y-2">
              {(detailOrder.events || []).map((event: any, idx: number) => (
                <li key={event.id || idx} className="text-sm">
                  <span className="font-medium">{event.event_type || event.type || 'event'}</span>
                  {event.from_status || event.to_status ? (
                    <span className="text-slate-500">
                      {' '}
                      ({event.from_status || '-'} → {event.to_status || '-'})
                    </span>
                  ) : null}
                  {event.notes ? <span className="text-slate-500"> — {event.notes}</span> : null}
                  {event.created_at ? (
                    <span className="ml-2 text-xs text-slate-400">
                      {new Date(event.created_at).toLocaleString()}
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    );
  };

  const renderWaves = () => (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setWaveModal(true)}>
          <Plus size={14} className="mr-2" /> Plan wave
        </Button>
      </div>
      {waves.length === 0 ? (
        <EmptyState
          title="No fulfilment waves"
          description="Group allocated orders into a wave for picking."
          action={<Button onClick={() => setWaveModal(true)}>Plan wave</Button>}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Wave</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Units</th>
                <th className="px-4 py-3">Planned ship</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {waves.map((wave) => (
                <tr key={wave.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{wave.wave_number}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(wave.status)}>{wave.status.replace(/_/g, ' ')}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">{wave.order_count}</td>
                  <td className="px-4 py-3 text-right">{wave.total_units}</td>
                  <td className="px-4 py-3">
                    {wave.planned_ship_date ? new Date(wave.planned_ship_date).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {wave.status === 'planned' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void runAction(async () => { await apiPost(`${BASE}/waves/${wave.id}/release`, {}); }, 'Wave released')}
                        >
                          release
                        </Button>
                      )}
                      {['released', 'picking', 'picked', 'packed', 'shipped'].includes(wave.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void runAction(async () => { await apiPost(`${BASE}/waves/${wave.id}/close`, {}); }, 'Wave closed')}
                        >
                          close
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  const renderReturns = () => (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setReturnModal(true)}>
          <Plus size={14} className="mr-2" /> New return
        </Button>
      </div>
      {returns.length === 0 ? (
        <EmptyState
          title="No returns"
          description="Raise a customer RMA to start the return flow."
          action={<Button onClick={() => setReturnModal(true)}>New return</Button>}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">RMA</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Disposition</th>
                <th className="px-4 py-3 text-right">Refund</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((rma) => (
                <tr key={rma.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{rma.rma_number}</td>
                  <td className="px-4 py-3">{rma.customer_name}</td>
                  <td className="px-4 py-3">{rma.order_number || '-'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(rma.status)}>{rma.status.replace(/_/g, ' ')}</Badge>
                  </td>
                  <td className="px-4 py-3">{rma.disposition?.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-right">{money(rma.refund_amount)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {rma.status === 'requested' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(async () => { await apiPost(`${BASE}/returns/${rma.id}/authorize`, {}); }, 'Return authorized')}>
                          authorize
                        </Button>
                      )}
                      {rma.status === 'authorized' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(async () => { await apiPost(`${BASE}/returns/${rma.id}/receive`, {}); }, 'Return received')}>
                          receive
                        </Button>
                      )}
                      {rma.status === 'received' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(async () => { await apiPost(`${BASE}/returns/${rma.id}/inspect`, { disposition: rma.disposition || 'pending' }); }, 'Return inspected')}>
                          inspect
                        </Button>
                      )}
                      {rma.status === 'inspected' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(async () => { await apiPost(`${BASE}/returns/${rma.id}/close`, {}); }, 'Return closed')}>
                          close
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  const renderCredit = () => (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Credit check</CardTitle>
          <div className="grid gap-3">
            <div>
              <label className="text-xs uppercase text-slate-500">Customer ID</label>
              <Input
                value={creditCheckForm.customer_id}
                onChange={(e) => setCreditCheckForm({ ...creditCheckForm, customer_id: e.target.value })}
                placeholder="Customer reference"
              />
            </div>
            <div>
              <label className="text-xs uppercase text-slate-500">Proposed order value</label>
              <Input
                type="number"
                value={creditCheckForm.order_value}
                onChange={(e) => setCreditCheckForm({ ...creditCheckForm, order_value: e.target.value })}
              />
            </div>
            <Button disabled={busy} onClick={() => void runCreditCheck()}>
              <PackageCheck size={14} className="mr-2" /> Check credit
            </Button>
            {creditCheck && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                <div className="font-medium capitalize">Decision: {creditCheck.decision || creditCheck.status}</div>
                {creditCheck.reason && <div className="mt-1 text-slate-600">{creditCheck.reason}</div>}
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-500">
                  <div>Limit {money(creditCheck.credit_limit)}</div>
                  <div>Outstanding {money(creditCheck.outstanding)}</div>
                  <div>Available {money(creditCheck.available_credit)}</div>
                </div>
              </div>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Credit profile</CardTitle>
          <div className="grid gap-3">
            <div>
              <label className="text-xs uppercase text-slate-500">Customer ID</label>
              <Input
                value={creditForm.customer_id}
                onChange={(e) => setCreditForm({ ...creditForm, customer_id: e.target.value })}
                placeholder="Customer reference (UUID)"
              />
            </div>
            <div>
              <label className="text-xs uppercase text-slate-500">Customer name</label>
              <Input
                value={creditForm.customer_name}
                onChange={(e) => setCreditForm({ ...creditForm, customer_name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs uppercase text-slate-500">Credit limit</label>
                <Input
                  type="number"
                  value={creditForm.credit_limit}
                  onChange={(e) => setCreditForm({ ...creditForm, credit_limit: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs uppercase text-slate-500">Outstanding</label>
                <Input
                  type="number"
                  value={creditForm.outstanding_amount}
                  onChange={(e) => setCreditForm({ ...creditForm, outstanding_amount: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs uppercase text-slate-500">Currency</label>
                <Input
                  value={creditForm.currency}
                  onChange={(e) => setCreditForm({ ...creditForm, currency: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs uppercase text-slate-500">Payment terms</label>
                <Input
                  value={creditForm.payment_terms}
                  onChange={(e) => setCreditForm({ ...creditForm, payment_terms: e.target.value })}
                />
              </div>
            </div>
            <Button disabled={busy} onClick={() => void saveCredit()}>Save profile</Button>
          </div>
        </Card>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Order Fulfilment & Credit Control</h1>
          <p className="text-sm text-slate-500">
            Customer order desk with server-computed totals, allocation, fulfilment waves,
            customer returns and credit control.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
      </div>

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {detailOrder ? renderOrderDetail() : (
        <>
          {tab === 'orders' && renderOrders()}
          {tab === 'waves' && renderWaves()}
          {tab === 'returns' && renderReturns()}
          {tab === 'credit' && renderCredit()}
        </>
      )}

      <Modal open={orderModal} onClose={() => setOrderModal(false)} title="New customer order">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs uppercase text-slate-500">Customer name *</label>
            <Input
              value={orderForm.customer_name}
              onChange={(e) => setOrderForm({ ...orderForm, customer_name: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Customer ID</label>
            <Input
              value={orderForm.customer_id}
              onChange={(e) => setOrderForm({ ...orderForm, customer_id: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Channel</label>
            <Select value={orderForm.channel} onChange={(e) => setOrderForm({ ...orderForm, channel: e.target.value })}>
              {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Priority</label>
            <Select value={orderForm.priority} onChange={(e) => setOrderForm({ ...orderForm, priority: e.target.value })}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Currency</label>
            <Input value={orderForm.currency} onChange={(e) => setOrderForm({ ...orderForm, currency: e.target.value })} />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Payment terms</label>
            <Input value={orderForm.payment_terms} onChange={(e) => setOrderForm({ ...orderForm, payment_terms: e.target.value })} />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Requested delivery</label>
            <Input
              type="date"
              value={orderForm.requested_delivery_date}
              onChange={(e) => setOrderForm({ ...orderForm, requested_delivery_date: e.target.value })}
            />
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium">Lines</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setOrderLines([
                  ...orderLines,
                  { sku: '', description: '', quantity: '1', unit_price: '', uom: 'unit', discount_percent: '0', tax_percent: '0' },
                ])
              }
            >
              <Plus size={12} className="mr-1" /> Add line
            </Button>
          </div>
          <div className="space-y-2">
            {orderLines.map((line, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12">
                <Input
                  className="sm:col-span-3"
                  placeholder="SKU *"
                  value={line.sku}
                  onChange={(e) => {
                    const next = [...orderLines];
                    next[idx] = { ...line, sku: e.target.value };
                    setOrderLines(next);
                  }}
                />
                <Input
                  className="sm:col-span-4"
                  placeholder="Description"
                  value={line.description}
                  onChange={(e) => {
                    const next = [...orderLines];
                    next[idx] = { ...line, description: e.target.value };
                    setOrderLines(next);
                  }}
                />
                <Input
                  className="sm:col-span-2"
                  type="number"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) => {
                    const next = [...orderLines];
                    next[idx] = { ...line, quantity: e.target.value };
                    setOrderLines(next);
                  }}
                />
                <Input
                  className="sm:col-span-3"
                  type="number"
                  placeholder="Unit price"
                  value={line.unit_price}
                  onChange={(e) => {
                    const next = [...orderLines];
                    next[idx] = { ...line, unit_price: e.target.value };
                    setOrderLines(next);
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <label className="text-xs uppercase text-slate-500">Notes</label>
          <Textarea value={orderForm.notes} onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })} />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOrderModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createOrder()}>Create order</Button>
        </div>
      </Modal>

      <Modal open={waveModal} onClose={() => setWaveModal(false)} title="Plan fulfilment wave">
        <div className="grid gap-3">
          <div>
            <label className="text-xs uppercase text-slate-500">Order IDs (comma separated)</label>
            <Textarea
              value={waveForm.order_ids}
              onChange={(e) => setWaveForm({ ...waveForm, order_ids: e.target.value })}
              placeholder="uuid-1, uuid-2"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs uppercase text-slate-500">Warehouse ID</label>
              <Input
                value={waveForm.warehouse_id}
                onChange={(e) => setWaveForm({ ...waveForm, warehouse_id: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs uppercase text-slate-500">Planned ship date</label>
              <Input
                type="date"
                value={waveForm.planned_ship_date}
                onChange={(e) => setWaveForm({ ...waveForm, planned_ship_date: e.target.value })}
              />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setWaveModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createWave()}>Create wave</Button>
        </div>
      </Modal>

      <Modal open={returnModal} onClose={() => setReturnModal(false)} title="New customer return">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs uppercase text-slate-500">Order ID</label>
            <Input
              value={returnForm.order_id}
              onChange={(e) => setReturnForm({ ...returnForm, order_id: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Customer name *</label>
            <Input
              value={returnForm.customer_name}
              onChange={(e) => setReturnForm({ ...returnForm, customer_name: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Disposition</label>
            <Select
              value={returnForm.disposition}
              onChange={(e) => setReturnForm({ ...returnForm, disposition: e.target.value })}
            >
              {RETURN_DISPOSITIONS.map((d) => <option key={d} value={d}>{d.replace(/_/g, ' ')}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Refund amount</label>
            <Input
              type="number"
              value={returnForm.refund_amount}
              onChange={(e) => setReturnForm({ ...returnForm, refund_amount: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Reason</label>
            <Textarea
              value={returnForm.reason}
              onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setReturnModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createReturn()}>Create return</Button>
        </div>
      </Modal>

      <Modal open={creditModal} onClose={() => setCreditModal(false)} title="Credit profile">
        <div className="grid gap-3">
          <div>
            <label className="text-xs uppercase text-slate-500">Customer ID *</label>
            <Input
              value={creditForm.customer_id}
              onChange={(e) => setCreditForm({ ...creditForm, customer_id: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs uppercase text-slate-500">Credit limit</label>
              <Input
                type="number"
                value={creditForm.credit_limit}
                onChange={(e) => setCreditForm({ ...creditForm, credit_limit: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs uppercase text-slate-500">Outstanding</label>
              <Input
                type="number"
                value={creditForm.outstanding_amount}
                onChange={(e) => setCreditForm({ ...creditForm, outstanding_amount: e.target.value })}
              />
            </div>
          </div>
          <Button disabled={busy} onClick={() => void saveCredit()}>Save</Button>
        </div>
      </Modal>

      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => setCreditModal(true)}>
          <Boxes size={14} className="mr-2" /> Edit a credit profile
        </Button>
      </div>
    </div>
  );
}