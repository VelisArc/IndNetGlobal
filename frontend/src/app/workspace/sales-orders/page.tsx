'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  PackageCheck,
  Plus,
  RotateCcw,
  Send,
  Truck,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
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

const STATUSES = [
  'draft',
  'confirmed',
  'on_hold',
  'partially_shipped',
  'shipped',
  'delivered',
  'invoiced',
  'closed',
  'cancelled',
];
const RETURN_STATUSES = ['requested', 'approved', 'rejected', 'received', 'refunded', 'closed', 'cancelled'];
const CONDITIONS = ['resellable', 'quarantine', 'damaged', 'scrap'];

const statusColor = (s: string): any =>
  ({
    draft: 'secondary',
    confirmed: 'default',
    on_hold: 'secondary',
    partially_shipped: 'default',
    shipped: 'default',
    delivered: 'default',
    invoiced: 'default',
    closed: 'outline',
    cancelled: 'destructive',
    requested: 'default',
    approved: 'default',
    rejected: 'destructive',
    received: 'default',
    refunded: 'default',
  }[s] || 'secondary');

const money = (v: any) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(
    Number(v || 0),
  );

interface DraftLine {
  description: string;
  sku: string;
  item_id: string;
  quantity: string;
  unit_price: string;
  discount_percent: string;
  tax_percent: string;
}

const emptyLine = (): DraftLine => ({
  description: '',
  sku: '',
  item_id: '',
  quantity: '1',
  unit_price: '0',
  discount_percent: '0',
  tax_percent: '0',
});

export default function SalesOrdersPage() {
  const [tab, setTab] = useState<'orders' | 'returns'>('orders');
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<any>(null);
  const [status, setStatus] = useState('');
  const [customer, setCustomer] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    payment_terms: 'net_30',
    shipping_amount: '0',
    notes: '',
  });
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [actionNote, setActionNote] = useState<{ id: string; action: string; label: string } | null>(null);
  const [noteText, setNoteText] = useState('');

  const [returns, setReturns] = useState<any[]>([]);
  const [returnSummary, setReturnSummary] = useState<any>(null);
  const [returnDetail, setReturnDetail] = useState<any>(null);
  const [returnForm, setReturnForm] = useState({
    sales_order_id: '',
    reason: 'damaged',
    notes: '',
    lines: [] as Array<{ sales_order_item_id: string; quantity: string; condition: string }>,
  });

  const limit = 20;

  const loadSummary = useCallback(async () => {
    try {
      const [stats, rstats] = await Promise.all([
        apiGet('/private/sales-orders/summary'),
        apiGet('/private/sales-orders/returns/summary'),
      ]);
      setSummary(stats);
      setReturnSummary(rstats);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load sales summary');
    }
  }, []);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (customer) params.set('customer', customer);
      params.set('page', String(page));
      params.set('limit', String(limit));
      const res: any = await apiGet(`/private/sales-orders?${params.toString()}`);
      setRows(res?.items || []);
      setTotal(Number(res?.total || 0));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load sales orders');
    } finally {
      setLoading(false);
    }
  }, [status, customer, page]);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await apiGet(`/private/sales-orders/returns?limit=${limit}`);
      setReturns(res?.items || []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load returns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);
  useEffect(() => {
    if (tab === 'orders') void loadRows();
    else void loadReturns();
  }, [tab, loadRows, loadReturns]);

  const openDetail = async (id: string) => {
    try {
      setDetail(await apiGet(`/private/sales-orders/${id}`));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load order');
    }
  };

  const openReturn = async (id: string) => {
    try {
      setReturnDetail(await apiGet(`/private/sales-orders/returns/${id}`));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load return');
    }
  };

  const submitOrder = async () => {
    if (!form.customer_name.trim() || !lines.some((l) => l.description.trim())) {
      toast.error('Enter a customer and at least one line item');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/sales-orders', {
        customer_name: form.customer_name.trim(),
        customer_email: form.customer_email || undefined,
        payment_terms: form.payment_terms,
        shipping_amount: Number(form.shipping_amount || 0),
        notes: form.notes || undefined,
        items: lines
          .filter((l) => l.description.trim())
          .map((l) => ({
            description: l.description.trim(),
            sku: l.sku || undefined,
            item_id: l.item_id || undefined,
            quantity: Number(l.quantity || 0),
            unit_price: Number(l.unit_price || 0),
            discount_percent: Number(l.discount_percent || 0),
            tax_percent: Number(l.tax_percent || 0),
          })),
      });
      toast.success('Sales order created');
      setFormOpen(false);
      setLines([emptyLine()]);
      await Promise.all([loadRows(), loadSummary()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create sales order');
    } finally {
      setSaving(false);
    }
  };

  const act = async (id: string, action: string, body: any = {}) => {
    setSaving(true);
    try {
      await apiPost(`/private/sales-orders/${id}/${action}`, body);
      toast.success(`Order ${action} completed`);
      await Promise.all([loadRows(), loadSummary()]);
      if (detail?.id === id) await openDetail(id);
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action} order`);
    } finally {
      setSaving(false);
    }
  };

  const returnAct = async (id: string, action: string, body: any = {}) => {
    setSaving(true);
    try {
      await apiPost(`/private/sales-orders/returns/${id}/${action}`, body);
      toast.success(`Return ${action} completed`);
      await Promise.all([loadReturns(), loadSummary()]);
      if (returnDetail?.id === id) await openReturn(id);
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action} return`);
    } finally {
      setSaving(false);
    }
  };

  const openReturnForm = async (orderId: string) => {
    try {
      const order: any = await apiGet(`/private/sales-orders/${orderId}`);
      setReturnForm({
        sales_order_id: orderId,
        reason: 'damaged',
        notes: '',
        lines: (order.items || [])
          .filter((i: any) => Number(i.quantity_shipped) > Number(i.quantity_returned))
          .map((i: any) => ({
            sales_order_item_id: i.id,
            quantity: String(Number(i.quantity_shipped) - Number(i.quantity_returned)),
            condition: 'resellable',
          })),
      });
      setTab('returns');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load order lines');
    }
  };

  const submitReturn = async () => {
    setSaving(true);
    try {
      await apiPost('/private/sales-orders/returns', {
        sales_order_id: returnForm.sales_order_id,
        reason: returnForm.reason,
        notes: returnForm.notes || undefined,
        items: returnForm.lines.map((l) => ({
          sales_order_item_id: l.sales_order_item_id,
          quantity: Number(l.quantity || 0),
          condition: l.condition,
        })),
      });
      toast.success('Return request created');
      await Promise.all([loadReturns(), loadSummary()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create return');
    } finally {
      setSaving(false);
    }
  };

  const confirmAction = async () => {
    if (!actionNote) return;
    const { id, action } = actionNote;
    setActionNote(null);
    if (action === 'reject') await returnAct(id, action, { reason: noteText || 'Return rejected' });
    else if (action === 'invoice') await act(id, action, { invoice_number: noteText || `INV-${id.slice(0, 8)}` });
    else if (action === 'cancel') await act(id, action, { reason: noteText });
    else await returnAct(id, action);
    setNoteText('');
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sales Orders &amp; Returns</h1>
          <p className="text-sm text-muted-foreground">
            Order-to-cash: reservations, shipping, invoicing, receivables and customer RMAs.
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New sales order
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total revenue</p><p className="text-xl font-semibold">{money(summary?.total_revenue)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Outstanding AR</p><p className="text-xl font-semibold">{money(summary?.outstanding_receivable)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Fill rate</p><p className="text-xl font-semibold">{Number(summary?.fill_rate || 0)}%</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open returns</p><p className="text-xl font-semibold">{returnSummary?.by_status?.requested || 0} requested / {returnSummary?.by_status?.approved || 0} approved</p></Card>
      </div>

      <div className="flex gap-2 border-b">
        {(['orders', 'returns'] as const).map((t) => (
          <button
            key={t}
            className={`px-4 py-2 text-sm font-medium capitalize ${tab === t ? 'border-b-2 border-primary' : 'text-muted-foreground'}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'orders' ? (
        <>
          <Card className="p-4">
            <div className="flex flex-wrap gap-3">
              <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </Select>
              <Input placeholder="Search customer or order" value={customer} onChange={(e) => { setCustomer(e.target.value); setPage(1); }} />
            </div>
          </Card>
          <Card className="overflow-x-auto">
            {loading ? <div className="space-y-2 p-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div> : rows.length === 0 ? (
              <EmptyState title="No sales orders" description="Create your first order to start the order-to-cash flow." />
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr><th className="p-3">Order</th><th>Customer</th><th>Status</th><th className="text-right">Total</th><th>Due</th><th /></tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="p-3 font-medium">{o.so_number}</td>
                      <td>{o.customer_name}</td>
                      <td><Badge variant={statusColor(o.status)}>{String(o.status).replace(/_/g, ' ')}</Badge></td>
                      <td className="text-right">{money(o.total_amount)}</td>
                      <td>{o.due_date ? new Date(o.due_date).toLocaleDateString() : '—'}</td>
                      <td className="flex gap-1 p-3">
                        <Button size="sm" variant="outline" onClick={() => void openDetail(o.id)}>View</Button>
                        {o.status === 'shipped' || o.status === 'delivered' || o.status === 'invoiced' || o.status === 'closed' ? (
                          <Button size="sm" variant="outline" onClick={() => void openReturnForm(o.id)}>
                            <RotateCcw className="mr-1 h-3 w-3" /> Return
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Page {page} of {totalPages} · {total} orders</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ArrowLeft className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </>
      ) : (
        <Card className="overflow-x-auto">
          {loading ? <div className="p-4"><Skeleton className="h-10 w-full" /></div> : returns.length === 0 ? (
            <EmptyState title="No returns" description="Raise a return against a shipped order." />
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr><th className="p-3">RMA</th><th>Customer</th><th>Reason</th><th>Status</th><th className="text-right">Refund</th><th /></tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{r.return_number}</td>
                    <td>{r.customer_name}</td>
                    <td>{r.reason}</td>
                    <td><Badge variant={statusColor(r.status)}>{r.status}</Badge></td>
                    <td className="text-right">{money(r.refund_amount)}</td>
                    <td className="p-3"><Button size="sm" variant="outline" onClick={() => void openReturn(r.id)}>Review</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* Create sales order */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New sales order" description="Lines with an inventory item ID reserve stock when the order is confirmed.">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Customer name *" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
            <Input placeholder="Customer email" value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
            <Select value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}>
              <option value="cod">Cash on delivery</option>
              <option value="net_7">Net 7</option>
              <option value="net_15">Net 15</option>
              <option value="net_30">Net 30</option>
              <option value="net_45">Net 45</option>
              <option value="net_60">Net 60</option>
            </Select>
            <Input type="number" placeholder="Shipping amount" value={form.shipping_amount} onChange={(e) => setForm({ ...form, shipping_amount: e.target.value })} />
          </div>
          <Textarea placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="space-y-2">
            <p className="text-sm font-medium">Line items</p>
            {lines.map((line, idx) => (
              <div key={idx} className="grid gap-2 rounded-md border p-2 sm:grid-cols-4">
                <Input className="sm:col-span-2" placeholder="Description *" value={line.description} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, description: e.target.value } : l))} />
                <Input placeholder="SKU" value={line.sku} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, sku: e.target.value } : l))} />
                <Input placeholder="Inventory item ID" value={line.item_id} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, item_id: e.target.value } : l))} />
                <Input type="number" placeholder="Qty" value={line.quantity} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, quantity: e.target.value } : l))} />
                <Input type="number" placeholder="Unit price" value={line.unit_price} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, unit_price: e.target.value } : l))} />
                <Input type="number" placeholder="Discount %" value={line.discount_percent} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, discount_percent: e.target.value } : l))} />
                <Input type="number" placeholder="Tax %" value={line.tax_percent} onChange={(e) => setLines(lines.map((l, i) => i === idx ? { ...l, tax_percent: e.target.value } : l))} />
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setLines([...lines, emptyLine()])}><Plus className="mr-1 h-3 w-3" /> Add line</Button>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button disabled={saving} onClick={() => void submitOrder()}>Create order</Button>
          </div>
        </div>
      </Modal>

      {/* Order detail & actions */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.so_number || 'Order detail'} description={detail?.customer_name}>
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant={statusColor(detail.status)}>{String(detail.status).replace(/_/g, ' ')}</Badge>
              <span className="text-sm text-muted-foreground">{money(detail.total_amount)} · {detail.payment_terms}</span>
            </div>
            <div className="rounded-md border">
              {(detail.items || []).map((i: any) => (
                <div key={i.id} className="flex items-center justify-between border-b p-2 text-sm last:border-0">
                  <span>{i.description} <span className="text-muted-foreground">× {Number(i.quantity)}</span></span>
                  <span>{money(i.total_price)} · shipped {Number(i.quantity_shipped)}</span>
                </div>
              ))}
            </div>
            <div className="max-h-40 overflow-y-auto rounded-md border p-2 text-xs">
              {(detail.events || []).map((e: any) => (
                <p key={e.id} className="border-b py-1 last:border-0"><strong>{e.type}</strong>: {e.message}</p>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {detail.status === 'draft' && <Button size="sm" onClick={() => void act(detail.id, 'confirm')}><CheckCircle2 className="mr-1 h-3 w-3" /> Confirm</Button>}
              {detail.status === 'confirmed' && <Button size="sm" onClick={() => void act(detail.id, 'hold')}><Ban className="mr-1 h-3 w-3" /> Hold</Button>}
              {detail.status === 'on_hold' && <Button size="sm" onClick={() => void act(detail.id, 'resume')}><CheckCircle2 className="mr-1 h-3 w-3" /> Resume</Button>}
              {['confirmed', 'partially_shipped', 'on_hold'].includes(detail.status) && <Button size="sm" onClick={() => void act(detail.id, 'ship', { tracking_number: detail.tracking_number || undefined })}><Truck className="mr-1 h-3 w-3" /> Ship</Button>}
              {['shipped', 'invoiced'].includes(detail.status) && <Button size="sm" onClick={() => void act(detail.id, 'deliver')}><PackageCheck className="mr-1 h-3 w-3" /> Deliver</Button>}
              {['delivered', 'shipped'].includes(detail.status) && <Button size="sm" onClick={() => setActionNote({ id: detail.id, action: 'invoice', label: 'Invoice number' })}><FileText className="mr-1 h-3 w-3" /> Invoice</Button>}
              {['delivered', 'invoiced'].includes(detail.status) && <Button size="sm" onClick={() => void act(detail.id, 'close')}><BadgeCheck className="mr-1 h-3 w-3" /> Close</Button>}
              {!['cancelled', 'closed'].includes(detail.status) && <Button size="sm" variant="destructive" onClick={() => setActionNote({ id: detail.id, action: 'cancel', label: 'Cancellation reason' })}>Cancel</Button>}
              {['shipped', 'delivered', 'invoiced', 'closed'].includes(detail.status) && <Button size="sm" variant="outline" onClick={() => void openReturnForm(detail.id)}><RotateCcw className="mr-1 h-3 w-3" /> Raise return</Button>}
            </div>
          </div>
        )}
      </Modal>

      {/* Return review */}
      <Modal open={!!returnDetail} onClose={() => setReturnDetail(null)} title={returnDetail?.return_number || 'Return'} description={returnDetail?.customer_name}>
        {returnDetail && (
          <div className="space-y-4">
            <Badge variant={statusColor(returnDetail.status)}>{returnDetail.status}</Badge>
            <p className="text-sm text-muted-foreground">{returnDetail.reason} · estimated refund {money(returnDetail.refund_amount)}</p>
            <div className="rounded-md border">
              {(returnDetail.items || []).map((i: any) => (
                <div key={i.id} className="flex justify-between border-b p-2 text-sm last:border-0">
                  <span>{i.description} × {Number(i.quantity)}</span>
                  <span>{i.condition}{i.restocked ? ' · restocked' : ''}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {returnDetail.status === 'requested' && <>
                <Button size="sm" onClick={() => void returnAct(returnDetail.id, 'approve')}><CheckCircle2 className="mr-1 h-3 w-3" /> Approve</Button>
                <Button size="sm" variant="destructive" onClick={() => setActionNote({ id: returnDetail.id, action: 'reject', label: 'Rejection reason' })}>Reject</Button>
                <Button size="sm" variant="outline" onClick={() => void returnAct(returnDetail.id, 'cancel')}>Cancel</Button>
              </>}
              {returnDetail.status === 'approved' && <Button size="sm" onClick={() => void returnAct(returnDetail.id, 'receive')}><PackageCheck className="mr-1 h-3 w-3" /> Receive goods</Button>}
              {returnDetail.status === 'received' && <>
                <Button size="sm" onClick={() => void returnAct(returnDetail.id, 'refund')}><CreditCard className="mr-1 h-3 w-3" /> Refund</Button>
                <Button size="sm" variant="outline" onClick={() => void returnAct(returnDetail.id, 'close')}>Close</Button>
              </>}
              {returnDetail.status === 'refunded' && <Button size="sm" onClick={() => void returnAct(returnDetail.id, 'close')}>Close</Button>}
            </div>
          </div>
        )}
      </Modal>

      {/* Create return */}
      <Modal open={returnForm.lines.length > 0 && tab === 'returns'} onClose={() => setReturnForm({ sales_order_id: '', reason: 'damaged', notes: '', lines: [] })} title="Raise customer return" description="Select shipped quantities and their disposition.">
        <div className="space-y-3">
          <Select value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}>
            {['damaged', 'wrong_item', 'quality_issue', 'customer_changed_mind', 'warranty', 'other'].map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
          </Select>
          <Textarea placeholder="Notes" value={returnForm.notes} onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })} />
          {returnForm.lines.map((l, idx) => (
            <div key={l.sales_order_item_id} className="grid gap-2 rounded-md border p-2 sm:grid-cols-3">
              <span className="truncate text-sm">{l.sales_order_item_id.slice(0, 8)}</span>
              <Input type="number" value={l.quantity} onChange={(e) => setReturnForm({ ...returnForm, lines: returnForm.lines.map((x, i) => i === idx ? { ...x, quantity: e.target.value } : x) })} />
              <Select value={l.condition} onChange={(e) => setReturnForm({ ...returnForm, lines: returnForm.lines.map((x, i) => i === idx ? { ...x, condition: e.target.value } : x) })}>
                {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
          ))}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReturnForm({ sales_order_id: '', reason: 'damaged', notes: '', lines: [] })}>Cancel</Button>
            <Button disabled={saving} onClick={() => void submitReturn()}><Send className="mr-1 h-3 w-3" /> Submit return</Button>
          </div>
        </div>
      </Modal>

      {/* Note-driven actions */}
      <Modal open={!!actionNote} onClose={() => setActionNote(null)} title={actionNote?.action || 'Action'} description={`Enter ${actionNote?.label || 'details'}`}>
        <div className="space-y-3">
          <Textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={actionNote?.label} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionNote(null)}>Cancel</Button>
            <Button onClick={() => void confirmAction()}>Confirm</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
