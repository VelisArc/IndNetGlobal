'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, Check, CheckCircle2, Clock3, ExternalLink, Network, RefreshCw, Search, Server, X, XCircle } from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState } from '@/components/ui/empty-state';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatCard,
  StatusPill,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';
import { toast, Toaster } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';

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

interface AdminConnection {
  id: string;
  status: string;
  sender_org_id: string;
  sender_org_name: string;
  receiver_org_id: string;
  receiver_org_name: string;
  created_at: string;
  updated_at: string;
}

const bytes = (value: number) => value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(2)} GB` : `${(value / 1024 ** 2).toFixed(1)} MB`;
const duration = (seconds: number) => `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const CONNECTION_STATUSES = ['pending', 'accepted', 'rejected'];

function IntegrationStatus({ status }: { status: string }) {
  const live = status === 'healthy';
  const configured = status === 'configured';
  const bad = status === 'unavailable';
  const disabled = status === 'disabled';
  const enabled = status === 'enabled';
  const Icon = live ? CheckCircle2 : bad ? XCircle : configured || enabled ? AlertTriangle : disabled ? XCircle : Clock3;
  const tone = live ? 'text-slate-700 bg-slate-100' : bad ? 'text-slate-700 bg-slate-100' : configured || enabled ? 'text-slate-600 bg-slate-50' : 'text-slate-500 bg-slate-100';
  const label = live ? 'Healthy' : bad ? 'Unavailable' : configured ? 'Configured · not probed' : enabled ? 'Enabled · not probed' : disabled ? 'Disabled by configuration' : 'Not configured';
  return <span className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[10px] font-bold ${tone}`}><Icon className="h-3 w-3" />{label}</span>;
}

function OrgLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={`/admin/organizations/view?id=${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
    >
      {name}
      <ExternalLink className="h-3 w-3" />
    </Link>
  );
}

export default function SystemMonitoringPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [data, setData] = useState<Monitoring | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /* Ecosystem connections state (mirroring ecosystem profile design) */
  const [connItems, setConnItems] = useState<AdminConnection[]>([]);
  const [connTotal, setConnTotal] = useState(0);
  const [connPage, setConnPage] = useState(1);
  const [connTotalPages, setConnTotalPages] = useState(1);
  const [connLoading, setConnLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [connSearch, setConnSearch] = useState('');
  const [connAppliedSearch, setConnAppliedSearch] = useState('');
  const [connStatus, setConnStatus] = useState('');
  const [connRefreshKey, setConnRefreshKey] = useState(0);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    try { setData(await apiGet<Monitoring>('/private/admin/monitoring')); }
    catch { toast.error('Could not load system monitoring data'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  const loadConnections = useCallback(async () => {
    setConnLoading(true);
    try {
      const params = new URLSearchParams({ page: String(connPage), limit: '25' });
      if (connAppliedSearch) params.set('q', connAppliedSearch);
      if (connStatus) params.set('status', connStatus);
      const result = await apiGet<any>(`/private/admin/connections?${params.toString()}`);
      setConnItems(result.connections ?? []);
      setConnTotal(result.total ?? 0);
      setConnTotalPages(result.totalPages ?? 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load ecosystem connections'));
    } finally {
      setConnLoading(false);
    }
  }, [connPage, connAppliedSearch, connStatus]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections, connRefreshKey]);

  const decide = async (connection: AdminConnection, next: string) => {
    setBusyId(connection.id);
    try {
      await apiPatch(`/private/admin/connections/${connection.id}`, { status: next });
      toast.success(`Connection ${next}`);
      setConnRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update connection'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) return <div className="p-6 text-sm text-slate-500">Loading system health and traffic…</div>;
  if (!data) return <div className="p-6 text-sm text-red-700">Monitoring data is unavailable. Refresh to try again.</div>;
  const { process: proc, traffic } = data.metrics;

  return <div className="space-y-4">
    <Toaster position="top-right" />
    <AdminPageHeader title="System monitoring" description={`Service health, integrations, traffic and runtime load · ${data.environment}`} action={<Button variant="outline" size="sm" isLoading={refreshing} onClick={() => void load(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard label="Requests · last 5m" value={traffic.requests_last_5m} hint={`${traffic.requests_per_minute_last_5m} requests/min`} icon={<Activity className="h-4 w-4" />} accent="bg-slate-900" />
      <StatCard label="5xx errors · last 5m" value={traffic.errors_last_5m} hint={`${traffic.error_rate_last_5m_percent}% error rate`} icon={<AlertTriangle className="h-4 w-4" />} accent="bg-slate-900" />
      <StatCard label="Average latency · last 5m" value={`${traffic.avg_latency_last_5m_ms} ms`} hint={`${traffic.avg_latency_since_restart_ms} ms since restart`} icon={<Clock3 className="h-4 w-4" />} accent="bg-slate-900" />
      <StatCard label="Process memory" value={bytes(proc.memory_rss_bytes)} hint={`Heap ${bytes(proc.heap_used_bytes)} / ${bytes(proc.heap_total_bytes)}`} icon={<Server className="h-4 w-4" />} accent="bg-slate-900" />
    </div>

    <section className="border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h2 className="text-sm font-bold text-slate-900">Integrations and dependencies</h2><p className="mt-1 text-xs text-slate-500">&ldquo;Configured&rdquo; means credentials exist; it does not imply the provider is reachable.</p></div><span className="text-[10px] text-slate-400">Updated {new Date(data.captured_at).toLocaleTimeString()}</span></div>
      <div className="divide-y divide-slate-100">
        {data.integrations.map((item) => <div key={item.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div><p className="text-xs font-bold text-slate-800">{item.name}</p><p className="mt-1 text-[11px] text-slate-500">{item.note}</p></div>
          <div className="flex items-center gap-3"><span className="text-[10px] text-slate-400">{item.check_type === 'live_probe' ? `Live check${item.latency_ms === null ? '' : ` · ${item.latency_ms} ms`}` : 'Configuration only'}</span><IntegrationStatus status={item.status} /></div>
        </div>)}
      </div>
    </section>

    {/* Ecosystem connections – mirroring the Ecosystem profile table design */}
    <section className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Ecosystem connections</h2>
          <p className="text-xs text-slate-500">{connTotal.toLocaleString('en-IN')} organisation-to-organisation connections. Moderate pending links and jump into either company&apos;s dossier.</p>
        </div>
        <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setConnRefreshKey((k) => k + 1)}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className={`${fieldClass} pl-8`}
            placeholder="Search by company name…"
            value={connSearch}
            onChange={(event) => setConnSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setConnAppliedSearch(connSearch.trim());
                setConnPage(1);
              }
            }}
          />
        </div>
        <select
          value={connStatus}
          onChange={(event) => {
            setConnStatus(event.target.value);
            setConnPage(1);
          }}
          className={`${fieldClass} max-w-[200px]`}
        >
          <option value="">All statuses</option>
          {CONNECTION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          className="!rounded-none"
          onClick={() => {
            setConnAppliedSearch(connSearch.trim());
            setConnPage(1);
          }}
        >
          Apply
        </Button>
      </div>

      {connLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 animate-pulse bg-slate-100 border border-slate-200" />
          ))}
        </div>
      ) : connItems.length === 0 ? (
        <EmptyState
          icon={<Network className="h-8 w-8 text-slate-300" />}
          title="No connections match these filters"
          description="Organisation pairing requests across the network appear here."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">From</th>
                <th className="p-3">To</th>
                <th className="p-3">Status</th>
                <th className="p-3">Requested</th>
                <th className="p-3">Last update</th>
                <th className="p-3 pr-4 text-right">Moderate</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {connItems.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4">
                      <OrgLink id={c.sender_org_id} name={c.sender_org_name} />
                    </td>
                    <td className="p-3">
                      <OrgLink id={c.receiver_org_id} name={c.receiver_org_name} />
                    </td>
                    <td className="p-3">
                      <StatusPill status={c.status} />
                    </td>
                    <td className="p-3 text-slate-500">{formatDate(c.created_at)}</td>
                    <td className="p-3 text-slate-500">{formatDate(c.updated_at)}</td>
                    <td className="p-3 pr-4 text-right">
                      {readOnly ? <span className="text-[10px] text-slate-400">Read only</span> : c.status === 'pending' ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none border-slate-300 text-slate-700 hover:bg-slate-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'accepted')}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none border-slate-300 text-slate-700 hover:bg-slate-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'rejected')}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none"
                          isLoading={busyId === c.id}
                          onClick={() => decide(c, 'pending')}
                        >
                          Reopen
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold tabular-nums">
              Page {connPage} of {connTotalPages} · {connTotal.toLocaleString('en-IN')} connections
            </span>
            <Pagination currentPage={connPage} totalPages={connTotalPages} onPageChange={setConnPage} />
          </div>
        </>
      )}
    </section>

    <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
      <section className="border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4"><h2 className="text-sm font-bold text-slate-900">Busiest API routes · last 5m</h2></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="p-3">Route</th><th className="p-3">Requests</th><th className="p-3">5xx</th><th className="p-3">Avg latency</th></tr></thead><tbody className="divide-y divide-slate-100">{data.metrics.top_routes_last_5m.map((route) => <tr key={route.route}><td className="max-w-[28rem] truncate p-3 font-mono text-[10px]">{route.route}</td><td className="p-3">{route.requests_5m}</td><td className={`p-3 ${route.errors_5m ? 'font-bold text-slate-900' : ''}`}>{route.errors_5m}</td><td className="p-3">{route.avg_latency_ms} ms</td></tr>)}{!data.metrics.top_routes_last_5m.length && <tr><td colSpan={4} className="p-6 text-center text-slate-400">No requests recorded in the last five minutes.</td></tr>}</tbody></table></div>
      </section>
      <section className="border border-slate-200 bg-white p-4"><h2 className="text-sm font-bold text-slate-900">Runtime and measurement</h2><dl className="mt-3 space-y-2 text-xs">{[['Uptime', duration(proc.uptime_seconds)], ['Total requests since restart', traffic.requests_total_since_restart], ['5xx since restart', traffic.errors_5xx_since_restart], ['Process CPU cores', proc.cpu_count], ['System load average · 1m', Number.isFinite(proc.load_average_1m) ? proc.load_average_1m.toFixed(2) : 'Unavailable']].map(([label, value]) => <div key={String(label)} className="flex justify-between gap-3 border-b border-slate-100 pb-2"><dt className="text-slate-500">{label}</dt><dd className="font-semibold text-slate-800">{value}</dd></div>)}</dl><p className="mt-3 text-[10px] leading-relaxed text-slate-500">{traffic.metrics_window_note} Multi-instance deployments require shared telemetry to combine traffic across instances.</p></section>
    </div>
    <p className="text-[10px] leading-relaxed text-slate-500">{data.monitoring_limits.join(' ')}</p>
  </div>;
}
