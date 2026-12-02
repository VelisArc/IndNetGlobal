'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BarChart3,
  Building2,
  Calendar,
  Calculator,
  CheckCircle2,
  Download,
  Factory,
  FileText,
  Flame,
  Leaf,
  Loader2,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

const BASE = '/private/carbon-accounting';

const SCOPES = [
  { value: 'scope_1', label: 'Scope 1 — Direct emissions' },
  { value: 'scope_2', label: 'Scope 2 — Purchased energy' },
  { value: 'scope_3', label: 'Scope 3 — Value chain' },
];

const CATEGORIES = [
  { value: 'energy', label: 'Energy' },
  { value: 'transport', label: 'Transport' },
  { value: 'waste', label: 'Waste' },
  { value: 'supply_chain', label: 'Supply chain' },
  { value: 'business_travel', label: 'Business travel' },
  { value: 'employee_commuting', label: 'Employee commuting' },
  { value: 'water', label: 'Water' },
  { value: 'paper', label: 'Paper' },
];

const SCOPE_COLORS: Record<string, string> = {
  scope_1: 'bg-rose-500',
  scope_2: 'bg-amber-500',
  scope_3: 'bg-sky-500',
};

const TARGET_STATUS_STYLES: Record<string, string> = {
  on_track: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  at_risk: 'bg-amber-50 text-amber-700 border border-amber-200',
  off_track: 'bg-rose-50 text-rose-700 border border-rose-200',
  achieved: 'bg-blue-50 text-blue-700 border border-blue-200',
};

type TabId =
  | 'dashboard'
  | 'emissions'
  | 'targets'
  | 'esg-report'
  | 'benchmark'
  | 'facilities';

interface EmissionDataPoint {
  period: string;
  date: string;
  scope: string;
  category: string;
  activity_data: number;
  activity_unit: string;
  emission_factor: number;
  emission_factor_unit: string;
  emissions_tco2e: number;
  source: string;
  verified: boolean;
}

interface ReductionTarget {
  target_id: string;
  name: string;
  target_year: number;
  base_year: number;
  base_year_emissions: number;
  target_reduction_percent: number;
  target_emissions: number;
  current_progress: number;
  status: string;
  created_at?: string;
  updated_at?: string;
}

interface CarbonEmission {
  id: string;
  facility_id: string;
  facility_name: string;
  scope: string;
  category: string;
  data_points: EmissionDataPoint[];
  total_emissions_tco2e: number;
  scope_1_emissions: number;
  scope_2_emissions: number;
  scope_3_emissions: number;
  measurement_start_date: string | null;
  measurement_end_date: string | null;
  measurement_period: string;
  reduction_targets: Record<string, ReductionTarget>;
  benchmark_data: Record<string, unknown>;
  metadata: Record<string, unknown>;
  version: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface EmissionListResponse {
  emissions: CarbonEmission[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface CarbonSummary {
  total_emission_records: number;
  total_emissions_tco2e: number;
  scope_1_emissions: number;
  scope_2_emissions: number;
  scope_3_emissions: number;
  emissions_by_scope: Record<string, number>;
  emissions_by_category: Record<string, number>;
  facilities_count: number;
}

interface ESGReport {
  report_period: { start_date: string | null; end_date: string | null };
  total_emissions_tco2e: number;
  scope_1_emissions: number;
  scope_2_emissions: number;
  scope_3_emissions: number;
  emissions_by_facility: Record<string, number>;
  total_records: number;
  generated_at: string;
  frameworks_supported: string[];
}

interface Benchmark {
  organization_id: string;
  total_emissions_tco2e: number;
  industry_benchmark_tco2e: number;
  performance_vs_benchmark: number;
  percentile_rank: number;
  recommendations: string[];
  generated_at: string;
}

const humanize = (v?: string) =>
  v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';

const toNumber = (v: any): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

const formatDate = (v?: string | null) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
};

const formatDateTime = (v?: string | null) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

const tco2e = (v: any) => `${toNumber(v).toLocaleString(undefined, { maximumFractionDigits: 2 })} tCO₂e`;

function ScopeBadge({ scope }: { scope?: string }) {
  return (
    <span className="inline-flex rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide border border-slate-200 bg-slate-50 text-slate-700">
      {scope ? scope.replace('_', ' ') : '—'}
    </span>
  );
}

function TargetStatusBadge({ status }: { status?: string }) {
  return (
    <span
      className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${
        TARGET_STATUS_STYLES[status || ''] ??
        'bg-slate-100 text-slate-700 border border-slate-200'
      }`}
    >
      {humanize(status)}
    </span>
  );
}

function KPICard({
  title,
  value,
  sub,
  icon: Icon,
  accent = 'slate',
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'slate' | 'emerald' | 'rose' | 'amber' | 'sky';
}) {
  const accents: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-600',
    emerald: 'bg-emerald-100 text-emerald-700',
    rose: 'bg-rose-100 text-rose-700',
    amber: 'bg-amber-100 text-amber-700',
    sky: 'bg-sky-100 text-sky-700',
  };
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 truncate text-2xl font-bold text-slate-900">{value}</p>
            {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
          </div>
          <div className={`rounded-lg p-2 ${accents[accent]}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center">
      <Icon className="mx-auto h-10 w-10 text-slate-300" />
      <p className="mt-3 text-sm font-medium text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{body}</p>
    </div>
  );
}

interface DraftDataPoint {
  period: string;
  date: string;
  scope: string;
  category: string;
  activity_data: string;
  activity_unit: string;
  emission_factor: string;
  emission_factor_unit: string;
  emissions_tco2e: string;
  source: string;
  verified: boolean;
}

const emptyDataPoint = (scope: string, category: string): DraftDataPoint => ({
  period: '',
  date: '',
  scope,
  category,
  activity_data: '',
  activity_unit: '',
  emission_factor: '',
  emission_factor_unit: '',
  emissions_tco2e: '',
  source: '',
  verified: false,
});

export default function CarbonAccountingPage() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [emissions, setEmissions] = useState<CarbonEmission[]>([]);
  const [emissionTotal, setEmissionTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [summary, setSummary] = useState<CarbonSummary | null>(null);
  const [esgReport, setEsgReport] = useState<ESGReport | null>(null);
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);

  const [scopeFilter, setScopeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('');
  const [esgStart, setEsgStart] = useState('');
  const [esgEnd, setEsgEnd] = useState('');

  const [busyId, setBusyId] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<CarbonEmission | null>(null);
  const [targetOpen, setTargetOpen] = useState(false);
  const [targetEmission, setTargetEmission] = useState<CarbonEmission | null>(null);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    facility_id: '',
    facility_name: '',
    scope: 'scope_1',
    category: 'energy',
    measurement_period: '',
    measurement_start_date: '',
    measurement_end_date: '',
  });
  const [dataPoints, setDataPoints] = useState<DraftDataPoint[]>([
    emptyDataPoint('scope_1', 'energy'),
  ]);

  const [targetForm, setTargetForm] = useState({
    target_id: '',
    name: '',
    target_year: new Date().getFullYear() + 5,
    base_year: new Date().getFullYear(),
    base_year_emissions: 0,
    target_reduction_percent: 20,
    status: 'on_track',
  });

  const loadEmissions = useCallback(async () => {
    const params: Record<string, any> = { page, limit };
    if (scopeFilter) params.scope = scopeFilter;
    if (categoryFilter) params.category = categoryFilter;
    if (facilityFilter.trim()) params.facility_id = facilityFilter.trim();
    const res = await apiGet<EmissionListResponse>(`${BASE}/emissions`, params);
    setEmissions(res.emissions || []);
    setEmissionTotal(res.total || 0);
    setTotalPages(res.totalPages || 1);
  }, [page, limit, scopeFilter, categoryFilter, facilityFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, benchmarkRes] = await Promise.all([
        apiGet<CarbonSummary>(`${BASE}/summary`),
        apiGet<Benchmark>(`${BASE}/benchmark`),
      ]);
      setSummary(summaryRes);
      setBenchmark(benchmarkRes);
      await loadEmissions();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load carbon accounting workspace.'));
    } finally {
      setLoading(false);
    }
  }, [loadEmissions]);

  const loadEsgReport = useCallback(async () => {
    try {
      const params: Record<string, any> = {};
      if (esgStart) params.start_date = esgStart;
      if (esgEnd) params.end_date = esgEnd;
      const res = await apiGet<ESGReport>(`${BASE}/esg-report`, params);
      setEsgReport(res);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not generate ESG report'));
    }
  }, [esgStart, esgEnd]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab === 'esg-report' && !esgReport) void loadEsgReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const runAction = async (key: string, work: () => Promise<unknown>, success: string) => {
    setBusyId(key);
    try {
      await work();
      toast.success(success);
      await load();
      return true;
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
      return false;
    } finally {
      setBusyId('');
    }
  };

  const handleCreate = async () => {
    if (!form.facility_id.trim() || !form.facility_name.trim() || !form.measurement_period.trim()) {
      toast.error('Facility ID, facility name and measurement period are required.');
      return;
    }
    const payloadPoints = dataPoints
      .filter((dp) => dp.emissions_tco2e !== '' || dp.activity_data !== '')
      .map((dp) => ({
        period: dp.period || form.measurement_period,
        date: dp.date || form.measurement_start_date || new Date().toISOString().slice(0, 10),
        scope: dp.scope,
        category: dp.category,
        activity_data: toNumber(dp.activity_data),
        activity_unit: dp.activity_unit,
        emission_factor: toNumber(dp.emission_factor),
        emission_factor_unit: dp.emission_factor_unit,
        emissions_tco2e: toNumber(dp.emissions_tco2e),
        source: dp.source,
        verified: dp.verified,
      }));

    setCreating(true);
    const ok = await runAction(
      'create',
      () =>
        apiPost(`${BASE}/emissions`, {
          facility_id: form.facility_id.trim(),
          facility_name: form.facility_name.trim(),
          scope: form.scope,
          category: form.category,
          measurement_period: form.measurement_period.trim(),
          measurement_start_date: form.measurement_start_date || null,
          measurement_end_date: form.measurement_end_date || null,
          data_points: payloadPoints,
        }),
      'Emission record created',
    );
    setCreating(false);
    if (ok) {
      setCreateOpen(false);
      setForm({
        facility_id: '',
        facility_name: '',
        scope: 'scope_1',
        category: 'energy',
        measurement_period: '',
        measurement_start_date: '',
        measurement_end_date: '',
      });
      setDataPoints([emptyDataPoint('scope_1', 'energy')]);
    }
  };

  const handleSaveTarget = async () => {
    if (!targetEmission) return;
    if (!targetForm.target_id.trim() || !targetForm.name.trim()) {
      toast.error('Target ID and name are required.');
      return;
    }
    const ok = await runAction(
      `target-${targetEmission.id}`,
      () =>
        apiPost(`${BASE}/emissions/${targetEmission.id}/reduction-targets`, {
          target_id: targetForm.target_id.trim(),
          name: targetForm.name.trim(),
          target_year: targetForm.target_year,
          base_year: targetForm.base_year,
          base_year_emissions: targetForm.base_year_emissions,
          target_reduction_percent: targetForm.target_reduction_percent,
          status: targetForm.status,
        }),
      'Reduction target saved',
    );
    if (ok) {
      setTargetOpen(false);
      setTargetEmission(null);
      setTargetForm({
        target_id: '',
        name: '',
        target_year: new Date().getFullYear() + 5,
        base_year: new Date().getFullYear(),
        base_year_emissions: 0,
        target_reduction_percent: 20,
        status: 'on_track',
      });
    }
  };

  const openTargetDialog = (emission: CarbonEmission) => {
    setTargetEmission(emission);
    setTargetForm({
      target_id: `target-${Date.now().toString(36)}`,
      name: '',
      target_year: new Date().getFullYear() + 5,
      base_year: new Date().getFullYear(),
      base_year_emissions: toNumber(emission.total_emissions_tco2e),
      target_reduction_percent: 20,
      status: 'on_track',
    });
    setTargetOpen(true);
  };

  const allTargets = useMemo(() => {
    const rows: Array<ReductionTarget & { emission: CarbonEmission }> = [];
    emissions.forEach((emission) => {
      const targets = emission.reduction_targets || {};
      Object.values(targets).forEach((target) => {
        rows.push({ ...target, emission });
      });
    });
    return rows;
  }, [emissions]);

  const facilityBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; records: number; scopes: Record<string, number> }>();
    emissions.forEach((e) => {
      const existing = map.get(e.facility_id) || {
        name: e.facility_name,
        total: 0,
        records: 0,
        scopes: {} as Record<string, number>,
      };
      existing.total += toNumber(e.total_emissions_tco2e);
      existing.records += 1;
      existing.scopes[e.scope] = toNumber(existing.scopes[e.scope]) + toNumber(e.total_emissions_tco2e);
      map.set(e.facility_id, existing);
    });
    return Array.from(map.entries())
      .map(([id, value]) => ({ id, ...value }))
      .sort((a, b) => b.total - a.total);
  }, [emissions]);

  const scopeRows = useMemo(() => {
    const rows = SCOPES.map((s) => ({
      key: s.value,
      label: s.label,
      value: toNumber(summary?.emissions_by_scope?.[s.value]),
    }));
    const total = rows.reduce((acc, r) => acc + r.value, 0);
    return rows.map((r) => ({ ...r, pct: total > 0 ? (r.value / total) * 100 : 0 }));
  }, [summary]);

  const categoryRows = useMemo(() => {
    const rows = Object.entries(summary?.emissions_by_category || {}).map(([key, value]) => ({
      key,
      label: humanize(key),
      value: toNumber(value),
    }));
    const total = rows.reduce((acc, r) => acc + r.value, 0);
    return rows.sort((a, b) => b.value - a.value).map((r) => ({
      ...r,
      pct: total > 0 ? (r.value / total) * 100 : 0,
    }));
  }, [summary]);

  const benchmarkDelta = benchmark ? toNumber(benchmark.performance_vs_benchmark) : 0;

  const tabs = useMemo(
    () => [
      { id: 'dashboard', label: 'Dashboard', count: summary?.total_emission_records, icon: BarChart3 },
      { id: 'emissions', label: 'Emissions', count: emissionTotal, icon: Factory },
      { id: 'targets', label: 'Reduction Targets', count: allTargets.length, icon: Target },
      { id: 'esg-report', label: 'ESG Report', icon: FileText },
      { id: 'benchmark', label: 'Benchmark', icon: Leaf },
      { id: 'facilities', label: 'Facilities', count: facilityBreakdown.length, icon: Building2 },
    ],
    [summary?.total_emission_records, emissionTotal, allTargets.length, facilityBreakdown.length],
  );

  const downloadJson = (filename: string, payload: unknown) => {
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      toast.success(`${filename} downloaded`);
    } catch {
      toast.error('Could not generate the download in this browser.');
    }
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Carbon Accounting</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Scope 1/2/3 emission ledger, reduction target tracking, and ESG disclosure
            reporting across the organization&apos;s facilities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          {tab === 'emissions' && (
            <Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateOpen(true)}>
              Record Emission
            </Button>
          )}
          {tab === 'esg-report' && esgReport && (
            <Button
              variant="outline"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => downloadJson('esg-report.json', esgReport)}
            >
              Export JSON
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} variant="card" />
          ))}
        </div>
      ) : (
        <>
          {/* ---------------------------------------------------------------- */}
          {/* DASHBOARD                                                          */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'dashboard' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard
                  title="Total Emissions"
                  value={tco2e(summary?.total_emissions_tco2e)}
                  sub={`${summary?.total_emission_records ?? 0} records`}
                  icon={Flame}
                  accent="rose"
                />
                <KPICard
                  title="Scope 1"
                  value={tco2e(summary?.scope_1_emissions)}
                  sub="Direct emissions"
                  icon={Factory}
                  accent="rose"
                />
                <KPICard
                  title="Scope 2"
                  value={tco2e(summary?.scope_2_emissions)}
                  sub="Purchased energy"
                  icon={BarChart3}
                  accent="amber"
                />
                <KPICard
                  title="Scope 3"
                  value={tco2e(summary?.scope_3_emissions)}
                  sub="Value chain"
                  icon={Leaf}
                  accent="sky"
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm">Emissions by Scope</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 p-4 pt-2">
                    {scopeRows.every((r) => r.value === 0) ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No emission records captured yet.
                      </p>
                    ) : (
                      scopeRows.map((row) => (
                        <div key={row.key}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{row.label}</span>
                            <span className="font-mono text-slate-600">
                              {tco2e(row.value)} · {row.pct.toFixed(1)}%
                            </span>
                          </div>
                          <Progress
                            value={row.pct}
                            className="mt-1.5 h-2"
                            indicatorClassName={SCOPE_COLORS[row.key]}
                          />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm">Emissions by Category</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 p-4 pt-2">
                    {categoryRows.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No category breakdown available.
                      </p>
                    ) : (
                      categoryRows.map((row) => (
                        <div key={row.key}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{row.label}</span>
                            <span className="font-mono text-slate-600">
                              {tco2e(row.value)} · {row.pct.toFixed(1)}%
                            </span>
                          </div>
                          <Progress value={row.pct} className="mt-1.5 h-2" />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Benchmark Snapshot</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  {!benchmark ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                      Benchmark data unavailable.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-slate-500">Organization footprint</p>
                        <p className="mt-1 text-lg font-semibold text-slate-900">
                          {tco2e(benchmark.total_emissions_tco2e)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Industry benchmark</p>
                        <p className="mt-1 text-lg font-semibold text-slate-900">
                          {tco2e(benchmark.industry_benchmark_tco2e)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Performance vs benchmark</p>
                        <p
                          className={`mt-1 inline-flex items-center gap-1 text-lg font-semibold ${
                            benchmarkDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {benchmarkDelta <= 0 ? (
                            <TrendingDown className="h-4 w-4" />
                          ) : (
                            <TrendingUp className="h-4 w-4" />
                          )}
                          {benchmarkDelta > 0 ? '+' : ''}
                          {benchmarkDelta.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* EMISSIONS                                                          */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'emissions' && (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500">Scope</span>
                      <Select
                        value={scopeFilter}
                        onValueChange={(v: string) => {
                          setScopeFilter(v);
                          setPage(1);
                        }}
                        placeholder="All scopes"
                        options={SCOPES.map((s) => ({ value: s.value, label: s.label }))}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500">Category</span>
                      <Select
                        value={categoryFilter}
                        onValueChange={(v: string) => {
                          setCategoryFilter(v);
                          setPage(1);
                        }}
                        placeholder="All categories"
                        options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500">Facility ID</span>
                      <Input
                        value={facilityFilter}
                        onChange={(e) => {
                          setFacilityFilter(e.target.value);
                          setPage(1);
                        }}
                        placeholder="e.g. FAC-001"
                      />
                    </label>
                    <div className="flex items-end">
                      <Button
                        variant="outline"
                        className="w-full"
                        leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                        onClick={() => void loadEmissions()}
                      >
                        Apply filters
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {emissions.length === 0 ? (
                <EmptyState
                  icon={Factory}
                  title="No emission records found"
                  body="Record a Scope 1, 2 or 3 measurement to start building the carbon ledger."
                />
              ) : (
                <div className="space-y-3">
                  {emissions.map((emission) => (
                    <Card key={emission.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <ScopeBadge scope={emission.scope} />
                              <Badge variant="outline">{humanize(emission.category)}</Badge>
                              <span className="text-xs text-slate-400">v{emission.version}</span>
                            </div>
                            <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                              {emission.facility_name}
                            </h3>
                            <p className="mt-0.5 font-mono text-xs text-slate-500">
                              {emission.facility_id} · {emission.measurement_period}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                              <span>
                                Total:{' '}
                                <span className="font-semibold text-slate-700">
                                  {tco2e(emission.total_emissions_tco2e)}
                                </span>
                              </span>
                              <span>S1: {tco2e(emission.scope_1_emissions)}</span>
                              <span>S2: {tco2e(emission.scope_2_emissions)}</span>
                              <span>S3: {tco2e(emission.scope_3_emissions)}</span>
                              <span>Points: {emission.data_points?.length ?? 0}</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDetail(emission)}
                            >
                              View
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === `calc-${emission.id}`}
                              leftIcon={
                                busyId === `calc-${emission.id}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Calculator className="h-3.5 w-3.5" />
                                )
                              }
                              onClick={() =>
                                void runAction(
                                  `calc-${emission.id}`,
                                  () => apiPost(`${BASE}/emissions/${emission.id}/calculate`),
                                  'Emissions recalculated',
                                )
                              }
                            >
                              Recalculate
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openTargetDialog(emission)}
                            >
                              Set Target
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Page {page} of {totalPages} · {emissionTotal} records
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* REDUCTION TARGETS                                                 */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'targets' && (
            <div className="space-y-4">
              {allTargets.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="No reduction targets defined"
                  body="Open an emission record and choose “Set Target” to define a science-based reduction pathway."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {allTargets.map((target) => {
                    const achieved = toNumber(target.base_year_emissions) - toNumber(target.current_progress);
                    const progressPct =
                      toNumber(target.base_year_emissions) > 0
                        ? Math.min(
                            100,
                            Math.max(
                              0,
                              (toNumber(target.current_progress) /
                                toNumber(target.base_year_emissions)) *
                                100,
                            ),
                          )
                        : 0;
                    return (
                      <Card key={`${target.emission.id}-${target.target_id}`}>
                        <CardHeader className="p-4 pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <TargetStatusBadge status={target.status} />
                              <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                                {target.name}
                              </h3>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {target.emission.facility_name} · {target.emission.scope}
                              </p>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2 p-4 pt-2">
                          <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                            <span>
                              Base {target.base_year}:{' '}
                              <span className="font-mono">
                                {tco2e(target.base_year_emissions)}
                              </span>
                            </span>
                            <span>
                              Target {target.target_year}:{' '}
                              <span className="font-mono">{tco2e(target.target_emissions)}</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500">Reduction goal</span>
                            <span className="font-semibold text-slate-700">
                              {toNumber(target.target_reduction_percent).toFixed(1)}%
                            </span>
                          </div>
                          <Progress value={progressPct} className="h-2" />
                          <p className="text-[11px] text-slate-400">
                            Current footprint {tco2e(achieved)} · {progressPct.toFixed(1)}% of the
                            base-year baseline retired
                          </p>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* ESG REPORT                                                        */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'esg-report' && (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500">Start date</span>
                      <Input
                        type="date"
                        value={esgStart}
                        onChange={(e) => setEsgStart(e.target.value)}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500">End date</span>
                      <Input
                        type="date"
                        value={esgEnd}
                        onChange={(e) => setEsgEnd(e.target.value)}
                      />
                    </label>
                    <div className="flex items-end">
                      <Button
                        className="w-full"
                        leftIcon={<FileText className="h-3.5 w-3.5" />}
                        onClick={() => void loadEsgReport()}
                      >
                        Generate report
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {!esgReport ? (
                <EmptyState
                  icon={FileText}
                  title="No report generated yet"
                  body="Select a reporting window and generate the disclosure report."
                />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KPICard
                      title="Total Emissions"
                      value={tco2e(esgReport.total_emissions_tco2e)}
                      sub={`${esgReport.total_records} records`}
                      icon={Flame}
                      accent="rose"
                    />
                    <KPICard title="Scope 1" value={tco2e(esgReport.scope_1_emissions)} icon={Factory} accent="rose" />
                    <KPICard title="Scope 2" value={tco2e(esgReport.scope_2_emissions)} icon={BarChart3} accent="amber" />
                    <KPICard title="Scope 3" value={tco2e(esgReport.scope_3_emissions)} icon={Leaf} accent="sky" />
                  </div>

                  <Card>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">Emissions by Facility</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                      {Object.keys(esgReport.emissions_by_facility || {}).length === 0 ? (
                        <p className="py-4 text-center text-sm text-slate-500">
                          No facilities in the selected reporting window.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {Object.entries(esgReport.emissions_by_facility).map(([facilityId, value]) => (
                            <div
                              key={facilityId}
                              className="flex items-center justify-between py-2 text-sm"
                            >
                              <span className="font-mono text-slate-600">{facilityId}</span>
                              <span className="font-semibold text-slate-800">{tco2e(value)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">Disclosure Frameworks</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2 p-4 pt-2">
                      {(esgReport.frameworks_supported || []).map((framework) => (
                        <Badge key={framework} variant="outline">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          {framework}
                        </Badge>
                      ))}
                    </CardContent>
                  </Card>

                  <p className="text-xs text-slate-400">
                    Generated {formatDateTime(esgReport.generated_at)} · Reporting window{' '}
                    {formatDate(esgReport.report_period?.start_date)} →{' '}
                    {formatDate(esgReport.report_period?.end_date)}
                  </p>
                </>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* BENCHMARK                                                         */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'benchmark' && (
            <div className="space-y-4">
              {!benchmark ? (
                <EmptyState
                  icon={Leaf}
                  title="Benchmark unavailable"
                  body="Benchmarking requires at least one loaded emission record."
                />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KPICard
                      title="Your Footprint"
                      value={tco2e(benchmark.total_emissions_tco2e)}
                      icon={Flame}
                      accent="rose"
                    />
                    <KPICard
                      title="Industry Benchmark"
                      value={tco2e(benchmark.industry_benchmark_tco2e)}
                      icon={BarChart3}
                      accent="slate"
                    />
                    <KPICard
                      title="Variance"
                      value={`${benchmarkDelta > 0 ? '+' : ''}${benchmarkDelta.toFixed(2)}%`}
                      sub={benchmarkDelta <= 0 ? 'Below benchmark' : 'Above benchmark'}
                      icon={benchmarkDelta <= 0 ? TrendingDown : TrendingUp}
                      accent={benchmarkDelta <= 0 ? 'emerald' : 'rose'}
                    />
                    <KPICard
                      title="Percentile Rank"
                      value={`${toNumber(benchmark.percentile_rank).toFixed(1)}%`}
                      sub="Across comparable organizations"
                      icon={Target}
                      accent="sky"
                    />
                  </div>

                  <Card>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">Recommended Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                      <ul className="space-y-2">
                        {(benchmark.recommendations || []).map((rec, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                            <span>{rec}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-4 text-xs text-slate-400">
                        Generated {formatDateTime(benchmark.generated_at)}
                      </p>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* FACILITIES                                                         */}
          {/* ---------------------------------------------------------------- */}
          {tab === 'facilities' && (
            <div className="space-y-4">
              {facilityBreakdown.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No facility footprint yet"
                  body="Emission records are aggregated here by facility once they exist."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {facilityBreakdown.map((facility) => {
                    const max = facilityBreakdown[0]?.total || 1;
                    return (
                      <Card key={facility.id}>
                        <CardHeader className="p-4 pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold text-slate-900">
                                {facility.name}
                              </h3>
                              <p className="mt-0.5 font-mono text-xs text-slate-500">
                                {facility.id}
                              </p>
                            </div>
                            <Badge variant="outline">{facility.records} records</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2 p-4 pt-2">
                          <p className="text-xl font-bold text-slate-900">
                            {tco2e(facility.total)}
                          </p>
                          <Progress
                            value={(facility.total / max) * 100}
                            className="h-2"
                          />
                          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                            {Object.entries(facility.scopes).map(([scope, value]) => (
                              <span key={scope}>
                                <span className="font-medium">{scope.replace('_', ' ')}:</span>{' '}
                                <span className="font-mono">{tco2e(value)}</span>
                              </span>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* CREATE EMISSION DIALOG                                                */}
      {/* -------------------------------------------------------------------- */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record Emission Measurement</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Facility ID</Label>
                <Input
                  value={form.facility_id}
                  onChange={(e) => setForm({ ...form, facility_id: e.target.value })}
                  placeholder="FAC-001"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Facility Name</Label>
                <Input
                  value={form.facility_name}
                  onChange={(e) => setForm({ ...form, facility_name: e.target.value })}
                  placeholder="Headquarters"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Scope</Label>
                <Select
                  value={form.scope}
                  onValueChange={(v: string) => {
                    setForm({ ...form, scope: v });
                    setDataPoints((points) =>
                      points.map((dp) => ({ ...dp, scope: v })),
                    );
                  }}
                  options={SCOPES.map((s) => ({ value: s.value, label: s.label }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(v: string) => {
                    setForm({ ...form, category: v });
                    setDataPoints((points) =>
                      points.map((dp) => ({ ...dp, category: v })),
                    );
                  }}
                  options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Measurement Period</Label>
                <Input
                  value={form.measurement_period}
                  onChange={(e) => setForm({ ...form, measurement_period: e.target.value })}
                  placeholder="2026-Q1"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <Label className="text-xs">Start date</Label>
                  <Input
                    type="date"
                    value={form.measurement_start_date}
                    onChange={(e) =>
                      setForm({ ...form, measurement_start_date: e.target.value })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <Label className="text-xs">End date</Label>
                  <Input
                    type="date"
                    value={form.measurement_end_date}
                    onChange={(e) => setForm({ ...form, measurement_end_date: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Activity Data Points</p>
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setDataPoints((points) => [
                      ...points,
                      emptyDataPoint(form.scope, form.category),
                    ])
                  }
                >
                  Add point
                </Button>
              </div>
              {dataPoints.length === 0 ? (
                <p className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  No activity data points. Totals are computed from these entries.
                </p>
              ) : (
                <div className="space-y-3">
                  {dataPoints.map((dp, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-600">Point {idx + 1}</p>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={dataPoints.length === 1}
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() =>
                            setDataPoints((points) => points.filter((_, i) => i !== idx))
                          }
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="mt-2 grid gap-3 sm:grid-cols-3">
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Period</Label>
                          <Input
                            value={dp.period}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, period: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="2026-01"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Date</Label>
                          <Input
                            type="date"
                            value={dp.date}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, date: e.target.value } : p,
                                ),
                              )
                            }
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Emissions (tCO₂e)</Label>
                          <Input
                            type="number"
                            step="0.0001"
                            value={dp.emissions_tco2e}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx
                                    ? { ...p, emissions_tco2e: e.target.value }
                                    : p,
                                ),
                              )
                            }
                            placeholder="0"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Activity data</Label>
                          <Input
                            type="number"
                            step="0.0001"
                            value={dp.activity_data}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, activity_data: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="0"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Activity unit</Label>
                          <Input
                            value={dp.activity_unit}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, activity_unit: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="kWh"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Emission factor</Label>
                          <Input
                            type="number"
                            step="0.000001"
                            value={dp.emission_factor}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, emission_factor: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="0.0004"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Factor unit</Label>
                          <Input
                            value={dp.emission_factor_unit}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, emission_factor_unit: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="tCO₂e/kWh"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <Label className="text-[11px]">Source</Label>
                          <Input
                            value={dp.source}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, source: e.target.value } : p,
                                ),
                              )
                            }
                            placeholder="Utility invoice"
                          />
                        </label>
                        <label className="flex items-end gap-2 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-slate-300"
                            checked={dp.verified}
                            onChange={(e) =>
                              setDataPoints((points) =>
                                points.map((p, i) =>
                                  i === idx ? { ...p, verified: e.target.checked } : p,
                                ),
                              )
                            }
                          />
                          Verified
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-400">
                Totals for total/scope 1/scope 2/scope 3 are derived from the data points on the
                server when the record is created or recalculated.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={creating}
                leftIcon={
                  creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined
                }
                onClick={() => void handleCreate()}
              >
                Save record
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* -------------------------------------------------------------------- */}
      {/* DETAIL DIALOG                                                        */}
      {/* -------------------------------------------------------------------- */}
      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {detail ? `${detail.facility_name} · ${detail.measurement_period}` : ''}
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">Total</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {tco2e(detail.total_emissions_tco2e)}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">Scope 1</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {tco2e(detail.scope_1_emissions)}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">Scope 2</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {tco2e(detail.scope_2_emissions)}
                  </p>
                </div>
                <div className="rounded-md border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">Scope 3</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {tco2e(detail.scope_3_emissions)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                <ScopeBadge scope={detail.scope} />
                <Badge variant="outline">{humanize(detail.category)}</Badge>
                <Badge variant="outline">
                  <Calendar className="mr-1 h-3 w-3" />
                  {formatDate(detail.measurement_start_date)} →{' '}
                  {formatDate(detail.measurement_end_date)}
                </Badge>
                <Badge variant="outline">Version {detail.version}</Badge>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">Activity Data Points</p>
                {(detail.data_points || []).length === 0 ? (
                  <p className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No data points recorded.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Period</th>
                          <th className="px-3 py-2 font-medium">Scope</th>
                          <th className="px-3 py-2 font-medium">Activity</th>
                          <th className="px-3 py-2 font-medium">Factor</th>
                          <th className="px-3 py-2 font-medium">Emissions</th>
                          <th className="px-3 py-2 font-medium">Source</th>
                          <th className="px-3 py-2 font-medium">Verified</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.data_points.map((dp, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-mono">{dp.period || '—'}</td>
                            <td className="px-3 py-2">{dp.scope}</td>
                            <td className="px-3 py-2 font-mono">
                              {toNumber(dp.activity_data).toLocaleString()} {dp.activity_unit}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {toNumber(dp.emission_factor)} {dp.emission_factor_unit}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold">
                              {tco2e(dp.emissions_tco2e)}
                            </td>
                            <td className="px-3 py-2 text-slate-500">{dp.source || '—'}</td>
                            <td className="px-3 py-2">
                              {dp.verified ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => setDetail(null)}>
                  Close
                </Button>
                <Button
                  variant="outline"
                  disabled={busyId === `archive-${detail.id}`}
                  leftIcon={
                    busyId === `archive-${detail.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={async () => {
                    const ok = await runAction(
                      `archive-${detail.id}`,
                      () => apiPost(`${BASE}/emissions/${detail.id}/archive`),
                      'Emission record archived',
                    );
                    if (ok) setDetail(null);
                  }}
                >
                  Archive record
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* -------------------------------------------------------------------- */}
      {/* REDUCTION TARGET DIALOG                                              */}
      {/* -------------------------------------------------------------------- */}
      <Dialog open={targetOpen} onOpenChange={setTargetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Define Reduction Target</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <p className="text-xs text-slate-500">
              {targetEmission
                ? `${targetEmission.facility_name} · ${targetEmission.measurement_period} · ${tco2e(
                    targetEmission.total_emissions_tco2e,
                  )}`
                : ''}
            </p>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Target ID</Label>
              <Input
                value={targetForm.target_id}
                onChange={(e) => setTargetForm({ ...targetForm, target_id: e.target.value })}
                placeholder="sbti-2030"
              />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Target name</Label>
              <Input
                value={targetForm.name}
                onChange={(e) => setTargetForm({ ...targetForm, name: e.target.value })}
                placeholder="42% absolute reduction by 2030"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Base year</Label>
                <Input
                  type="number"
                  value={targetForm.base_year}
                  onChange={(e) =>
                    setTargetForm({ ...targetForm, base_year: parseInt(e.target.value) })
                  }
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Target year</Label>
                <Input
                  type="number"
                  value={targetForm.target_year}
                  onChange={(e) =>
                    setTargetForm({ ...targetForm, target_year: parseInt(e.target.value) })
                  }
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Base-year emissions (tCO₂e)</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={targetForm.base_year_emissions}
                  onChange={(e) =>
                    setTargetForm({
                      ...targetForm,
                      base_year_emissions: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Target reduction (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={targetForm.target_reduction_percent}
                  onChange={(e) =>
                    setTargetForm({
                      ...targetForm,
                      target_reduction_percent: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Status</Label>
              <Select
                value={targetForm.status}
                onValueChange={(v: string) => setTargetForm({ ...targetForm, status: v })}
                options={[
                  { value: 'on_track', label: 'On track' },
                  { value: 'at_risk', label: 'At risk' },
                  { value: 'off_track', label: 'Off track' },
                  { value: 'achieved', label: 'Achieved' },
                ]}
              />
            </label>
            <p className="text-[11px] text-slate-400">
              Target emissions are computed on the server as base-year emissions reduced by the
              target percentage.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setTargetOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={busyId === `target-${targetEmission?.id ?? ''}`}
                leftIcon={
                  busyId === `target-${targetEmission?.id ?? ''}` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : undefined
                }
                onClick={() => void handleSaveTarget()}
              >
                Save target
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Emission totals, scope splits and reduction progress are calculated server-side from the
        activity data points. Audit events are written for every create, recalculation, target and
        archive action.
      </p>
    </div>
  );
}
