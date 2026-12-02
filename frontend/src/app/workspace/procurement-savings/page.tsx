'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DollarSign, RefreshCw, Target, TrendingUp, ShieldCheck, Plus, Trash2, CheckCircle2 } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPatch, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type SavingsStatus = 'identified' | 'validated' | 'approved' | 'in_progress' | 'realized' | 'verified' | 'on_hold' | 'cancelled';
type SavingsCategory = 'cost_reduction' | 'cost_avoidance' | 'price_reduction' | 'process_improvement' | 'demand_management' | 'specification_change' | 'supplier_consolidation' | 'should_cost' | 'negotiation' | 'other';
type SavingsType = 'hard' | 'soft' | 'cost_avoidance';
type SavingsPriority = 'low' | 'medium' | 'high' | 'critical';
type RealizationStatus = 'pending' | 'verified' | 'rejected';
type ShouldCostStatus = 'draft' | 'reviewed' | 'approved' | 'archived';

interface Initiative {
  id: string;
  code: string;
  title: string;
  description?: string;
  category: SavingsCategory;
  status: SavingsStatus;
  savings_type: SavingsType;
  priority: SavingsPriority;
  baseline_amount: number;
  target_amount: number;
  realized_amount: number;
  verified_amount: number;
  currency: string;
  start_date?: string | null;
  target_date?: string | null;
  realized_date?: string | null;
  spend_category?: string;
  supplier_name?: string;
  department?: string;
  annualized?: boolean;
  recurrence?: string;
  owner_name?: string;
  notes?: string;
  version?: number;
  created_at: string;
}

interface Realization {
  id: string;
  initiative_id: string;
  realization_date: string;
  amount: number;
  currency: string;
  description?: string;
  evidence?: string;
  status: RealizationStatus;
  verified_by_name?: string;
  verified_at?: string | null;
  verification_notes?: string;
  created_at: string;
}

interface ShouldCost {
  id: string;
  study_code: string;
  title: string;
  product_name?: string;
  sku?: string;
  target_cost: number;
  should_cost: number;
  actual_cost: number;
  variance: number;
  variance_pct: number;
  currency: string;
  status: ShouldCostStatus;
  components?: { name: string; cost: number; source?: string }[];
  notes?: string;
  created_at: string;
}

interface Summary {
  initiatives: { total: number; by_status: Record<string, number>; by_category: Record<string, number>; by_type: Record<string, number>; by_priority: Record<string, number> };
  savings: { baseline: number; target: number; realized: number; verified: number; remaining_to_target: number; progress_pct: number; verified_pct: number; savings_rate_pct: number; verification_rate_pct: number; on_track: boolean; over_achieved: boolean; shortfall: number };
  pipeline: { count: number; baseline: number; target: number; realized: number; verified: number };
  realizations: { total: number; pending: number; verified: number; rejected: number };
  should_cost: { studies: number; favorable: number; draft: number; approved: number };
}

const STATUS_LABELS: Record<string, string> = {
  identified: 'Identified',
  validated: 'Validated',
  approved: 'Approved',
  in_progress: 'In Progress',
  realized: 'Realized',
  verified: 'Verified',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

const STATUS_COLORS: Record<string, string> = {
  identified: 'bg-slate-100 text-slate-700',
  validated: 'bg-blue-100 text-blue-700',
  approved: 'bg-indigo-100 text-indigo-700',
  in_progress: 'bg-amber-100 text-amber-700',
  realized: 'bg-emerald-100 text-emerald-700',
  verified: 'bg-emerald-200 text-emerald-800',
  on_hold: 'bg-orange-100 text-orange-700',
  cancelled: 'bg-rose-100 text-rose-700',
};

const CATEGORY_LABELS: Record<string, string> = {
  cost_reduction: 'Cost Reduction',
  cost_avoidance: 'Cost Avoidance',
  price_reduction: 'Price Reduction',
  process_improvement: 'Process Improvement',
  demand_management: 'Demand Management',
  specification_change: 'Spec Change',
  supplier_consolidation: 'Supplier Consolidation',
  should_cost: 'Should-Cost',
  negotiation: 'Negotiation',
  other: 'Other',
};

const formatMoney = (value: number, currency = 'USD') => {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2 }).format(value ?? 0);
  } catch {
    return `${currency} ${(value ?? 0).toFixed(2)}`;
  }
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function ProcurementSavingsPage() {
  const [initiatives, setInitiatives] = useState<Initiative[]>([]);
  const [realizations, setRealizations] = useState<Realization[]>([]);
  const [shouldCosts, setShouldCosts] = useState<ShouldCost[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'overview' | 'initiatives' | 'realizations' | 'shouldcost'>('overview');

  // Create initiative modal
  const [showCreate, setShowCreate] = useState(false);
  const [newInit, setNewInit] = useState({
    title: '', description: '', category: 'cost_reduction' as SavingsCategory, savings_type: 'hard' as SavingsType,
    priority: 'medium' as SavingsPriority, baseline_amount: '', target_amount: '', currency: 'USD',
    spend_category: '', supplier_name: '', department: '', annualized: false, recurrence: 'one_time',
  });

  // Create realization modal
  const [showReal, setShowReal] = useState(false);
  const [newReal, setNewReal] = useState({ initiative_id: '', amount: '', description: '', evidence: '', realization_date: '' });

  // Create should-cost modal
  const [showSc, setShowSc] = useState(false);
  const [newSc, setNewSc] = useState({ title: '', product_name: '', sku: '', should_cost: '', actual_cost: '', target_cost: '', currency: 'USD', status: 'draft' as ShouldCostStatus });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [initRes, realRes, scRes, sumRes] = await Promise.all([
        apiGet<Initiative[]>('/private/procurement-savings/initiatives'),
        apiGet<Realization[]>('/private/procurement-savings/realizations'),
        apiGet<ShouldCost[]>('/private/procurement-savings/should-cost'),
        apiGet<Summary>('/private/procurement-savings/summary'),
      ]);
      setInitiatives(Array.isArray(initRes) ? initRes : []);
      setRealizations(Array.isArray(realRes) ? realRes : []);
      setShouldCosts(Array.isArray(scRes) ? scRes : []);
      setSummary(sumRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load procurement savings data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createInitiative = async () => {
    if (!newInit.title.trim()) { toast.error('Title is required'); return; }
    try {
      await apiPost('/private/procurement-savings/initiatives', {
        title: newInit.title,
        description: newInit.description,
        category: newInit.category,
        savings_type: newInit.savings_type,
        priority: newInit.priority,
        baseline_amount: Number(newInit.baseline_amount) || 0,
        target_amount: Number(newInit.target_amount) || 0,
        currency: newInit.currency,
        spend_category: newInit.spend_category,
        supplier_name: newInit.supplier_name,
        department: newInit.department,
        annualized: newInit.annualized,
        recurrence: newInit.recurrence,
      });
      toast.success('Savings initiative created');
      setShowCreate(false);
      setNewInit({ title: '', description: '', category: 'cost_reduction', savings_type: 'hard', priority: 'medium', baseline_amount: '', target_amount: '', currency: 'USD', spend_category: '', supplier_name: '', department: '', annualized: false, recurrence: 'one_time' });
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not create initiative.'));
    }
  };

  const createRealization = async () => {
    if (!newReal.initiative_id) { toast.error('Select an initiative'); return; }
    if (!newReal.amount) { toast.error('Amount is required'); return; }
    try {
      await apiPost('/private/procurement-savings/realizations', {
        initiative_id: newReal.initiative_id,
        amount: Number(newReal.amount),
        description: newReal.description,
        evidence: newReal.evidence,
        realization_date: newReal.realization_date || undefined,
      });
      toast.success('Realization recorded');
      setShowReal(false);
      setNewReal({ initiative_id: '', amount: '', description: '', evidence: '', realization_date: '' });
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not record realization.'));
    }
  };

  const verifyRealization = async (id: string, status: 'verified' | 'rejected') => {
    try {
      await apiPatch(`/private/procurement-savings/realizations/${id}/verify`, { status, verification_notes: status === 'verified' ? 'Verified' : 'Rejected' });
      toast.success(`Realization ${status}`);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not verify realization.'));
    }
  };

  const deleteInitiative = async (id: string) => {
    if (!confirm('Delete this initiative and its realizations?')) return;
    try {
      await apiDelete(`/private/procurement-savings/initiatives/${id}`);
      toast.success('Initiative deleted');
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not delete initiative.'));
    }
  };

  const createShouldCost = async () => {
    if (!newSc.title.trim()) { toast.error('Title is required'); return; }
    if (!newSc.should_cost) { toast.error('Should-cost is required'); return; }
    try {
      await apiPost('/private/procurement-savings/should-cost', {
        title: newSc.title,
        product_name: newSc.product_name,
        sku: newSc.sku,
        should_cost: Number(newSc.should_cost),
        actual_cost: Number(newSc.actual_cost) || 0,
        target_cost: Number(newSc.target_cost) || 0,
        currency: newSc.currency,
        status: newSc.status,
      });
      toast.success('Should-cost study created');
      setShowSc(false);
      setNewSc({ title: '', product_name: '', sku: '', should_cost: '', actual_cost: '', target_cost: '', currency: 'USD', status: 'draft' });
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not create study.'));
    }
  };

  const deleteShouldCost = async (id: string) => {
    if (!confirm('Delete this should-cost study?')) return;
    try {
      await apiDelete(`/private/procurement-savings/should-cost/${id}`);
      toast.success('Study deleted');
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not delete study.'));
    }
  };

  const initiativeMap = useMemo(() => {
    const m = new Map<string, Initiative>();
    for (const i of initiatives) m.set(i.id, i);
    return m;
  }, [initiatives]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Procurement Savings &amp; Cost Avoidance</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Track savings initiatives, realized savings, verification and should-cost analyses.
            Monitor progress against baseline, target and verified savings across the procurement portfolio.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        {(['overview', 'initiatives', 'realizations', 'shouldcost'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            {t === 'overview' ? 'Overview' : t === 'initiatives' ? 'Initiatives' : t === 'realizations' ? 'Realizations' : 'Should-Cost'}
          </button>
        ))}
      </div>

      {error && <div className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded p-3">{error}</div>}

      {loading && !summary && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20" />)}
        </div>
      )}

      {/* Overview */}
      {tab === 'overview' && summary && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Baseline Spend</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(summary.savings.baseline)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Target Savings</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(summary.savings.target)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Realized</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">{formatMoney(summary.savings.realized)}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Verified</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-800">{formatMoney(summary.savings.verified)}</p>
            </CardContent></Card>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-3">
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Progress</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{summary.savings.progress_pct}%</p>
              <p className="text-[10px] text-slate-400">{summary.savings.on_track ? 'On track' : 'Behind plan'}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Savings Rate</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{summary.savings.savings_rate_pct}%</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Initiatives</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{summary.initiatives.total}</p>
            </CardContent></Card>
            <Card><CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Should-Cost Studies</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{summary.should_cost.studies}</p>
              <p className="text-[10px] text-slate-400">{summary.should_cost.favorable} favorable</p>
            </CardContent></Card>
          </div>

          {/* Status breakdown */}
          <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Initiatives by Status</h2>
            <div className="grid gap-2 sm:grid-cols-4">
              {Object.entries(summary.initiatives.by_status).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between p-2 rounded border border-slate-100 bg-slate-50">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${STATUS_COLORS[k] ?? 'bg-slate-100 text-slate-700'}`}>{STATUS_LABELS[k] ?? k}</span>
                  <span className="text-sm font-bold text-slate-900">{v}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Category breakdown */}
          <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Initiatives by Category</h2>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {Object.entries(summary.initiatives.by_category).filter(([, v]) => v > 0).map(([k, v]) => (
                <div key={k} className="p-2 rounded border border-slate-100 bg-slate-50">
                  <p className="text-[10px] text-slate-500">{CATEGORY_LABELS[k] ?? k}</p>
                  <p className="text-lg font-bold text-slate-900">{v}</p>
                </div>
              ))}
              {Object.values(summary.initiatives.by_category).every((v) => v === 0) && (
                <p className="text-xs text-slate-400 col-span-full">No initiatives yet.</p>
              )}
            </div>
          </section>
        </>
      )}

      {/* Initiatives tab */}
      {tab === 'initiatives' && (
        <>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowCreate(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Initiative</Button>
          </div>
          {showCreate && (
            <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">New Savings Initiative</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Title" value={newInit.title} onChange={(e) => setNewInit({ ...newInit, title: e.target.value })} />
                <select className="border border-slate-200 rounded px-3 py-2 text-sm" value={newInit.category} onChange={(e) => setNewInit({ ...newInit, category: e.target.value as SavingsCategory })}>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select className="border border-slate-200 rounded px-3 py-2 text-sm" value={newInit.savings_type} onChange={(e) => setNewInit({ ...newInit, savings_type: e.target.value as SavingsType })}>
                  <option value="hard">Hard Savings</option>
                  <option value="soft">Soft Savings</option>
                  <option value="cost_avoidance">Cost Avoidance</option>
                </select>
                <select className="border border-slate-200 rounded px-3 py-2 text-sm" value={newInit.priority} onChange={(e) => setNewInit({ ...newInit, priority: e.target.value as SavingsPriority })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Baseline amount" type="number" value={newInit.baseline_amount} onChange={(e) => setNewInit({ ...newInit, baseline_amount: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Target amount" type="number" value={newInit.target_amount} onChange={(e) => setNewInit({ ...newInit, target_amount: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Spend category" value={newInit.spend_category} onChange={(e) => setNewInit({ ...newInit, spend_category: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Supplier name" value={newInit.supplier_name} onChange={(e) => setNewInit({ ...newInit, supplier_name: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Department" value={newInit.department} onChange={(e) => setNewInit({ ...newInit, department: e.target.value })} />
                <textarea className="border border-slate-200 rounded px-3 py-2 text-sm sm:col-span-2" placeholder="Description" value={newInit.description} onChange={(e) => setNewInit({ ...newInit, description: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void createInitiative()}>Create</Button>
                <Button size="sm" variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              </div>
            </div>
          )}

          <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Code</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Title</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Category</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Status</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Baseline</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Target</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Realized</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Verified</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {initiatives.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-xs text-slate-600">{i.code}</td>
                    <td className="px-4 py-2 font-medium text-slate-900">{i.title}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{CATEGORY_LABELS[i.category] ?? i.category}</td>
                    <td className="px-4 py-2"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${STATUS_COLORS[i.status] ?? 'bg-slate-100 text-slate-700'}`}>{STATUS_LABELS[i.status] ?? i.status}</span></td>
                    <td className="px-4 py-2 text-right font-mono text-slate-900">{formatMoney(i.baseline_amount, i.currency)}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-900">{formatMoney(i.target_amount, i.currency)}</td>
                    <td className="px-4 py-2 text-right font-mono text-emerald-700">{formatMoney(i.realized_amount, i.currency)}</td>
                    <td className="px-4 py-2 text-right font-mono text-emerald-800">{formatMoney(i.verified_amount, i.currency)}</td>
                    <td className="px-4 py-2 text-right">
                      <button onClick={() => void deleteInitiative(i.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
                {initiatives.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-400">No initiatives yet.</td></tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* Realizations tab */}
      {tab === 'realizations' && (
        <>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowReal(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Record Realization</Button>
          </div>
          {showReal && (
            <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Record Realized Savings</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <select className="border border-slate-200 rounded px-3 py-2 text-sm" value={newReal.initiative_id} onChange={(e) => setNewReal({ ...newReal, initiative_id: e.target.value })}>
                  <option value="">Select initiative</option>
                  {initiatives.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.title}</option>)}
                </select>
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Amount" type="number" value={newReal.amount} onChange={(e) => setNewReal({ ...newReal, amount: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Realization date (optional)" type="date" value={newReal.realization_date} onChange={(e) => setNewReal({ ...newReal, realization_date: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Evidence / reference" value={newReal.evidence} onChange={(e) => setNewReal({ ...newReal, evidence: e.target.value })} />
                <textarea className="border border-slate-200 rounded px-3 py-2 text-sm sm:col-span-2" placeholder="Description" value={newReal.description} onChange={(e) => setNewReal({ ...newReal, description: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void createRealization()}>Record</Button>
                <Button size="sm" variant="outline" onClick={() => setShowReal(false)}>Cancel</Button>
              </div>
            </div>
          )}

          <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Initiative</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Date</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Amount</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Status</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Description</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {realizations.map((r) => {
                  const init = initiativeMap.get(r.initiative_id);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-xs text-slate-600">{init ? `${init.code}` : r.initiative_id.slice(0, 8)}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">{formatDate(r.realization_date)}</td>
                      <td className="px-4 py-2 text-right font-mono text-emerald-700">{formatMoney(r.amount, r.currency)}</td>
                      <td className="px-4 py-2"><span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${r.status === 'verified' ? 'bg-emerald-100 text-emerald-700' : r.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{r.status}</span></td>
                      <td className="px-4 py-2 text-xs text-slate-500 max-w-[240px] truncate">{r.description || '—'}</td>
                      <td className="px-4 py-2 text-right">
                        {r.status === 'pending' && (
                          <div className="flex gap-1 justify-end">
                            <button onClick={() => void verifyRealization(r.id, 'verified')} className="text-emerald-600 hover:text-emerald-800" title="Verify"><CheckCircle2 className="h-3.5 w-3.5" /></button>
                            <button onClick={() => void verifyRealization(r.id, 'rejected')} className="text-rose-600 hover:text-rose-800" title="Reject"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {realizations.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">No realizations recorded.</td></tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* Should-cost tab */}
      {tab === 'shouldcost' && (
        <>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowSc(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Study</Button>
          </div>
          {showSc && (
            <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">New Should-Cost Study</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Title" value={newSc.title} onChange={(e) => setNewSc({ ...newSc, title: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Product name" value={newSc.product_name} onChange={(e) => setNewSc({ ...newSc, product_name: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="SKU" value={newSc.sku} onChange={(e) => setNewSc({ ...newSc, sku: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Should-cost" type="number" value={newSc.should_cost} onChange={(e) => setNewSc({ ...newSc, should_cost: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Actual cost" type="number" value={newSc.actual_cost} onChange={(e) => setNewSc({ ...newSc, actual_cost: e.target.value })} />
                <input className="border border-slate-200 rounded px-3 py-2 text-sm" placeholder="Target cost" type="number" value={newSc.target_cost} onChange={(e) => setNewSc({ ...newSc, target_cost: e.target.value })} />
                <select className="border border-slate-200 rounded px-3 py-2 text-sm" value={newSc.status} onChange={(e) => setNewSc({ ...newSc, status: e.target.value as ShouldCostStatus })}>
                  <option value="draft">Draft</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="approved">Approved</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void createShouldCost()}>Create</Button>
                <Button size="sm" variant="outline" onClick={() => setShowSc(false)}>Cancel</Button>
              </div>
            </div>
          )}

          <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Code</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Title</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Product</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Should-Cost</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Actual</th>
                  <th className="text-right px-4 py-2 text-[10px] font-medium text-slate-500">Variance</th>
                  <th className="text-left px-4 py-2 text-[10px] font-medium text-slate-500">Status</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shouldCosts.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-xs text-slate-600">{s.study_code}</td>
                    <td className="px-4 py-2 font-medium text-slate-900">{s.title}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{s.product_name || s.sku || '—'}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-900">{formatMoney(s.should_cost, s.currency)}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-900">{formatMoney(s.actual_cost, s.currency)}</td>
                    <td className={`px-4 py-2 text-right font-mono font-semibold ${s.variance >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(s.variance, s.currency)} ({s.variance_pct}%)</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{s.status}</td>
                    <td className="px-4 py-2 text-right">
                      <button onClick={() => void deleteShouldCost(s.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
                {shouldCosts.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">No should-cost studies.</td></tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}

      <p className="text-[11px] text-slate-400">
        Savings initiatives track baseline vs. target vs. realized vs. verified savings. Realizations are recorded against initiatives and verified by finance. Should-cost studies compare target, should-cost and actual cost to identify cost-reduction opportunities.
      </p>
    </div>
  );
}
