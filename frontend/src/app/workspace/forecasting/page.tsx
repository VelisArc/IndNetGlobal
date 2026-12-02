'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  PlayCircle,
  RefreshCw,
  Settings2,
  Boxes,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Info,
  LineChart as LineChartIcon,
  Target,
  Percent,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';

// ---------------------------------------------------------------- types

interface ForecastPoint {
  period: number;
  period_key: string;
  value: number;
  upper: number;
  lower: number;
  seasonal_factor: number;
}

interface Forecast {
  id: string;
  item_id: string;
  warehouse_id: string | null;
  run_id: string;
  sku: string;
  item_name: string;
  model: 'holt' | 'wma';
  grade: 'insufficient_data' | 'provisional' | 'reliable';
  status: 'fresh' | 'stale' | 'superseded';
  currency: string;
  history_periods: number;
  horizon: number;
  points: ForecastPoint[];
  base_demand: number;
  sigma: number;
  trend: number;
  seasonal_factors: number[] | null;
  seasonal_confidence: number;
  backtest: { mape: number; bias: number; hit_rate: number; periods: number } | null;
  manual_adjustment: number;
  notes: string;
  run_at: string | null;
  created_at: string;
}

interface Recommendation {
  id: string;
  recommendation_number: string;
  forecast_id: string | null;
  item_id: string;
  warehouse_id: string | null;
  sku: string;
  item_name: string;
  supplier_id: string | null;
  supplier_name: string;
  status: 'pending' | 'accepted' | 'rejected' | 'expired' | 'converted';
  needed_by: string | null;
  suggested_quantity: number;
  reorder_point: number;
  safety_stock: number;
  cycle_stock: number;
  economic_order_quantity: number;
  unit_cost: number;
  estimated_cost: number;
  projected_stock: number;
  cover_periods: number | null;
  priority: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  mape: number | null;
  currency: string;
  adjustments: string[];
  rationale: string;
  converted_po_id: string | null;
  converted_po_number: string | null;
  decided_by_name: string;
  decided_at: string | null;
  decision_reason: string;
  created_at: string;
}

interface Policy {
  id: string;
  service_level: number;
  review_period: number;
  horizon: number;
  history_window: number;
  ordering_cost: number;
  holding_rate: number;
  default_lead_time: number;
  auto_recommend: boolean;
  min_cover_periods: number;
  min_demand_threshold: number;
  paused: boolean;
  currency: string;
  last_sweep_at: string | null;
}

interface Summary {
  policy: {
    service_level: number;
    horizon: number;
    review_period: number;
    auto_recommend: boolean;
    paused: boolean;
    currency: string;
    last_sweep_at: string | null;
  };
  forecasts_tracked: number;
  open_recommendations: number;
  open_value: number;
  high_priority: number;
  average_mape: number | null;
  next_needed_by: string | null;
}

// ---------------------------------------------------------------- constants

const GRADES = [
  'insufficient_data',
  'provisional',
  'reliable',
] as const;

const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

const STATUSES = ['pending', 'accepted', 'rejected', 'expired', 'converted'] as const;

const GRADE_TONE: Record<string, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  reliable: 'success',
  provisional: 'secondary',
  insufficient_data: 'outline',
};

const PRIORITY_TONE: Record<string, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  low: 'outline',
  medium: 'secondary',
  high: 'destructive',
  critical: 'destructive',
};

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown, currency = 'INR'): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const dateTimeLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const qty = (value: unknown): string => {
  const amount = num(value);
  return amount.toLocaleString('en-IN', { maximumFractionDigits: 3 });
};

// ---------------------------------------------------------------- sparkline

/** Tiny inline trend for forecast points; no chart dependency required. */
function Sparkline({ points, height = 44 }: { points: ForecastPoint[]; height?: number }) {
  if (!points || points.length === 0) {
    return <p className="text-[11px] text-slate-400">No forecast points yet.</p>;
  }
  const values = points.map((p) => num(p.value));
  const uppers = points.map((p) => num(p.upper ?? p.value));
  const lowers = points.map((p) => num(p.lower ?? p.value));
  const max = Math.max(...values, ...uppers, 1);
  const min = Math.min(...values, ...lowers, 0);
  const span = max - min || 1;
  const width = Math.max(points.length * 34, 220);
  const step = width / Math.max(points.length - 1, 1);
  const scale = (value: number) => height - ((value - min) / span) * height;

  const line = values.map((value, index) => `${index * step},${scale(value)}`).join(' ');
  const band = points
    .map((p, index) => `${index * step},${scale(num(p.upper ?? p.value))}`)
    .concat(
      points
        .map((p, index) => `${index * step},${scale(num(p.lower ?? p.value))}`)
        .reverse(),
    )
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[44px] w-full" preserveAspectRatio="none">
      {points.length > 1 ? (
        <polygon points={band} className="fill-slate-200/60" />
      ) : null}
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="text-slate-900"
      />
      {points.map((point, index) => (
        <g key={`${point.period}-${index}`}>
          <circle cx={index * step} cy={scale(num(point.value))} r={2.5} className="fill-slate-900" />
          <text
            x={index * step}
            y={height - 2}
            textAnchor="middle"
            className="fill-slate-400 text-[8px]"
          >
            {point.period_key || `P${point.period}`}
          </text>
        </g>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------- page

export default function ForecastingPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'forecasts' | 'recommendations' | 'policy'>('forecasts');

  const [forecastGrade, setForecastGrade] = useState('');
  const [recStatus, setRecStatus] = useState('');
  const [recPriority, setRecPriority] = useState('');

  const [selected, setSelected] = useState<Forecast | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [forecastingItem, setForecastingItem] = useState<string | null>(null);

  const [policyForm, setPolicyForm] = useState({
    horizon: 6,
    history_window: 18,
    service_level: 0.95,
    review_period: 1,
    ordering_cost: 500,
    holding_rate: 0.25,
    default_lead_time: 1,
    min_cover_periods: 0,
    min_demand_threshold: 0,
    auto_recommend: true,
    paused: false,
    currency: 'INR',
  });

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, policyRes, forecastsRes, recsRes] = await Promise.all([
        apiGet<Summary>('/private/forecasting/summary'),
        apiGet<Policy>('/private/forecasting/policy'),
        apiGet<Forecast[]>(
          `/private/forecasting/forecasts?limit=100${forecastGrade ? `&grade=${forecastGrade}` : ''}`,
        ),
        apiGet<Recommendation[]>(
          `/private/forecasting/recommendations?limit=100${
            recStatus ? `&status=${recStatus}` : ''
          }${recPriority ? `&priority=${recPriority}` : ''}`,
        ),
      ]);
      setSummary(summaryRes || null);
      setPolicy(policyRes || null);
      setForecasts(Array.isArray(forecastsRes) ? forecastsRes : []);
      setRecommendations(Array.isArray(recsRes) ? recsRes : []);
      if (policyRes) {
        setPolicyForm({
          horizon: num(policyRes.horizon) || 6,
          history_window: num(policyRes.history_window) || 18,
          service_level: num(policyRes.service_level) || 0.95,
          review_period: num(policyRes.review_period) || 1,
          ordering_cost: num(policyRes.ordering_cost) || 0,
          holding_rate: num(policyRes.holding_rate) || 0.25,
          default_lead_time: num(policyRes.default_lead_time) || 1,
          min_cover_periods: num(policyRes.min_cover_periods) || 0,
          min_demand_threshold: num(policyRes.min_demand_threshold) || 0,
          auto_recommend: Boolean(policyRes.auto_recommend),
          paused: Boolean(policyRes.paused),
          currency: policyRes.currency || 'INR',
        });
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load demand forecasting data'));
    } finally {
      setLoading(false);
    }
  }, [forecastGrade, recStatus, recPriority]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runSweep = async () => {
    setSweeping(true);
    try {
      await apiPost('/private/forecasting/sweep', { horizon: policyForm.horizon });
      toast.success('Forecast sweep complete');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Forecast sweep failed'));
    } finally {
      setSweeping(false);
    }
  };

  const savePolicy = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await apiPut('/private/forecasting/policy', policyForm);
      toast.success('Forecasting policy updated');
      setPolicyOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save the policy'));
    }
  };

  const decide = async (recommendation: Recommendation, decision: 'accept' | 'reject') => {
    let reason: string | undefined;
    if (decision === 'reject') {
      const input = window.prompt('Why is this reorder recommendation rejected?');
      if (!input) return;
      reason = input;
    }
    setDeciding(recommendation.id);
    try {
      await apiPost(`/private/forecasting/recommendations/${recommendation.id}/decision`, {
        decision,
        reason,
      });
      toast.success(`Recommendation ${decision === 'accept' ? 'accepted' : 'rejected'}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not record the decision'));
    } finally {
      setDeciding(null);
    }
  };

  const runItemForecast = async (forecast: Forecast) => {
    setForecastingItem(forecast.item_id);
    try {
      await apiPost(`/private/forecasting/items/${forecast.item_id}/forecast`, {
        horizon: policyForm.horizon,
      });
      toast.success(`Forecast rebuilt for ${forecast.item_name || forecast.sku}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not run the forecast for this item'));
    } finally {
      setForecastingItem(null);
    }
  };

  const exportForecasts = () => {
    if (!forecasts.length) {
      toast.error('No forecasts to export');
      return;
    }
    exportCsv(
      'demand-forecasts.csv',
      [
        [
          'SKU',
          'Item',
          'Grade',
          'Status',
          'Model',
          'History periods',
          'Horizon',
          'Base demand',
          'Trend',
          'Sigma',
          'MAPE',
          'Run at',
        ],
        ...forecasts.map((f) => [
          f.sku,
          f.item_name,
          f.grade,
          f.status,
          f.model,
          f.history_periods,
          f.horizon,
          f.base_demand,
          f.trend,
          f.sigma,
          f.backtest?.mape ?? '',
          f.run_at || f.created_at,
        ]),
      ],
    );
  };

  const exportRecommendations = () => {
    if (!recommendations.length) {
      toast.error('No recommendations to export');
      return;
    }
    exportCsv(
      'reorder-recommendations.csv',
      [
        [
          'Reference',
          'SKU',
          'Item',
          'Supplier',
          'Status',
          'Priority',
          'Suggested qty',
          'Reorder point',
          'Safety stock',
          'EOQ',
          'Estimated cost',
          'Need by',
        ],
        ...recommendations.map((r) => [
          r.recommendation_number,
          r.sku,
          r.item_name,
          r.supplier_name,
          r.status,
          r.priority,
          r.suggested_quantity,
          r.reorder_point,
          r.safety_stock,
          r.economic_order_quantity,
          r.estimated_cost,
          r.needed_by || '',
        ]),
      ],
    );
  };

  const pendingRecommendations = useMemo(
    () => recommendations.filter((r) => r.status === 'pending'),
    [recommendations],
  );

  const forecastByItem = useMemo(() => {
    const map = new Map<string, Forecast>();
    for (const forecast of forecasts) {
      const existing = map.get(forecast.item_id);
      if (!existing || new Date(forecast.run_at || forecast.created_at) > new Date(existing.run_at || existing.created_at)) {
        map.set(forecast.item_id, forecast);
      }
    }
    return Array.from(map.values());
  }, [forecasts]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Demand Forecasting</h1>
          <p className="mt-1 text-sm text-slate-500">
            Statistical demand models with safety-stock reorder recommendations. Sweeps rebuild
            forecasts from purchase-order history and backtest every model.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>
            Refresh
          </Button>
          <Button variant="outline" leftIcon={<Settings2 className="h-4 w-4" />} onClick={() => setPolicyOpen(true)}>
            Policy
          </Button>
          <Button variant="primary" loading={sweeping} leftIcon={<PlayCircle className="h-4 w-4" />} onClick={runSweep}>
            Run sweep
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Forecasts tracked', value: num(summary?.forecasts_tracked), icon: LineChartIcon },
          { label: 'Open recommendations', value: num(summary?.open_recommendations), icon: Boxes },
          { label: 'High priority', value: num(summary?.high_priority), icon: Target },
          { label: 'Open value', value: money(summary?.open_value, summary?.policy?.currency), icon: TrendingUp },
          { label: 'Avg MAPE', value: summary?.average_mape ? `${summary.average_mape}%` : 'n/a', icon: Percent },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <kpi.icon className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['forecasts', 'Forecasts'],
            ['recommendations', 'Reorder recommendations'],
            ['policy', 'Model policy'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-slate-500">
          Last sweep: {dateTimeLabel(summary?.policy?.last_sweep_at)}
          {' · '}
          Next need-by: {dateLabel(summary?.next_needed_by)}
        </span>
      </div>

      {summary?.policy?.paused ? (
        <Card className="!rounded-none border-amber-300 bg-amber-50 p-3 shadow-none">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Forecasting is paused</p>
              <p className="text-xs text-amber-800">
                Existing forecasts remain readable, but sweeps will not regenerate them until the
                policy is resumed.
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* ------------------------------------------------ forecasts */}
      {tab === 'forecasts' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Confidence grade"
              value={forecastGrade}
              onChange={(e) => setForecastGrade(e.target.value)}
              
            >
              <option value="">All grades</option>
              {GRADES.map((grade) => (
                <option key={grade} value={grade}>
                  {grade.replace('_', ' ')}
                </option>
              ))}
            </Select>
            <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => setForecastGrade('')}>
              Clear
            </Button>
            <Button variant="outline" className="ml-auto" onClick={exportForecasts}>
              Export CSV
            </Button>
          </div>

          {forecastByItem.length === 0 ? (
            <EmptyState
              icon={<LineChartIcon className="h-8 w-8" />}
              title="No forecasts yet"
              description="Run a sweep to build demand forecasts from your purchase-order history."
              action={
                <Button variant="primary" leftIcon={<PlayCircle className="h-4 w-4" />} onClick={runSweep}>
                  Run first sweep
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {forecastByItem.map((forecast) => (
                <Card key={forecast.id} className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {forecast.item_name || forecast.sku}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">{forecast.sku}</p>
                    </div>
                    <Badge variant={GRADE_TONE[forecast.grade] || 'outline'}>
                      {forecast.grade.replace('_', ' ')}
                    </Badge>
                  </div>

                  <div className="mt-3">
                    <Sparkline points={forecast.points} />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <p className="text-slate-400">Base demand</p>
                      <p className="font-semibold tabular-nums text-slate-900">{qty(forecast.base_demand)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Trend</p>
                      <p className="font-semibold tabular-nums text-slate-900">{qty(forecast.trend)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Horizon</p>
                      <p className="font-semibold tabular-nums text-slate-900">{forecast.horizon}p</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Model</p>
                      <p className="font-semibold text-slate-900">{forecast.model}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">MAPE</p>
                      <p className="font-semibold tabular-nums text-slate-900">
                        {forecast.backtest ? `${forecast.backtest.mape}%` : 'n/a'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">History</p>
                      <p className="font-semibold tabular-nums text-slate-900">{forecast.history_periods}p</p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-[11px] text-slate-500">
                      Run {dateTimeLabel(forecast.run_at || forecast.created_at)}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        loading={forecastingItem === forecast.item_id}
                        leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                        onClick={() => runItemForecast(forecast)}
                      >
                        Re-forecast
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSelected(forecast)}>
                        Detail
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ------------------------------------------------ recommendations */}
      {tab === 'recommendations' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Status"
              value={recStatus}
              onChange={(e) => setRecStatus(e.target.value)}
              
            >
              <option value="">All statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
            <Select
              label="Priority"
              value={recPriority}
              onChange={(e) => setRecPriority(e.target.value)}
              
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              onClick={() => {
                setRecStatus('');
                setRecPriority('');
              }}
            >
              Clear
            </Button>
            <Button variant="outline" className="ml-auto" onClick={exportRecommendations}>
              Export CSV
            </Button>
          </div>

          {recommendations.length === 0 ? (
            <EmptyState
              icon={<Boxes className="h-8 w-8" />}
              title="No reorder recommendations"
              description="Recommendations appear automatically once a forecast detects stock falling below the reorder point."
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Reference</th>
                      <th className="px-3 py-2 text-left">Item</th>
                      <th className="px-3 py-2 text-left">Priority</th>
                      <th className="px-3 py-2 text-right">Suggested qty</th>
                      <th className="px-3 py-2 text-right">EOQ</th>
                      <th className="px-3 py-2 text-right">Est. cost</th>
                      <th className="px-3 py-2 text-left">Need by</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recommendations.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                          {rec.recommendation_number}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{rec.item_name || rec.sku}</p>
                          <p className="text-[11px] text-slate-500">
                            {rec.supplier_name || 'Supplier not assigned'}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={PRIORITY_TONE[rec.priority] || 'outline'}>{rec.priority}</Badge>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(rec.suggested_quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(rec.economic_order_quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(rec.estimated_cost, rec.currency)}</td>
                        <td className="px-3 py-2 text-slate-500">{dateLabel(rec.needed_by)}</td>
                        <td className="px-3 py-2">{getStatusBadge(rec.status)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            {rec.status === 'pending' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  loading={deciding === rec.id}
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => decide(rec, 'accept')}
                                >
                                  Accept
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                                  onClick={() => decide(rec, 'reject')}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-500">
                                {rec.converted_po_number
                                  ? `PO ${rec.converted_po_number}`
                                  : rec.decided_by_name
                                    ? `by ${rec.decided_by_name}`
                                    : '-'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {pendingRecommendations.length > 0 ? (
            <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Recommended reorder rationale</h3>
              <div className="space-y-3">
                {pendingRecommendations.slice(0, 3).map((rec) => (
                  <div key={rec.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-slate-900">{rec.recommendation_number}</p>
                      <Badge variant={PRIORITY_TONE[rec.priority] || 'outline'}>{rec.priority}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{rec.rationale || 'No rationale recorded.'}</p>
                    {rec.adjustments?.length ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {rec.adjustments.map((adjustment, index) => (
                          <Badge key={`${rec.id}-adj-${index}`} variant="outline">
                            {adjustment}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* ------------------------------------------------ policy */}
      {tab === 'policy' && policy ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <h3 className="text-sm font-bold text-slate-900">Active policy</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
              {[
                ['Service level', `${num(policy.service_level) * 100}%`],
                ['Horizon', `${policy.horizon} periods`],
                ['History window', `${policy.history_window} periods`],
                ['Review period', `${policy.review_period}`],
                ['Ordering cost', money(policy.ordering_cost, policy.currency)],
                ['Holding rate', `${num(policy.holding_rate) * 100}%`],
                ['Default lead time', `${policy.default_lead_time} periods`],
                ['Min cover periods', `${policy.min_cover_periods}`],
                ['Min demand threshold', qty(policy.min_demand_threshold)],
                ['Currency', policy.currency],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="font-semibold text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant={policy.auto_recommend ? 'success' : 'secondary'}>
                {policy.auto_recommend ? 'Auto recommend on' : 'Auto recommend off'}
              </Badge>
              <Badge variant={policy.paused ? 'destructive' : 'outline'}>
                {policy.paused ? 'Paused' : 'Active'}
              </Badge>
            </div>
            <div className="mt-4">
              <Button variant="outline" leftIcon={<Settings2 className="h-4 w-4" />} onClick={() => setPolicyOpen(true)}>
                Edit policy
              </Button>
            </div>
          </Card>
          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <h3 className="text-sm font-bold text-slate-900">Notes</h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>Service level drives safety stock: a higher level keeps more buffer but more capital.</li>
              <li>Holding rate is the annual carrying cost of one unit, used in the economic order quantity.</li>
              <li>History window controls how many past periods feed the seasonal factors.</li>
              <li>Minimum demand threshold skips items with no meaningful movement.</li>
            </ul>
          </Card>
        </div>
      ) : null}

      {/* ------------------------------------------------ forecast detail */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Forecast · ${selected.item_name || selected.sku}` : 'Forecast'}
        size="lg"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[11px] md:grid-cols-4">
              {[
                ['Model', selected.model],
                ['Grade', selected.grade.replace('_', ' ')],
                ['Periods', String(selected.history_periods)],
                ['Horizon', `${selected.horizon}p`],
                ['Base demand', qty(selected.base_demand)],
                ['Trend', qty(selected.trend)],
                ['Sigma', qty(selected.sigma)],
                ['Seasonal confidence', `${num(selected.seasonal_confidence) * 100}%`],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-slate-400">{label}</p>
                  <p className="font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>

            {selected.backtest ? (
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Backtest
                </h4>
                <div className="mt-2 grid grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <p className="text-slate-400">MAPE</p>
                    <p className="font-semibold text-slate-900">{selected.backtest.mape}%</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Bias</p>
                    <p className="font-semibold text-slate-900">{selected.backtest.bias}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Hit rate</p>
                    <p className="font-semibold text-slate-900">{num(selected.backtest.hit_rate) * 100}%</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Periods</p>
                    <p className="font-semibold text-slate-900">{selected.backtest.periods}</p>
                  </div>
                </div>
              </Card>
            ) : null}

            {selected.points?.length ? (
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Projected periods
                </h4>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-2 py-1 text-left">Period</th>
                        <th className="px-2 py-1 text-right">Forecast</th>
                        <th className="px-2 py-1 text-right">Upper</th>
                        <th className="px-2 py-1 text-right">Lower</th>
                        <th className="px-2 py-1 text-right">Seasonal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selected.points.map((point, index) => (
                        <tr key={`${point.period}-${index}`}>
                          <td className="px-2 py-1">{point.period_key || `P${point.period}`}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{qty(point.value)}</td>
                          <td className="px-2 py-1 text-right tabular-nums text-slate-500">{qty(point.upper)}</td>
                          <td className="px-2 py-1 text-right tabular-nums text-slate-500">{qty(point.lower)}</td>
                          <td className="px-2 py-1 text-right tabular-nums text-slate-500">
                            {num(point.seasonal_factor).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : null}

            {selected.notes ? <p className="text-xs text-slate-500">{selected.notes}</p> : null}

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <Button
                variant="primary"
                loading={forecastingItem === selected.item_id}
                leftIcon={<PlayCircle className="h-4 w-4" />}
                onClick={() => runItemForecast(selected)}
              >
                Run forecast for this item
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ------------------------------------------------ policy modal */}
      <Modal
        isOpen={policyOpen}
        onClose={() => setPolicyOpen(false)}
        title="Forecasting policy"
        size="lg"
      >
        <form onSubmit={savePolicy} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Horizon (periods)"
              type="number"
              min="1"
              max="24"
              value={policyForm.horizon}
              onChange={(e) => setPolicyForm({ ...policyForm, horizon: Number(e.target.value) })}
              required
            />
            <Input
              label="History window"
              type="number"
              min="6"
              max="60"
              value={policyForm.history_window}
              onChange={(e) => setPolicyForm({ ...policyForm, history_window: Number(e.target.value) })}
              required
            />
            <Input
              label="Review period"
              type="number"
              min="1"
              max="90"
              value={policyForm.review_period}
              onChange={(e) => setPolicyForm({ ...policyForm, review_period: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Service level"
              type="number"
              step="0.001"
              min="0.5"
              max="0.999"
              value={policyForm.service_level}
              onChange={(e) => setPolicyForm({ ...policyForm, service_level: Number(e.target.value) })}
            />
            <Input
              label="Ordering cost"
              type="number"
              min="0"
              value={policyForm.ordering_cost}
              onChange={(e) => setPolicyForm({ ...policyForm, ordering_cost: Number(e.target.value) })}
            />
            <Input
              label="Holding rate"
              type="number"
              step="0.01"
              min="0.01"
              max="3"
              value={policyForm.holding_rate}
              onChange={(e) => setPolicyForm({ ...policyForm, holding_rate: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Default lead time"
              type="number"
              min="0"
              max="365"
              value={policyForm.default_lead_time}
              onChange={(e) => setPolicyForm({ ...policyForm, default_lead_time: Number(e.target.value) })}
            />
            <Input
              label="Min cover periods"
              type="number"
              min="0"
              max="365"
              value={policyForm.min_cover_periods}
              onChange={(e) => setPolicyForm({ ...policyForm, min_cover_periods: Number(e.target.value) })}
            />
            <Input
              label="Min demand threshold"
              type="number"
              min="0"
              value={policyForm.min_demand_threshold}
              onChange={(e) => setPolicyForm({ ...policyForm, min_demand_threshold: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Currency"
              value={policyForm.currency}
              maxLength={10}
              onChange={(e) => setPolicyForm({ ...policyForm, currency: e.target.value.toUpperCase() })}
              required
            />
            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={policyForm.auto_recommend}
                  onChange={(e) => setPolicyForm({ ...policyForm, auto_recommend: e.target.checked })}
                />
                Auto-generate reorder recommendations
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={policyForm.paused}
                  onChange={(e) => setPolicyForm({ ...policyForm, paused: e.target.checked })}
                />
                Pause forecasting
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setPolicyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<CalendarClock className="h-4 w-4" />}>
              Save policy
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}