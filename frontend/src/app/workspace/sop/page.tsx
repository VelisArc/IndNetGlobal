'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  GitCompareArrows,
  LineChart,
  Plus,
  RefreshCw,
  Scale,
  Table2,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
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

interface SopCycle {
  id: string;
  cycle_number: string;
  period: string;
  status: string;
  period_start: string;
  period_end: string;
  notes: string;
  approved_at: string | null;
}

interface DemandPlan {
  id: string;
  sku: string;
  period: string;
  forecast_quantity: number;
  pipeline_quantity: number;
  actual_quantity: number;
  confidence: number;
  source: string;
}

interface SupplyPlan {
  id: string;
  sku: string;
  period: string;
  opening_stock: number;
  planned_receipts: number;
  planned_production: number;
  capacity_quantity: number;
  lead_time_days: number;
}

interface Gap {
  id: string;
  sku: string;
  demand_quantity: number;
  supply_quantity: number;
  gap_quantity: number;
  coverage_days: number;
  fill_rate: number;
  severity: string;
  recommendation: string;
}

interface Scenario {
  id: string;
  name: string;
  demand_multiplier: number;
  supply_multiplier: number;
  lead_time_delta_days: number;
  price_multiplier: number;
  status: string;
  results_json: Record<string, unknown> | null;
}

interface Decision {
  id: string;
  decision: string;
  rationale: string;
  decided_by: string | null;
  decided_at: string;
}

interface KpiSnapshot {
  id: string;
  captured_at: string;
  metrics: Record<string, unknown>;
}

interface CycleDetail {
  cycle: SopCycle;
  demand_plans: DemandPlan[];
  supply_plans: SupplyPlan[];
  gaps: Gap[];
  decisions: Decision[];
  scenarios: Scenario[];
  kpi_snapshots: KpiSnapshot[];
}

interface Summary {
  total_cycles: number;
  by_status: Record<string, number>;
  published_cycles: number;
  latest_cycle_count: number;
  at_risk_skus: number;
  at_risk_sku_list: string[];
  average_fill_rate: number;
  total_gap_quantity: number;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'demand', label: 'Demand Plans', icon: Table2 },
  { id: 'supply', label: 'Supply Plans', icon: ClipboardCheck },
  { id: 'gaps', label: 'Reconciliation', icon: GitCompareArrows },
  { id: 'scenarios', label: 'Scenarios', icon: LineChart },
  { id: 'consensus', label: 'Consensus', icon: Scale },
  { id: 'kpi', label: 'KPI History', icon: BarChart3 },
];

const emptyCycle = { period: '', notes: '' };
const emptyScenario = { cycle_id: '', name: '', demand_multiplier: '1', supply_multiplier: '1', lead_time_delta_days: '0', price_multiplier: '1' };
const emptyConsensus = { decision: 'accept', rationale: '' };

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['critical', 'at_risk', 'cancelled', 'rejected'].includes(status)) return 'destructive';
  if (['published', 'approved', 'reconciled', 'done'].includes(status)) return 'default';
  if (['consensus', 'data_collection', 'in_progress', 'draft'].includes(status)) return 'secondary';
  return 'outline';
}

export default function SopPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [cycles, setCycles] = useState<SopCycle[]>([]);
  const [detail, setDetail] = useState<CycleDetail | null>(null);
  const [query, setQuery] = useState('');
  const [showCycle, setShowCycle] = useState(false);
  const [showScenario, setShowScenario] = useState(false);
  const [cycleForm, setCycleForm] = useState(emptyCycle);
  const [scenarioForm, setScenarioForm] = useState(emptyScenario);
  const [consensusForm, setConsensusForm] = useState(emptyConsensus);
  const [demandJson, setDemandJson] = useState('');
  const [supplyJson, setSupplyJson] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, c] = await Promise.all([
        apiGet<Summary>('/private/sop/summary'),
        apiGet<SopCycle[]>('/private/sop/cycles'),
      ]);
      setSummary(s);
      setCycles(c || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load S&OP data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredCycles = useMemo(
    () => cycles.filter((row) => `${row.cycle_number} ${row.period}`.toLowerCase().includes(query.toLowerCase())),
    [cycles, query],
  );

  const openCycle = async (id: string) => {
    try {
      setDetail(await apiGet<CycleDetail>(`/private/sop/cycles/${id}`));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to open S&OP cycle'));
    }
  };

  const reloadDetail = async (id: string) => {
    await openCycle(id);
    await load();
  };

  const act = async (url: string, body: unknown, message: string) => {
    try {
      await apiPost(url, body);
      toast.success(message);
      if (detail) await reloadDetail(detail.cycle.id);
    } catch (error) {
      toast.error(apiErrorMessage(error, message));
    }
  };

  const createCycle = async () => {
    await act('/private/sop/cycles', cycleForm, 'S&OP cycle created');
    setShowCycle(false);
    setCycleForm(emptyCycle);
  };

  const uploadPlans = async (kind: 'demand' | 'supply') => {
    const raw = kind === 'demand' ? demandJson : supplyJson;
    let rows: unknown;
    try {
      rows = JSON.parse(raw);
    } catch {
      toast.error('Enter a valid JSON array');
      return;
    }
    if (!detail) return;
    await act(`/private/sop/cycles/${detail.cycle.id}/${kind}`, { rows }, `${kind} plans saved`);
    if (kind === 'demand') setDemandJson('');
    else setSupplyJson('');
  };

  const createScenario = async () => {
    await act('/private/sop/scenarios', {
      ...scenarioForm,
      demand_multiplier: Number(scenarioForm.demand_multiplier),
      supply_multiplier: Number(scenarioForm.supply_multiplier),
      lead_time_delta_days: Number(scenarioForm.lead_time_delta_days),
      price_multiplier: Number(scenarioForm.price_multiplier),
    }, 'Scenario created');
    setShowScenario(false);
    setScenarioForm({ ...emptyScenario, cycle_id: detail?.cycle.id || '' });
  };

  const exportGaps = async () => {
    if (!detail) return;
    try {
      const csv = await apiGet<string>(`/private/sop/cycles/${detail.cycle.id}/gaps/export`);
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `sop-gaps-${detail.cycle.period}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Gap register exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to export gaps'));
    }
  };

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
          <h1 className="text-2xl font-semibold tracking-tight">Sales &amp; Operations Planning</h1>
          <p className="text-sm text-muted-foreground">Demand/supply reconciliation, scenario simulation and executive consensus.</p>
        </div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button onClick={() => setShowCycle(true)}><Plus className="mr-2 h-4 w-4" />New cycle</Button></div>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Planning cycles</p><p className="text-2xl font-semibold">{summary?.total_cycles ?? 0}</p><p className="text-xs text-muted-foreground">{summary?.published_cycles ?? 0} published</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">At-risk SKUs</p><p className="text-2xl font-semibold text-destructive">{summary?.at_risk_skus ?? 0}</p><p className="text-xs text-muted-foreground">latest periods</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Average fill rate</p><p className="text-2xl font-semibold">{Number(summary?.average_fill_rate ?? 0).toFixed(1)}%</p><p className="text-xs text-muted-foreground">demand covered by supply</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Net gap quantity</p><p className="text-2xl font-semibold">{Number(summary?.total_gap_quantity ?? 0).toLocaleString('en-IN')}</p><p className="text-xs text-muted-foreground">across latest cycles</p></Card>
          </div>
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Planning cycles</h2><Input className="max-w-xs" placeholder="Search period" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            {filteredCycles.length === 0 ? <EmptyState title="No S&OP cycles created yet." /> : (
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Cycle</th><th>Period</th><th>Window</th><th>Status</th><th /></tr></thead><tbody>{filteredCycles.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.cycle_number}</td><td>{row.period}</td><td>{new Date(row.period_start).toLocaleDateString('en-IN')} – {new Date(row.period_end).toLocaleDateString('en-IN')}</td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td><td><Button size="sm" variant="outline" onClick={() => void openCycle(row.id)}>Open</Button></td></tr>))}</tbody></table></div>
            )}
          </Card>
        </div>
      )}

      {tab === 'demand' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Demand plans</h2>
          {!detail ? <EmptyState title="Open a cycle first." /> : (
            <>
              <Textarea className="mb-2" rows={3} placeholder='JSON: [{"sku":"SKU-1","period":"2026-12","forecast_quantity":100,"pipeline_quantity":20,"confidence":80}]' value={demandJson} onChange={(event) => setDemandJson(event.target.value)} />
              <Button size="sm" onClick={() => void uploadPlans('demand')} disabled={!demandJson.trim()}>Save demand rows</Button>
              <div className="mt-4 overflow-x-auto">
                {detail.demand_plans.length === 0 ? <EmptyState title="No demand rows for this cycle." /> : (
                  <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Period</th><th>Forecast</th><th>Pipeline</th><th>Actual</th><th>Confidence</th><th>Source</th></tr></thead><tbody>{detail.demand_plans.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.sku}</td><td>{row.period}</td><td>{Number(row.forecast_quantity).toLocaleString('en-IN')}</td><td>{Number(row.pipeline_quantity).toLocaleString('en-IN')}</td><td>{Number(row.actual_quantity).toLocaleString('en-IN')}</td><td>{row.confidence}%</td><td>{row.source}</td></tr>))}</tbody></table>
                )}
              </div>
            </>
          )}
        </Card>
      )}

      {tab === 'supply' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Supply plans</h2>
          {!detail ? <EmptyState title="Open a cycle first." /> : (
            <>
              <Textarea className="mb-2" rows={3} placeholder='JSON: [{"sku":"SKU-1","period":"2026-12","opening_stock":20,"planned_receipts":80,"capacity_quantity":100,"lead_time_days":7}]' value={supplyJson} onChange={(event) => setSupplyJson(event.target.value)} />
              <Button size="sm" onClick={() => void uploadPlans('supply')} disabled={!supplyJson.trim()}>Save supply rows</Button>
              <div className="mt-4 overflow-x-auto">
                {detail.supply_plans.length === 0 ? <EmptyState title="No supply rows for this cycle." /> : (
                  <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Period</th><th>Opening</th><th>Receipts</th><th>Production</th><th>Capacity</th><th>Lead time</th></tr></thead><tbody>{detail.supply_plans.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.sku}</td><td>{row.period}</td><td>{Number(row.opening_stock).toLocaleString('en-IN')}</td><td>{Number(row.planned_receipts).toLocaleString('en-IN')}</td><td>{Number(row.planned_production).toLocaleString('en-IN')}</td><td>{Number(row.capacity_quantity).toLocaleString('en-IN')}</td><td>{row.lead_time_days}d</td></tr>))}</tbody></table>
                )}
              </div>
            </>
          )}
        </Card>
      )}

      {tab === 'gaps' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Reconciliation &amp; gap analysis</h2>
            <div className="flex gap-2">{detail && <Button size="sm" variant="outline" onClick={() => void exportGaps()}><Download className="mr-2 h-4 w-4" />CSV</Button>}{detail && <Button size="sm" onClick={() => void act(`/private/sop/cycles/${detail.cycle.id}/reconcile`, {}, 'Reconciliation complete')}>Run reconciliation</Button>}</div>
          </div>
          {!detail || detail.gaps.length === 0 ? <EmptyState title="Open a cycle and run reconciliation to compute gaps." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Demand</th><th>Supply</th><th>Gap</th><th>Coverage</th><th>Fill rate</th><th>Severity</th><th>Recommendation</th></tr></thead><tbody>{detail.gaps.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.sku}</td><td>{Number(row.demand_quantity).toLocaleString('en-IN')}</td><td>{Number(row.supply_quantity).toLocaleString('en-IN')}</td><td className={Number(row.gap_quantity) < 0 ? 'text-destructive' : ''}>{Number(row.gap_quantity).toLocaleString('en-IN')}</td><td>{Number(row.coverage_days).toFixed(0)}d</td><td>{Number(row.fill_rate).toFixed(1)}%</td><td><Badge variant={statusVariant(row.severity)}>{row.severity}</Badge></td><td className="max-w-xs">{row.recommendation}</td></tr>))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'scenarios' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">What-if scenarios</h2><Button size="sm" onClick={() => { setScenarioForm({ ...emptyScenario, cycle_id: detail?.cycle.id || '' }); setShowScenario(true); }}>New scenario</Button></div>
          {!detail || detail.scenarios.length === 0 ? <EmptyState title="No scenarios evaluated for this cycle." /> : (
            <div className="space-y-3">{detail.scenarios.map((row) => (
              <div key={row.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{row.name}</p><p className="text-xs text-muted-foreground">Demand ×{row.demand_multiplier} · Supply ×{row.supply_multiplier} · Lead time {row.lead_time_delta_days >= 0 ? '+' : ''}{row.lead_time_delta_days}d · Price ×{row.price_multiplier}</p></div><div className="flex gap-2"><Badge variant={statusVariant(row.status)}>{row.status}</Badge><Button size="sm" variant="outline" onClick={() => void act(`/private/sop/scenarios/${row.id}/run`, {}, 'Scenario evaluated')}>Run</Button></div></div>
                {row.results_json && <pre className="mt-2 overflow-x-auto rounded bg-muted/40 p-2 text-xs">{JSON.stringify(row.results_json, null, 2)}</pre>}
              </div>
            ))}</div>
          )}
        </Card>
      )}

      {tab === 'consensus' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Consensus decisions</h2>
          {!detail ? <EmptyState title="Open a cycle first." /> : (
            <>
              <div className="mb-4 flex flex-wrap gap-2"><Select className="max-w-xs" value={consensusForm.decision} onChange={(event) => setConsensusForm({ ...consensusForm, decision: event.target.value })}><option value="accept">Accept</option><option value="rebalance">Rebalance</option><option value="escalate">Escalate</option><option value="reject">Reject</option></Select><Input className="max-w-md" placeholder="Rationale" value={consensusForm.rationale} onChange={(event) => setConsensusForm({ ...consensusForm, rationale: event.target.value })} /><Button onClick={() => void act(`/private/sop/cycles/${detail.cycle.id}/consensus`, consensusForm, 'Consensus recorded')}>Record decision</Button>{detail.cycle.status === 'approved' && <Button variant="outline" onClick={() => void act(`/private/sop/cycles/${detail.cycle.id}/publish`, {}, 'Cycle published')}>Publish cycle</Button>}</div>
              {detail.decisions.length === 0 ? <EmptyState title="No consensus decisions recorded." /> : (
                <div className="space-y-2">{detail.decisions.map((row) => (<div key={row.id} className="rounded-lg border p-3"><div className="flex items-center justify-between"><p className="font-medium">{row.decision}</p><p className="text-xs text-muted-foreground">{new Date(row.decided_at).toLocaleString('en-IN')}</p></div><p className="mt-1 text-sm">{row.rationale}</p></div>))}</div>
              )}
            </>
          )}
        </Card>
      )}

      {tab === 'kpi' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">KPI snapshot history</h2>
          {!detail || detail.kpi_snapshots.length === 0 ? <EmptyState title="Run reconciliation to capture a KPI snapshot." /> : (
            <div className="space-y-3">{detail.kpi_snapshots.map((row) => (
              <div key={row.id} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{new Date(row.captured_at).toLocaleString('en-IN')}</p><pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(row.metrics, null, 2)}</pre></div>
            ))}</div>
          )}
        </Card>
      )}

      <Modal isOpen={showCycle} onClose={() => setShowCycle(false)} title="Create S&OP cycle">
        <div className="space-y-3">
          <Input placeholder="Period (YYYY-MM)" value={cycleForm.period} onChange={(event) => setCycleForm({ ...cycleForm, period: event.target.value })} />
          <Textarea placeholder="Notes" value={cycleForm.notes} onChange={(event) => setCycleForm({ ...cycleForm, notes: event.target.value })} />
          <Button className="w-full" onClick={() => void createCycle()}><CheckCircle2 className="mr-2 h-4 w-4" />Create cycle</Button>
        </div>
      </Modal>

      <Modal isOpen={showScenario} onClose={() => setShowScenario(false)} title="Create what-if scenario">
        <div className="space-y-3">
          <Input placeholder="Scenario name" value={scenarioForm.name} onChange={(event) => setScenarioForm({ ...scenarioForm, name: event.target.value })} />
          <div className="grid grid-cols-2 gap-2"><Input placeholder="Demand multiplier" value={scenarioForm.demand_multiplier} onChange={(event) => setScenarioForm({ ...scenarioForm, demand_multiplier: event.target.value })} /><Input placeholder="Supply multiplier" value={scenarioForm.supply_multiplier} onChange={(event) => setScenarioForm({ ...scenarioForm, supply_multiplier: event.target.value })} /><Input placeholder="Lead time delta" value={scenarioForm.lead_time_delta_days} onChange={(event) => setScenarioForm({ ...scenarioForm, lead_time_delta_days: event.target.value })} /><Input placeholder="Price multiplier" value={scenarioForm.price_multiplier} onChange={(event) => setScenarioForm({ ...scenarioForm, price_multiplier: event.target.value })} /></div>
          <Button className="w-full" onClick={() => void createScenario()} disabled={!scenarioForm.cycle_id}>Create scenario</Button>
        </div>
      </Modal>
    </div>
  );
}
