'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, History, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage, apiGet } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface AuditSummary {
  totalActions: number;
  actionsByType: Record<string, number>;
  actionsByUser: Record<string, number>;
  actionsByResource: Record<string, number>;
}

interface AuditAnomalies {
  unusual_hour_activity: Array<{ actor?: string; action?: string; at?: string; hour?: number }>;
  high_frequency_actors: Array<{ actor_id: string; count: number; severity: string }>;
  bulk_operations: Array<{ actor?: string; action?: string; at?: string }>;
  suspicious_actions: Array<{ actor?: string; action?: string; at?: string }>;
  failed_login_clusters: Array<{ identifier: string; count: number; first_attempt?: string; last_attempt?: string }>;
  coverage?: {
    scanned: number;
    hour_timezone: string;
    truncated: Record<string, boolean>;
  };
}

interface AuditLogRow {
  id: string;
  actor_user_id?: string | null;
  action: string;
  resource_type?: string;
  resource_id?: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

interface ResourceHistoryPage {
  items: AuditLogRow[];
  next_cursor: string | null;
  as_of: string;
}

export function AuditInsightsPanel() {
  const role = useAuthStore((state) => state.user?.role);
  const canViewSummary = ['org_admin', 'procurement_manager', 'workspace_owner', 'owner', 'super_admin'].includes(role || '');
  const canViewAnomalies = ['org_admin', 'workspace_owner', 'owner', 'super_admin'].includes(role || '');

  const [mode, setMode] = useState<'summary' | 'anomalies' | 'logins' | 'resource'>('summary');
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [anomalies, setAnomalies] = useState<AuditAnomalies | null>(null);
  const [hours, setHours] = useState(24);
  const [logins, setLogins] = useState<AuditLogRow[]>([]);
  const [resourceType, setResourceType] = useState('user');
  const [resourceId, setResourceId] = useState('');
  const [resourceTrail, setResourceTrail] = useState<AuditLogRow[] | null>(null);
  const [resourceQuery, setResourceQuery] = useState<{ type: string; id: string } | null>(null);
  const [resourceCursor, setResourceCursor] = useState<string | null>(null);
  const [resourceLoading, setResourceLoading] = useState(false);
  const resourceRequest = useRef(0);
  const [loading, setLoading] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!canViewSummary) return;
    try {
      const data = await apiGet<AuditSummary>('/private/audit/summary');
      setSummary(data);
    } catch {
      setSummary(null);
    }
  }, [canViewSummary]);

  const loadAnomalies = useCallback(async () => {
    if (!canViewAnomalies) return;
    setLoading(true);
    try {
      const data = await apiGet<AuditAnomalies>('/private/audit/anomalies', { hours });
      setAnomalies(data);
    } catch {
      setAnomalies(null);
    } finally {
      setLoading(false);
    }
  }, [canViewAnomalies, hours]);

  const loadLogins = useCallback(async () => {
    if (!canViewSummary) return;
    setLoading(true);
    try {
      const data = await apiGet<AuditLogRow[]>('/private/audit/login-history', { limit: 50 });
      setLogins(Array.isArray(data) ? data : []);
    } catch {
      setLogins([]);
    } finally {
      setLoading(false);
    }
  }, [canViewSummary]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (mode === 'anomalies') void loadAnomalies();
    if (mode === 'logins') void loadLogins();
  }, [mode, loadAnomalies, loadLogins]);

  const loadResourcePage = async (query: { type: string; id: string }, cursor?: string) => {
    const request = ++resourceRequest.current;
    setResourceLoading(true);
    try {
      const page = await apiGet<ResourceHistoryPage>(
        `/private/audit/resource/${encodeURIComponent(query.type)}/${encodeURIComponent(query.id)}/history`,
        { limit: 50, ...(cursor ? { cursor } : {}) },
      );
      if (request !== resourceRequest.current) return;
      setResourceTrail(previous => cursor ? [...(previous || []), ...page.items] : page.items);
      setResourceCursor(page.next_cursor);
      setResourceQuery(query);
    } catch (error) {
      if (request !== resourceRequest.current) return;
      if (!cursor) { setResourceTrail(null); setResourceCursor(null); setResourceQuery(null); }
      toast.error(apiErrorMessage(error, 'Could not load resource audit trail'));
    } finally {
      if (request === resourceRequest.current) setResourceLoading(false);
    }
  };

  const lookupResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = { type: resourceType.trim(), id: resourceId.trim() };
    if (!query.type || !query.id) {
      toast.error('Enter a resource type and ID');
      return;
    }
    await loadResourcePage(query);
  };

  if (!canViewSummary) return null;

  const topAction = summary?.actionsByType
    ? Object.entries(summary.actionsByType).sort((a, b) => b[1] - a[1])[0]
    : null;
  const anomalyTotal = anomalies
    ? (anomalies.unusual_hour_activity?.length || 0) + (anomalies.high_frequency_actors?.length || 0) +
      (anomalies.failed_login_clusters?.length || 0) +
      (anomalies.suspicious_actions?.length || 0) +
      (anomalies.bulk_operations?.length || 0)
    : 0;

  return (
    <div className="space-y-4">
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Total Events</p>
            <p className="mt-1 text-2xl font-bold text-text tabular-nums">{summary.totalActions.toLocaleString('en-IN')}</p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Active Actors</p>
            <p className="mt-1 text-2xl font-bold text-text tabular-nums">
              {Object.keys(summary.actionsByUser || {}).length}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Resource Types</p>
            <p className="mt-1 text-2xl font-bold text-text tabular-nums">
              {Object.keys(summary.actionsByResource || {}).length}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Top Action</p>
            <p className="mt-1 truncate text-sm font-bold text-text">
              {topAction ? `${topAction[0]} (${topAction[1]})` : '—'}
            </p>
          </Card>
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'summary' as const, label: 'Action Breakdown' },
              ...(canViewAnomalies ? [{ id: 'anomalies' as const, label: 'Security Anomalies' }] : []),
              { id: 'logins' as const, label: 'Org Login History' },
              { id: 'resource' as const, label: 'Resource Trail Lookup' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`border-b-2 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === item.id
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {mode === 'anomalies' && (
            <div className="flex items-center gap-2">
              <select
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="rounded-md border border-border bg-white px-2.5 py-1 text-xs text-text"
              >
                <option value={24}>Last 24h</option>
                <option value={168}>Last 7 days</option>
                <option value={720}>Last 30 days</option>
                <option value={2160}>Last 90 days</option>
              </select>
              <Button variant="outline" size="sm" onClick={() => void loadAnomalies()} disabled={loading}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          )}
        </div>

        {mode === 'summary' && (
          summary ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-text">Top Actions</p>
                <div className="space-y-1.5">
                  {Object.entries(summary.actionsByType || {})
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 8)
                    .map(([action, count]) => (
                      <div key={action} className="flex items-center justify-between text-xs border-b border-border/60 pb-1">
                        <span className="font-mono text-text">{action}</span>
                        <Badge variant="default">{count}</Badge>
                      </div>
                    ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-text">By Resource Type</p>
                <div className="space-y-1.5">
                  {Object.entries(summary.actionsByResource || {})
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 8)
                    .map(([res, count]) => (
                      <div key={res} className="flex items-center justify-between text-xs border-b border-border/60 pb-1">
                        <span className="capitalize text-text">{res.replace(/_/g, ' ')}</span>
                        <Badge variant="info">{count}</Badge>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">Audit summary unavailable.</p>
          )
        )}

        {mode === 'anomalies' && (
          loading ? (
            <p className="text-xs text-text-muted">Scanning audit events for anomalies…</p>
          ) : !anomalies ? (
            <p className="text-xs text-text-muted">Anomaly scan unavailable.</p>
          ) : anomalyTotal === 0 ? (
            <p className="text-xs text-text-muted">No elevated anomalies detected in the selected window.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {anomalies.coverage && (
                <p className="text-text-muted">
                  Scanned {anomalies.coverage.scanned.toLocaleString()} events. Hours use {anomalies.coverage.hour_timezone}.
                  {Object.values(anomalies.coverage.truncated).some(Boolean) && ' Some lists show only the most recent or highest-count results.'}
                </p>
              )}
              {anomalies.unusual_hour_activity?.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-text">Unusual Hour Activity ({anomalies.unusual_hour_activity.length} shown)</p>
                  <div className="divide-y divide-border rounded border border-border">
                    {anomalies.unusual_hour_activity.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-1.5">
                        <span className="font-mono text-text">{item.action}</span>
                        <span className="text-text-muted">{item.at ? new Date(item.at).toLocaleString() : '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {anomalies.bulk_operations?.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-text">Bulk Operations ({anomalies.bulk_operations.length} shown)</p>
                  <div className="divide-y divide-border rounded border border-border">
                    {anomalies.bulk_operations.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-1.5">
                        <span className="font-mono text-text">{item.action}</span>
                        <span className="text-text-muted">{item.at ? new Date(item.at).toLocaleString() : '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {anomalies.failed_login_clusters?.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-danger-700">
                    <ShieldAlert className="h-3.5 w-3.5" /> Failed Login Clusters ({anomalies.failed_login_clusters.length})
                  </p>
                  <div className="space-y-1">
                    {anomalies.failed_login_clusters.map((c, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded border border-danger-200 bg-danger-50/40 px-3 py-1.5">
                        <span className="font-mono">{c.identifier}</span>
                        <Badge variant="danger">{c.count} failed</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {anomalies.high_frequency_actors?.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-warning-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> High-Frequency Actors ({anomalies.high_frequency_actors.length})
                  </p>
                  <div className="space-y-1">
                    {anomalies.high_frequency_actors.map((a) => (
                      <div key={a.actor_id} className="flex items-center justify-between rounded border border-warning-200 bg-warning-50/40 px-3 py-1.5">
                        <span className="font-mono">{a.actor_id.slice(0, 12)}…</span>
                        <Badge variant={a.severity === 'high' ? 'danger' : 'warning'}>{a.count} actions</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {anomalies.suspicious_actions?.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-text">
                    Sensitive Admin / Delete Actions ({anomalies.suspicious_actions.length})
                  </p>
                  <div className="divide-y divide-border rounded border border-border">
                    {anomalies.suspicious_actions.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-1.5">
                        <span className="font-mono text-text">{s.action}</span>
                        <span className="text-text-muted">{s.at ? new Date(s.at).toLocaleString() : '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {mode === 'logins' && (
          loading ? (
            <p className="text-xs text-text-muted">Loading organization login history…</p>
          ) : logins.length === 0 ? (
            <p className="text-xs text-text-muted">No organization login records found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    <th className="py-2 pr-3">Actor ID</th>
                    <th className="py-2 pr-3">IP Address</th>
                    <th className="py-2 pr-3">User Agent</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logins.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 font-mono text-text">{row.actor_user_id ? row.actor_user_id.slice(0, 8) : '—'}</td>
                      <td className="py-2 pr-3 font-mono text-text-muted">{row.ip_address || '—'}</td>
                      <td className="py-2 pr-3 max-w-xs truncate text-text-muted">{row.user_agent || '—'}</td>
                      <td className="py-2 whitespace-nowrap text-text-muted">{new Date(row.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {mode === 'resource' && (
          <div className="space-y-3">
            <form onSubmit={(e) => void lookupResource(e)} className="flex flex-wrap gap-2">
              <input
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
                placeholder="Resource type (e.g. user, order)"
                className="w-48 rounded-md border border-border bg-white px-3 py-1.5 text-xs text-text"
              />
              <input
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
                placeholder="Resource ID…"
                className="flex-1 min-w-[240px] rounded-md border border-border bg-white px-3 py-1.5 text-xs font-mono text-text"
              />
              <Button type="submit" size="sm" variant="outline" isLoading={resourceLoading} leftIcon={<Search className="h-3.5 w-3.5" />}>
                Inspect Trail
              </Button>
            </form>
            {resourceTrail && (
              resourceTrail.length === 0 ? (
                <p className="text-xs text-text-muted">No audit events found for this resource.</p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {resourceTrail.map((row) => (
                    <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <History className="h-3.5 w-3.5 text-primary-600" />
                        <span className="font-mono font-semibold text-text">{row.action}</span>
                        {row.actor_user_id && <span className="text-text-muted">by {row.actor_user_id.slice(0, 8)}</span>}
                      </div>
                      <span className="text-text-muted">{new Date(row.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )
            )}
            {resourceCursor && resourceQuery && (
              <Button variant="outline" size="sm" disabled={resourceLoading}
                onClick={() => void loadResourcePage(resourceQuery, resourceCursor)}>
                Load older events
              </Button>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
