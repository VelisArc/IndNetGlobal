'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { getStatusBadge } from '@/components/ui/badge';
import { DisputeSettlementPanel, SettlementEvent } from '@/components/dispute-settlement-panel';

type DisputeStatus =
  | 'open'
  | 'seller_responded'
  | 'under_review'
  | 'resolved'
  | 'rejected'
  | 'closed';

interface DisputeMessage {
  id: string;
  author_user_id: string;
  author_org_id: string;
  author_role: 'buyer' | 'seller' | 'platform';
  message: string;
  created_at: string;
}

interface Dispute {
  id: string;
  dispute_number: string;
  order_id: string;
  order_number: string;
  product_name: string;
  order_total: number | string;
  order_currency: string;
  buyer_org_id: string;
  buyer_name?: string | null;
  seller_org_id: string;
  seller_name?: string | null;
  reason: string;
  description: string;
  status: DisputeStatus;
  proposed_resolution?: string | null;
  proposal_id?: string | null;
  proposal_revision?: number;
  settlement_status?: string;
  settlement_revision?: number;
  settlement_history?: SettlementEvent[];
  resolution?: string | null;
  resolution_notes?: string | null;
  viewer_role: 'buyer' | 'seller';
  message_count: number;
  messages?: DisputeMessage[];
  created_at: string;
  updated_at: string;
}

interface Order {
  id: string;
  order_number: string;
  product_name: string;
  status: string;
  total_amount: number | string;
  currency: string;
}

const REASONS = [
  { value: 'not_delivered', label: 'Not delivered' },
  { value: 'damaged', label: 'Damaged in transit' },
  { value: 'not_as_described', label: 'Not as described' },
  { value: 'quality_issue', label: 'Quality issue' },
  { value: 'payment_issue', label: 'Payment issue' },
  { value: 'other', label: 'Other' },
];

const RESOLUTIONS = [
  { value: 'refund', label: 'Refund' },
  { value: 'replacement', label: 'Replacement' },
  { value: 'repair', label: 'Repair' },
  { value: 'credit', label: 'Account credit' },
  { value: 'other', label: 'Other' },
];

const DISPUTABLE = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

const label = (value?: string | null) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const money = (value: number | string, currency: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const FILTERS: Array<{ id: string; label: string }> = [
  { id: '', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'seller_responded', label: 'Seller responded' },
  { id: 'under_review', label: 'Under review' },
  { id: 'resolved', label: 'Resolved' },
];

export default function DisputesPage() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<Dispute | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [createForm, setCreateForm] = useState({
    order_id: '',
    reason: 'not_delivered',
    description: '',
  });
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [proposal, setProposal] = useState({ resolution: 'refund', notes: '' });
  const [proposing, setProposing] = useState(false);
  const [actionBusy, setActionBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<{ items: Dispute[] }>('/private/disputes', {
        status: filter || undefined,
        limit: 50,
      });
      setItems(result.items || []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load disputes right now.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = useCallback(async () => {
    setShowCreate(true);
    setOrdersLoading(true);
    try {
      const [buyer, seller] = await Promise.allSettled([
        apiGet<{ items: Order[] }>('/private/marketplace/orders', {
          limit: 50,
        }),
        apiGet<{ items: Order[] }>('/private/marketplace/orders', {
          role: 'seller',
          limit: 50,
        }),
      ]);
      const merged = new Map<string, Order>();
      for (const result of [buyer, seller]) {
        if (result.status !== 'fulfilled') continue;
        for (const order of result.value.items || []) {
          if (DISPUTABLE.includes(order.status)) merged.set(order.id, order);
        }
      }
      setOrders(Array.from(merged.values()));
      const preselected =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('order')
          : '';
      if (preselected && merged.has(preselected)) {
        setCreateForm((current) => ({ ...current, order_id: preselected }));
      }
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const disputeId = params.get('dispute');
    if (disputeId) {
      let active = true;
      setDetailLoading(true);
      void apiGet<Dispute>(`/private/disputes/${encodeURIComponent(disputeId)}`)
        .then(detail => { if (active) setSelected(detail); })
        .catch(error => { if (active) toast.error(apiErrorMessage(error, 'Could not load this dispute')); })
        .finally(() => { if (active) setDetailLoading(false); });
      return () => { active = false; };
    }
    if (params.get('order')) {
      void openCreate();
    }
  }, [openCreate]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    const summary = items.find((item) => item.id === id);
    setSelected(summary ? { ...summary } : null);
    try {
      const detail = await apiGet<Dispute>(`/private/disputes/${id}`);
      setSelected(detail);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not load this dispute'));
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshDetail = async (id: string) => {
    const detail = await apiGet<Dispute>(`/private/disputes/${id}`);
    setSelected(detail);
    void load();
  };

  const submitCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!createForm.order_id) {
      toast.error('Select the order this dispute is about');
      return;
    }
    setCreating(true);
    try {
      const created = await apiPost<Dispute>('/private/disputes', createForm);
      toast.success(`Dispute ${created.dispute_number} opened`);
      setShowCreate(false);
      setCreateForm({ order_id: '', reason: 'not_delivered', description: '' });
      await load();
      await openDetail(created.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not open the dispute'));
    } finally {
      setCreating(false);
    }
  };

  const sendMessage = async () => {
    if (!selected || !message.trim()) return;
    setSending(true);
    try {
      await apiPost(`/private/disputes/${selected.id}/messages`, {
        message: message.trim(),
      });
      setMessage('');
      await refreshDetail(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not send the message'));
    } finally {
      setSending(false);
    }
  };

  const propose = async () => {
    if (!selected) return;
    setProposing(true);
    try {
      await apiPost(`/private/disputes/${selected.id}/propose`, { ...proposal, expected_proposal_id: selected.proposal_id || null });
      toast.success('Resolution proposed to the buyer');
      await refreshDetail(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not send the proposal'));
      void refreshDetail(selected.id).catch(() => {});
    } finally {
      setProposing(false);
    }
  };

  const accept = async () => {
    if (!selected) return;
    setActionBusy('accept');
    try {
      await apiPost(`/private/disputes/${selected.id}/accept`, { proposal_id: selected.proposal_id });
      toast.success('Resolution accepted; dispute resolved');
      await refreshDetail(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not accept the resolution'));
      void refreshDetail(selected.id).catch(() => {});
    } finally {
      setActionBusy('');
    }
  };

  const escalate = async () => {
    if (!selected) return;
    setActionBusy('escalate');
    try {
      await apiPost(`/private/disputes/${selected.id}/escalate`, {});
      toast.success('Escalated to platform mediation');
      await refreshDetail(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not escalate the dispute'));
    } finally {
      setActionBusy('');
    }
  };

  const counts = useMemo(
    () => ({
      open: items.filter((item) => item.status === 'open').length,
      review: items.filter((item) => item.status === 'under_review').length,
      resolved: items.filter((item) =>
        ['resolved', 'rejected', 'closed'].includes(item.status),
      ).length,
    }),
    [items],
  );

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Order disputes</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Raise a case against a confirmed order, agree a resolution directly, or escalate
            it to platform mediation.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button size="sm" onClick={() => void openCreate()} leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}>
            Raise dispute
          </Button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5" /> Open
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{counts.open}</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5" /> Under review
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{counts.review}</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5" /> Closed
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{counts.resolved}</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-px">
        {FILTERS.map((item) => (
          <button
            key={item.id || 'all'}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              filter === item.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-28 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="border border-slate-200 bg-white p-10 text-center">
          <MessageSquare className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No disputes in this view</p>
          <p className="mt-1 text-xs text-slate-500">
            Open a case from a confirmed, shipped or delivered order if something went wrong.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void openDetail(item.id)}
              className="block w-full border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-400"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">{item.dispute_number}</span>
                    {getStatusBadge(item.status)}
                  </div>
                  <h2 className="mt-1 truncate text-sm font-semibold text-slate-900">{item.product_name}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Order {item.order_number} · {label(item.reason)} ·{' '}
                    {item.viewer_role === 'buyer' ? `Seller: ${item.seller_name || '—'}` : `Buyer: ${item.buyer_name || '—'}`}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <p className="font-medium text-slate-800">{money(item.order_total, item.order_currency)}</p>
                  <p className="mt-1">{formatDate(item.updated_at)}</p>
                  <p className="mt-1">{item.message_count} message{item.message_count === 1 ? '' : 's'}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        title="Raise an order dispute"
        size="lg"
      >
        <form onSubmit={submitCreate} className="space-y-4">
          {ordersLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : orders.length === 0 ? (
            <p className="border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              No confirmed, shipped or delivered orders are available to dispute. Orders must be
              confirmed before a case can be opened.
            </p>
          ) : (
            <Select
              label="Order"
              value={createForm.order_id}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, order_id: event.target.value }))
              }
              options={orders.map((order) => ({
                value: order.id,
                label: `${order.order_number} · ${order.product_name} · ${label(order.status)}`,
              }))}
              placeholder="Select an order"
            />
          )}
          <Select
            label="Reason"
            value={createForm.reason}
            onChange={(event) =>
              setCreateForm((current) => ({ ...current, reason: event.target.value }))
            }
            options={REASONS}
          />
          <Textarea
            label="What happened?"
            required
            maxLength={4000}
            showCount
            value={createForm.description}
            onChange={(event) =>
              setCreateForm((current) => ({ ...current, description: event.target.value }))
            }
            placeholder="Describe the issue, dates, quantity affected and what outcome you expect."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating || orders.length === 0}>
              {creating ? 'Opening…' : 'Open dispute'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.dispute_number || 'Dispute'}
        size="lg"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{selected.product_name}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Order {selected.order_number} · {money(selected.order_total, selected.order_currency)}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  {getStatusBadge(selected.status)}
                  <p className="mt-1">{label(selected.reason)}</p>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{selected.description}</p>
            </div>

            {selected.proposed_resolution ? (
              <div className="border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <p className="font-medium">Seller proposed: {label(selected.proposed_resolution)}{selected.proposal_revision ? ` · Revision ${selected.proposal_revision}` : ''}</p>
                {selected.resolution_notes ? (
                  <p className="mt-1 whitespace-pre-wrap">{selected.resolution_notes}</p>
                ) : null}
              </div>
            ) : null}

            <DisputeSettlementPanel id={selected.id} viewer={selected.viewer_role} status={selected.settlement_status}
              revision={selected.settlement_revision} history={selected.settlement_history}
              onUpdated={(value: Dispute) => { setSelected(value); void load(); }} />

            <div className="max-h-72 space-y-2 overflow-y-auto border border-slate-200 bg-white p-3">
              {detailLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                (selected.messages || []).map((entry) => (
                  <div
                    key={entry.id}
                    className={`border-l-2 px-3 py-2 ${
                      entry.author_role === 'platform'
                        ? 'border-slate-300 bg-slate-50'
                        : entry.author_role === 'seller'
                          ? 'border-blue-200 bg-blue-50/40'
                          : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <p className="text-[10px] font-medium text-slate-500">
                      {entry.author_role === 'platform'
                        ? 'Platform'
                        : entry.author_role === 'seller'
                          ? selected.seller_name || 'Seller'
                          : selected.buyer_name || 'Buyer'}{' '}
                      · {formatDate(entry.created_at)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{entry.message}</p>
                  </div>
                ))
              )}
            </div>

            {!['resolved', 'rejected', 'closed'].includes(selected.status) ? (
              <div className="space-y-2">
                <Textarea
                  label="Add a message"
                  value={message}
                  maxLength={2000}
                  showCount
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Share evidence, dates or settlement details. Do not paste bank passwords."
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => void sendMessage()}
                    disabled={sending || !message.trim()}
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                  >
                    {sending ? 'Sending…' : 'Send message'}
                  </Button>
                </div>
              </div>
            ) : null}

            {selected.viewer_role === 'seller' &&
            ['open', 'seller_responded'].includes(selected.status) ? (
              <div className="border border-slate-200 p-3">
                <p className="text-xs font-medium text-slate-700">Propose a resolution</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Select
                    value={proposal.resolution}
                    onChange={(event) =>
                      setProposal((current) => ({ ...current, resolution: event.target.value }))
                    }
                    options={RESOLUTIONS}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void propose()}
                    disabled={proposing}
                  >
                    {proposing ? 'Sending…' : 'Send proposal'}
                  </Button>
                </div>
                <Textarea
                  className="mt-2"
                  value={proposal.notes}
                  onChange={(event) =>
                    setProposal((current) => ({ ...current, notes: event.target.value }))
                  }
                  placeholder="Optional terms: timeline, pickup, credit note reference."
                />
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              {selected.viewer_role === 'buyer' && selected.status === 'seller_responded' ? (
                <Button
                  size="sm"
                  onClick={() => void accept()}
                  disabled={actionBusy === 'accept' || detailLoading || !selected.proposal_id}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                >
                  {actionBusy === 'accept' ? 'Accepting…' : 'Accept resolution'}
                </Button>
              ) : null}
              {['open', 'seller_responded'].includes(selected.status) ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void escalate()}
                  disabled={actionBusy === 'escalate'}
                  leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                >
                  {actionBusy === 'escalate' ? 'Escalating…' : 'Escalate to platform'}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
