'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  TrendingUp,
  ShieldAlert,
  Star,
  Inbox,
  Package,
  ShoppingCart,
  Warehouse,
  MessageSquare,
  CircleDollarSign,
  ArrowRight,
  Send,
  Calculator,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from 'sonner';

type Severity = 'high' | 'medium' | 'low';

/**
 * Older recommendations still refer to a `/workspace/procurement` page that
 * never existed (BOM work lives under Products & BOM). Normalise every deep
 * link so an assistant action always lands on a real page.
 */
const safeWorkspaceRoute = (route?: string | null): string => {
  const value = String(route || '').trim();
  if (!value) return '/workspace';
  if (value === '/workspace/procurement') {
    return '/workspace/products?tab=blueprints';
  }
  return value.startsWith('/') ? value : '/workspace';
};

interface AttentionItem {
  type: string;
  severity: Severity;
  count: number;
  title: string;
  detail: string;
  action: string;
  route: string;
}

interface SupplierSignal {
  supplier_profile_id: string;
  company_name: string;
  avg_reliability: number;
  avg_delivery: number;
  matches: number;
}

interface Recommendation {
  priority: Severity;
  confidence: number;
  title: string;
  why: string;
  route: string;
}

interface RiskFactor {
  name: string;
  value: string;
  impact: Severity;
}

interface Overview {
  generated_at: string;
  metrics: Record<string, number>;
  attention: AttentionItem[];
  top_suppliers: SupplierSignal[];
  watchlist: SupplierSignal[];
  risk: {
    health_score: number;
    risk_score: number;
    band: 'low' | 'moderate' | 'elevated' | 'high';
    factors: RiskFactor[];
  };
  recommendations: Recommendation[];
}

const SEV_DOT: Record<Severity, string> = {
  high: 'bg-red-500',
  medium: 'bg-amber-500',
  low: 'bg-slate-400',
};
const SEV_TEXT: Record<Severity, string> = {
  high: 'text-red-600',
  medium: 'text-amber-600',
  low: 'text-slate-500',
};

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    n || 0,
  );

function MetricTile({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: any;
  label: string;
  value: string;
  tone: 'default' | 'warn' | 'danger';
}) {
  const ring =
    tone === 'danger'
      ? 'border-red-200 bg-red-50/40'
      : tone === 'warn'
        ? 'border-amber-200 bg-amber-50/40'
        : 'border-slate-200 bg-white';
  return (
    <div className={`rounded-none border p-3 ${ring}`}>
      <div className="flex items-center gap-1.5 text-[0.62rem] font-bold uppercase tracking-wider text-slate-400">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <p className="mt-1 text-xl font-extrabold text-slate-900">{value}</p>
    </div>
  );
}

export default function AssistantPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await apiGet<Overview>('/private/assistant/overview');
      setData(d);
    } catch {
      toast.error('Failed to load your insights');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const [runningPlaybook, setRunningPlaybook] = useState<string | null>(null);
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotReply, setCopilotReply] = useState<{
    question: string;
    intent: string;
    answer: string;
    highlights: Array<{ label: string; value: string }>;
    records: Array<{ title: string; subtitle: string; badge: string; route: string }>;
    suggested_actions: Array<{ label: string; route: string }>;
  } | null>(null);
  const [simBudget, setSimBudget] = useState('');
  const [simMultiplier, setSimMultiplier] = useState('2');
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  const askCopilot = async (questionOverride?: string) => {
    const q = (questionOverride ?? copilotPrompt).trim();
    if (!q) return;
    if (questionOverride) setCopilotPrompt(questionOverride);
    setCopilotLoading(true);
    try {
      const res = await apiPost<any>('/private/assistant/ask', { question: q });
      setCopilotReply(res);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Copilot query failed'));
    } finally {
      setCopilotLoading(false);
    }
  };

  const runSimulation = async () => {
    setSimLoading(true);
    try {
      const res = await apiPost<any>('/private/assistant/simulate-reorder', {
        budget_cap: simBudget ? Number(simBudget) : undefined,
        safety_multiplier: Number(simMultiplier) || 2,
      });
      setSimResult(res);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to simulate reorder budget'));
    } finally {
      setSimLoading(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const runPlaybook = async (action: string) => {
    setRunningPlaybook(action);
    try {
      const res = await apiPost<{
        summary: string;
        affected_count: number;
        route: string;
      }>('/private/assistant/actions', { action });
      toast.success(res.summary);
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to run playbook'));
    } finally {
      setRunningPlaybook(null);
    }
  };

  const m = data?.metrics;
  const bandTone =
    data?.risk.band === 'high' || data?.risk.band === 'elevated'
      ? 'text-red-600'
      : data?.risk.band === 'moderate'
        ? 'text-amber-600'
        : 'text-emerald-600';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">Deal Intelligence Assistant</h1>
            <p className="text-sm text-slate-500">
              Explainable signals and prioritised actions, computed from your own workspace data.
            </p>
          </div>
        </div>
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : !data || !m ? (
        <EmptyState title="No insights yet" description="Add products, quotes or orders and your assistant will surface what needs attention." />
      ) : (
        <>
          {/* Risk + metrics */}
          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <ShieldAlert className="h-4 w-4 text-slate-500" /> Sourcing risk
                </CardTitle>
                <CardDescription className="text-xs">
                  Health score across delivery, coverage and supplier reliability.
                </CardDescription>
              </CardHeader>
              <div className="px-5 pb-5">
                <div className="flex items-end gap-3">
                  <div className="text-4xl font-black text-slate-900">{data.risk.health_score}</div>
                  <div className={`pb-1 text-sm font-bold capitalize ${bandTone}`}>
                    {data.risk.band} risk
                  </div>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${data.risk.health_score >= 70 ? 'bg-emerald-500' : data.risk.health_score >= 40 ? 'bg-amber-500' : 'bg-red-500'}`}
                    style={{ width: `${data.risk.health_score}%` }}
                  />
                </div>
                {data.risk.factors.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {data.risk.factors.map((f) => (
                      <li key={f.name} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-600">
                          <span className={`h-1.5 w-1.5 rounded-full ${SEV_DOT[f.impact]}`} /> {f.name}
                        </span>
                        <span className="font-bold text-slate-900">{f.value}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-2">
              <MetricTile icon={MessageSquare} label="Open quotes" value={String(m.open_quotes)} tone="default" />
              <MetricTile icon={AlertTriangle} label="Expiring ≤7d" value={String(m.quotes_expiring_7d)} tone={m.quotes_expiring_7d > 0 ? 'danger' : 'default'} />
              <MetricTile icon={ShoppingCart} label="Active POs" value={String(m.active_pos)} tone="default" />
              <MetricTile icon={AlertTriangle} label="Overdue POs" value={String(m.overdue_pos)} tone={m.overdue_pos > 0 ? 'danger' : 'default'} />
              <MetricTile icon={Inbox} label="Pending inquiries" value={String(m.pending_inquiries)} tone={m.pending_inquiries > 0 ? 'warn' : 'default'} />
              <MetricTile icon={Warehouse} label="Low stock" value={String(m.low_stock_items)} tone={m.low_stock_items > 0 ? 'warn' : 'default'} />
              <MetricTile icon={Package} label="Unmatched BOM" value={String(m.unmatched_bom_items)} tone={m.unmatched_bom_items > 0 ? 'warn' : 'default'} />
              <MetricTile icon={CircleDollarSign} label="30d PO value" value={inr(m.po_value_30d)} tone="default" />
              <MetricTile icon={ShieldAlert} label="Open NCRs" value={String(m.open_ncrs ?? 0)} tone={(m.open_ncrs ?? 0) > 0 ? 'danger' : 'default'} />
              <MetricTile icon={Sparkles} label="Active RFx" value={String(m.active_sourcing_rfx ?? 0)} tone="default" />
              <MetricTile icon={AlertTriangle} label="Expiring contracts" value={String(m.expiring_rate_contracts ?? 0)} tone={(m.expiring_rate_contracts ?? 0) > 0 ? 'warn' : 'default'} />
            </div>
          </div>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">Automated Operations Playbooks</p>
                <p className="text-xs text-slate-500">
                  Convert detected risks into idempotent Operations tasks or replay failed webhooks in one click.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={runningPlaybook !== null}
                  onClick={() => void runPlaybook('triage_overdue_pos')}
                  className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {runningPlaybook === 'triage_overdue_pos' ? 'Syncing...' : 'Triage Overdue POs'}
                </button>
                <button
                  type="button"
                  disabled={runningPlaybook !== null}
                  onClick={() => void runPlaybook('triage_low_stock')}
                  className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {runningPlaybook === 'triage_low_stock' ? 'Creating...' : 'Triage Low Stock'}
                </button>
                <button
                  type="button"
                  disabled={runningPlaybook !== null}
                  onClick={() => void runPlaybook('replay_dead_webhooks')}
                  className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {runningPlaybook === 'replay_dead_webhooks' ? 'Replaying...' : 'Replay Dead Webhooks'}
                </button>
              </div>
            </div>
          </Card>

          {/* Interactive Supply Chain Copilot + Reorder Budget Simulator */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-600" />
                <p className="text-sm font-bold text-slate-900">Ask Supply Chain Copilot</p>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Query live POs, low stock, rate contracts, quality NCRs, or payables in plain English.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void askCopilot();
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  value={copilotPrompt}
                  onChange={(e) => setCopilotPrompt(e.target.value)}
                  placeholder="e.g. Which POs are overdue? or Show open quality NCRs"
                  className="flex-1 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-600"
                />
                <button
                  type="submit"
                  disabled={copilotLoading || !copilotPrompt.trim()}
                  className="inline-flex items-center gap-1.5 rounded-none bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="h-3 w-3" /> {copilotLoading ? 'Analyzing...' : 'Ask'}
                </button>
              </form>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  'Executive health briefing',
                  'Which POs are overdue?',
                  'Low stock items needing reorder',
                  'Open quality NCRs & COPQ',
                  'Active rate contracts',
                  'Overdue payable invoices',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void askCopilot(chip)}
                    className="rounded-none border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              {copilotReply && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-xs font-medium text-slate-800">{copilotReply.answer}</p>
                  {copilotReply.highlights?.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {copilotReply.highlights.map((h) => (
                        <div key={h.label} className="border border-slate-200 bg-slate-50 p-2">
                          <p className="text-[10px] uppercase text-slate-500">{h.label}</p>
                          <p className="text-xs font-bold text-slate-900">{h.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {copilotReply.records?.length > 0 && (
                    <div className="space-y-1">
                      {copilotReply.records.map((rec, idx) => (
                        <Link
                          key={idx}
                          href={safeWorkspaceRoute(rec.route)}
                          className="flex items-center justify-between border border-slate-200 px-2.5 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-slate-900">{rec.title}</span>
                            <span className="block truncate text-[11px] text-slate-500">{rec.subtitle}</span>
                          </span>
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                            {rec.badge}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-emerald-600" />
                  <p className="text-sm font-bold text-slate-900">Reorder Budget Simulator</p>
                </div>
                <Link href="/workspace/stock-control" className="text-xs font-bold text-primary-600 hover:underline">
                  Open Stock Control
                </Link>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Simulate replenishment quantities &amp; spend across low-stock SKUs under a target working-capital cap.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  value={simBudget}
                  onChange={(e) => setSimBudget(e.target.value)}
                  placeholder="Budget cap (INR)"
                  className="rounded-none border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
                <select
                  value={simMultiplier}
                  onChange={(e) => setSimMultiplier(e.target.value)}
                  className="rounded-none border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="1.5">1.5x Reorder Point</option>
                  <option value="2">2x Reorder Point</option>
                  <option value="3">3x Reorder Point</option>
                </select>
                <button
                  type="button"
                  disabled={simLoading}
                  onClick={() => void runSimulation()}
                  className="rounded-none bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {simLoading ? 'Simulating...' : 'Run Simulation'}
                </button>
              </div>
              {simResult && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span>
                      Funded SKUs: <strong>{simResult.included_count}/{simResult.total_candidates}</strong>
                    </span>
                    <span>
                      Funded Spend: <strong>{inr(simResult.funded_estimated_cost)}</strong>
                      {simResult.total_estimated_cost > simResult.funded_estimated_cost &&
                        ` (of ${inr(simResult.total_estimated_cost)} full)`}
                    </span>
                  </div>
                  {simResult.items?.length > 0 ? (
                    <div className="max-h-44 space-y-1 overflow-y-auto">
                      {simResult.items.slice(0, 8).map((it: any) => (
                        <div
                          key={it.item_id}
                          className={`flex items-center justify-between border px-2.5 py-1 ${it.included ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50/50 opacity-75'}`}
                        >
                          <span className="truncate font-medium text-slate-800">
                            {it.sku} · +{it.recommended_quantity} units
                          </span>
                          <span className="ml-2 shrink-0 font-bold text-slate-900">
                            {inr(it.estimated_cost)} {!it.included && '(Deferred)'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500">All SKUs are adequately stocked right now.</p>
                  )}
                </div>
              )}
            </Card>
          </div>

          {/* Recommendations + attention */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <TrendingUp className="h-4 w-4 text-slate-500" /> Recommended actions
                </CardTitle>
              </CardHeader>
              <div className="space-y-2 px-5 pb-5">
                {data.recommendations.map((r, i) => (
                  <Link
                    key={i}
                    href={safeWorkspaceRoute(r.route)}
                    className="flex items-start gap-3 rounded-none border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300 hover:bg-slate-50"
                  >
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${SEV_DOT[r.priority]}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900">{r.title}</span>
                      <span className="block text-xs text-slate-500">{r.why}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-slate-400">
                      {Math.round(r.confidence * 100)}%
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4 text-slate-500" /> Needs attention
                </CardTitle>
              </CardHeader>
              <div className="space-y-2 px-5 pb-5">
                {data.attention.length === 0 ? (
                  <p className="text-sm text-slate-500">Nothing urgent — you are caught up.</p>
                ) : (
                  data.attention.map((a) => (
                    <div key={a.type} className="rounded-none border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-bold ${SEV_TEXT[a.severity]}`}>{a.title}</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-black text-slate-600">
                          {a.count}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{a.detail}</p>
                      <Link href={safeWorkspaceRoute(a.route)} className={`mt-1.5 inline-flex items-center gap-1 text-xs font-bold ${SEV_TEXT[a.severity]} hover:underline`}>
                        {a.action} <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Suppliers */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Star className="h-4 w-4 text-emerald-600" /> Top suppliers by reliability
                </CardTitle>
              </CardHeader>
              <div className="px-5 pb-5">
                {data.top_suppliers.length === 0 ? (
                  <p className="text-sm text-slate-500">Match BOM lines to suppliers to build your network scorecard.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.top_suppliers.map((s) => (
                      <li key={s.supplier_profile_id} className="flex items-center justify-between py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-slate-900">{s.company_name}</span>
                          <span className="text-xs text-slate-500">{s.matches} matched components</span>
                        </span>
                        <span className="text-right">
                          <span className="block text-sm font-black text-emerald-600">{s.avg_reliability}</span>
                          <span className="text-[0.6rem] font-bold uppercase text-slate-400">reliability</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <ShieldAlert className="h-4 w-4 text-red-500" /> Supplier watchlist
                </CardTitle>
                <CardDescription className="text-xs">Reliability below 60 — consider an alternative source.</CardDescription>
              </CardHeader>
              <div className="px-5 pb-5">
                {data.watchlist.length === 0 ? (
                  <p className="text-sm text-slate-500">No at-risk suppliers detected.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.watchlist.map((s) => (
                      <li key={s.supplier_profile_id} className="flex items-center justify-between py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-slate-900">{s.company_name}</span>
                          <span className="text-xs text-slate-500">{s.matches} matched · delivery {s.avg_delivery}</span>
                        </span>
                        <span className="text-sm font-black text-red-600">{s.avg_reliability}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          <p className="text-center text-[0.68rem] text-slate-400">
            Deterministic rules over your live workspace data — no external model or API key. Generated{' '}
            {new Date(data.generated_at).toLocaleString()}.
          </p>
        </>
      )}
    </div>
  );
}
