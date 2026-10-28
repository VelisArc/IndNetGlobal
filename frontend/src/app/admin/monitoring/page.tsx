'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock3, RefreshCw, Server, XCircle } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AdminPageHeader, StatCard } from '@/components/admin/admin-ui';
import { toast, Toaster } from 'sonner';

type Monitoring = {
  captured_at: string;
  environment: string;
  integrations: Array<{ id: string; name: string; status: 'healthy' | 'unavailable' | 'configured' | 'not_configured' | 'enabled' | 'disabled'; check_type: string; latency_ms: number | null; note: string }>;
  ecosystem_connections: Array<{ status: string; count: number }>;
  metrics: {
    process: { uptime_seconds: number; memory_rss_bytes: number; heap_used_bytes: number; heap_total_bytes: number; cpu_count: number; load_average_1m: number };
    traffic: { requests_total_since_restart: number; errors_5xx_since_restart: number; error_rate_since_restart_percent: number; avg_latency_since_restart_ms: number; requests_last_1m: number; requests_last_5m: number; requests_per_minute_last_5m: number; errors_last_5m: number; error_rate_last_5m_percent: number; avg_latency_last_5m_ms: number; metrics_window_note: string };
    top_routes_last_5m: Array<{ route: string; requests_5m: number; errors_5m: number; avg_latency_ms: number }>;
  };
  monitoring_limits: string[];
};

type AbuseSummary = {
  timeframe: string;
  rate_limit_hits: number;
  abuse_flags_triggered: number;
  failed_authentication_attempts: number;
  active_ip_blocks: number;
  note?: string;
  recent_security_events: Array<{ id: string; action: string; created_at: string; organization_id: string | null }>;
};

type DeliveryRecord = {
  id: string;
  channel: string;
  provider: string;
  recipient: string;
  subject: string;
  status: string;
  attempts: number;
  created_at: string;
};

const bytes = (value: number) => value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(2)} GB` : `${(value / 1024 ** 2).toFixed(1)} MB`;
const duration = (seconds: number) => `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;

function IntegrationStatus({ status }: { status: string }) {
  const live = status === 'healthy';
  const configured = status === 'configured';
  const bad = status === 'unavailable';
  const disabled = status === 'disabled';
  const enabled = status === 'enabled';
  const Icon = live ? CheckCircle2 : bad ? XCircle : configured || enabled ? AlertTriangle : disabled ? XCircle : Clock3;
  const tone = live ? 'text-emerald-700 bg-emerald-50' : bad ? 'text-red-700 bg-red-50' : configured || enabled ? 'text-amber-700 bg-amber-50' : 'text-slate-500 bg-slate-100';
  const label = live ? 'Healthy' : bad ? 'Unavailable' : configured ? 'Configured · not probed' : enabled ? 'Enabled · not probed' : disabled ? 'Disabled by configuration' : 'Not configured';
  return <span className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[10px] font-bold ${tone}`}><Icon className="h-3 w-3" />{label}</span>;
}

export default function SystemMonitoringPage() {
  const [data, setData] = useState<Monitoring | null>(null);
  const [abuse, setAbuse] = useState<AbuseSummary | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    const [monitoring, abuseResult, deliveryResult] = await Promise.allSettled([
      apiGet<Monitoring>('/private/admin/monitoring'),
      apiGet<AbuseSummary>('/private/admin/monitoring/abuse-summary'),
      apiGet<DeliveryRecord[]>('/private/admin/notifications/delivery-history'),
    ]);
    if (monitoring.status === 'fulfilled') setData(monitoring.value);
    else toast.error('Could not load system monitoring data');
    if (abuseResult.status === 'fulfilled') setAbuse(abuseResult.value);
    if (deliveryResult.status === 'fulfilled') {
      setDeliveries(Array.isArray(deliveryResult.value) ? deliveryResult.value : []);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (loading && !data) return <div className="p-6 text-sm text-slate-500">Loading system health and traffic…</div>;
  if (!data) return <div className="p-6 text-sm text-red-700">Monitoring data is unavailable. Refresh to try again.</div>;
  const { process: proc, traffic } = data.metrics;

  return <div className="space-y-4">
    <Toaster position="top-right" />
    <AdminPageHeader title="System monitoring" description={`Service health, integrations, traffic and runtime load · ${data.environment}`} action={<Button variant="outline" size="sm" isLoading={refreshing} onClick={() => void load(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard label="Requests · last 5m" value={traffic.requests_last_5m} hint={`${traffic.requests_per_minute_last_5m} requests/min`} icon={<Activity className="h-4 w-4" />} accent="bg-blue-700" />
      <StatCard label="5xx errors · last 5m" value={traffic.errors_last_5m} hint={`${traffic.error_rate_last_5m_percent}% error rate`} icon={<AlertTriangle className="h-4 w-4" />} accent="bg-rose-700" />
      <StatCard label="Average latency · last 5m" value={`${traffic.avg_latency_last_5m_ms} ms`} hint={`${traffic.avg_latency_since_restart_ms} ms since restart`} icon={<Clock3 className="h-4 w-4" />} accent="bg-violet-700" />
      <StatCard label="Process memory" value={bytes(proc.memory_rss_bytes)} hint={`Heap ${bytes(proc.heap_used_bytes)} / ${bytes(proc.heap_total_bytes)}`} icon={<Server className="h-4 w-4" />} accent="bg-teal-700" />
    </div>

    <section className="border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h2 className="text-sm font-bold text-slate-900">Integrations and dependencies</h2><p className="mt-1 text-xs text-slate-500">“Configured” means credentials exist; it does not imply the provider is reachable.</p></div><span className="text-[10px] text-slate-400">Updated {new Date(data.captured_at).toLocaleTimeString()}</span></div>
      <div className="divide-y divide-slate-100">
        {data.integrations.map((item) => <div key={item.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div><p className="text-xs font-bold text-slate-800">{item.name}</p><p className="mt-1 text-[11px] text-slate-500">{item.note}</p></div>
          <div className="flex items-center gap-3"><span className="text-[10px] text-slate-400">{item.check_type === 'live_probe' ? `Live check${item.latency_ms === null ? '' : ` · ${item.latency_ms} ms`}` : 'Configuration only'}</span><IntegrationStatus status={item.status} /></div>
        </div>)}
      </div>
    </section>

    <section className="border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Workspace ecosystem connections</h2>
          <p className="mt-1 text-xs text-slate-500">Company to company links, grouped by their current platform status.</p>
        </div>
        <Link
          href="/admin/ecosystem"
          className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-50"
        >
          Manage Ecosystem Network <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        {data.ecosystem_connections.map((item) => {
          const isAccepted = item.status.toLowerCase() === 'accepted';
          const isPending = item.status.toLowerCase() === 'pending';
          const isRejected = item.status.toLowerCase() === 'rejected';
          const badgeClass = isAccepted
            ? 'border-emerald-200 bg-emerald-50/50'
            : isPending
            ? 'border-amber-200 bg-amber-50/50'
            : isRejected
            ? 'border-rose-200 bg-rose-50/50'
            : 'border-slate-100';
          const textClass = isAccepted
            ? 'text-emerald-700'
            : isPending
            ? 'text-amber-700'
            : isRejected
            ? 'text-rose-700'
            : 'text-slate-900';

          return (
            <div key={item.status} className={`border p-3 ${badgeClass}`}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{item.status}</p>
              <p className={`mt-1 text-2xl font-bold ${textClass}`}>{item.count.toLocaleString('en-IN')}</p>
            </div>
          );
        })}
        {!data.ecosystem_connections.length && (
          <p className="col-span-full text-xs text-slate-400">No company connections recorded.</p>
        )}
      </div>
    </section>

    <div className="grid gap-4 xl:grid-cols-2">
      <section className="border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4">
          <h2 className="text-sm font-bold text-slate-900">Trust &amp; abuse · last 24h</h2>
          <p className="mt-1 text-xs text-slate-500">Throttled requests, failed sign-ins and open moderation flags.</p>
        </div>
        {abuse ? (
          <>
            <div className="grid grid-cols-2 gap-3 p-4">
              <StatCard label="Rate-limit hits" value={abuse.rate_limit_hits} hint="HTTP 429 responses" icon={<AlertTriangle className="h-4 w-4" />} accent="bg-amber-700" />
              <StatCard label="Failed sign-ins" value={abuse.failed_authentication_attempts} hint="Auth audit events" icon={<XCircle className="h-4 w-4" />} accent="bg-rose-700" />
              <StatCard label="Abuse flags" value={abuse.abuse_flags_triggered} hint="Pending chat reports" icon={<AlertTriangle className="h-4 w-4" />} accent="bg-violet-700" />
              <StatCard label="IP blocks" value={abuse.active_ip_blocks} hint="Configured blocks" icon={<Server className="h-4 w-4" />} accent="bg-slate-700" />
            </div>
            <div className="border-t border-slate-100 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent security events</p>
              <ul className="mt-2 space-y-1.5">
                {abuse.recent_security_events.slice(0, 6).map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="font-semibold text-slate-700">{event.action}</span>
                    <span className="text-slate-400">{new Date(event.created_at).toLocaleString()}</span>
                  </li>
                ))}
                {!abuse.recent_security_events.length && <li className="text-[11px] text-slate-400">No auth or security audit events in the last 24 hours.</li>}
              </ul>
              {abuse.note && <p className="mt-2 text-[10px] text-slate-400">{abuse.note}</p>}
            </div>
          </>
        ) : (
          <p className="p-4 text-xs text-slate-400">Abuse telemetry is unavailable for this role.</p>
        )}
      </section>

      <section className="border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4">
          <h2 className="text-sm font-bold text-slate-900">Notification delivery history</h2>
          <p className="mt-1 text-xs text-slate-500">Every outbound attempt across in-app, email, SMS and push is logged with its provider outcome, including skipped channels.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr><th className="p-3">Channel</th><th className="p-3">Subject</th><th className="p-3">Status</th><th className="p-3">Sent</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deliveries.slice(0, 12).map((record) => (
                <tr key={record.id}>
                  <td className="p-3 font-mono text-[10px]">{record.channel}</td>
                  <td className="max-w-[18rem] truncate p-3 font-semibold text-slate-700" title={record.subject}>{record.subject}</td>
                  <td className="p-3">
                    <span className={`font-bold ${record.status === 'sent' ? 'text-emerald-700' : record.status === 'failed' ? 'text-rose-700' : 'text-amber-700'}`}>
                      {record.status}
                    </span>
                  </td>
                  <td className="p-3 text-slate-400">{new Date(record.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {!deliveries.length && <tr><td colSpan={4} className="p-6 text-center text-slate-400">No notifications delivered yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
      <section className="border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4"><h2 className="text-sm font-bold text-slate-900">Busiest API routes · last 5m</h2></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="p-3">Route</th><th className="p-3">Requests</th><th className="p-3">5xx</th><th className="p-3">Avg latency</th></tr></thead><tbody className="divide-y divide-slate-100">{data.metrics.top_routes_last_5m.map((route) => <tr key={route.route}><td className="max-w-[28rem] truncate p-3 font-mono text-[10px]">{route.route}</td><td className="p-3">{route.requests_5m}</td><td className={`p-3 ${route.errors_5m ? 'font-bold text-red-700' : ''}`}>{route.errors_5m}</td><td className="p-3">{route.avg_latency_ms} ms</td></tr>)}{!data.metrics.top_routes_last_5m.length && <tr><td colSpan={4} className="p-6 text-center text-slate-400">No requests recorded in the last five minutes.</td></tr>}</tbody></table></div>
      </section>
      <section className="border border-slate-200 bg-white p-4"><h2 className="text-sm font-bold text-slate-900">Runtime and measurement</h2><dl className="mt-3 space-y-2 text-xs">{[['Uptime', duration(proc.uptime_seconds)], ['Total requests since restart', traffic.requests_total_since_restart], ['5xx since restart', traffic.errors_5xx_since_restart], ['Process CPU cores', proc.cpu_count], ['System load average · 1m', Number.isFinite(proc.load_average_1m) ? proc.load_average_1m.toFixed(2) : 'Unavailable']].map(([label, value]) => <div key={String(label)} className="flex justify-between gap-3 border-b border-slate-100 pb-2"><dt className="text-slate-500">{label}</dt><dd className="font-semibold text-slate-800">{value}</dd></div>)}</dl><p className="mt-3 text-[10px] leading-relaxed text-slate-500">{traffic.metrics_window_note} Multi-instance deployments require shared telemetry to combine traffic across instances.</p></section>
    </div>
    <p className="text-[10px] leading-relaxed text-slate-500">{data.monitoring_limits.join(' ')}</p>
  </div>;
}
