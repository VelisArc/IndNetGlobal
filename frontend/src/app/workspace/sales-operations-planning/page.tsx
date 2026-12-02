'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  Gauge,
  Layers,
  Loader2,
  Plus,
  Scale,
  Send,
  Sparkles,
  XCircle,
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
import { exportCsv } from '@/lib/export-csv';
import { Toaster, toast } from 'sonner';

const CYCLE_STATUSES = [
  'draft',
  'data_collection',
  'reconciled',
  'consensus',
  'approved',
  'published',
  'cancelled',
] as const;

const DEMAND_SOURCES = ['forecast', 'crm', 'manual', 'upload'] as const;

const DECISIONS = ['accept', 'rebalance', 'escalate', 'reject'] as const;

/** Lifecycle order used to offer only valid next states in the UI. */
const NEXT_STATUSES: Record<string, string[]> = {
  draft: ['data_collection', 'cancelled'],
  data_collection: ['reconciled', 'cancelled'],
  reconciled: ['consensus', 'approved', 'data_collection', 'cancelled'],
  consensus: ['approved', 'reconciled', 'cancelled'],
  approved: ['published', 'consensus'],
  published: [],
  cancelled: [],
};

const statusVariant = (s: string): any =>
  ({
    draft: 'secondary',
    data_collection: 'default',
    reconciled: 'default',
    consensus: 'default',
    approved: 'default',
    published: 'default',
    cancelled: 'destructive',
  }[s] || 'secondary');

const severityVariant = (s: string): any =>
  ({
    balanced: 'secondary',
    watch: 'default',
    at_risk: 'destructive',
    critical: 'destructive',
  }[s] || 'secondary');

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const pct = (v: unknown) => `${(num(v) * 100).toFixed(1)}%`;

function currentPeriod(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

interface DemandDraft {
  sku: string;
  category: string;
  period: string;
  forecast_quantity: string;
  pipeline_quantity: string;
  unit: string;
  source: string;
  confidence: string;
}

interface SupplyDraft {
  sku: string;
  period: string;
  opening_stock: string;
  planned_receipts: string;
  planned_production: string;
  capacity_quantity: string;
  lead_time_days: string;
  unit: string;
}

const emptyDemand = (period: string): DemandDraft => ({
  sku: '',
  category: '',
  period,
  forecast_quantity: '',
  pipeline_quantity: '',
  unit: 'pcs',
  source: 'manual',
  confidence: '70',
});

const emptySupply = (period: string): SupplyDraft => ({
  sku: '',
  period,
  opening_stock: '',
  planned_receipts: '',
  planned_production: '',
  capacity_quantity: '',
  lead_time_days: '',
  unit: 'pcs',
});

export default function SalesOperationsPlanningPage() {
  const [summary, setSummary] = useState<any>(null);
  const [cycles, setCycles] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [tab, setTab] = useState<'overview' | 'demand' | 'supply' | 'gaps' | 'scenarios' | 'consensus'>(
    'overview',
  );

  // modals
  const [cycleModal, setCycleModal] = useState(false);
  const [demandModal, setDemandModal] = useState(false);
  const [supplyModal, setSupplyModal] = useState(false);
  const [scenarioModal, setScenarioModal] = useState(false);
  const [consensusModal, setConsensusModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [cycleForm, setCycleForm] = useState({ period: currentPeriod(), notes: '' });
  const [demandRows, setDemandRows] = useState<DemandDraft[]>([]);
  const [supplyRows, setSupplyRows] = useState<SupplyDraft[]>([]);
  const [scenarioForm, setScenarioForm] = useState({
    name: '',
    demand_multiplier: '1',
    supply_multiplier: '1',
    lead_time_delta_days: '0',
    price_multiplier: '1',
  });
  const [consensusForm, setConsensusForm] = useState({ decision: 'accept', rationale: '' });

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await apiGet('/private/sop/summary'));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load S&OP summary');
    }
  }, []);

  const loadCycles = useCallback(async () => {
    setLoadingList(true);
    try {
      const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const rows = await apiGet<any[]>(`/private/sop/cycles${query}`);
      setCycles(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load planning cycles');
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    try {
      setDetail(await apiGet(`/private/sop/cycles/${id}`));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load cycle detail');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadCycles();
  }, [loadCycles]);

  useEffect(() => {
    if (cycles.length && !selectedId) setSelectedId(cycles[0].id);
  }, [cycles, selectedId]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const cycle = detail?.cycle;
  const period = cycle?.period || currentPeriod();

  const locked = useMemo(
    () => (cycle ? ['published', 'cancelled'].includes(cycle.status) : false),
    [cycle],
  );

  /**
   * `recordConsensus` moves the cycle to `approved` (accept) or back to
   * `consensus` (anything else), so the backend rejects a decision raised from
   * `draft` or `data_collection`. Gate the button on that transition existing.
   */
  const canRecordConsensus = useMemo(() => {
    const next = cycle ? NEXT_STATUSES[cycle.status] || [] : [];
    return next.includes('approved') || next.includes('consensus');
  }, [cycle]);

  const openDemandModal = () => {
    setDemandRows([emptyDemand(period)]);
    setDemandModal(true);
  };

  const openSupplyModal = () => {
    setSupplyRows([emptySupply(period)]);
    setSupplyModal(true);
  };

  const submitCycle = async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cycleForm.period)) {
      toast.error('Period must be in YYYY-MM format');
      return;
    }
    setSaving(true);
    try {
      const created: any = await apiPost('/private/sop/cycles', {
        period: cycleForm.period,
        notes: cycleForm.notes,
      });
      toast.success('Planning cycle created');
      setCycleModal(false);
      setCycleForm({ period: currentPeriod(), notes: '' });
      await loadCycles();
      await loadSummary();
      setSelectedId(created.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create cycle');
    } finally {
      setSaving(false);
    }
  };

  const transition = async (status: string) => {
    if (!cycle) return;
    setSaving(true);
    try {
      // `published` has a dedicated endpoint that also stamps the audit event;
      // every other state goes through the generic transition route.
      if (status === 'published') {
        await apiPost(`/private/sop/cycles/${cycle.id}/publish`, {});
      } else {
        await apiPost(`/private/sop/cycles/${cycle.id}/transition`, { status });
      }
      toast.success(`Cycle moved to ${status.replace('_', ' ')}`);
      await loadDetail(cycle.id);
      await loadCycles();
      await loadSummary();
    } catch (err: any) {
      toast.error(err?.message || 'Transition failed');
    } finally {
      setSaving(false);
    }
  };

  const reconcile = async () => {
    if (!cycle) return;
    setSaving(true);
    try {
      const result: any = await apiPost(`/private/sop/cycles/${cycle.id}/reconcile`, {});
      const gapRows: any[] = result?.gaps || [];
      toast.success(
        `Reconciled ${gapRows.length} SKU(s) · ${num(result?.kpis?.at_risk_skus)} at risk`,
      );
      await loadDetail(cycle.id);
      await loadSummary();
    } catch (err: any) {
      toast.error(err?.message || 'Reconciliation failed');
    } finally {
      setSaving(false);
    }
  };

  const submitDemand = async () => {
    const rows = demandRows.filter((r) => r.sku.trim());
    if (!rows.length) {
      toast.error('Add at least one demand row with a SKU');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/private/sop/cycles/${cycle.id}/demand`, {
        rows: rows.map((r) => ({
          sku: r.sku.trim(),
          category: r.category || undefined,
          period: r.period,
          forecast_quantity: Number(r.forecast_quantity || 0),
          pipeline_quantity: Number(r.pipeline_quantity || 0),
          unit: r.unit || 'pcs',
          source: r.source,
          confidence: Number(r.confidence || 70),
        })),
      });
      toast.success(`${rows.length} demand row(s) saved`);
      setDemandModal(false);
      await loadDetail(cycle.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save demand plans');
    } finally {
      setSaving(false);
    }
  };

  const submitSupply = async () => {
    const rows = supplyRows.filter((r) => r.sku.trim());
    if (!rows.length) {
      toast.error('Add at least one supply row with a SKU');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/private/sop/cycles/${cycle.id}/supply`, {
        rows: rows.map((r) => ({
          sku: r.sku.trim(),
          period: r.period,
          opening_stock: Number(r.opening_stock || 0),
          planned_receipts: Number(r.planned_receipts || 0),
          planned_production: Number(r.planned_production || 0),
          capacity_quantity: Number(r.capacity_quantity || 0),
          lead_time_days: Number(r.lead_time_days || 0),
          unit: r.unit || 'pcs',
        })),
      });
      toast.success(`${rows.length} supply row(s) saved`);
      setSupplyModal(false);
      await loadDetail(cycle.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save supply plans');
    } finally {
      setSaving(false);
    }
  };

  const submitScenario = async () => {
    if (!scenarioForm.name.trim()) {
      toast.error('Scenario name is required');
      return;
    }
    setSaving(true);
    try {
      const created: any = await apiPost('/private/sop/scenarios', {
        cycle_id: cycle.id,
        name: scenarioForm.name.trim(),
        demand_multiplier: Number(scenarioForm.demand_multiplier || 1),
        supply_multiplier: Number(scenarioForm.supply_multiplier || 1),
        lead_time_delta_days: Number(scenarioForm.lead_time_delta_days || 0),
        price_multiplier: Number(scenarioForm.price_multiplier || 1),
      });
      toast.success('Scenario created');
      setScenarioModal(false);
      setScenarioForm({
        name: '',
        demand_multiplier: '1',
        supply_multiplier: '1',
        lead_time_delta_days: '0',
        price_multiplier: '1',
      });
      // Evaluate immediately so the planner sees the effect of the levers.
      await apiPost(`/private/sop/scenarios/${created.id}/run`, {});
      await loadDetail(cycle.id);
      toast.success('Scenario evaluated');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create scenario');
    } finally {
      setSaving(false);
    }
  };

  const submitConsensus = async () => {
    if (consensusForm.rationale.trim().length < 4) {
      toast.error('A rationale is required for the consensus record');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/private/sop/cycles/${cycle.id}/consensus`, {
        decision: consensusForm.decision,
        rationale: consensusForm.rationale.trim(),
      });
      toast.success('Consensus decision recorded');
      setConsensusModal(false);
      setConsensusForm({ decision: 'accept', rationale: '' });
      await loadDetail(cycle.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record consensus');
    } finally {
      setSaving(false);
    }
  };

  const exportGaps = async () => {
    if (!cycle) return;
    try {
      const rows: any[] = await apiGet(`/private/sop/cycles/${cycle.id}/gaps/export`);
      if (!Array.isArray(rows) || !rows.length) {
        toast.error('No gap rows to export');
        return;
      }
      const head = Object.keys(rows[0]);
      exportCsv(`sop-gaps-${cycle.cycle_number}.csv`, [
        head,
        ...rows.map((r) => head.map((h) => (r as any)[h])),
      ]);
      toast.success('Gap analysis exported');
    } catch (err: any) {
      toast.error(err?.message || 'Export failed');
    }
  };

  const demandPlans: any[] = detail?.demand_plans || [];
  const supplyPlans: any[] = detail?.supply_plans || [];
  const gaps: any[] = detail?.gaps || [];
  const scenarios: any[] = detail?.scenarios || [];
  const decisions: any[] = detail?.decisions || [];
  const kpis: any[] = detail?.kpi_snapshots || [];

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Scale className="h-6 w-6 text-slate-700" />
            Sales & Operations Planning
          </h1>
          <p className="text-muted-foreground text-sm">
            Reconcile demand and supply, close the gap, and record the consensus that publishes the plan.
          </p>
        </div>
        <Button onClick={() => setCycleModal(true)}>
          <Plus className="mr-2 h-4 w-4" /> New cycle
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">Cycles</p>
            <p className="text-2xl font-semibold">{num(summary.total_cycles)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">Published</p>
            <p className="text-2xl font-semibold">{num(summary.published_cycles)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">Avg fill rate</p>
            <p className="text-2xl font-semibold">{pct(summary.average_fill_rate)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">At-risk SKUs</p>
            <p className="text-2xl font-semibold text-red-600">{num(summary.at_risk_skus)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">Open gap qty</p>
            <p className="text-2xl font-semibold">{num(summary.total_gap_quantity)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-muted-foreground text-xs">In consensus</p>
            <p className="text-2xl font-semibold">{num(summary.by_status?.consensus)}</p>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ClipboardList className="h-4 w-4" /> Cycles
            </h2>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="">All statuses</option>
              {CYCLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </Select>
          </div>
          {loadingList ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : cycles.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-8 w-8 text-muted-foreground" />}
              title="No planning cycles"
              description="Create a cycle to start a monthly demand and supply review."
            />
          ) : (
            <div className="max-h-[420px] divide-y overflow-y-auto">
              {cycles.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full px-2 py-3 text-left transition-colors ${
                    selectedId === c.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{c.cycle_number}</span>
                    <Badge variant={statusVariant(c.status)}>{c.status.replace('_', ' ')}</Badge>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Period {c.period} · {c.period_start ? String(c.period_start).slice(0, 10) : '—'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 lg:col-span-2">
          {!cycle ? (
            <EmptyState
              icon={<Layers className="h-8 w-8 text-muted-foreground" />}
              title="Select a cycle"
              description="Pick a planning cycle on the left to review its demand, supply and gaps."
            />
          ) : loadingDetail ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {cycle.cycle_number} · {cycle.period}
                  </h2>
                  <p className="text-muted-foreground text-xs">
                    {cycle.period_start ? String(cycle.period_start).slice(0, 10) : '—'} →{' '}
                    {cycle.period_end ? String(cycle.period_end).slice(0, 10) : '—'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {NEXT_STATUSES[cycle.status]?.map((next) => (
                    <Button
                      key={next}
                      size="sm"
                      variant={next === 'cancelled' ? 'outline' : 'outline'}
                      disabled={saving}
                      onClick={() => transition(next)}
                    >
                      <ArrowRight className="mr-1 h-3 w-3" /> {next.replace('_', ' ')}
                    </Button>
                  ))}
                  <Button size="sm" onClick={reconcile} disabled={saving || locked}>
                    <Gauge className="mr-1 h-3 w-3" /> Reconcile
                  </Button>
                </div>
              </div>

              {locked && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  This cycle is {cycle.status}. Published and cancelled cycles no longer accept
                  demand, supply or consensus edits.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-md border p-3">
                  <p className="text-muted-foreground text-xs">Demand rows</p>
                  <p className="text-xl font-semibold">{demandPlans.length}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-muted-foreground text-xs">Supply rows</p>
                  <p className="text-xl font-semibold">{supplyPlans.length}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-muted-foreground text-xs">Gap rows</p>
                  <p className="text-xl font-semibold">{gaps.length}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-muted-foreground text-xs">Scenarios</p>
                  <p className="text-xl font-semibold">{scenarios.length}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-b pb-2">
                {(
                  [
                    ['overview', 'Overview', Activity],
                    ['demand', 'Demand', BarChart3],
                    ['supply', 'Supply', Layers],
                    ['gaps', 'Gaps', Gauge],
                    ['scenarios', 'Scenarios', Sparkles],
                    ['consensus', 'Consensus', CheckCircle2],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={tab === key ? 'primary' : 'ghost'}
                    onClick={() => setTab(key as any)}
                  >
                    <Icon className="mr-1 h-3 w-3" /> {label}
                  </Button>
                ))}
              </div>

              {tab === 'overview' && (
                <div className="space-y-3">
                  {kpis.length === 0 ? (
                    <EmptyState
                      icon={<Activity className="h-8 w-8 text-muted-foreground" />}
                      title="No KPI history yet"
                      description="Reconcile the cycle to capture a fill-rate and gap snapshot."
                    />
                  ) : (
                    <div className="divide-y">
                      {kpis.slice(0, 10).map((k) => (
                        <div key={k.id} className="flex items-center justify-between py-2 text-sm">
                          <span className="text-muted-foreground">
                            {k.captured_at ? new Date(k.captured_at).toLocaleString() : '—'}
                          </span>
                          <span>Fill rate {pct(k.metrics?.average_fill_rate)}</span>
                          <span className="text-red-600">
                            Gap {num(k.metrics?.total_gap)} units
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {cycle.notes && (
                    <p className="text-muted-foreground text-sm">Notes: {cycle.notes}</p>
                  )}
                </div>
              )}

              {tab === 'demand' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button size="sm" onClick={openDemandModal} disabled={locked}>
                      <Plus className="mr-1 h-3 w-3" /> Add demand
                    </Button>
                  </div>
                  {demandPlans.length === 0 ? (
                    <EmptyState
                      icon={<BarChart3 className="h-8 w-8 text-muted-foreground" />}
                      title="No demand plans"
                      description="Add forecast and pipeline quantities per SKU for this period."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-muted-foreground text-xs">
                          <tr>
                            <th className="py-2 text-left">SKU</th>
                            <th className="py-2 text-left">Category</th>
                            <th className="py-2 text-right">Forecast</th>
                            <th className="py-2 text-right">Pipeline</th>
                            <th className="py-2 text-right">Actual</th>
                            <th className="py-2 text-left">Source</th>
                            <th className="py-2 text-right">Confidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {demandPlans.map((d) => (
                            <tr key={d.id}>
                              <td className="py-2 font-medium">{d.sku}</td>
                              <td className="py-2">{d.category || '—'}</td>
                              <td className="py-2 text-right">{num(d.forecast_quantity)}</td>
                              <td className="py-2 text-right">{num(d.pipeline_quantity)}</td>
                              <td className="py-2 text-right">{num(d.actual_quantity)}</td>
                              <td className="py-2">{d.source}</td>
                              <td className="py-2 text-right">{num(d.confidence)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'supply' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button size="sm" onClick={openSupplyModal} disabled={locked}>
                      <Plus className="mr-1 h-3 w-3" /> Add supply
                    </Button>
                  </div>
                  {supplyPlans.length === 0 ? (
                    <EmptyState
                      icon={<Layers className="h-8 w-8 text-muted-foreground" />}
                      title="No supply plans"
                      description="Add opening stock, planned receipts and production capacity."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-muted-foreground text-xs">
                          <tr>
                            <th className="py-2 text-left">SKU</th>
                            <th className="py-2 text-right">Opening</th>
                            <th className="py-2 text-right">Receipts</th>
                            <th className="py-2 text-right">Production</th>
                            <th className="py-2 text-right">Capacity</th>
                            <th className="py-2 text-right">Lead time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {supplyPlans.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2 font-medium">{s.sku}</td>
                              <td className="py-2 text-right">{num(s.opening_stock)}</td>
                              <td className="py-2 text-right">{num(s.planned_receipts)}</td>
                              <td className="py-2 text-right">{num(s.planned_production)}</td>
                              <td className="py-2 text-right">{num(s.capacity_quantity)}</td>
                              <td className="py-2 text-right">{num(s.lead_time_days)} d</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'gaps' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button size="sm" variant="outline" onClick={exportGaps}>
                      <Download className="mr-1 h-3 w-3" /> Export CSV
                    </Button>
                  </div>
                  {gaps.length === 0 ? (
                    <EmptyState
                      icon={<Gauge className="h-8 w-8 text-muted-foreground" />}
                      title="No gap analysis yet"
                      description="Run reconciliation after demand and supply plans are loaded."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-muted-foreground text-xs">
                          <tr>
                            <th className="py-2 text-left">SKU</th>
                            <th className="py-2 text-right">Demand</th>
                            <th className="py-2 text-right">Supply</th>
                            <th className="py-2 text-right">Gap</th>
                            <th className="py-2 text-right">Coverage</th>
                            <th className="py-2 text-left">Severity</th>
                            <th className="py-2 text-left">Recommendation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {gaps.map((g) => (
                            <tr key={g.id}>
                              <td className="py-2 font-medium">{g.sku}</td>
                              <td className="py-2 text-right">{num(g.demand_quantity)}</td>
                              <td className="py-2 text-right">{num(g.supply_quantity)}</td>
                              <td
                                className={`py-2 text-right ${
                                  num(g.gap_quantity) < 0 ? 'text-red-600' : 'text-green-600'
                                }`}
                              >
                                {num(g.gap_quantity)}
                              </td>
                              <td className="py-2 text-right">{num(g.coverage_days)} d</td>
                              <td className="py-2">
                                <Badge variant={severityVariant(g.severity)}>{g.severity}</Badge>
                              </td>
                              <td className="text-muted-foreground py-2 text-xs">
                                {g.recommendation || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'scenarios' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button size="sm" onClick={() => setScenarioModal(true)}>
                      <Plus className="mr-1 h-3 w-3" /> New scenario
                    </Button>
                  </div>
                  {scenarios.length === 0 ? (
                    <EmptyState
                      icon={<Sparkles className="h-8 w-8 text-muted-foreground" />}
                      title="No scenarios"
                      description="Model demand spikes, supply disruptions and price moves."
                    />
                  ) : (
                    <div className="divide-y">
                      {scenarios.map((s) => (
                        <div key={s.id} className="flex items-center justify-between py-3">
                          <div>
                            <p className="font-medium">{s.name}</p>
                            <p className="text-muted-foreground text-xs">
                              demand ×{num(s.demand_multiplier, 1)} · supply ×
                              {num(s.supply_multiplier, 1)} · price ×{num(s.price_multiplier, 1)} ·
                              lead {num(s.lead_time_delta_days)} d
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right text-xs">
                              <p>Gap {num(s.results_json?.gap)}</p>
                              <p className="text-muted-foreground">
                                Service {pct(s.results_json?.service_level)}
                              </p>
                            </div>
                            <Badge variant={s.status === 'evaluated' ? 'default' : 'secondary'}>
                              {s.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'consensus' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      onClick={() => setConsensusModal(true)}
                      disabled={locked || !canRecordConsensus}
                    >
                      <Plus className="mr-1 h-3 w-3" /> Record decision
                    </Button>
                  </div>
                  {decisions.length === 0 ? (
                    <EmptyState
                      icon={<CheckCircle2 className="h-8 w-8 text-muted-foreground" />}
                      title="No decisions yet"
                      description="Record the accept / rebalance / escalate outcome of the review."
                    />
                  ) : (
                    <div className="divide-y">
                      {decisions.map((d) => (
                        <div key={d.id} className="py-3">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={d.decision === 'reject' ? 'destructive' : 'default'}
                            >
                              {d.decision}
                            </Badge>
                            <span className="text-muted-foreground text-xs">
                              {d.decided_at ? new Date(d.decided_at).toLocaleString() : '—'}
                            </span>
                          </div>
                          <p className="mt-1 text-sm">{d.rationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* ---------------- modals ---------------- */}

      <Modal isOpen={cycleModal} onClose={() => setCycleModal(false)} title="New planning cycle">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Planning period (YYYY-MM)</label>
            <Input
              value={cycleForm.period}
              onChange={(e) => setCycleForm({ ...cycleForm, period: e.target.value })}
              placeholder="2026-12"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Notes</label>
            <Textarea
              value={cycleForm.notes}
              onChange={(e) => setCycleForm({ ...cycleForm, notes: e.target.value })}
              placeholder="Scope, participants or objectives for this review."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCycleModal(false)}>
              Cancel
            </Button>
            <Button onClick={submitCycle} disabled={saving}>
              {saving ? 'Creating…' : 'Create cycle'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={demandModal}
        onClose={() => setDemandModal(false)}
        title="Add demand plans"
      >
        <div className="space-y-4">
          {demandRows.map((row, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-md border p-3">
              <div>
                <label className="mb-1 block text-xs font-medium">SKU</label>
                <Input
                  value={row.sku}
                  onChange={(e) =>
                    setDemandRows(demandRows.map((r, j) => (j === i ? { ...r, sku: e.target.value } : r)))
                  }
                  placeholder="SKU-001"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Category</label>
                <Input
                  value={row.category}
                  onChange={(e) =>
                    setDemandRows(
                      demandRows.map((r, j) => (j === i ? { ...r, category: e.target.value } : r)),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Forecast qty</label>
                <Input
                  type="number"
                  value={row.forecast_quantity}
                  onChange={(e) =>
                    setDemandRows(
                      demandRows.map((r, j) =>
                        j === i ? { ...r, forecast_quantity: e.target.value } : r,
                      ),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Pipeline qty</label>
                <Input
                  type="number"
                  value={row.pipeline_quantity}
                  onChange={(e) =>
                    setDemandRows(
                      demandRows.map((r, j) =>
                        j === i ? { ...r, pipeline_quantity: e.target.value } : r,
                      ),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Source</label>
                <Select
                  value={row.source}
                  onChange={(e) =>
                    setDemandRows(demandRows.map((r, j) => (j === i ? { ...r, source: e.target.value } : r)))
                  }
                >
                  {DEMAND_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Confidence %</label>
                <Input
                  type="number"
                  value={row.confidence}
                  onChange={(e) =>
                    setDemandRows(
                      demandRows.map((r, j) => (j === i ? { ...r, confidence: e.target.value } : r)),
                    )
                  }
                />
              </div>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setDemandRows([...demandRows, emptyDemand(period)])}
          >
            <Plus className="mr-1 h-3 w-3" /> Add row
          </Button>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDemandModal(false)}>
              Cancel
            </Button>
            <Button onClick={submitDemand} disabled={saving}>
              {saving ? 'Saving…' : 'Save demand'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={supplyModal} onClose={() => setSupplyModal(false)} title="Add supply plans">
        <div className="space-y-4">
          {supplyRows.map((row, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-md border p-3">
              <div>
                <label className="mb-1 block text-xs font-medium">SKU</label>
                <Input
                  value={row.sku}
                  onChange={(e) =>
                    setSupplyRows(supplyRows.map((r, j) => (j === i ? { ...r, sku: e.target.value } : r)))
                  }
                  placeholder="SKU-001"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Opening stock</label>
                <Input
                  type="number"
                  value={row.opening_stock}
                  onChange={(e) =>
                    setSupplyRows(
                      supplyRows.map((r, j) => (j === i ? { ...r, opening_stock: e.target.value } : r)),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Planned receipts</label>
                <Input
                  type="number"
                  value={row.planned_receipts}
                  onChange={(e) =>
                    setSupplyRows(
                      supplyRows.map((r, j) => (j === i ? { ...r, planned_receipts: e.target.value } : r)),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Planned production</label>
                <Input
                  type="number"
                  value={row.planned_production}
                  onChange={(e) =>
                    setSupplyRows(
                      supplyRows.map((r, j) =>
                        j === i ? { ...r, planned_production: e.target.value } : r,
                      ),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Capacity qty</label>
                <Input
                  type="number"
                  value={row.capacity_quantity}
                  onChange={(e) =>
                    setSupplyRows(
                      supplyRows.map((r, j) => (j === i ? { ...r, capacity_quantity: e.target.value } : r)),
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Lead time (days)</label>
                <Input
                  type="number"
                  value={row.lead_time_days}
                  onChange={(e) =>
                    setSupplyRows(
                      supplyRows.map((r, j) => (j === i ? { ...r, lead_time_days: e.target.value } : r)),
                    )
                  }
                />
              </div>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSupplyRows([...supplyRows, emptySupply(period)])}
          >
            <Plus className="mr-1 h-3 w-3" /> Add row
          </Button>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSupplyModal(false)}>
              Cancel
            </Button>
            <Button onClick={submitSupply} disabled={saving}>
              {saving ? 'Saving…' : 'Save supply'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={scenarioModal}
        onClose={() => setScenarioModal(false)}
        title="Model a what-if scenario"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Scenario name</label>
            <Input
              value={scenarioForm.name}
              onChange={(e) => setScenarioForm({ ...scenarioForm, name: e.target.value })}
              placeholder="Q4 demand spike"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Demand multiplier</label>
              <Input
                type="number"
                step="0.05"
                value={scenarioForm.demand_multiplier}
                onChange={(e) => setScenarioForm({ ...scenarioForm, demand_multiplier: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Supply multiplier</label>
              <Input
                type="number"
                step="0.05"
                value={scenarioForm.supply_multiplier}
                onChange={(e) => setScenarioForm({ ...scenarioForm, supply_multiplier: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Price multiplier</label>
              <Input
                type="number"
                step="0.05"
                value={scenarioForm.price_multiplier}
                onChange={(e) => setScenarioForm({ ...scenarioForm, price_multiplier: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Lead time delta (days)</label>
              <Input
                type="number"
                value={scenarioForm.lead_time_delta_days}
                onChange={(e) =>
                  setScenarioForm({ ...scenarioForm, lead_time_delta_days: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScenarioModal(false)}>
              Cancel
            </Button>
            <Button onClick={submitScenario} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Create & evaluate
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={consensusModal}
        onClose={() => setConsensusModal(false)}
        title="Record consensus decision"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Decision</label>
            <Select
              value={consensusForm.decision}
              onChange={(e) => setConsensusForm({ ...consensusForm, decision: e.target.value })}
            >
              {DECISIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Rationale</label>
            <Textarea
              value={consensusForm.rationale}
              onChange={(e) => setConsensusForm({ ...consensusForm, rationale: e.target.value })}
              placeholder="What was agreed and why?"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConsensusModal(false)}>
              Cancel
            </Button>
            <Button onClick={submitConsensus} disabled={saving}>
              {saving ? 'Saving…' : 'Record decision'}
            </Button>
          </div>
        </div>
      </Modal>

      <div className="text-muted-foreground flex items-center gap-2 text-xs">
        <XCircle className="h-3 w-3" />
        Reconciliation recomputes fill rate, coverage days and gap severity from the current demand
        and supply rows.
      </div>
    </div>
  );
}