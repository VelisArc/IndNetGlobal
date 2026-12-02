'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Copy, DollarSign, RefreshCw, ShieldCheck, X, ChevronRight } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type PoolStatus = 'active' | 'archived';
type RunStatus = 'draft' | 'approved' | 'posted' | 'voided';

interface CostPool {
  id: string;
  pool_name: string;
  description?: string | null;
  total_amount: number;
  currency: string;
  status: PoolStatus;
  created_at: string;
}

interface AllocationRule {
  id: string;
  rule_name: string;
  pool_id?: string | null;
  allocation_basis: string;
  basis_value?: string | null;
  status: string;
  created_at: string;
}

interface AllocationRun {
  id: string;
  pool_id?: string | null;
  run_name: string;
  status: RunStatus;
  total_allocated: number;
  currency: string;
  created_at: string;
}

interface CostCenterBudget {
  id: string;
  cost_center: string;
  period: string;
  budgeted_amount: number;
  actual_amount: number;
  currency: string;
  variance: number;
}

interface DashboardStats {
  total_pools: number;
  total_allocated: number;
  total_budgeted: number;
  total_actual: number;
  active_pools: number;
  pending_runs: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  archived: { label: 'Archived', color: 'bg-slate-100 text-slate-500' },
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  approved: { label: 'Approved', color: 'bg-blue-100 text-blue-700' },
  posted: { label: 'Posted', color: 'bg-emerald-100 text-emerald-700' },
  voided: { label: 'Voided', color: 'bg-rose-100 text-rose-700' },
};

const formatMoney = (value: number, currency = 'INR') => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2 }).format(value);
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function CostAllocationPage() {
  const [pools, setPools] = useState<CostPool[]>([]);
  const [rules, setRules] = useState<AllocationRule[]>([]);
  const [runs, setRuns] = useState<AllocationRun[]>([]);
  const [budgets, setBudgets] = useState<CostCenterBudget[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [poolsRes, rulesRes, runsRes, budgetsRes, statsRes] = await Promise.all([
        apiGet<CostPool[]>('/private/cost-allocation/pools?limit=50'),
        apiGet<AllocationRule[]>('/private/cost-allocation/rules?limit=50'),
        apiGet<AllocationRun[]>('/private/cost-allocation/runs?limit=50'),
        apiGet<CostCenterBudget[]>('/private/cost-allocation/budgets'),
        apiGet<DashboardStats>('/private/cost-allocation/stats'),
      ]);
      setPools(Array.isArray(poolsRes) ? poolsRes : []);
      setRules(Array.isArray(rulesRes) ? rulesRes : []);
      setRuns(Array.isArray(runsRes) ? runsRes : []);
      setBudgets(Array.isArray(budgetsRes) ? budgetsRes : []);
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load cost allocation data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activePools = pools.filter((p) => p.status === 'active');
  const draftRuns = runs.filter((r) => r.status === 'draft');

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Cost Allocation</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Allocate shared costs across cost centres using pools, rules and runs.
            Track budget versus actual with variance and risk bands.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Cost Pools</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_pools}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Allocated</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.total_allocated)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Budgeted</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.total_budgeted)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Actual</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(stats.total_actual)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Pending Runs</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.pending_runs}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4 mt-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Cost Pools */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Cost Pools</h2>
          </div>
          <div className="space-y-3">
            {activePools.map((p) => (
              <div key={p.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-slate-900">{p.pool_name}</div>
                    <div className="text-[10px] text-slate-500">{p.currency}</div>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[p.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[p.status]?.label ?? p.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">{p.description || 'No description'}</div>
                <div className="mt-2 text-right font-mono text-slate-900">{formatMoney(p.total_amount, p.currency)}</div>
              </div>
            ))}
            {activePools.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No cost pools</p>}
          </div>
        </section>

        {/* Allocation Rules */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Allocation Rules</h2>
          </div>
          <div className="space-y-3">
            {rules.map((r) => (
              <div key={r.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900">{r.rule_name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-50 text-slate-500 border border-slate-200`}>{r.status}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{r.allocation_basis}</div>
                <div className="text-xs text-slate-500 mt-0.5">Basis: {r.basis_value || '—'}</div>
              </div>
            ))}
            {rules.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No allocation rules</p>}
          </div>
        </section>

        {/* Allocation Runs */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Allocation Runs</h2>
          </div>
          <div className="space-y-3">
            {draftRuns.map((r) => (
              <div key={r.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between items-start">
                  <div className="font-medium text-slate-900">{r.run_name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[r.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>{STATUS_LABELS[r.status]?.label ?? r.status}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">Pool: {r.pool_id || '—'}</div>
                <div className="mt-2 text-right font-mono text-slate-900">{formatMoney(r.total_allocated, r.currency)}</div>
              </div>
            ))}
            {draftRuns.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No allocation runs</p>}
          </div>
        </section>
      </div>

      {/* Budgets / Variance table */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Cost Centre Budgets &amp; Variance</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Cost Centre</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Period</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Budgeted</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Actual</th>
                <th className="text-right pb-2 text-[10px] font-medium text-slate-500">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {budgets.map((b) => (
                <tr key={b.id} className="group hover:bg-slate-50">
                  <td className="pb-3 font-medium text-slate-900">{b.cost_center}</td>
                  <td className="pb-3 text-slate-500">{b.period}</td>
                  <td className="pb-3 text-right font-mono text-slate-900">{formatMoney(b.budgeted_amount, b.currency)}</td>
                  <td className="pb-3 text-right font-mono text-slate-900">{formatMoney(b.actual_amount, b.currency)}</td>
                  <td className="pb-3 text-right font-mono">
                    <span className={`font-semibold ${b.variance >= 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatMoney(Math.abs(b.variance), b.currency)}
                    </span>
                  </td>
                </tr>
              ))}
              {budgets.length === 0 && (
                <tr>
                  <td colSpan={5} className="pb-8 text-center text-slate-400 text-xs">No budgets configured</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] text-slate-400">
        Cost pools collect shared expenses; allocation rules distribute them across cost
        centres; runs create draft allocations that can be approved, posted to budgets,
        or voided. Variance highlights over/under-spend per centre.
      </p>
    </div>
  );
}
