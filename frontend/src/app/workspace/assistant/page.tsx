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
  Download,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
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
  return value === '/workspace' || value.startsWith('/workspace/') || value.startsWith('/workspace?') ? value : '/workspace';
};

interface AttentionItem {
  type: string;
  severity: Severity;
  count: number;
  title: string;
  detail: string;
  action: string;
  route: string;
  evidence?: { source: string; condition: string; as_of: string };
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
  spend_by_currency?: Record<string, string>;
  methodology?: { version: string; risk_has_data: boolean; recommendation_score: string };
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

const currencyTotal = (values?: Record<string, string>) => {
  if (!values) return '';
  const entries = Object.entries(values);
  if (!entries.length) return 'No orders';
  return entries.map(([currency, amount]) => {
    try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(amount)); }
    catch { return currency + ' ' + amount; }
  }).join(' · ');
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
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');

  const exportBriefing = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `indnet-deal-intelligence-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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

  const onRefresh = () => {
    setRefreshing(true);
    load();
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
        <div className="flex items-center gap-2">
          {data && (
            <button
              onClick={exportBriefing}
              className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
          )}
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-none border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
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
                  <div className="text-4xl font-black text-slate-900">{data.methodology?.risk_has_data === false ? "—" : data.risk.health_score}</div>
                  <div className={`pb-1 text-sm font-bold capitalize ${bandTone}`}>
                    {data.methodology?.risk_has_data === false ? "Insufficient history" : data.risk.band + " risk"}
                  </div>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${data.risk.health_score >= 70 ? 'bg-emerald-500' : data.risk.health_score >= 40 ? 'bg-amber-500' : 'bg-red-500'}`}
                    style={{ width: `${(data.methodology?.risk_has_data === false ? 0 : data.risk.health_score)}%` }}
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
              <MetricTile icon={CircleDollarSign} label="30d PO value" value={data.spend_by_currency ? currencyTotal(data.spend_by_currency) : inr(m.po_value_30d)} tone="default" />
              <MetricTile icon={Warehouse} label="Overdue inbound" value={String(m.overdue_inbound ?? 0)} tone={m.overdue_inbound > 0 ? "warn" : "default"} />
              <MetricTile icon={Package} label="Stocktakes to review" value={String(m.submitted_stocktakes ?? 0)} tone={m.submitted_stocktakes > 0 ? "warn" : "default"} />
              <MetricTile icon={AlertTriangle} label="Overdue tasks" value={String(m.overdue_operations ?? 0)} tone={m.overdue_operations > 0 ? "warn" : "default"} />
              <MetricTile icon={AlertTriangle} label="Blocked tasks" value={String(m.blocked_operations ?? 0)} tone={m.blocked_operations > 0 ? "warn" : "default"} />
              <MetricTile icon={AlertTriangle} label="Shipment exceptions" value={String(m.shipment_exceptions ?? 0)} tone={m.shipment_exceptions > 0 ? "warn" : "default"} />
              <MetricTile icon={AlertTriangle} label="Expired lots" value={String(m.expired_lots ?? 0)} tone={m.expired_lots > 0 ? 'danger' : 'default'} />
              <MetricTile icon={Package} label="Lots expiring soon" value={String(m.expiring_lots ?? 0)} tone={m.expiring_lots > 0 ? 'warn' : 'default'} />
              <MetricTile icon={AlertTriangle} label="Overdue returns" value={String(m.overdue_returns ?? 0)} tone={m.overdue_returns > 0 ? 'warn' : 'default'} />
              <MetricTile icon={CircleDollarSign} label="Pending return credits" value={String(m.pending_return_credits ?? 0)} tone={m.pending_return_credits > 0 ? 'warn' : 'default'} />
              {m.overdue_invoices !== undefined && <MetricTile icon={CircleDollarSign} label="Overdue invoices" value={String(m.overdue_invoices)} tone={m.overdue_invoices > 0 ? 'danger' : 'default'} />}
              {m.dispute_actions !== undefined && <MetricTile icon={ShieldAlert} label="Dispute actions" value={String(m.dispute_actions)} tone={m.dispute_actions > 0 ? 'danger' : 'default'} />}
              {m.settlement_actions !== undefined && <MetricTile icon={CircleDollarSign} label="Settlement actions" value={String(m.settlement_actions)} tone={m.settlement_actions > 0 ? 'warn' : 'default'} />}
            </div>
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
                      Rule score {Math.round(r.confidence * 100)}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <AlertTriangle className="h-4 w-4 text-slate-500" /> Needs attention
                  </CardTitle>
                  <div className="flex items-center gap-1">
                    {(['all', 'high', 'medium', 'low'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setSeverityFilter(level)}
                        className={`rounded-none border px-2 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                          severityFilter === level
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <div className="space-y-2 px-5 pb-5">
                {data.attention.filter((a) => severityFilter === 'all' || a.severity === severityFilter).length === 0 ? (
                  <p className="text-sm text-slate-500">
                    {data.attention.length === 0
                      ? 'Nothing urgent — you are caught up.'
                      : `No ${severityFilter}-severity alerts right now.`}
                  </p>
                ) : (
                  data.attention
                    .filter((a) => severityFilter === 'all' || a.severity === severityFilter)
                    .map((a) => (
                    <div key={a.type} className="rounded-none border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-bold ${SEV_TEXT[a.severity]}`}>{a.title}</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-black text-slate-600">
                          {a.count}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{a.detail}</p>
                      {a.evidence && <p className="mt-1 text-xs text-slate-500">Source: {a.evidence.source} · {new Date(a.evidence.as_of).toLocaleString()}</p>}
                      <Link href={safeWorkspaceRoute(a.route)} className={`mt-1.5 inline-flex items-center gap-1 text-xs font-bold ${SEV_TEXT[a.severity]} hover:underline`}>
                        {a.action} <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {data.methodology && <p className="text-xs text-slate-500">Methodology v{data.methodology.version} · {data.methodology.recommendation_score}</p>}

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
