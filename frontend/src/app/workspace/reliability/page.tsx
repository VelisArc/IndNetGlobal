'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Flame,
  Gauge,
  Plus,
  RefreshCw,
  ShieldAlert,
  Target,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const BASE = '/private/reliability';

type TabId = 'overview' | 'slos' | 'incidents' | 'runbooks' | 'policies';

type SloStatus = 'healthy' | 'at_risk' | 'breached' | 'frozen';
type SloKind = 'availability' | 'latency' | 'error_rate' | 'throughput' | 'saturation';
type SloWindow = '1h' | '6h' | '24h' | '7d' | '28d' | '30d';

interface Slo {
  id: string;
  service_name: string;
  sli_name: string;
  kind: SloKind;
  window: SloWindow;
  target: number;
  realised_value: number | null;
  error_budget_remaining: number;
  burn_rate: number;
  status: SloStatus;
  last_evaluated_at: string | null;
}

interface BurnAlert {
  slo_id: string;
  service_name: string;
  sli_name: string;
  severity: 'info' | 'warn' | 'critical';
  burn_rate: number;
  message: string;
}

interface BudgetDecision {
  service_name: string;
  decision: 'ship' | 'caution' | 'freeze_deploys' | 'escalate' | 'no_data';
  max_burn_rate: number;
  rationale: string;
}

interface PostmortemStats {
  total: number;
  by_severity: Record<string, number>;
  open_action_items: number;
  overdue_action_items: number;
  median_time_to_mitigate_minutes: number | null;
  median_time_to_resolve_minutes: number | null;
  top_services: Array<{ service_name: string; incidents: number }>;
}

interface RunbookCoverage {
  total_runbooks: number;
  active_runbooks: number;
  never_executed_active: Array<{ runbook_id: string; name: string; service_name: string }>;
  stale_runbooks: Array<{ runbook_id: string; name: string; days_since_execution: number }>;
  success_rate: number | null;
}

const SLO_STATUS_STYLES: Record<SloStatus, string> = {
  healthy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  at_risk: 'bg-amber-50 text-amber-700 border-amber-200',
  breached: 'bg-rose-50 text-rose-700 border-rose-200',
  frozen: 'bg-slate-100 text-slate-600 border-slate-300',
};

const DECISION_STYLES: Record<BudgetDecision['decision'], string> = {
  ship: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  caution: 'bg-amber-50 text-amber-700 border-amber-200',
  freeze_deploys: 'bg-orange-50 text-orange-700 border-orange-200',
  escalate: 'bg-rose-50 text-rose-700 border-rose-200',
  no_data: 'bg-slate-100 text-slate-500 border-slate-300',
};

const DECISION_LABELS: Record<BudgetDecision['decision'], string> = {
  ship: 'Ship',
  caution: 'Caution',
  freeze_deploys: 'Freeze deploys',
  escalate: 'Escalate',
  no_data: 'No data',
};

const KIND_LABELS: Record<SloKind, string> = {
  availability: 'Availability',
  latency: 'Latency',
  error_rate: 'Error rate',
  throughput: 'Throughput',
  saturation: 'Saturation',
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

const formatBudget = (value: number) => `${(value * 100).toFixed(2)}%`;

const formatTarget = (kind: SloKind, target: number) =>
  kind === 'latency' ? `${target} ms` : `${(target * 100).toFixed(3)}%`;

/**
 * Reliability engineering workspace — SLOs, error budgets, blameless incident
 * postmortems and runbooks for the service estate.
 */
export default function ReliabilityPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [slos, setSlos] = useState<Slo[]>([]);
  const [alerts, setAlerts] = useState<BurnAlert[]>([]);
  const [postmortemStats, setPostmortemStats] = useState<PostmortemStats | null>(null);
  const [runbooks, setRunbooks] = useState<RunbookCoverage | null>(null);
  const [policyDialog, setPolicyDialog] = useState(false);
  const [policyService, setPolicyService] = useState('');
  const [policyResult, setPolicyResult] = useState<BudgetDecision | null>(null);
  const [sloDialog, setSloDialog] = useState(false);
  const [newSlo, setNewSlo] = useState({
    service_name: '',
    sli_name: '',
    kind: 'availability' as SloKind,
    window: '28d' as SloWindow,
    target: '99.9',
  });

  const dashboard = useMemo(() => {
    const healthy = slos.filter((s) => s.status === 'healthy').length;
    const atRisk = slos.filter((s) => s.status === 'at_risk').length;
    const breached = slos.filter((s) => s.status === 'breached').length;
    const minBudget = slos.length
      ? Math.min(...slos.map((s) => s.error_budget_remaining))
      : 0;
    return { healthy, atRisk, breached, minBudget, total: slos.length };
  }, [slos]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sloList, pmStats, runbookCoverage] = await Promise.all([
        apiGet<{ items: Slo[]; total: number }>(`${BASE}/slos`),
        apiGet<PostmortemStats>(`${BASE}/postmortems/stats`),
        apiGet<RunbookCoverage>(`${BASE}/runbooks`),
      ]);
      setSlos(sloList.items || []);
      setPostmortemStats(pmStats);
      setRunbooks(runbookCoverage);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load reliability data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recordObservation = async (slo: Slo) => {
    const raw = window.prompt(
      `Record an observation for ${slo.service_name}/${slo.sli_name}\nFormat: good,total`,
    );
    if (!raw) return;
    const [good, total] = raw.split(',').map((v) => Number(v.trim()));
    if (!Number.isFinite(good) || !Number.isFinite(total) || good > total || good < 0) {
      toast.error('Enter two non-negative numbers where good <= total');
      return;
    }
    try {
      await apiPost(`${BASE}/slos/${slo.id}/observations`, { good, total });
      toast.success('Observation recorded');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to record observation'));
    }
  };

  const evaluateAll = async () => {
    try {
      const result = await apiPost<{ evaluated: number; alerts: BurnAlert[] }>(
        `${BASE}/slos/evaluate`,
        {},
      );
      setAlerts(result.alerts || []);
      toast.success(
        result.alerts?.length
          ? `${result.evaluated} evaluated, ${result.alerts.length} burn alert(s) fired`
          : `${result.evaluated} SLOs evaluated — no new alerts`,
      );
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to evaluate SLOs'));
    }
  };

  const checkDecision = async () => {
    if (!policyService.trim()) {
      toast.error('Enter a service name');
      return;
    }
    try {
      const decision = await apiGet<BudgetDecision>(
        `${BASE}/budget-decisions/${encodeURIComponent(policyService.trim())}`,
      );
      setPolicyResult(decision);
      setPolicyDialog(true);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to evaluate budget decision'));
    }
  };

  const createSlo = async () => {
    const target = Number(newSlo.target);
    if (!newSlo.service_name.trim() || !newSlo.sli_name.trim() || !Number.isFinite(target)) {
      toast.error('Service, SLI name and a numeric target are required');
      return;
    }
    try {
      await apiPost(`${BASE}/slos`, { ...newSlo, target });
      toast.success('SLO created');
      setSloDialog(false);
      setNewSlo({ service_name: '', sli_name: '', kind: 'availability', window: '28d', target: '99.9' });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create SLO'));
    }
  };

  const tabButton = (id: TabId, label: string, Icon: typeof Activity) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        tab === id
          ? 'bg-slate-900 text-white'
          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <Toaster position="top-right" />

      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Reliability Engineering
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Service level objectives, error budgets, blameless postmortems and runbooks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => evaluateAll()} disabled={loading}>
              <Gauge className="mr-2 h-4 w-4" />
              Evaluate budgets
            </Button>
            <Button variant="outline" onClick={() => setPolicyDialog(true)}>
              <ShieldAlert className="mr-2 h-4 w-4" />
              Budget decision
            </Button>
            <Button onClick={() => setSloDialog(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New SLO
            </Button>
            <Button variant="ghost" onClick={() => void load()}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {tabButton('overview', 'Overview', Activity)}
          {tabButton('slos', 'SLOs', Target)}
          {tabButton('incidents', 'Postmortems', AlertTriangle)}
          {tabButton('runbooks', 'Runbooks', BookOpen)}
          {tabButton('policies', 'Policies', ShieldAlert)}
        </div>

        {tab === 'overview' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Healthy SLOs" value={`${dashboard.healthy}/${dashboard.total}`} hint="meeting their target" tone="emerald" />
            <StatCard label="At risk" value={String(dashboard.atRisk)} hint="within 25% of the budget" tone="amber" />
            <StatCard label="Breached" value={String(dashboard.breached)} hint="outside the objective" tone="rose" />
            <StatCard
              label="Tightest budget"
              value={dashboard.total ? formatBudget(dashboard.minBudget) : '—'}
              hint="smallest remaining error budget"
              tone="slate"
            />
          </div>
        )}

        {tab === 'slos' && (
          <Card>
            <CardHeader>
              <CardTitle>Service level objectives</CardTitle>
            </CardHeader>
            <CardContent>
              {loading && !slos.length ? (
                <Skeleton className="h-32 w-full" />
              ) : slos.length === 0 ? (
                <EmptyState
                  icon={<Target className="h-6 w-6" />}
                  title="No SLOs yet"
                  description="Create an objective to start tracking an error budget."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="pb-2 pr-4">Service</th>
                        <th className="pb-2 pr-4">SLI</th>
                        <th className="pb-2 pr-4">Kind</th>
                        <th className="pb-2 pr-4">Window</th>
                        <th className="pb-2 pr-4">Target</th>
                        <th className="pb-2 pr-4">Realised</th>
                        <th className="pb-2 pr-4">Budget left</th>
                        <th className="pb-2 pr-4">Burn</th>
                        <th className="pb-2 pr-4">Status</th>
                        <th className="pb-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slos.map((slo) => (
                        <tr key={slo.id} className="border-b border-slate-100 last:border-0">
                          <td className="py-3 pr-4 font-medium text-slate-800">
                            {slo.service_name}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">{slo.sli_name}</td>
                          <td className="py-3 pr-4 text-slate-600">{KIND_LABELS[slo.kind]}</td>
                          <td className="py-3 pr-4 text-slate-600">{slo.window}</td>
                          <td className="py-3 pr-4 text-slate-600">
                            {formatTarget(slo.kind, slo.target)}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {slo.realised_value === null
                              ? '—'
                              : slo.kind === 'latency'
                                ? `${Number(slo.realised_value).toFixed(0)} ms`
                                : `${(Number(slo.realised_value) * 100).toFixed(3)}%`}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <Progress
                                value={Math.max(0, Math.min(100, slo.error_budget_remaining * 100))}
                                className="h-2 w-20"
                              />
                              <span className="text-slate-600">
                                {formatBudget(slo.error_budget_remaining)}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            {slo.burn_rate ? (
                              <span className="inline-flex items-center gap-1 text-orange-600">
                                <Flame className="h-3 w-3" />
                                {slo.burn_rate}x
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge className={SLO_STATUS_STYLES[slo.status]}>{slo.status}</Badge>
                          </td>
                          <td className="py-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void recordObservation(slo)}
                            >
                              Record
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'incidents' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Incident postmortems</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {postmortemStats ? (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <Metric label="Incidents (window)" value={String(postmortemStats.total)} />
                      <Metric
                        label="Open action items"
                        value={String(postmortemStats.open_action_items)}
                        tone={postmortemStats.open_action_items > 0 ? 'amber' : 'emerald'}
                      />
                      <Metric
                        label="Median TTM"
                        value={
                          postmortemStats.median_time_to_mitigate_minutes !== null
                            ? `${postmortemStats.median_time_to_mitigate_minutes} min`
                            : '—'
                        }
                      />
                      <Metric
                        label="Median TTR"
                        value={
                          postmortemStats.median_time_to_resolve_minutes !== null
                            ? `${postmortemStats.median_time_to_resolve_minutes} min`
                            : '—'
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        By severity
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {(['sev1', 'sev2', 'sev3', 'sev4'] as const).map((sev) => (
                          <div
                            key={sev}
                            className="rounded-lg border border-slate-200 bg-white p-3 text-center"
                          >
                            <p className="text-lg font-semibold text-slate-800">
                              {postmortemStats.by_severity?.[sev] ?? 0}
                            </p>
                            <p className="text-xs text-slate-500">{sev}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    {postmortemStats.overdue_action_items > 0 && (
                      <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4" />
                        {postmortemStats.overdue_action_items} remediation action item(s) are past
                        their due date.
                      </div>
                    )}
                  </>
                ) : (
                  <Skeleton className="h-24 w-full" />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Services by incident count</CardTitle>
              </CardHeader>
              <CardContent>
                {postmortemStats?.top_services?.length ? (
                  <div className="space-y-2">
                    {postmortemStats.top_services.map((s) => (
                      <div
                        key={s.service_name}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        <span className="font-medium text-slate-700">{s.service_name}</span>
                        <span className="text-slate-500">{s.incidents} incidents</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={<CheckCircle2 className="h-6 w-6" />}
                    title="No incidents recorded"
                    description="Postmortems appear here once an incident is logged."
                  />
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'runbooks' && (
          <Card>
            <CardHeader>
              <CardTitle>Runbook coverage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {runbooks ? (
                <>
                  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    <Metric label="Total runbooks" value={String(runbooks.total_runbooks)} />
                    <Metric label="Active" value={String(runbooks.active_runbooks)} />
                    <Metric
                      label="Success rate"
                      value={
                        runbooks.success_rate === null
                          ? '—'
                          : `${(runbooks.success_rate * 100).toFixed(0)}%`
                      }
                      tone={
                        runbooks.success_rate === null
                          ? 'slate'
                          : runbooks.success_rate >= 0.9
                            ? 'emerald'
                            : 'amber'
                      }
                    />
                    <Metric
                      label="Never executed"
                      value={String(runbooks.never_executed_active.length)}
                      tone={runbooks.never_executed_active.length ? 'amber' : 'emerald'}
                    />
                  </div>

                  {runbooks.never_executed_active.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Active but never executed
                      </p>
                      {runbooks.never_executed_active.map((rb) => (
                        <div
                          key={rb.runbook_id}
                          className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
                        >
                          <span className="font-medium">{rb.name}</span>
                          <span className="text-amber-700">{rb.service_name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {runbooks.stale_runbooks.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Stale (not executed recently)
                      </p>
                      {runbooks.stale_runbooks.map((rb) => (
                        <div
                          key={rb.runbook_id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        >
                          <span className="font-medium text-slate-700">{rb.name}</span>
                          <span className="text-slate-500">
                            {rb.days_since_execution} days ago
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <Skeleton className="h-24 w-full" />
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'policies' && (
          <Card>
            <CardHeader>
              <CardTitle>Error budget policies</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-slate-500">
                Decide whether a service should ship, slow down, freeze deploys or escalate based
                on its live burn rate.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[240px] space-y-1">
                  <Label htmlFor="policy-service">Service name</Label>
                  <Input
                    id="policy-service"
                    placeholder="order-api"
                    value={policyService}
                    onChange={(e) => setPolicyService(e.target.value)}
                  />
                </div>
                <Button onClick={() => void checkDecision()}>
                  <ShieldAlert className="mr-2 h-4 w-4" />
                  Check decision
                </Button>
              </div>
              {policyResult && (
                <div
                  className={`rounded-lg border px-4 py-3 text-sm ${DECISION_STYLES[policyResult.decision]}`}
                >
                  <p className="font-semibold">
                    {policyResult.service_name}: {DECISION_LABELS[policyResult.decision]}
                  </p>
                  <p className="mt-1 opacity-80">{policyResult.rationale}</p>
                  {policyResult.max_burn_rate > 0 && (
                    <p className="mt-1 opacity-80">
                      Max burn rate across SLOs: {policyResult.max_burn_rate}x
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={sloDialog} onOpenChange={setSloDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create service level objective</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="slo-service">Service name</Label>
              <Input
                id="slo-service"
                placeholder="order-api"
                value={newSlo.service_name}
                onChange={(e) => setNewSlo({ ...newSlo, service_name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="slo-sli">SLI name</Label>
              <Input
                id="slo-sli"
                placeholder="checkout.submit"
                value={newSlo.sli_name}
                onChange={(e) => setNewSlo({ ...newSlo, sli_name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Kind</Label>
                <Select
                  value={newSlo.kind}
                  onValueChange={(value) => setNewSlo({ ...newSlo, kind: value as SloKind })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(KIND_LABELS) as SloKind[]).map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {KIND_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Window</Label>
                <Select
                  value={newSlo.window}
                  onValueChange={(value) => setNewSlo({ ...newSlo, window: value as SloWindow })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(['1h', '6h', '24h', '7d', '28d', '30d'] as SloWindow[]).map((w) => (
                      <SelectItem key={w} value={w}>
                        {w}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="slo-target">
                Target ({newSlo.kind === 'latency' ? 'ms' : '%'})
              </Label>
              <Input
                id="slo-target"
                value={newSlo.target}
                onChange={(e) => setNewSlo({ ...newSlo, target: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSloDialog(false)}>
                <X className="mr-2 h-4 w-4" />
                Cancel
              </Button>
              <Button onClick={() => void createSlo()}>Create SLO</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={policyDialog} onOpenChange={setPolicyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Error budget decision</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="policy-service-modal">Service name</Label>
              <Input
                id="policy-service-modal"
                placeholder="order-api"
                value={policyService}
                onChange={(e) => setPolicyService(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPolicyDialog(false)}>
                Close
              </Button>
              <Button onClick={() => void checkDecision()}>Evaluate</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const tones: Record<string, string> = {
    emerald: 'border-emerald-200 bg-emerald-50',
    amber: 'border-amber-200 bg-amber-50',
    rose: 'border-rose-200 bg-rose-50',
    slate: 'border-slate-200 bg-white',
  };
  return (
    <Card className={tones[tone]}>
      <CardContent className="pt-6">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  tone = 'slate',
}: {
  label: string;
  value: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const tones: Record<string, string> = {
    emerald: 'text-emerald-600',
    amber: 'text-amber-600',
    rose: 'text-rose-600',
    slate: 'text-slate-800',
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-semibold ${tones[tone]}`}>{value}</p>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 py-10 text-center">
      <div className="mb-3 text-slate-400">{icon}</div>
      <p className="font-medium text-slate-700">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
    </div>
  );
}