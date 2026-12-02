'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Shield, List, RefreshCw, Plus, Clock, Mail, Code } from 'lucide-react';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';

type ApiVersionStatus = 'active' | 'deprecated' | 'sunset';

interface ApiVersion {
  id: string;
  version: string;
  status: ApiVersionStatus;
  description: string;
  endpoints: string[];
  sunset_date: string | null;
  migration_guide: string;
  created_at: string;
}

interface ApiQuota {
  id: string;
  endpoint_pattern: string;
  limit: number;
  window_seconds: number;
  current_usage: number;
  reset_at: string | null;
  enforcement: string;
}

interface ApiUsage {
  id: string;
  endpoint: string;
  method: string;
  status_code: number;
  response_time_ms: number;
  outcome: string;
  created_at: string;
}

interface ApiSla {
  id: string;
  endpoint_pattern: string;
  target_uptime_pct: number;
  target_response_ms: number;
  measured_uptime_pct: number;
  measured_avg_response_ms: number;
  breach: boolean;
  evaluated_at: string | null;
}

export default function ApiGovernancePage() {
  const [versions, setVersions] = useState<ApiVersion[]>([]);
  const [quotas, setQuotas] = useState<ApiQuota[]>([]);
  const [usage, setUsage] = useState<ApiUsage[]>([]);
  const [slas, setSlas] = useState<ApiSla[]>([]);
  const [loading, setLoading] = useState(true);
  const [openVersion, setOpenVersion] = useState(false);
  const [openQuota, setOpenQuota] = useState(false);
  const [newVersion, setNewVersion] = useState({ version: '', description: '', endpoints: '' });
  const [newQuota, setNewQuota] = useState({ endpoint_pattern: '', limit: '100', window_seconds: '3600', enforcement: 'hard' });

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const [v, q, u, s] = await Promise.all([
        apiGet<ApiVersion[]>('/private/api-governance/versions'),
        apiGet<ApiQuota[]>('/private/api-governance/quotas'),
        apiGet<ApiUsage[]>('/private/api-governance/usage?limit=50'),
        apiGet<ApiSla[]>('/private/api-governance/slas'),
      ]);
      setVersions(v);
      setQuotas(q);
      setUsage(u);
      setSlas(s);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to load API governance data');
    } finally {
      setLoading(false);
    }
  }

  async function createVersion() {
    try {
      await apiPost('/private/api-governance/versions', {
        version: newVersion.version,
        status: 'active',
        description: newVersion.description,
        endpoints: newVersion.endpoints.split(',').map((e) => e.trim()).filter(Boolean),
      });
      toast.success('API version created');
      setOpenVersion(false);
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to create version');
    }
  }

  async function setStatus(id: string, status: ApiVersionStatus) {
    try {
      await apiPatch(`/private/api-governance/versions/${id}/status`, { status });
      toast.success(`Version marked ${status}`);
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to update status');
    }
  }

  async function createQuota() {
    try {
      await apiPost('/private/api-governance/quotas', {
        endpoint_pattern: newQuota.endpoint_pattern,
        limit: Number(newQuota.limit),
        window_seconds: Number(newQuota.window_seconds),
        enforcement: newQuota.enforcement,
      });
      toast.success('Quota created');
      setOpenQuota(false);
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to create quota');
    }
  }

  const statusBadge = (status: ApiVersionStatus) => {
    const map: Record<string, { label: string; variant: string }> = {
      active: { label: 'Active', variant: 'default' },
      deprecated: { label: 'Deprecated', variant: 'secondary' },
      sunset: { label: 'Sunset', variant: 'destructive' },
    };
    return map[status] ?? map.active;
  };

  const columns = useMemo(() => [
    { key: 'version', label: 'Version' },
    { key: 'status', label: 'Status' },
    { key: 'description', label: 'Description' },
    { key: 'sunset_date', label: 'Sunset Date' },
  ], []);

  if (loading) {
    return (
      <div className="p-6">
        <Toaster position="top-right" />
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-32" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">API Governance</h1>
          <p className="text-slate-500">Manage API versions, quotas, usage and SLAs.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setOpenVersion(true)}><Plus size={18} /> Version</Button>
          <Button onClick={() => setOpenQuota(true)} variant="outline"><Plus size={18} /> Quota</Button>
          <Button onClick={load} variant="outline"><RefreshCw size={18} /></Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Versions */}
        <Card className="col-span-1 lg:col-span-2">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-semibold">API Versions</h2>
            <span className="text-xs font-medium text-slate-400">{versions.length} versions</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  {columns.map((c) => (
                    <th key={c.key} className="pb-2 pr-4 font-medium">{c.label}</th>
                  ))}
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="py-3 font-mono">{v.version}</td>
                    <td className="py-3">
                      <Badge variant={statusBadge(v.status).variant} className="capitalize">
                        {statusBadge(v.status).label}
                      </Badge>
                    </td>
                    <td className="py-3 text-slate-600 truncate max-w-[300px]">{v.description}</td>
                    <td className="py-3 text-slate-600 text-sm">
                      {v.sunset_date ?? <span className="text-slate-400 italic">—</span>}
                    </td>
                    <td className="py-3">
                      <div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => setStatus(v.id, 'deprecated')} disabled={v.status !== 'active'}>Deprecate</Button>
                        <Button size="sm" variant="outline" onClick={() => setStatus(v.id, 'sunset')} disabled={v.status !== 'active'}>Sunset</Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {versions.length === 0 && (
                  <tr><td colSpan={6} className="py-4 text-center text-slate-400 text-sm">No versions defined.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* SLAs */}
        <Card>
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-semibold">Service Level Agreements</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="pb-2 pr-4 font-medium">Endpoint</th>
                  <th className="pb-2 font-medium">Target Uptime</th>
                  <th className="pb-2 font-medium">Target Response</th>
                  <th className="pb-2 font-medium">Measured Uptime</th>
                  <th className="pb-2 font-medium">Avg Response (ms)</th>
                  <th className="pb-2 font-medium">Breach</th>
                </tr>
              </thead>
              <tbody>
                {slas.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="py-3 text-slate-600 truncate max-w-xs">{s.endpoint_pattern}</td>
                    <td className="py-3">{s.target_uptime_pct}%</td>
                    <td className="py-3">{s.target_response_ms} ms</td>
                    <td className="py-3">{s.measured_uptime_pct}%</td>
                    <td className="py-3">{s.measured_avg_response_ms}</td>
                    <td className="py-3">
                      <Badge variant={s.breach ? 'destructive' : 'default'}>{s.breach ? 'Yes' : 'No'}</Badge>
                    </td>
                  </tr>
                ))}
                {slas.length === 0 && (
                  <tr><td colSpan={6} className="py-4 text-center text-slate-400 text-sm">No SLAs configured.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={load} variant="outline"><RefreshCw size={16} /> Evaluate SLAs</Button>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        {/* Quotas */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-semibold">API Quotas</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="pb-2 pr-4 font-medium">Endpoint Pattern</th>
                  <th className="pb-2 font-medium">Limit</th>
                  <th className="pb-2 font-medium">Window (s)</th>
                  <th className="pb-2 font-medium">Usage</th>
                  <th className="pb-2 font-medium">Enforcement</th>
                  <th className="pb-2 font-medium">Reset</th>
                </tr>
              </thead>
              <tbody>
                {quotas.map((q) => (
                  <tr key={q.id} className="border-b last:border-0">
                    <td className="py-3 text-slate-600 truncate max-w-xs">{q.endpoint_pattern}</td>
                    <td className="py-3">{q.limit}</td>
                    <td className="py-3">{q.window_seconds}</td>
                    <td className="py-3">{q.current_usage}</td>
                    <td className="py-3">{q.enforcement}</td>
                    <td className="py-3 text-slate-600 text-sm">{q.reset_at ?? '—'}</td>
                  </tr>
                ))}
                {quotas.length === 0 && (
                  <tr><td colSpan={6} className="py-4 text-center text-slate-400 text-sm">No quotas defined.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Usage */}
        <Card>
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-semibold">Recent Usage</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="pb-2 pr-4 font-medium">Endpoint</th>
                  <th className="pb-2 font-medium">Method</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Response (ms)</th>
                  <th className="pb-2 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="py-3 text-slate-600 truncate max-w-xs">{u.endpoint}</td>
                    <td className="py-3 font-mono">{u.method}</td>
                    <td className="py-3">{u.status_code}</td>
                    <td className="py-3">{u.response_time_ms}</td>
                    <td className="py-3">
                      <Badge variant={u.outcome === 'success' ? 'default' : 'secondary'}>{u.outcome}</Badge>
                    </td>
                  </tr>
                ))}
                {usage.length === 0 && (
                  <tr><td colSpan={5} className="py-4 text-center text-slate-400 text-sm">No usage logs.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Create version modal */}
      <Modal isOpen={openVersion} onClose={() => setOpenVersion(false)} title="Create API Version" size="lg">
        <form onSubmit={(e) => { e.preventDefault(); createVersion(); }} className="space-y-4">
          <Input label="Version (e.g. v2)" value={newVersion.version} onChange={(e) => setNewVersion({ ...newVersion, version: e.target.value })} required />
          <Input label="Description" value={newVersion.description} onChange={(e) => setNewVersion({ ...newVersion, description: e.target.value })} />
          <Input label="Endpoints (comma-separated)" value={newVersion.endpoints} onChange={(e) => setNewVersion({ ...newVersion, endpoints: e.target.value })} placeholder="/api/v1/catalog, /api/v1/procurement" />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setOpenVersion(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Version</Button>
          </div>
        </form>
      </Modal>

      {/* Create quota modal */}
      <Modal isOpen={openQuota} onClose={() => setOpenQuota(false)} title="Create API Quota" size="lg">
        <form onSubmit={(e) => { e.preventDefault(); createQuota(); }} className="space-y-4">
          <Input label="Endpoint Pattern" value={newQuota.endpoint_pattern} onChange={(e) => setNewQuota({ ...newQuota, endpoint_pattern: e.target.value })} placeholder="/api/v1/catalog/*" required />
          <Input label="Limit (requests)" type="number" value={newQuota.limit} onChange={(e) => setNewQuota({ ...newQuota, limit: e.target.value })} required />
          <Input label="Window (seconds)" type="number" value={newQuota.window_seconds} onChange={(e) => setNewQuota({ ...newQuota, window_seconds: e.target.value })} required />
          <Select label="Enforcement" value={newQuota.enforcement} onChange={(e) => setNewQuota({ ...newQuota, enforcement: e.target.value })}>
            <option value="hard">Hard (block)</option>
            <option value="soft">Soft (warn)</option>
            <option value="monitor">Monitor only</option>
          </Select>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setOpenQuota(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Quota</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
