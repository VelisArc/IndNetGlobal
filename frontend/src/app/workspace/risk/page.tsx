'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  PlayCircle,
  Settings2,
  History,
  SlidersHorizontal,
  TrendingDown,
  Users,
  Wallet,
  FileWarning,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';

// ---------------------------------------------------------------- types

type RiskBand = 'low' | 'moderate' | 'elevated' | 'high' | 'critical';

interface RiskSnapshot {
  id: string;
  supplier_id: string | null;
  supplier_name: string;
  band: RiskBand;
  version: number;
  composite_score: number;
  delivery_score: number;
  quality_score: number;
  commercial_score: number;
  responsiveness_score: number;
  dispute_score: number;
  verification_score: number;
  concentration_score: number;
  blacklisted: boolean;
  purchase_orders: number;
  on_time_deliveries: number;
  late_deliveries: number;
  open_ncrs: number;
  critical_ncrs: number;
  open_disputes: number;
  active_rate_contracts: number;
  quote_response_rate: number | null;
  spend_total: number;
  spend_share: number;
  contract_coverage: number;
  data_completeness: number;
  manual_adjustment: number;
  override_reason: string;
  summary: string;
  recommendations: string[];
  acknowledged_by: string | null;
  acknowledged_by_name: string;
  acknowledged_at: string | null;
  computed_at: string | null;
  created_at: string;
}

interface RiskConfig {
  id: string;
  weights: {
    delivery: number;
    quality: number;
    commercial: number;
    responsiveness: number;
    dispute: number;
    verification: number;
    concentration: number;
  };
  low_band_min: number;
  moderate_band_min: number;
  elevated_band_min: number;
  high_band_min: number;
  concentration_threshold: number;
  window_days: number;
  paused: boolean;
  notify_on_degradation: boolean;
}

interface RiskSummary {
  paused: boolean;
  window_days: number;
  suppliers_tracked: number;
  bands: Record<RiskBand, number>;
  at_risk_spend: number;
  weights: Record<string, number>;
  thresholds: {
    low_band_min: number;
    moderate_band_min: number;
    elevated_band_min: number;
    high_band_min: number;
  };
}

// ---------------------------------------------------------------- constants

const BANDS: RiskBand[] = ['low', 'moderate', 'elevated', 'high', 'critical'];

const BAND_TONE: Record<RiskBand, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  low: 'success',
  moderate: 'outline',
  elevated: 'secondary',
  high: 'destructive',
  critical: 'destructive',
};

const WEIGHT_KEYS = [
  'delivery',
  'quality',
  'commercial',
  'responsiveness',
  'dispute',
  'verification',
  'concentration',
] as const;

const COMPONENTS: Array<{ key: keyof RiskSnapshot; label: string }> = [
  { key: 'delivery_score', label: 'Delivery' },
  { key: 'quality_score', label: 'Quality' },
  { key: 'commercial_score', label: 'Commercial' },
  { key: 'responsiveness_score', label: 'Responsiveness' },
  { key: 'dispute_score', label: 'Dispute burden' },
  { key: 'verification_score', label: 'Verification' },
  { key: 'concentration_score', label: 'Concentration' },
];

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const pct = (value: unknown): string => `${Math.round(num(value) * 100)}%`;

const money = (value: unknown): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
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

/** Horizontal score bar; 100 is best for every component. */
function ScoreBar({ label, value }: { label: string; value: number }) {
  const score = Math.max(0, Math.min(100, num(value)));
  const tone =
    score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-500">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">{score}</span>
      </div>
      <div className="mt-1 h-1.5 w-full bg-slate-100">
        <div className={`h-full ${tone}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

export default function SupplierRiskPage() {
  const [summary, setSummary] = useState<RiskSummary | null>(null);
  const [snapshots, setSnapshots] = useState<RiskSnapshot[]>([]);
  const [config, setConfig] = useState<RiskConfig | null>(null);
  const [history, setHistory] = useState<RiskSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [band, setBand] = useState('');
  const [tab, setTab] = useState<'register' | 'config'>('register');

  const [selected, setSelected] = useState<RiskSnapshot | null>(null);
  const [historySupplier, setHistorySupplier] = useState<RiskSnapshot | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [scoring, setScoring] = useState<string | null>(null);
  const [overrideForm, setOverrideForm] = useState({ adjustment: '0', reason: '' });

  const emptyConfig = {
    weights: {
      delivery: 0.25,
      quality: 0.2,
      commercial: 0.15,
      responsiveness: 0.1,
      dispute: 0.1,
      verification: 0.1,
      concentration: 0.1,
    },
    low_band_min: 80,
    moderate_band_min: 60,
    elevated_band_min: 45,
    high_band_min: 30,
    concentration_threshold: 0.35,
    window_days: 365,
    paused: false,
    notify_on_degradation: true,
  };
  const [configForm, setConfigForm] = useState(emptyConfig);

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, configRes, listRes] = await Promise.all([
        apiGet<RiskSummary>('/private/risk/summary'),
        apiGet<RiskConfig>('/private/risk/config'),
        apiGet<RiskSnapshot[]>(`/private/risk/suppliers?limit=200${band ? `&band=${band}` : ''}`),
      ]);
      setSummary(summaryRes || null);
      setConfig(configRes || null);
      setSnapshots(Array.isArray(listRes) ? listRes : []);
      if (configRes) {
        setConfigForm({
          weights: { ...emptyConfig.weights, ...(configRes.weights || {}) },
          low_band_min: num(configRes.low_band_min) || 80,
          moderate_band_min: num(configRes.moderate_band_min) || 60,
          elevated_band_min: num(configRes.elevated_band_min) || 45,
          high_band_min: num(configRes.high_band_min) || 30,
          concentration_threshold: num(configRes.concentration_threshold) || 0.35,
          window_days: num(configRes.window_days) || 365,
          paused: Boolean(configRes.paused),
          notify_on_degradation: Boolean(configRes.notify_on_degradation),
        });
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load supplier risk data'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [band]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runSweep = async () => {
    setSweeping(true);
    try {
      await apiPost('/private/risk/sweep', {});
      toast.success('Risk sweep complete');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Risk sweep failed'));
    } finally {
      setSweeping(false);
    }
  };

  const rescoreSupplier = async (snapshot: RiskSnapshot) => {
    if (!snapshot.supplier_id) {
      toast.error('This snapshot has no linked supplier id');
      return;
    }
    setScoring(snapshot.id);
    try {
      await apiPost(`/private/risk/suppliers/${snapshot.supplier_id}/score`, {});
      toast.success(`Rescored ${snapshot.supplier_name}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not rescore the supplier'));
    } finally {
      setScoring(null);
    }
  };

  const openHistory = async (snapshot: RiskSnapshot) => {
    if (!snapshot.supplier_id) {
      toast.error('This snapshot has no linked supplier id');
      return;
    }
    setHistorySupplier(snapshot);
    try {
      const rows = await apiGet<RiskSnapshot[]>(`/private/risk/suppliers/${snapshot.supplier_id}/history`);
      setHistory(Array.isArray(rows) ? rows : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load risk history'));
      setHistory([]);
    }
  };

  const submitOverride = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected?.supplier_id) {
      toast.error('This snapshot has no linked supplier id');
      return;
    }
    try {
      await apiPost(`/private/risk/suppliers/${selected.supplier_id}/override`, {
        adjustment: Number(overrideForm.adjustment) || 0,
        reason: overrideForm.reason,
      });
      toast.success('Risk override applied');
      setOverrideForm({ adjustment: '0', reason: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not apply the override'));
    }
  };

  const saveConfig = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await apiPut('/private/risk/config', configForm);
      toast.success('Risk model configuration saved');
      setConfigOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save the risk configuration'));
    }
  };

  const exportRegister = () => {
    if (!snapshots.length) {
      toast.error('No supplier risk records to export');
      return;
    }
    exportCsv(
      'supplier-risk-register.csv',
      [
        [
          'Supplier',
          'Band',
          'Composite',
          'Delivery',
          'Quality',
          'Commercial',
          'Responsiveness',
          'Dispute',
          'Verification',
          'Concentration',
          'POs',
          'On time',
          'Late',
          'Open NCRs',
          'Open disputes',
          'Spend',
          'Spend share',
          'Computed at',
        ],
        ...snapshots.map((s) => [
          s.supplier_name,
          s.band,
          s.composite_score,
          s.delivery_score,
          s.quality_score,
          s.commercial_score,
          s.responsiveness_score,
          s.dispute_score,
          s.verification_score,
          s.concentration_score,
          s.purchase_orders,
          s.on_time_deliveries,
          s.late_deliveries,
          s.open_ncrs,
          s.open_disputes,
          s.spend_total,
          s.spend_share,
          s.computed_at || s.created_at,
        ]),
      ],
    );
  };

  const weightTotal = useMemo(
    () => WEIGHT_KEYS.reduce((sum, key) => sum + num(config?.weights?.[key]), 0),
    [config],
  );

  const worst = useMemo(
    () => [...snapshots].sort((a, b) => a.composite_score - b.composite_score).slice(0, 5),
    [snapshots],
  );

  const exposedSuppliers = useMemo(
    () => snapshots.filter((s) => s.band === 'high' || s.band === 'critical'),
    [snapshots],
  );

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
          <h1 className="text-2xl font-bold text-slate-900">Supplier Risk</h1>
          <p className="mt-1 text-sm text-slate-500">
            Weighted supplier scorecards across delivery, quality, commercial, responsiveness,
            dispute, verification and concentration. Scores are 0-100 where 100 is best.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>
            Refresh
          </Button>
          <Button variant="outline" leftIcon={<Settings2 className="h-4 w-4" />} onClick={() => setConfigOpen(true)}>
            Model config
          </Button>
          <Button variant="primary" loading={sweeping} leftIcon={<PlayCircle className="h-4 w-4" />} onClick={runSweep}>
            Score all suppliers
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Suppliers tracked', value: num(summary?.suppliers_tracked), icon: Users },
          { label: 'Low risk', value: num(summary?.bands?.low), icon: ShieldCheck },
          { label: 'High risk', value: num(summary?.bands?.high), icon: AlertTriangle },
          { label: 'Critical', value: num(summary?.bands?.critical), icon: ShieldAlert },
          { label: 'At-risk spend', value: money(summary?.at_risk_spend), icon: Wallet },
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

      <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Band distribution
          </span>
          {BANDS.map((option) => (
            <Badge key={option} variant={BAND_TONE[option] || 'outline'}>
              {option}: {num(summary?.bands?.[option])}
            </Badge>
          ))}
          <span className="ml-auto text-[11px] text-slate-500">
            {num(summary?.suppliers_tracked)} suppliers in a {summary?.window_days ?? 365}-day evidence
            window
          </span>
        </div>
      </Card>

      {summary?.paused ? (
        <Card className="!rounded-none border-amber-300 bg-amber-50 p-3 shadow-none">
          <p className="text-sm font-semibold text-amber-900">Risk scoring is paused</p>
          <p className="text-xs text-amber-800">
            New sweeps will return nothing until the model is resumed from the configuration panel.
          </p>
        </Card>
      ) : null}

      {exposedSuppliers.length > 0 ? (
        <Card className="!rounded-none border-red-300 bg-red-50 p-4 shadow-none">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 text-red-600" />
            <div className="flex-1">
              <h3 className="text-sm font-bold text-red-900">Exposure alert</h3>
              <p className="text-xs text-red-800">
                {exposedSuppliers.length} supplier{exposedSuppliers.length === 1 ? '' : 's'} fall
                into the high or critical band. Qualify alternates before the next committed buy.
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-red-900">
                {worst.map((snapshot) => (
                  <li key={snapshot.id} className="flex justify-between gap-3">
                    <span className="truncate">{snapshot.supplier_name}</span>
                    <span className="shrink-0 tabular-nums">
                      {snapshot.composite_score} · {snapshot.band}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['register', 'Risk register'],
            ['config', 'Model weights'],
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
          Evidence window: {summary?.window_days ?? 365} days
        </span>
      </div>

      {tab === 'register' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Band" value={band} onChange={(e) => setBand(e.target.value)}>
              <option value="">All bands</option>
              {BANDS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={() => setBand('')}>
              Clear
            </Button>
            <Button variant="outline" className="ml-auto" onClick={exportRegister}>
              Export CSV
            </Button>
          </div>

          {snapshots.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="h-8 w-8" />}
              title="No supplier risk snapshots"
              description="Run a scoring sweep to evaluate delivery, quality, commercial and concentration risk."
              action={
                <Button variant="primary" leftIcon={<PlayCircle className="h-4 w-4" />} onClick={runSweep}>
                  Score all suppliers
                </Button>
              }
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Supplier</th>
                      <th className="px-3 py-2 text-left">Band</th>
                      <th className="px-3 py-2 text-right">Score</th>
                      <th className="px-3 py-2 text-right">Delivery</th>
                      <th className="px-3 py-2 text-right">Quality</th>
                      <th className="px-3 py-2 text-right">Concentration</th>
                      <th className="px-3 py-2 text-right">POs</th>
                      <th className="px-3 py-2 text-right">Spend</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshots.map((snapshot) => (
                      <tr key={snapshot.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{snapshot.supplier_name || 'Unnamed supplier'}</p>
                          <p className="text-[11px] text-slate-500">
                            {snapshot.blacklisted ? 'Blacklisted' : 'Not blacklisted'} · v{snapshot.version}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={BAND_TONE[snapshot.band] || 'outline'}>{snapshot.band}</Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          {snapshot.composite_score}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {snapshot.delivery_score}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {snapshot.quality_score}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {snapshot.concentration_score}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{snapshot.purchase_orders}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(snapshot.spend_total)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setSelected(snapshot)}>
                              Detail
                            </Button>
                            <Button size="sm" variant="ghost" leftIcon={<History className="h-3.5 w-3.5" />} onClick={() => openHistory(snapshot)}>
                              History
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              loading={scoring === snapshot.id}
                              onClick={() => rescoreSupplier(snapshot)}
                            >
                              Re-score
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'config' && config ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <div className="flex items-start justify-between">
              <h3 className="text-sm font-bold text-slate-900">Component weights</h3>
              <Badge variant={Math.abs(weightTotal - 1) < 0.001 ? 'success' : 'secondary'}>
                total {weightTotal.toFixed(2)}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Weights are normalised at scoring time, so partial edits never drop a component.
            </p>
            <div className="mt-3 space-y-3">
              {WEIGHT_KEYS.map((key) => (
                <ScoreBar key={key} label={key} value={num(config.weights?.[key]) * 100} />
              ))}
            </div>
            <div className="mt-4">
              <Button variant="outline" leftIcon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setConfigOpen(true)}>
                Adjust weights
              </Button>
            </div>
          </Card>
          <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
            <h3 className="text-sm font-bold text-slate-900">Band thresholds</h3>
            <div className="mt-3 space-y-2 text-[11px]">
              {[
                ['Low band minimum', config.low_band_min],
                ['Moderate band minimum', config.moderate_band_min],
                ['Elevated band minimum', config.elevated_band_min],
                ['High band minimum', config.high_band_min],
                ['Concentration threshold', pct(config.concentration_threshold)],
                ['Evidence window', `${config.window_days} days`],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between border-b border-slate-100 pb-2 last:border-0">
                  <span className="text-slate-500">{label}</span>
                  <span className="font-semibold text-slate-900">{value}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant={config.notify_on_degradation ? 'success' : 'secondary'}>
                {config.notify_on_degradation ? 'Notify on degradation' : 'Silent degradation'}
              </Badge>
              <Badge variant={config.paused ? 'destructive' : 'outline'}>
                {config.paused ? 'Paused' : 'Active'}
              </Badge>
            </div>
          </Card>
        </div>
      ) : null}

      {/* ------------------------------------------------ snapshot detail */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Risk · ${selected.supplier_name}` : 'Supplier risk'}
        size="lg"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Composite', String(selected.composite_score)],
                ['Band', selected.band],
                ['Version', String(selected.version)],
                ['Data completeness', pct(selected.data_completeness)],
                ['Spend', money(selected.spend_total)],
                ['Spend share', pct(selected.spend_share)],
                ['Contract coverage', pct(selected.contract_coverage)],
                ['Computed', dateTimeLabel(selected.computed_at || selected.created_at)],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
                  <p className="text-sm font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>

            <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Components</h4>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {COMPONENTS.map((component) => (
                  <ScoreBar
                    key={String(component.key)}
                    label={component.label}
                    value={num(selected[component.key])}
                  />
                ))}
              </div>
            </Card>

            <div className="grid gap-3 md:grid-cols-2">
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Evidence</h4>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                  {[
                    ['Purchase orders', selected.purchase_orders],
                    ['On time', selected.on_time_deliveries],
                    ['Late', selected.late_deliveries],
                    ['Open NCRs', selected.open_ncrs],
                    ['Critical NCRs', selected.critical_ncrs],
                    ['Open disputes', selected.open_disputes],
                    ['Rate contracts', selected.active_rate_contracts],
                    ['Quote response', selected.quote_response_rate == null ? 'n/a' : pct(selected.quote_response_rate)],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex justify-between">
                      <dt className="text-slate-500">{label}</dt>
                      <dd className="font-semibold text-slate-900">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Assessment</h4>
                <p className="mt-2 text-xs text-slate-700">{selected.summary || 'No summary recorded.'}</p>
                {selected.override_reason ? (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Manual adjustment {selected.manual_adjustment}: {selected.override_reason}
                  </p>
                ) : null}
                {selected.recommendations?.length ? (
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-700">
                    {selected.recommendations.map((recommendation, index) => (
                      <li key={`${selected.id}-rec-${index}`} className="flex gap-1.5">
                        <TrendingDown className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                        {recommendation}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            </div>

            <form onSubmit={submitOverride} className="space-y-3 border-t border-slate-100 pt-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Apply a manual risk adjustment
              </h4>
              <div className="grid gap-3 md:grid-cols-2">
                <Input
                  label="Adjustment (score points, -50 to 50)"
                  type="number"
                  min={-50}
                  max={50}
                  value={overrideForm.adjustment}
                  onChange={(e) => setOverrideForm({ ...overrideForm, adjustment: e.target.value })}
                  required
                />
                <Input
                  label="Reason"
                  value={overrideForm.reason}
                  onChange={(e) => setOverrideForm({ ...overrideForm, reason: e.target.value })}
                  required
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" leftIcon={<FileWarning className="h-4 w-4" />}>
                  Apply override
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </Modal>

      {/* ------------------------------------------------ history */}
      <Modal
        isOpen={Boolean(historySupplier)}
        onClose={() => setHistorySupplier(null)}
        title={historySupplier ? `Score history · ${historySupplier.supplier_name}` : 'Score history'}
        size="lg"
      >
        {history.length === 0 ? (
          <EmptyState
            icon={<History className="h-8 w-8" />}
            title="No history yet"
            description="Re-score the supplier a few times to build a versioned history."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2 text-left">Version</th>
                  <th className="px-3 py-2 text-left">Computed</th>
                  <th className="px-3 py-2 text-right">Composite</th>
                  <th className="px-3 py-2 text-left">Band</th>
                  <th className="px-3 py-2 text-left">Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">v{row.version}</td>
                    <td className="px-3 py-2 text-slate-500">{dateTimeLabel(row.computed_at || row.created_at)}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{row.composite_score}</td>
                    <td className="px-3 py-2">
                      <Badge variant={BAND_TONE[row.band] || 'outline'}>{row.band}</Badge>
                    </td>
                    <td className="px-3 py-2 text-slate-500">{row.manual_adjustment || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* ------------------------------------------------ config modal */}
      <Modal
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Risk model configuration"
        size="lg"
      >
        <form onSubmit={saveConfig} className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {WEIGHT_KEYS.map((key) => (
              <Input
                key={key}
                label={`${key} weight`}
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={configForm.weights[key as keyof typeof configForm.weights]}
                onChange={(e) =>
                  setConfigForm({
                    ...configForm,
                    weights: {
                      ...configForm.weights,
                      [key]: Number(e.target.value),
                    },
                  })
                }
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Input
              label="Low band min"
              type="number"
              min="0"
              max="100"
              value={configForm.low_band_min}
              onChange={(e) => setConfigForm({ ...configForm, low_band_min: Number(e.target.value) })}
            />
            <Input
              label="Moderate band min"
              type="number"
              min="0"
              max="100"
              value={configForm.moderate_band_min}
              onChange={(e) => setConfigForm({ ...configForm, moderate_band_min: Number(e.target.value) })}
            />
            <Input
              label="Elevated band min"
              type="number"
              min="0"
              max="100"
              value={configForm.elevated_band_min}
              onChange={(e) => setConfigForm({ ...configForm, elevated_band_min: Number(e.target.value) })}
            />
            <Input
              label="High band min"
              type="number"
              min="0"
              max="100"
              value={configForm.high_band_min}
              onChange={(e) => setConfigForm({ ...configForm, high_band_min: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Concentration threshold"
              type="number"
              step="0.01"
              min="0"
              max="1"
              value={configForm.concentration_threshold}
              onChange={(e) => setConfigForm({ ...configForm, concentration_threshold: Number(e.target.value) })}
            />
            <Input
              label="Evidence window (days)"
              type="number"
              min="1"
              max="3650"
              value={configForm.window_days}
              onChange={(e) => setConfigForm({ ...configForm, window_days: Number(e.target.value) })}
            />
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={configForm.notify_on_degradation}
                onChange={(e) => setConfigForm({ ...configForm, notify_on_degradation: e.target.checked })}
              />
              Notify on degradation
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={configForm.paused}
                onChange={(e) => setConfigForm({ ...configForm, paused: e.target.checked })}
              />
              Pause scoring
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setConfigOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save configuration
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}