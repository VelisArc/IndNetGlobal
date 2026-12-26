'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, RefreshCw, RotateCcw, Search, Wallet } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { GatewayRefundHistory } from '@/components/admin/gateway-refund-history';
import { GatewayRefundReviews } from '@/components/admin/gateway-refund-reviews';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuthStore } from '@/stores/auth-store';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  IconTile,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
  formatMoney,
  toneFor,
} from '@/components/admin/admin-ui';

interface AdminPayment {
  id: string;
  organization_id: string;
  organization_name: string;
  amount: number;
  currency: string;
  payment_method: string;
  transaction_type: string;
  transaction_reference: string;
  status: string;
  payment_date?: string | null;
  created_at: string;
}

interface SummaryRow {
  status: string;
  count: number;
  amount: number;
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const PAYMENT_STATUSES = ['pending', 'completed', 'failed', 'refunded', 'partial'];
const REFUND_ROLES = ['owner', 'super_admin', 'platform_admin', 'platform_finance'];

export default function AdminPaymentsPage() {
  const { user } = useAuthStore();
  const canRefund = REFUND_ROLES.includes(String(user?.role || '').toLowerCase());
  const [items, setItems] = useState<AdminPayment[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [refundTarget, setRefundTarget] = useState<AdminPayment | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);
  const [refundRequestId, setRefundRequestId] = useState('');
  const [hasRefundDraft, setHasRefundDraft] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<AdminPayment | null>(null);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  useEffect(() => {
    if (canRefund && new URLSearchParams(window.location.search).get('reviews') === '1') {
      setReviewsOpen(true);
    }
  }, [canRefund]);

  const openRefund = (row: AdminPayment) => {
    let pending: { request_id: string; amount: string; reason: string } | null = null;
    try { pending = JSON.parse(sessionStorage.getItem(`refund-draft:${row.id}`) || 'null'); } catch { /* Ignore invalid drafts. */ }
    setRefundRequestId(pending?.request_id || crypto.randomUUID());
    setHasRefundDraft(!!pending?.request_id);
    setRefundTarget(row);
    setRefundAmount(pending?.amount || String(row.amount));
    setRefundReason(pending?.reason || '');
  };

  const submitRefund = async () => {
    if (!refundTarget) return;
    const amount = Number(refundAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a positive refund amount');
      return;
    }
    if (!refundReason.trim()) {
      toast.error('A refund reason is required');
      return;
    }
    setRefunding(true);
    try {
      try { sessionStorage.setItem(`refund-draft:${refundTarget.id}`, JSON.stringify({ request_id: refundRequestId,
        amount: refundAmount, reason: refundReason.trim() })); } catch { /* Storage can be unavailable. */ }
      const result = await apiPost<any>(`/private/admin/payments/${refundTarget.id}/refund`, {
        amount,
        reason: refundReason.trim(),
        request_id: refundRequestId,
      });
      if (result?.gateway?.manual_required) {
        toast.success('Refund accepted. Complete the provider payout manually.');
      } else if (result?.gateway) {
        toast.success(`Refund submitted to ${result.gateway.provider} (${result.gateway.status})`);
      } else {
        toast.success('Refund recorded in the payment ledger');
      }
      try { sessionStorage.removeItem(`refund-draft:${refundTarget.id}`); } catch { /* Storage can be unavailable. */ }
      setRefundTarget(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Refund failed'));
    } finally {
      setRefunding(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (appliedSearch) params.set('q', appliedSearch);
      if (status) params.set('status', status);
      if (orgFilter.trim()) params.set('organization_id', orgFilter.trim());
      const data = await apiGet<any>(`/private/admin/payments?${params.toString()}`);
      setItems(data.transactions ?? []);
      setSummary(data.summary ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load payments'));
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, status, orgFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const exportPayments = async () => {
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AdminPayment>({
        filename: `indnet-payments-${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'Transaction ID', value: (row) => row.id },
          { label: 'Organization', value: (row) => row.organization_name },
          { label: 'Organization ID', value: (row) => row.organization_id },
          { label: 'Amount', value: (row) => row.amount },
          { label: 'Currency', value: (row) => row.currency },
          { label: 'Payment method', value: (row) => row.payment_method },
          { label: 'Type', value: (row) => row.transaction_type },
          { label: 'Reference', value: (row) => row.transaction_reference },
          { label: 'Status', value: (row) => row.status },
          { label: 'Payment date', value: (row) => row.payment_date },
          { label: 'Created', value: (row) => row.created_at },
        ],
        fetchPage: (requestedPage, limit) => fetchAdminPage<AdminPayment>(
          '/private/admin/payments',
          { q: appliedSearch || undefined, status: status || undefined, organization_id: orgFilter.trim() || undefined },
          requestedPage,
          limit,
          'transactions',
        ),
      });
      toast.success(`Exported ${count.toLocaleString()} payments`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export payments'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <AdminPageHeader
        title="Payments Monitoring"
        description={`${total.toLocaleString('en-IN')} transactions across the platform — every company drill-through links to its full dossier.`}
        action={<div className="flex gap-2">
          {canRefund && <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setReviewsOpen(true)}>Refund reviews</Button>}
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => void exportPayments()} disabled={exporting}>
            <Download className="mr-1 h-3.5 w-3.5" /> {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setRefreshKey((k) => k + 1)}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>}
      />

      {!loading && summary.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {summary.map((row) => (
            <div key={row.status} className="flex items-center gap-3 border border-slate-200 bg-white p-3">
              <IconTile tone={toneFor(row.status)} size="sm">
                <Wallet className="h-4 w-4" />
              </IconTile>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{row.status}</p>
                <p className="truncate text-sm font-black text-slate-900 tabular-nums">
                  {formatMoney(row.amount)} · {row.count.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className={`${fieldClass} pl-8`}
            placeholder="Search reference / bank reference…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedSearch(search.trim());
                setPage(1);
              }
            }}
          />
        </div>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className={`${fieldClass} max-w-[180px]`}
        >
          <option value="">All statuses</option>
          {PAYMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <input
          className={`${fieldClass} max-w-[240px]`}
          placeholder="Organization id (uuid)…"
          value={orgFilter}
          onChange={(event) => setOrgFilter(event.target.value)}
        />
        <Button
          size="sm"
          className="!rounded-none"
          onClick={() => {
            setAppliedSearch(search.trim());
            setPage(1);
          }}
        >
          Apply
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-8 w-8 text-slate-300" />}
          title="No transactions match these filters"
          description="Payment transactions recorded across the platform appear here."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Organization</th>
                <th className="p-3">Reference</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Method</th>
                <th className="p-3">Type</th>
                <th className="p-3">Status</th>
                <th className="p-3">Paid on</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4">
                      <Link
                        href={`/admin/organizations/view?id=${t.organization_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                      >
                        {t.organization_name}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                    <td className="p-3 font-mono text-slate-700">{t.transaction_reference}</td>
                    <td className="p-3 font-bold tabular-nums text-slate-900">
                      {formatMoney(t.amount, t.currency)}
                    </td>
                    <td className="p-3">
                      <ToneChip tone={toneFor(t.payment_method)}>{t.payment_method.replace(/_/g, ' ')}</ToneChip>
                    </td>
                    <td className="p-3 text-slate-600">{t.transaction_type}</td>
                    <td className="p-3">
                      <StatusPill status={t.status} />
                    </td>
                    <td className="p-3 text-slate-500">{formatDate(t.payment_date || t.created_at)}</td>
                    <td className="p-3 pr-4 text-right">
                      {t.transaction_type !== 'refund' && <Button size="sm" variant="outline" className="mr-2 !rounded-none h-7 px-2"
                        onClick={() => setHistoryTarget(t)}>Gateway history</Button>}
                      {canRefund && ['completed', 'partial'].includes(String(t.status).toLowerCase()) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none border-amber-200 text-amber-700 hover:bg-amber-50 h-7 px-2"
                          onClick={() => openRefund(t)}
                        >
                          <RotateCcw className="mr-1 h-3 w-3" /> Refund
                        </Button>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold tabular-nums">
              Page {page} of {totalPages} · {total.toLocaleString('en-IN')} transactions
            </span>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      <Modal
        isOpen={!!refundTarget}
        onClose={() => setRefundTarget(null)}
        title="Record payment refund"
        size="md"
      >
        <div className="space-y-3">
          {hasRefundDraft && <div className="text-xs text-amber-800">
            An earlier request is available for retry. Check gateway history before starting a new one.{' '}
            <button className="underline" onClick={() => {
              if (!refundTarget || !window.confirm('Start a new refund request? Verify the earlier request has been resolved first.')) return;
              try { sessionStorage.removeItem(`refund-draft:${refundTarget.id}`); } catch { /* Storage can be unavailable. */ }
              setRefundRequestId(crypto.randomUUID()); setHasRefundDraft(false); setRefundReason('');
            }}>Start a new request</button>
          </div>}
          <p className="text-xs text-slate-600">
            Refunding <strong>{refundTarget ? formatMoney(refundTarget.amount, refundTarget.currency) : ''}</strong>
            {refundTarget ? ` · ${refundTarget.organization_name}` : ''}. If the payment was captured through a
            gateway (Razorpay), the refund is sent to the provider and tracked in the ledger. Otherwise a manual
            ledger entry is recorded for finance to settle.
          </p>
          <label className="block text-[11px] font-bold text-slate-600">
            Refund amount
            <input
              type="number"
              min="0.01"
              step="0.01"
              className={`${fieldClass} mt-1`}
              value={refundAmount}
              onChange={(event) => setRefundAmount(event.target.value)}
            />
          </label>
          <label className="block text-[11px] font-bold text-slate-600">
            Reason
            <textarea
              className={`${fieldClass} mt-1 h-20 resize-none`}
              value={refundReason}
              onChange={(event) => setRefundReason(event.target.value)}
              placeholder="Why is this payment being refunded?"
            />
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button size="sm" className="!rounded-none bg-amber-600 hover:bg-amber-700 text-white" isLoading={refunding} onClick={() => void submitRefund()}>
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Process refund
            </Button>
          </div>
        </div>
      </Modal>
      <GatewayRefundHistory paymentId={historyTarget?.id || null} canReconcile={canRefund}
        onClose={() => setHistoryTarget(null)} onChanged={() => setRefreshKey(key => key + 1)} />
      <GatewayRefundReviews open={reviewsOpen} onClose={() => setReviewsOpen(false)} />
    </div>
  );
}
