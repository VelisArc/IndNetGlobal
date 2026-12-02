'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  RotateCcw as TruckReturn,
  Truck,
  Wallet,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

interface ReturnItem {
  id: string;
  return_number: string;
  order_ref: string;
  customer_name: string;
  customer_email: string;
  total_amount: number;
  status: string;
  reason: string;
  refund_method: string;
  refund_amount: number;
  restocking_fee: number;
  requested_at: string | null;
  received_at: string | null;
  inspected_at: string | null;
  refunded_at: string | null;
  closed_at: string | null;
  created_at: string;
}

interface ReturnDetail {
  return: ReturnItem;
  lines: Array<{
    id: string;
    sku: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    reason: string;
    condition: string;
    refund_amount: number;
    restocked: boolean;
  }>;
  pickup: any;
  inspection: any;
  refund: any;
}

interface Summary {
  total_returns: number;
  by_status: Record<string, number>;
  total_amount: number;
  refunded_amount: number;
  pending_approvals: number;
  in_transit: number;
  received_today: number;
  refunded_today: number;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: ShieldAlert },
  { id: 'requests', label: 'Return Requests', icon: TruckReturn },
  { id: 'pickups', label: 'Reverse Pickups', icon: Truck },
  { id: 'inspections', label: 'Inspections', icon: CheckCircle2 },
  { id: 'refunds', label: 'Refunds', icon: Wallet },
];

const emptyReturn = {
  order_ref: '',
  customer_name: '',
  customer_email: '',
  reason: 'damaged',
  description: '',
  total_amount: '0',
  refund_method: 'original_payment',
  refund_amount: '0',
  restocking_fee: '0',
  line_items: '',
};

function num(value: unknown, digits = 2): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '0';
  return Number(parsed.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['rejected', 'cancelled', 'failed'].includes(status)) return 'destructive';
  if (['approved', 'received', 'inspected', 'refunded', 'restocked', 'closed', 'completed'].includes(status)) return 'default';
  if (['pickup_scheduled', 'in_transit', 'processing', 'scheduled', 'dispatched', 'picked_up'].includes(status)) return 'secondary';
  return 'outline';
}

export default function ReturnManagementPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [returns, setReturns] = useState<ReturnItem[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showReturn, setShowReturn] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [returnForm, setReturnForm] = useState(emptyReturn);
  const [selectedReturn, setSelectedReturn] = useState<ReturnDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([
        apiGet<Summary>('/private/returns/summary'),
        apiGet<ReturnItem[]>('/private/returns'),
      ]);
      setSummary(s);
      setReturns(r || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load return data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return returns.filter((r) => {
      const matchQuery = `${r.return_number} ${r.order_ref} ${r.customer_name}`.toLowerCase().includes(query.toLowerCase());
      const matchStatus = !statusFilter || r.status === statusFilter;
      return matchQuery && matchStatus;
    });
  }, [returns, query, statusFilter]);

  const statuses = useMemo(() => {
    const set = new Set<string>();
    returns.forEach((r) => set.add(r.status));
    return Array.from(set);
  }, [returns]);

  const createReturn = async () => {
    try {
      let lineItems: any[] = [];
      if (returnForm.line_items.trim()) {
        try {
          lineItems = JSON.parse(returnForm.line_items);
        } catch {
          toast.error('line_items must be a valid JSON array');
          return;
        }
      }
      await apiPost('/private/returns', {
        ...returnForm,
        line_items: lineItems,
        total_amount: Number(returnForm.total_amount),
        refund_amount: Number(returnForm.refund_amount),
        restocking_fee: Number(returnForm.restocking_fee),
      });
      toast.success('Return request created');
      setShowReturn(false);
      setReturnForm(emptyReturn);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to create return request'));
    }
  };

  const openDetail = async (id: string) => {
    try {
      setSelectedReturn(await apiGet<ReturnDetail>(`/private/returns/${id}`));
      setShowDetail(true);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to open return details'));
    }
  };

  const act = async (url: string, body: unknown, message: string) => {
    try {
      await apiPost(url, body);
      toast.success(message);
      setShowDetail(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, message));
    }
  };

  const approve = (id: string) => void act(`/private/returns/${id}/approve`, {}, 'Return approved');
  const reject = (id: string, reason: string) => void act(`/private/returns/${id}/reject`, { rejection_reason: reason }, 'Return rejected');
  const receive = (id: string) => void act(`/private/returns/${id}/receive`, {}, 'Return received');
  const inspect = (id: string, result: string) => void act(`/private/returns/${id}/inspect`, { result, findings: 'Inspection completed' }, 'Return inspected');
  const refund = (id: string, amount: string) => void act(`/private/returns/${id}/refund`, { amount: Number(amount) }, 'Refund processed');
  const restock = (id: string) => void act(`/private/returns/${id}/restock`, {}, 'Items restocked');
  const close = (id: string) => void act(`/private/returns/${id}/close`, {}, 'Return closed');

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Return Management (RMA)</h1>
          <p className="text-sm text-muted-foreground">Return authorizations, reverse pickups, inspections, refunds and restocking.</p>
        </div>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Total returns</p><p className="text-2xl font-semibold">{num(summary?.total_returns)}</p><p className="text-xs text-muted-foreground">{num(summary?.pending_approvals)} pending approval</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Total value</p><p className="text-2xl font-semibold">₹{num(summary?.total_amount)}</p><p className="text-xs text-muted-foreground">{num(summary?.refunded_amount)} refunded</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">In transit</p><p className="text-2xl font-semibold">{num(summary?.in_transit)}</p><p className="text-xs text-muted-foreground">reverse pickups</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Received today</p><p className="text-2xl font-semibold">{num(summary?.received_today)}</p><p className="text-xs text-muted-foreground">at warehouse</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Refunded today</p><p className="text-2xl font-semibold">{num(summary?.refunded_today)}</p><p className="text-xs text-muted-foreground">processed</p></Card>
          </div>
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Return register</h2>
              <Button size="sm" onClick={() => setShowReturn(true)}><Plus className="mr-2 h-4 w-4" />New return</Button>
            </div>
            {filtered.length === 0 ? <EmptyState title="No returns found." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Return</th><th>Order</th><th>Customer</th><th>Reason</th><th>Amount</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="py-2 font-medium">{r.return_number}</td>
                        <td>{r.order_ref}</td>
                        <td>{r.customer_name}</td>
                        <td>{r.reason}</td>
                        <td>₹{num(r.total_amount)}</td>
                        <td><Badge variant={statusVariant(r.status)}>{r.status}</Badge></td>
                        <td><Button size="sm" variant="outline" onClick={() => void openDetail(r.id)}>Open</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'requests' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search returns..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
          {filtered.length === 0 ? <EmptyState title="No return requests match this view." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Return</th><th>Order</th><th>Customer</th><th>Reason</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.return_number}</td>
                      <td>{r.order_ref}</td>
                      <td>{r.customer_name}</td>
                      <td>{r.reason}</td>
                      <td>₹{num(r.total_amount)}</td>
                      <td><Badge variant={statusVariant(r.status)}>{r.status}</Badge></td>
                      <td className="flex gap-1 py-2">
                        {r.status === 'requested' && <Button size="sm" onClick={() => approve(r.id)}>Approve</Button>}
                        {(r.status === 'requested' || r.status === 'approved') ? <Button size="sm" variant="outline" onClick={() => { const reason = prompt('Rejection reason:'); if (reason) reject(r.id, reason); }}>Reject</Button> : null}
                        <Button size="sm" variant="ghost" onClick={() => void openDetail(r.id)}>Open</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'pickups' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Reverse pickup scheduling</h2>
          <p className="text-sm text-muted-foreground mb-4">Schedule carrier pickups for approved returns.</p>
          {returns.filter((r) => r.status === 'approved').length === 0 ? <EmptyState title="No approved returns awaiting pickup." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Return</th><th>Customer</th><th>Amount</th><th>Actions</th></tr></thead>
                <tbody>
                  {returns.filter((r) => r.status === 'approved').map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.return_number}</td>
                      <td>{r.customer_name}</td>
                      <td>₹{num(r.total_amount)}</td>
                      <td><Button size="sm" onClick={() => void openDetail(r.id)}>Schedule pickup</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'inspections' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Quality inspections</h2>
          <p className="text-sm text-muted-foreground mb-4">Inspect received returns and determine disposition.</p>
          {returns.filter((r) => r.status === 'received').length === 0 ? <EmptyState title="No returns awaiting inspection." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Return</th><th>Customer</th><th>Actions</th></tr></thead>
                <tbody>
                  {returns.filter((r) => r.status === 'received').map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.return_number}</td>
                      <td>{r.customer_name}</td>
                      <td className="flex gap-1 py-2">
                        <Button size="sm" onClick={() => inspect(r.id, 'pass')}>Pass</Button>
                        <Button size="sm" variant="outline" onClick={() => inspect(r.id, 'fail')}>Fail</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'refunds' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Refund processing</h2>
          <p className="text-sm text-muted-foreground mb-4">Process refunds for inspected returns.</p>
          {returns.filter((r) => r.status === 'inspected' || r.status === 'replaced' || r.status === 'restocked').length === 0 ? <EmptyState title="No returns ready for refund." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Return</th><th>Customer</th><th>Total</th><th>Refund Amount</th><th>Actions</th></tr></thead>
                <tbody>
                  {returns.filter((r) => r.status === 'inspected' || r.status === 'replaced' || r.status === 'restocked').map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.return_number}</td>
                      <td>{r.customer_name}</td>
                      <td>₹{num(r.total_amount)}</td>
                      <td>₹{num(Math.max(0, Number(r.total_amount) - Number(r.refund_amount || 0)))}</td>
                      <td><Button size="sm" onClick={() => { const remaining = Math.max(0, Number(r.total_amount) - Number(r.refund_amount || 0)); const amt = prompt('Refund amount:', remaining.toString()); if (amt) refund(r.id, amt); }}>Process refund</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {selectedReturn && (
        <Modal isOpen={showDetail} onClose={() => setShowDetail(false)} title={`Return ${selectedReturn.return.return_number}`}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div><p className="text-xs text-muted-foreground">Order</p><p className="font-medium">{selectedReturn.return.order_ref}</p></div>
              <div><p className="text-xs text-muted-foreground">Customer</p><p className="font-medium">{selectedReturn.return.customer_name}</p></div>
              <div><p className="text-xs text-muted-foreground">Reason</p><p className="font-medium">{selectedReturn.return.reason}</p></div>
              <div><p className="text-xs text-muted-foreground">Status</p><Badge variant={statusVariant(selectedReturn.return.status)}>{selectedReturn.return.status}</Badge></div>
              <div><p className="text-xs text-muted-foreground">Total</p><p className="font-medium">₹{num(selectedReturn.return.total_amount)}</p></div>
              <div><p className="text-xs text-muted-foreground">Refunded</p><p className="font-medium">₹{num(selectedReturn.return.refund_amount)}</p></div>
              <div><p className="text-xs text-muted-foreground">Restocking fee</p><p className="font-medium">₹{num(selectedReturn.return.restocking_fee)}</p></div>
            </div>
            <h3 className="text-sm font-semibold">Line items</h3>
            {selectedReturn.lines.length === 0 ? <p className="text-sm text-muted-foreground">No line items.</p> : (
              <table className="w-full text-sm border">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Product</th><th>Qty</th><th>Unit price</th><th>Reason</th><th>Condition</th><th>Refund</th></tr></thead>
                <tbody>
                  {selectedReturn.lines.map((line) => (
                    <tr key={line.id} className="border-b last:border-0">
                      <td className="py-2">{line.sku}</td><td>{line.product_name}</td><td>{line.quantity}</td><td>₹{num(line.unit_price)}</td><td>{line.reason}</td><td>{line.condition}</td><td>₹{num(line.refund_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="flex gap-2">
              {selectedReturn.return.status === 'received' && (
                <div className="flex gap-2">
                  <Button onClick={() => { const r = prompt('Inspection result (pass/fail/partial/repaired/scrapped/returned_to_stock):'); if (r) inspect(selectedReturn.return.id, r); }}>Inspect</Button>
                  <Button variant="outline" onClick={() => receive(selectedReturn.return.id)}>Mark received</Button>
                </div>
              )}
              {selectedReturn.return.status === 'inspected' && (
                <Button onClick={() => { const remaining = Math.max(0, Number(selectedReturn.return.total_amount) - Number(selectedReturn.return.refund_amount || 0)); const amt = prompt('Refund amount:', remaining.toString()); if (amt) refund(selectedReturn.return.id, amt); }}>Process refund</Button>
              )}
              {(selectedReturn.return.status === 'inspected' || selectedReturn.return.status === 'replaced') && (
                <Button variant="outline" onClick={() => restock(selectedReturn.return.id)}>Restock items</Button>
              )}
              {(selectedReturn.return.status === 'refunded' || selectedReturn.return.status === 'replaced' || selectedReturn.return.status === 'restocked' || selectedReturn.return.status === 'rejected') && (
                <Button variant="outline" onClick={() => close(selectedReturn.return.id)}>Close return</Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      <Modal isOpen={showReturn} onClose={() => setShowReturn(false)} title="Create return request">
        <div className="space-y-3">
          <Input placeholder="Order reference" value={returnForm.order_ref} onChange={(event) => setReturnForm({ ...returnForm, order_ref: event.target.value })} />
          <Input placeholder="Customer name" value={returnForm.customer_name} onChange={(event) => setReturnForm({ ...returnForm, customer_name: event.target.value })} />
          <Input placeholder="Customer email" type="email" value={returnForm.customer_email} onChange={(event) => setReturnForm({ ...returnForm, customer_email: event.target.value })} />
          <Select value={returnForm.reason} onChange={(event) => setReturnForm({ ...returnForm, reason: event.target.value })}>
            <option value="damaged">Damaged</option><option value="defective">Defective</option><option value="wrong_item">Wrong item</option><option value="not_as_described">Not as described</option><option value="late_delivery">Late delivery</option><option value="duplicate_order">Duplicate order</option><option value="customer_changed_mind">Customer changed mind</option><option value="warranty_claim">Warranty claim</option><option value="quality_issue">Quality issue</option><option value="other">Other</option>
          </Select>
          <Textarea placeholder="Description" rows={3} value={returnForm.description} onChange={(event) => setReturnForm({ ...returnForm, description: event.target.value })} />
          <Input placeholder="Total amount" value={returnForm.total_amount} onChange={(event) => setReturnForm({ ...returnForm, total_amount: event.target.value })} />
          <Select value={returnForm.refund_method} onChange={(event) => setReturnForm({ ...returnForm, refund_method: event.target.value })}>
            <option value="original_payment">Original payment</option><option value="store_credit">Store credit</option><option value="bank_transfer">Bank transfer</option><option value="wallet_credit">Wallet credit</option><option value="replacement_only">Replacement only</option>
          </Select>
          <Textarea placeholder="Line items (JSON array)" rows={4} value={returnForm.line_items} onChange={(event) => setReturnForm({ ...returnForm, line_items: event.target.value })} />
          <p className="text-xs text-muted-foreground">{'Example: [{ "sku": "SKU-001", "product_name": "Widget", "quantity": 2, "unit_price": 500, "reason": "damaged", "condition": "pending", "photos": [] }]'}</p>
          <Button className="w-full" onClick={() => void createReturn()}>Create return</Button>
        </div>
      </Modal>

      <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-3 w-3" />Returns flow: requested → approved → pickup scheduled → in transit → received → inspected → refunded/restocked → closed.</div>
    </div>
  );
}
