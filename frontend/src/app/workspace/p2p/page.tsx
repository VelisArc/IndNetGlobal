'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  FileSignature,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
  ChevronRight,
  Lock,
  AlertTriangle,
  Info,
  TrendingUp,
  DollarSign,
  FileText,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import Link from 'next/link';
import {
  apiGet,
  apiPost,
  apiPatch,
  apiErrorMessage,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type InvoiceStatus =
  | 'draft'
  | 'submitted'
  | 'matching'
  | 'matched'
  | 'exception'
  | 'approved_for_payment'
  | 'paid'
  | 'rejected'
  | 'voided';

type MatchStatus = 'matched' | 'exception';

interface InvoiceLine {
  id: string;
  poLineId?: string | null;
  componentName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  receivedQuantity?: number | null;
  invoicedQuantity: number;
}

interface SupplierInvoice {
  id: string;
  organizationId: string;
  poId?: string | null;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  currency: string;
  status: InvoiceStatus;
  matchResult?: any;
  matchedAmount: number;
  exceptionAmount: number;
  createdAt: string;
  updatedAt: string;
}

interface P2PMatch {
  id: string;
  invoiceId: string;
  poId?: string | null;
  receiptId?: string | null;
  poQuantity: number;
  receivedQuantity: number;
  invoicedQuantity: number;
  poUnitPrice: number;
  invoicedUnitPrice: number;
  poAmount: number;
  invoicedAmount: number;
  quantityVariance: number;
  priceVariance: number;
  amountVariance: number;
  matchStatus: MatchStatus;
  exceptionReasons?: string[] | null;
  createdAt: string;
}

interface P2PPayment {
  id: string;
  invoiceId: string;
  amount: number;
  currency: string;
  status: string;
  paymentReference?: string | null;
  createdAt: string;
}

interface DashboardStats {
  total_invoices: number;
  by_status: Record<string, number>;
  matched_amount: number;
  exception_amount: number;
  total_matches: number;
  match_exceptions: number;
  total_payments: number;
  paid_amount: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  submitted: { label: 'Submitted', color: 'bg-blue-100 text-blue-700' },
  matching: { label: 'Matching', color: 'bg-amber-100 text-amber-700' },
  matched: { label: 'Matched', color: 'bg-emerald-100 text-emerald-700' },
  exception: { label: 'Exception', color: 'bg-rose-100 text-rose-700' },
  approved_for_payment: { label: 'Approved', color: 'bg-purple-100 text-purple-700' },
  paid: { label: 'Paid', color: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', color: 'bg-rose-100 text-rose-700' },
  voided: { label: 'Voided', color: 'bg-slate-100 text-slate-500' },
};

const P2P_FILTER_ITEMS: Array<{ id: InvoiceStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'matching', label: 'Matching' },
  { id: 'matched', label: 'Matched' },
  { id: 'exception', label: 'Exceptions' },
  { id: 'paid', label: 'Paid' },
];

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatMoney = (value: number, currency = 'INR') => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
};

export default function P2PPage() {
  const [invoices, setInvoices] = useState<SupplierInvoice[]>([]);
  const [matches, setMatches] = useState<P2PMatch[]>([]);
  const [payments, setPayments] = useState<P2PPayment[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<InvoiceStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openInvoice, setOpenInvoice] = useState<SupplierInvoice | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('status', filter);
      params.set('page', '1');
      params.set('limit', '50');
      const [invRes, statsRes] = await Promise.all([
        apiGet<{ data: SupplierInvoice[]; total: number }>(
          `/private/p2p/invoices?${params.toString()}`,
        ),
        apiGet<DashboardStats>('/private/p2p/dashboard'),
      ]);
      setInvoices(Array.isArray(invRes?.data) ? invRes.data : []);
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load P2P data.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const list = filter === 'all' ? invoices : invoices.filter((i) => i.status === filter);
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [invoices, filter]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const inv of invoices) tally[inv.status] = (tally[inv.status] || 0) + 1;
    return tally;
  }, [invoices]);

  const createInvoice = async (payload: any) => {
    setCreateBusy(true);
    try {
      const saved = await apiPost<SupplierInvoice>(
        '/private/p2p/invoices',
        payload,
      );
      setCreateOpen(false);
      setInvoices((cur) => [saved, ...cur]);
      toast.success('Supplier invoice created');
      return saved;
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not create invoice'));
      throw caught;
    } finally {
      setCreateBusy(false);
    }
  };

  const submitInvoice = async (id: string) => {
    setBusyId(id);
    try {
      const saved = await apiPost<SupplierInvoice>(
        `/private/p2p/invoices/${id}/submit`,
        {},
      );
      setInvoices((cur) => cur.map((i) => (i.id === id ? saved : i)));
      setOpenInvoice(saved);
      toast.success('Invoice submitted for matching');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not submit invoice'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const runMatch = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiPost<{ invoice: SupplierInvoice; matches: P2PMatch[] }>(
        `/private/p2p/invoices/${id}/match`,
        {},
      );
      setInvoices((cur) => cur.map((i) => (i.id === id ? res.invoice : i)));
      setMatches(res.matches);
      setOpenInvoice(res.invoice);
      toast.success('Three-way match completed');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not run match'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const resolveException = async (matchId: string, matchStatus: MatchStatus, notes?: string) => {
    setBusyId(matchId);
    try {
      await apiPatch(`/private/p2p/matches/${matchId}/resolve`, {
        match_status: matchStatus,
        resolution_notes: notes,
      });
      const updated = await apiGet<SupplierInvoice>(
        `/private/p2p/invoices/${openInvoice?.id}`,
      );
      setInvoices((cur) => cur.map((i) => (i.id === updated.id ? updated : i)));
      setOpenInvoice(updated);
      toast.success('Match exception resolved');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not resolve exception'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const approvePayment = async (id: string, amount: number) => {
    setBusyId(id);
    try {
      const res = await apiPost<{ invoice: SupplierInvoice; payment: P2PPayment }>(
        '/private/p2p/payments',
        { invoice_id: id, amount },
      );
      setInvoices((cur) => cur.map((i) => (i.id === id ? res.invoice : i)));
      setPayments((cur) => [res.payment, ...cur]);
      toast.success('Invoice approved for payment');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not approve payment'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const openCreateDialog = () => setCreateOpen(true);
  const closeCreateDialog = () => setCreateOpen(false);
  const viewInvoice = (inv: SupplierInvoice) => setOpenInvoice(inv);
  const closeInvoice = () => setOpenInvoice(null);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Procure-to-Pay</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Match supplier invoices against purchase orders and goods receipts.
            Three-way match with tolerance rules, exception handling, and payment
            approval.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => openCreateDialog()} leftIcon={<FileText className="h-3.5 w-3.5" />}>
            New Invoice
          </Button>
        </div>
      </header>

      {/* Create Invoice Dialog */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Create Supplier Invoice</h2>
              <Button size="sm" onClick={closeCreateDialog} variant="outline" leftIcon={<X className="h-3.5 w-3.5" />}>Close</Button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">PO Number (optional)</label>
                <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-600">Invoice Number</label>
                  <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-600">Currency</label>
                    <select className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none">
                      <option>INR</option>
                      <option>USD</option>
                      <option>EUR</option>
                    </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">Supplier</label>
                <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">Total Amount</label>
                <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">Line items are matched against PO receipts after submission.</span>
                <Button size="sm" disabled={createBusy} onClick={() => {
                  toast.info('Form wired to backend API in next build');
                }}>
                  {createBusy ? 'Creating…' : 'Create Invoice'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Detail Drawer */}
      {openInvoice && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-xl border border-slate-200 shadow-2xl flex flex-col h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FileText className="h-4 w-4" /> {openInvoice.invoiceNumber}
              </h2>
              <Button size="sm" onClick={closeInvoice} variant="outline" leftIcon={<X className="h-3.5 w-3.5" />}>Close</Button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Status</p>
                  <span className={`mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_LABELS[openInvoice.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[openInvoice.status]?.label ?? openInvoice.status}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(openInvoice.totalAmount, openInvoice.currency)}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Matched</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(openInvoice.matchedAmount, openInvoice.currency)}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Exception</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(openInvoice.exceptionAmount, openInvoice.currency)}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {/* Invoice info */}
                <Card className="col-span-2">
                  <CardHeader className="p-4">
                    <CardTitle className="text-sm">Invoice Details</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-600">Supplier</span>
                        <span className="text-sm font-medium text-slate-900">{openInvoice.supplierName}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-600">Invoice #</span>
                        <span className="text-sm font-mono text-slate-900">{openInvoice.invoiceNumber}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-600">PO</span>
                        <span className="text-sm text-slate-500">{openInvoice.poId || '—'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-600">Created</span>
                        <span className="text-sm text-slate-500">{formatDate(openInvoice.createdAt)}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Match exceptions */}
                <Card>
                  <CardHeader className="p-4">
                    <CardTitle className="text-sm flex items-center gap-1.5">
                      <AlertTriangle className="h-3 w-3" /> Exceptions
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    {openInvoice.exceptionAmount > 0 ? (
                      <div className="space-y-3">
                        {(openInvoice.matchResult?.exceptions || []).map((exc: any, i: number) => (
                          <div key={i} className="p-3 rounded border border-rose-200 bg-rose-50">
                            <p className="text-xs font-medium text-rose-800">{exc.reason}</p>
                            <p className="text-[10px] text-slate-600">
                              {exc.component_name} &bull; PO qty {exc.po_quantity} vs invoiced {exc.invoiced_quantity}
                            </p>
                            <p className="text-[10px] text-slate-600 mt-1">
                              Amount variance: {formatMoney(exc.amount_variance, openInvoice.currency)}
                            </p>
                            <Button size="sm" onClick={() => {
  const n = window.prompt('Resolution notes (optional):');
  void resolveException(exc.po_line_id, 'matched', n ?? undefined);
}}>
                              Resolve as matched
                            </Button>
                          </div>
                        ))}
                        <p className="text-[10px] text-slate-500 mt-2">
                          Resolve exceptions to clear the invoice for payment.
                        </p>
                      </div>
                    ) : (
                      <div className="text-center py-4">
                        <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-500" />
                        <p className="mt-2 text-xs text-emerald-700">No match exceptions</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Actions */}
                <Card className="col-span-2">
                  <CardHeader className="p-4">
                    <CardTitle className="text-sm">Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {openInvoice.status === 'draft' && (
                        <Button
                          disabled={busyId === openInvoice.id}
                          onClick={() => void submitInvoice(openInvoice.id)}
                          leftIcon={<Mail className="h-3.5 w-3.5" />}
                          className="w-full"
                        >
                          {busyId === openInvoice.id ? 'Submitting…' : 'Submit for Matching'}
                        </Button>
                      )}
                      {openInvoice.status === 'submitted' && (
                        <Button
                          disabled={busyId === openInvoice.id}
                          onClick={() => void runMatch(openInvoice.id)}
                          leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                          className="w-full"
                        >
                          {busyId === openInvoice.id ? 'Matching…' : 'Run Three-Way Match'}
                        </Button>
                      )}
                      {openInvoice.status === 'matched' && (
                        <Button
                          disabled={busyId === openInvoice.id}
                          onClick={() => void approvePayment(openInvoice.id, openInvoice.matchedAmount)}
                          leftIcon={<DollarSign className="h-3.5 w-3.5" />}
                          className="w-full"
                        >
                          {busyId === openInvoice.id ? 'Approving…' : 'Approve for Payment'}
                        </Button>
                      )}
                      {openInvoice.status === 'exception' && (
                        <Button variant="outline" size="sm" onClick={() => {
                          const n = window.prompt('Resolution notes (optional):');
                          void resolveException('current', 'matched', n ?? undefined);
                        }} leftIcon={<Lock className="h-3.5 w-3.5" />} className="w-full">
                          Resolve Exception
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard stats */}
      {stats && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Invoices</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_invoices}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Matched Amount</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.matched_amount)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Match Exceptions</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.match_exceptions}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Paid Amount</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.paid_amount)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Invoice list */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-px">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium text-slate-500">Filter:</span>
          {P2P_FILTER_ITEMS.map((item) => {
            const active = filter === item.id;
            const count = counts[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
                {count > 0 ? <span className="ml-1 inline-flex min-w-[16px] items-center justify-center rounded bg-slate-200 px-1 py-0 text-[9px] font-semibold text-slate-600">{count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="text-[10px] text-slate-400">
          {invoices.length} invoice{invoices.length !== 1 ? 's' : ''}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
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
      ) : visible.length === 0 ? (
        <div className="border border-slate-200 bg-white p-12 text-center rounded-xl">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            {filter === 'all' ? 'No invoices yet' : `No ${filter} invoices`}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {filter === 'all'
              ? 'Create your first supplier invoice to begin the procure-to-pay match process.'
              : `No invoices with status "${filter}".`}
          </p>
          {filter !== 'all' && (
            <Button size="sm" className="mt-4" onClick={() => setFilter('all')} variant="outline">
              Show all invoices
            </Button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {visible.map((inv) => (
            <article
              key={inv.id}
              className="group border border-slate-200 bg-white p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
              onClick={() => viewInvoice(inv)}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${STATUS_LABELS[inv.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[inv.status]?.label ?? inv.status}
                    </span>
                    {inv.exceptionAmount > 0 && (
                      <span className="inline-flex items-center gap-1 border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                        <AlertTriangle className="h-3 w-3" /> Exception
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-slate-700">
                    {inv.invoiceNumber}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 truncate" title={inv.supplierName}>
                    {inv.supplierName}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                    <DollarSign className="h-3 w-3" /> {formatMoney(inv.totalAmount, inv.currency)}
                    {' · '}
                    <Clock className="h-3 w-3" /> {formatDate(inv.createdAt)}
                  </p>
                </div>
                <div className="flex items-end gap-2">
                  <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-600" />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Three-way match compares each invoice line against the purchase order and the
        goods-received quantity. Variances beyond tolerance are flagged as exceptions and
        must be resolved before payment approval.
      </p>
    </div>
  );
}
