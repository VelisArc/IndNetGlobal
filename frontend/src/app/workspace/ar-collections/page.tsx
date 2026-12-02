'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Mail, RefreshCw, ShieldCheck, X, ChevronRight } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type CaseStatus = 'open' | 'in_dispute' | 'promise' | 'escalated' | 'closed';
type AgingBucket = 'current' | '1_30' | '31_60' | '61_90' | 'over_90';
type Priority = 'low' | 'medium' | 'high' | 'critical';

interface CollectionCase {
  id: string;
  case_number: string;
  customer_name: string;
  invoice_number: string;
  currency: string;
  original_amount: number;
  outstanding_amount: number;
  days_past_due: number;
  aging_bucket: AgingBucket;
  status: CaseStatus;
  priority: Priority;
  risk_score: number;
  assigned_name?: string | null;
  next_action_date?: string | null;
  created_at: string;
}

interface DashboardStats {
  total_cases: number;
  total_outstanding: number;
  by_bucket: Record<string, number>;
  by_status: Record<string, number>;
  critical_cases: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  open: { label: 'Open', color: 'bg-slate-100 text-slate-700' },
  in_dispute: { label: 'In Dispute', color: 'bg-amber-100 text-amber-700' },
  promise: { label: 'Promise to Pay', color: 'bg-blue-100 text-blue-700' },
  escalated: { label: 'Escalated', color: 'bg-rose-100 text-rose-700' },
  closed: { label: 'Closed', color: 'bg-slate-100 text-slate-500' },
};

const BUCKET_LABELS: Record<string, string> = {
  current: 'Current',
  '1_30': '1-30 Days',
  '31_60': '31-60 Days',
  '61_90': '61-90 Days',
  over_90: 'Over 90 Days',
};

const AR_FILTER_ITEMS: Array<{ id: CaseStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'in_dispute', label: 'Disputed' },
  { id: 'promise', label: 'Promise' },
  { id: 'escalated', label: 'Escalated' },
  { id: 'closed', label: 'Closed' },
];

const formatMoney = (value: number, currency = 'INR') => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2 }).format(value);
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function ARCollectionsPage() {
  const [cases, setCases] = useState<CollectionCase[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<CaseStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('status', filter);
      const [casesRes, statsRes] = await Promise.all([
        apiGet<CollectionCase[]>(`/private/collections/cases?${params.toString()}`),
        apiGet<DashboardStats>('/private/collections/summary'),
      ]);
      setCases(Array.isArray(casesRes) ? casesRes : []);
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load collections data.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const list = filter === 'all' ? cases : cases.filter((c) => c.status === filter);
    return [...list].sort((a, b) => b.risk_score - a.risk_score);
  }, [cases, filter]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const c of cases) tally[c.status] = (tally[c.status] || 0) + 1;
    return tally;
  }, [cases]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AR Collections</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Manage overdue receivables with aging buckets, collection cases, dunning
            cadence, and promise-to-pay tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Outstanding</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.total_outstanding)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Cases</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_cases}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Critical</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.critical_cases}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Over 90 Days</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.by_bucket?.over_90 ?? 0}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-px">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium text-slate-500">Filter:</span>
          {AR_FILTER_ITEMS.map((item) => {
            const active = filter === item.id;
            const count = counts[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
                {count > 0 ? <span className="ml-1 inline-flex min-w-[16px] items-center justify-center rounded bg-slate-200 px-1 py-0 text-[9px] font-semibold text-slate-600">{count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="text-[10px] text-slate-400">{cases.length} case{cases.length !== 1 ? 's' : ''}</div>
      </div>

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => (<Skeleton key={i} className="h-48 w-full" />))}</div>
      ) : error ? (
        <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="border border-slate-200 bg-white p-12 text-center rounded-xl">
          <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">No collection cases</h3>
          <p className="mt-1 text-xs text-slate-500">All receivables are current.</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {visible.map((c) => (
            <article key={c.id} className="group border border-slate-200 bg-white p-4 sm:p-5 hover:border-slate-300 transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${STATUS_LABELS[c.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[c.status]?.label ?? c.status}
                    </span>
                    {c.priority === 'critical' && (
                      <span className="inline-flex items-center gap-1 border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                        <AlertTriangle className="h-3 w-3" /> Critical
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-slate-700">{c.case_number}</h3>
                  <p className="mt-1 text-xs text-slate-500 truncate" title={c.customer_name}>{c.customer_name}</p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                    <Mail className="h-3 w-3" /> {formatMoney(c.outstanding_amount, c.currency)}
                    {' · '}
                    <Clock className="h-3 w-3" /> {c.days_past_due} days past due
                  </p>
                </div>
                <div className="flex items-end gap-2">
                  <div className={`px-2 py-1 rounded text-[9px] font-bold border ${c.aging_bucket === 'over_90' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                    {BUCKET_LABELS[c.aging_bucket]}
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-600" />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Collection cases track overdue customer invoices across aging buckets. Critical
        cases require immediate collector action; escalated cases trigger dunning notices.
      </p>
    </div>
  );
}
