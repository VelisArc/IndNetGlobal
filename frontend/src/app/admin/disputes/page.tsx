'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage, apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { getStatusBadge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth-store';
import { DisputeSettlementPanel, SettlementEvent } from '@/components/dispute-settlement-panel';

interface DisputeMessage {
  id: string;
  author_role: 'buyer' | 'seller' | 'platform';
  message: string;
  created_at: string;
}

interface Dispute {
  id: string;
  dispute_number: string;
  order_number: string;
  product_name: string;
  order_total: number | string;
  order_currency: string;
  buyer_name?: string | null;
  seller_name?: string | null;
  reason: string;
  description: string;
  status: string;
  proposed_resolution?: string | null;
  resolution?: string | null;
  resolution_notes?: string | null;
  settlement_status?: string;
  settlement_revision?: number;
  settlement_history?: SettlementEvent[];
  message_count: number;
  messages?: DisputeMessage[];
  created_at: string;
  updated_at: string;
}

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

export default function AdminDisputesPage() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('under_review');
  const [query, setQuery] = useState('');
  const [challenged, setChallenged] = useState(false);
  const [selected, setSelected] = useState<Dispute | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [form, setForm] = useState({
    status: 'under_review',
    resolution: 'other',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const role = useAuthStore((state) => state.user?.role);
  const canDecide = [
    'owner',
    'super_admin',
    'platform_admin',
    'platform_operations',
  ].includes(role || '');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiGet<{ items: Dispute[]; counts: Record<string, number> }>(
        '/private/admin/disputes',
        { status: challenged ? undefined : status || undefined, settlement_status: challenged ? 'challenged' : undefined,
          q: query || undefined, limit: 100 },
      );
      setItems(result.items || []);
      setCounts(result.counts || {});
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not load disputes'));
    } finally {
      setLoading(false);
    }
  }, [status, query, challenged]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await apiGet<Dispute>(`/private/admin/disputes/${id}`);
      setSelected(detail);
      setForm({
        status: ['resolved', 'rejected'].includes(detail.status) ? 'closed' : detail.status,
        resolution: detail.resolution || 'other',
        notes: detail.resolution_notes || '',
      });
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not load this dispute'));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('settlement') === 'challenged') setChallenged(true);
    const id = params.get('dispute');
    if (id) void openDetail(id);
  }, [openDetail]);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await apiPatch<Dispute>(
        `/private/admin/disputes/${selected.id}`,
        { ...form, resolution: form.status === 'resolved' ? form.resolution : undefined },
      );
      setSelected(updated);
      toast.success('Dispute updated');
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not update the dispute'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Order disputes</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Review buyer/seller cases, inspect the order snapshot and thread, and record a
            platform decision. Every action is audited and notifies both parties.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {['open', 'seller_responded', 'under_review', 'resolved'].map((key) => (
          <div key={key} className="border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-medium text-slate-500">{label(key)}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{counts[key] || 0}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={challenged}
          onChange={event => setChallenged(event.target.checked)} /> Challenged fulfillment only</label>
        <Select
          value={status}
          disabled={challenged}
          onChange={(event) => setStatus(event.target.value)}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'open', label: 'Open' },
            { value: 'seller_responded', label: 'Seller responded' },
            { value: 'under_review', label: 'Under review' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'rejected', label: 'Rejected' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search dispute or order number"
          className="h-9 w-full max-w-xs border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-slate-400"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-24 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-slate-200 bg-white p-10 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No disputes in this view</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void openDetail(item.id)}
              className="flex w-full flex-wrap items-start justify-between gap-3 p-4 text-left hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">{item.dispute_number}</span>
                  {getStatusBadge(item.status)}
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Order {item.order_number} · Buyer: {item.buyer_name || '—'} · Seller:{' '}
                  {item.seller_name || '—'}
                </p>
              </div>
              <div className="text-right text-xs text-slate-500">
                <p className="font-medium text-slate-800">{money(item.order_total, item.order_currency)}</p>
                <p className="mt-1">{label(item.reason)}</p>
                <p className="mt-1">{formatDate(item.updated_at)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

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
                <div>{getStatusBadge(selected.status)}</div>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Buyer: {selected.buyer_name || '—'} · Seller: {selected.seller_name || '—'} · Reason:{' '}
                {label(selected.reason)}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{selected.description}</p>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto border border-slate-200 bg-white p-3">
              {detailLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                (selected.messages || []).map((entry) => (
                  <div key={entry.id} className="border-l-2 border-slate-200 px-3 py-2">
                    <p className="text-[10px] font-medium text-slate-500">
                      {label(entry.author_role)} · {formatDate(entry.created_at)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{entry.message}</p>
                  </div>
                ))
              )}
            </div>

            <DisputeSettlementPanel id={selected.id} viewer="platform" canReview={canDecide}
              status={selected.settlement_status} revision={selected.settlement_revision} history={selected.settlement_history}
              onUpdated={(value: Dispute) => { setSelected(value); void load(); }} />

            <div className="border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-700">Platform decision</p>
              {canDecide && selected.status !== 'closed' ? (
                <>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Select
                  label="Status"
                  value={form.status}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, status: event.target.value }))
                  }
                  options={['resolved', 'rejected'].includes(selected.status) ? [{ value: 'closed', label: 'Closed' }] : [
                    { value: 'under_review', label: 'Keep under review' },
                    { value: 'resolved', label: 'Resolved' },
                    { value: 'rejected', label: 'Rejected' },
                    { value: 'closed', label: 'Closed' },
                  ]}
                />
                <Select
                  label="Resolution"
                  value={form.resolution}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, resolution: event.target.value }))
                  }
                  options={[
                    { value: 'refund', label: 'Refund' },
                    { value: 'replacement', label: 'Replacement' },
                    { value: 'repair', label: 'Repair' },
                    { value: 'credit', label: 'Account credit' },
                    { value: 'rejected', label: 'No action' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
              </div>
              <Textarea
                className="mt-3"
                label="Decision notes"
                value={form.notes}
                maxLength={2000}
                showCount
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
                placeholder="Evidence reviewed, settlement terms, and what each party must do next."
              />
              <div className="mt-3 flex justify-end">
                <Button
                  size="sm"
                  onClick={() => void save()}
                  disabled={saving}
                  leftIcon={<AlertTriangle className="h-3.5 w-3.5" />}
                >
                  {saving ? 'Saving…' : 'Record decision'}
                </Button>
              </div>
                </>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Your platform role can review this case but cannot record a decision.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
