'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Clock3,
  Cpu,
  Database,
  ExternalLink,
  HardDrive,
  Layers,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
} from '@/components/admin/admin-ui';
import { Toaster, toast } from 'sonner';

type Monitoring = {
  captured_at: string;
  environment: string;
  integrations: Array<{
    id: string;
    name: string;
    status:
      | 'healthy'
      | 'unavailable'
      | 'configured'
      | 'not_configured'
      | 'enabled'
      | 'disabled';
    check_type: string;
    latency_ms: number | null;
    note: string;
    last_backup_at?: string | null;
    age_hours?: number | null;
    size_bytes?: number | null;
  }>;
  ecosystem_connections: Array<{ status: string; count: number }>;
  metrics: {
    process: {
      uptime_seconds: number;
      memory_rss_bytes: number;
      heap_used_bytes: number;
      heap_total_bytes: number;
      cpu_count: number;
      load_average_1m: number;
    };
    traffic: {
      requests_total_since_restart: number;
      errors_5xx_since_restart: number;
      error_rate_since_restart_percent: number;
      avg_latency_since_restart_ms: number;
      requests_last_1m: number;
      requests_last_5m: number;
      requests_per_minute_last_5m: number;
      errors_last_5m: number;
      error_rate_last_5m_percent: number;
      avg_latency_last_5m_ms: number;
      metrics_window_note: string;
    };
    top_routes_last_5m: Array<{
      route: string;
      requests_5m: number;
      errors_5m: number;
      avg_latency_ms: number;
    }>;
  };
  scheduled_jobs?: Array<{ name: string; status: string; interval_ms: number; duration_ms: number | null; running_for_ms?: number | null; persistence_scope?: 'shared' | 'process'; consecutive_failures: number; last_finished_at: string | null; last_success_at: string | null }>;
  monitoring_limits: string[];
};

type AbuseSummary = {
  timeframe: string;
  rate_limit_hits: number;
  abuse_flags_triggered: number;
  failed_authentication_attempts: number;
  active_ip_blocks: number;
  note?: string;
  recent_security_events: Array<{
    id: string;
    action: string;
    created_at: string;
    organization_id: string | null;
  }>;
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

const bytes = (value: number) => {
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(2)} GB`;
  return `${(value / 1024 ** 2).toFixed(1)} MB`;
};

const duration = (seconds: number) => {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
};

function IntegrationBadge({ status }: { status: string }) {
  const live = status === 'healthy';
  const configured = status === 'configured';
  const bad = status === 'unavailable';
  const disabled = status === 'disabled';
  const enabled = status === 'enabled';

  if (live) {
    return (
      <span className="inline-flex items-center gap-1 border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Healthy
      </span>
    );
  }
  if (bad) {
    return (
      <span className="inline-flex items-center gap-1 border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Unavailable
      </span>
    );
  }
  if (configured) {
    return (
      <span className="inline-flex items-center gap-1 border border-blue-300 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
        Configured
      </span>
    );
  }
  if (enabled) {
    return (
      <span className="inline-flex items-center gap-1 border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Enabled
      </span>
    );
  }
  if (disabled) {
    return (
      <span className="inline-flex items-center gap-1 border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
        Disabled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-500">
      Not configured
    </span>
  );
}

export default function SystemMonitoringPage() {
  const [data, setData] = useState<Monitoring | null>(null);
  const [abuse, setAbuse] = useState<AbuseSummary | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    status: 'ok' | 'warn' | 'error';
    rtt_ms: number;
    timestamp: string;
    details: string;
  } | null>(null);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);

    const [monitoring, abuseResult, deliveryResult] = await Promise.allSettled([
      apiGet<Monitoring>('/private/admin/monitoring'),
      apiGet<AbuseSummary>('/private/admin/monitoring/abuse-summary'),
      apiGet<DeliveryRecord[]>('/private/admin/notifications/delivery-history'),
    ]);

    if (monitoring.status === 'fulfilled') {
      setData(monitoring.value);
    } else {
      toast.error('Could not load system monitoring data');
    }

    if (abuseResult.status === 'fulfilled') {
      setAbuse(abuseResult.value);
    }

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

  const runLiveProbe = async () => {
    setProbing(true);
    const start = performance.now();
    try {
      const res = await apiGet<Monitoring>('/private/admin/monitoring');
      const rtt = Math.round(performance.now() - start);
      setData(res);
      const dbIntegration = res.integrations.find((i) => i.id === 'database');
      const dbLatency = dbIntegration?.latency_ms ?? 0;
      setProbeResult({
        status: dbIntegration?.status === 'healthy' ? 'ok' : 'warn',
        rtt_ms: rtt,
        timestamp: new Date().toLocaleTimeString(),
        details: `API Loopback RTT: ${rtt}ms · Database SELECT 1: ${dbLatency}ms · RSS: ${bytes(
          res.metrics.process.memory_rss_bytes,
        )}`,
      });
      toast.success(`Live probe completed in ${rtt}ms`);
    } catch (err: any) {
      const rtt = Math.round(performance.now() - start);
      setProbeResult({
        status: 'error',
        rtt_ms: rtt,
        timestamp: new Date().toLocaleTimeString(),
        details: `Live probe failed after ${rtt}ms: ${err?.message || 'Network error'}`,
      });
      toast.error('Diagnostic probe failed');
    } finally {
      setProbing(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="border border-slate-200 bg-white p-4">
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-8 w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="border border-slate-200 bg-white p-8 text-center">
        <Server className="mx-auto h-6 w-6 text-slate-400" />
        <p className="mt-2 text-sm font-semibold text-slate-800">Monitoring telemetry unavailable</p>
        <p className="mt-1 text-xs text-slate-500">Failed to connect to backend telemetry endpoints.</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3 !rounded-none text-xs"
          onClick={() => void load(true)}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Retry Connection
        </Button>
      </div>
    );
  }

  const { process: proc, traffic } = data.metrics;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      {/* Header matching Verifications page */}
      <AdminPageHeader
        title="System monitoring"
        description={`Runtime telemetry, live dependency health, request traffic and security audit · ${data.environment.toUpperCase()}`}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              isLoading={probing}
              onClick={runLiveProbe}
              leftIcon={<Radio className="h-3.5 w-3.5 text-emerald-600" />}
              className="!rounded-none border-slate-300 text-xs"
            >
              Run Live Probe
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={refreshing}
              onClick={() => void load(true)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none border-slate-300 text-xs"
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* Diagnostic Probe Banner if run */}
      {probeResult && (
        <div
          className={`flex items-center justify-between border p-3 text-xs ${
            probeResult.status === 'ok'
              ? 'border-emerald-300 bg-emerald-50/60 text-emerald-900'
              : probeResult.status === 'warn'
              ? 'border-amber-300 bg-amber-50/60 text-amber-900'
              : 'border-rose-300 bg-rose-50/60 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 animate-pulse shrink-0" />
            <span className="font-semibold">{probeResult.details}</span>
          </div>
          <span className="text-[10px] opacity-75 font-mono">Probed at {probeResult.timestamp}</span>
        </div>
      )}

      <section className="border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Scheduled jobs</h2>
        <p className="mt-1 text-xs text-slate-500">Completed outcomes are shared when storage is available. Running status refers to this API instance.</p>
        {data.scheduled_jobs?.some(job => job.persistence_scope === 'process') && (
          <p className="mt-1 text-xs font-semibold text-amber-700">Shared job history is unavailable. Showing local status.</p>
        )}
        <div className="mt-3 space-y-2">
          {(data.scheduled_jobs ?? []).map((job) => (
            <div key={job.name} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
              <span className="font-medium text-slate-800">{job.name.replace(/_/g, ' ')}</span>
              <span className={['failed', 'stale', 'stalled'].includes(job.status) ? 'font-semibold text-rose-700' : 'text-slate-600'}>{job.status}</span>
              {job.running_for_ms != null && <span className="text-slate-500">Running: {Math.floor(job.running_for_ms / 1000)}s</span>}
              <span className="text-slate-500">Last success: {job.last_success_at ? new Date(job.last_success_at).toLocaleString() : 'Never'}</span>
              <span className="text-slate-500">Failures: {job.consecutive_failures}</span>
            </div>
          ))}
        </div>
      </section>

      {/* High-density KPI Grid matching Verifications page */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Traffic (Last 5m)</p>
            <Activity className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {traffic.requests_last_5m.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {traffic.requests_per_minute_last_5m} req/min · {traffic.requests_total_since_restart.toLocaleString('en-IN')} total
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">5xx Error Rate</p>
            <AlertTriangle
              className={`h-3.5 w-3.5 ${traffic.errors_last_5m > 0 ? 'text-rose-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              traffic.errors_last_5m > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {traffic.error_rate_last_5m_percent}%
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {traffic.errors_last_5m} errors last 5m ({traffic.errors_5xx_since_restart} total)
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Avg Latency (5m)</p>
            <Clock3 className="h-3.5 w-3.5 text-violet-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {traffic.avg_latency_last_5m_ms} ms
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {traffic.avg_latency_since_restart_ms} ms avg since restart
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Process Memory</p>
            <Server className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {bytes(proc.memory_rss_bytes)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Heap: {bytes(proc.heap_used_bytes)} / {bytes(proc.heap_total_bytes)}
          </p>
        </div>
      </div>

      {/* Dependencies & Integrations Table */}
      <section className="border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 p-3 sm:p-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Services, Gateways &amp; Infrastructure</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live probes verify operational connectivity; configured status indicates verified credentials.
            </p>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            Captured {new Date(data.captured_at).toLocaleTimeString()}
          </span>
        </div>

        <AdminTableShell>
          <AdminTableHead>
            <th className="p-3 text-left">Component / Integration</th>
            <th className="p-3 text-left">Probe Mode</th>
            <th className="p-3 text-left">Latency / Diagnostics</th>
            <th className="p-3 text-left">Status</th>
            <th className="p-3 text-left">Configuration Note</th>
          </AdminTableHead>
          <tbody className="divide-y divide-slate-100 text-[11px]">
            {data.integrations.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{item.name}</span>
                    <span className="font-mono text-[9px] text-slate-400">({item.id})</span>
                  </div>
                </td>
                <td className="p-3 font-mono text-[10px] text-slate-500">
                  {item.check_type === 'live_probe' ? (
                    <span className="border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700 font-bold">
                      Live probe
                    </span>
                  ) : (
                    <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-600">
                      Config check
                    </span>
                  )}
                </td>
                <td className="p-3 font-mono text-[10px]">
                  {item.latency_ms !== null ? (
                    <span className="font-bold text-slate-900">{item.latency_ms} ms</span>
                  ) : item.age_hours !== null && item.age_hours !== undefined ? (
                    <span className="text-slate-600">{item.age_hours}h ago ({bytes(item.size_bytes || 0)})</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="p-3">
                  <IntegrationBadge status={item.status} />
                </td>
                <td className="p-3 text-slate-600 max-w-md truncate" title={item.note}>
                  {item.note}
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTableShell>
      </section>

      {/* Ecosystem Connections Matrix */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3 sm:p-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Workspace Ecosystem Connections</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Inter-organization links and partnership federations across the platform.
            </p>
          </div>
          <Link
            href="/admin/ecosystem"
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-50"
          >
            Manage Ecosystem Network <ArrowRight className="h-3 w-3" />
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
              : 'border-slate-200 bg-slate-50/50';

            const textClass = isAccepted
              ? 'text-emerald-700'
              : isPending
              ? 'text-amber-700'
              : isRejected
              ? 'text-rose-700'
              : 'text-slate-900';

            return (
              <div key={item.status} className={`border p-3 ${badgeClass}`}>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">{item.status}</p>
                <p className={`mt-1 text-2xl font-bold tabular-nums ${textClass}`}>
                  {item.count.toLocaleString('en-IN')}
                </p>
              </div>
            );
          })}
          {!data.ecosystem_connections.length && (
            <p className="col-span-full text-xs text-slate-400">No company connections recorded yet.</p>
          )}
        </div>
      </section>

      {/* Trust, Abuse & Security Events */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-4">
            <h2 className="text-sm font-bold text-slate-900">Trust &amp; Abuse Telemetry (24h)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Rate-limiting throttles, authentication failures and security audit events.
            </p>
          </div>

          {abuse ? (
            <>
              <div className="grid grid-cols-2 gap-3 p-4">
                <div className="border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Rate-Limit Hits</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{abuse.rate_limit_hits}</p>
                  <p className="text-[9px] text-slate-400">HTTP 429 throttles</p>
                </div>
                <div className="border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Failed Sign-Ins</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                    {abuse.failed_authentication_attempts}
                  </p>
                  <p className="text-[9px] text-slate-400">Auth audit logs</p>
                </div>
                <div className="border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Abuse Flags</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                    {abuse.abuse_flags_triggered}
                  </p>
                  <p className="text-[9px] text-slate-400">Pending reports</p>
                </div>
                <div className="border border-slate-200 bg-slate-50/50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Active IP Blocks</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{abuse.active_ip_blocks}</p>
                  <p className="text-[9px] text-slate-400">Security rule table</p>
                </div>
              </div>

              <div className="border-t border-slate-100 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Recent Security Events
                </p>
                <div className="space-y-1.5">
                  {abuse.recent_security_events.slice(0, 5).map((event) => (
                    <div
                      key={event.id}
                      className="flex items-center justify-between text-[11px] border-b border-slate-50 pb-1"
                    >
                      <span className="font-semibold text-slate-700">{event.action}</span>
                      <span className="text-slate-400 font-mono text-[10px]">
                        {new Date(event.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                  {!abuse.recent_security_events.length && (
                    <p className="text-[11px] text-slate-400">No security audit events in the last 24 hours.</p>
                  )}
                </div>
                {abuse.note && <p className="mt-3 text-[10px] text-slate-400 italic">{abuse.note}</p>}
              </div>
            </>
          ) : (
            <p className="p-4 text-xs text-slate-400">Abuse telemetry unavailable for current role.</p>
          )}
        </section>

        {/* Outbound Delivery History */}
        <section className="border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-4">
            <h2 className="text-sm font-bold text-slate-900">Outbound Notification Logs</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Real-time delivery status for transactional email, SMS, push and in-app alerts.
            </p>
          </div>

          <AdminTableShell>
            <AdminTableHead>
              <th className="p-3 text-left">Channel</th>
              <th className="p-3 text-left">Subject</th>
              <th className="p-3 text-left">Status</th>
              <th className="p-3 text-right">Timestamp</th>
            </AdminTableHead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {deliveries.slice(0, 8).map((record) => (
                <tr key={record.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="p-3 font-mono text-[10px] text-slate-600">{record.channel}</td>
                  <td
                    className="max-w-[14rem] truncate p-3 font-semibold text-slate-800"
                    title={record.subject}
                  >
                    {record.subject}
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 font-bold text-[10px] border ${
                        record.status === 'sent'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : record.status === 'failed'
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {record.status}
                    </span>
                  </td>
                  <td className="p-3 text-right text-slate-400 font-mono text-[10px]">
                    {new Date(record.created_at).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
              {!deliveries.length && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-400 text-xs">
                    No notification deliveries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </AdminTableShell>
        </section>
      </div>

      {/* Busiest API Routes & Runtime Specs */}
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section className="border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-4">
            <h2 className="text-sm font-bold text-slate-900">Busiest API Routes (Last 5m)</h2>
          </div>
          <AdminTableShell>
            <AdminTableHead>
              <th className="p-3 text-left">Endpoint Route</th>
              <th className="p-3 text-left">Requests</th>
              <th className="p-3 text-left">5xx Errors</th>
              <th className="p-3 text-right">Avg Latency</th>
            </AdminTableHead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {data.metrics.top_routes_last_5m.map((route) => (
                <tr key={route.route} className="hover:bg-slate-50/60 transition-colors">
                  <td className="max-w-[20rem] truncate p-3 font-mono text-[10px] text-slate-800">
                    {route.route}
                  </td>
                  <td className="p-3 font-semibold text-slate-900 tabular-nums">{route.requests_5m}</td>
                  <td className={`p-3 tabular-nums ${route.errors_5m ? 'font-bold text-rose-600' : 'text-slate-400'}`}>
                    {route.errors_5m}
                  </td>
                  <td className="p-3 text-right font-mono text-[10px] tabular-nums font-semibold text-slate-700">
                    {route.avg_latency_ms} ms
                  </td>
                </tr>
              ))}
              {!data.metrics.top_routes_last_5m.length && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-400 text-xs">
                    No requests recorded in the last five minutes.
                  </td>
                </tr>
              )}
            </tbody>
          </AdminTableShell>
        </section>

        <section className="border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-900">Runtime &amp; Node Process Environment</h2>
          <dl className="mt-3 space-y-2 text-xs">
            {[
              ['Instance Uptime', duration(proc.uptime_seconds)],
              ['Total Process Requests', traffic.requests_total_since_restart.toLocaleString('en-IN')],
              ['Process CPU Cores', proc.cpu_count],
              [
                'System Load Average (1m)',
                Number.isFinite(proc.load_average_1m) ? proc.load_average_1m.toFixed(2) : 'Unavailable',
              ],
              ['Deployment Environment', data.environment],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">{label}</dt>
                <dd className="font-semibold text-slate-800 font-mono">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="text-[10px] leading-relaxed text-slate-400">
              {data.monitoring_limits.join(' ')}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
