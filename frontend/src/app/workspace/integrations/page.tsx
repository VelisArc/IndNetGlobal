'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plug,
  Plus,
  RefreshCw,
  Play,
  Trash2,
  Pause,
  CheckCircle2,
  XCircle,
  Loader2,
  Zap,
  Copy,
  KeyRound,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

interface Connector {
  key: string;
  name: string;
  category: string;
  direction: string;
  description: string;
  credential_fields: Array<{ key: string; label: string; secret: boolean; required: boolean }>;
  settings_fields: Array<{ key: string; label: string; placeholder?: string }>;
  endpoint_based: boolean;
  adapter_available: boolean;
  scheduled_sync_supported: boolean;
}

interface Connection {
  id: string;
  connector_key: string;
  name: string;
  category: string;
  direction: string;
  status: 'active' | 'paused' | 'error';
  settings: Record<string, string>;
  credential_preview: string;
  auto_sync: boolean;
  signing_secret_preview?: string;
  last_run_at: string | null;
  last_error: string | null;
  failure_count: number;
}

interface Run {
  id: string;
  connection_id: string;
  connection_name: string;
  run_type: string;
  status: string;
  records_processed: number;
  http_status: number | null;
  duration_ms: number | null;
  error_summary: string | null;
  created_at: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  accounting: 'Accounting & Books',
  erp: 'ERP',
  crm: 'CRM',
  logistics: 'Logistics',
  payments: 'Payments',
  custom: 'Custom',
};

function directionLabel(value: string): string {
  if (value === 'bidirectional') return 'Two-way';
  if (value === 'inbound') return 'Inbound';
  return 'Outbound';
}

export default function IntegrationsPage() {
  const [catalog, setCatalog] = useState<Connector[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'connections' | 'runs'>('connections');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Connector | null>(null);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [signingSecretResult, setSigningSecretResult] = useState<{
    name: string;
    secret: string;
  } | null>(null);

  const [form, setForm] = useState({
    name: '',
    credentials: {} as Record<string, string>,
    settings: {} as Record<string, string>,
    auto_sync: false,
  });

  const fetchAll = async () => {
    try {
      const [catRes, connRes, runRes, sumRes] = await Promise.all([
        apiGet<Connector[]>('/private/integrations/catalog'),
        apiGet<Connection[]>('/private/integrations/connections'),
        apiGet<Run[]>('/private/integrations/runs', { limit: 100 }),
        apiGet<any>('/private/integrations/summary'),
      ]);
      setCatalog(Array.isArray(catRes) ? catRes : []);
      setConnections(Array.isArray(connRes) ? connRes : []);
      setRuns(Array.isArray(runRes) ? runRes : []);
      setSummary(sumRes);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load integrations'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const openCreate = (connector: Connector) => {
    setSelected(connector);
    setForm({
      name: `${connector.name}`,
      credentials: {},
      settings: connector.key === 'custom_rest' ? { digest_interval_minutes: '15' } : {},
      auto_sync: false,
    });
    setCreateOpen(true);
  };

  const createConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const created = await apiPost<Connection & { signing_secret?: string }>(
        '/private/integrations/connections', {
        connector_key: selected.key,
        name: form.name.trim(),
        credentials: form.credentials,
        settings: form.settings,
        auto_sync: form.auto_sync,
        },
      );
      if (created?.signing_secret) {
        setSigningSecretResult({ name: created.name, secret: created.signing_secret });
      }
      toast.success(
        selected.adapter_available
          ? `${selected.name} connected`
          : `${selected.name} credentials saved securely; its execution adapter is not available yet`,
      );
      setCreateOpen(false);
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the connection'));
    } finally {
      setSaving(false);
    }
  };

  const runNow = async (connection: Connection) => {
    setRunningId(connection.id);
    try {
      const run = await apiPost<Run>(`/private/integrations/connections/${connection.id}/run`, {});
      if (run?.status === 'succeeded') {
        toast.success(`Sync finished — ${run.records_processed} records`);
      } else {
        toast.error(run?.error_summary || 'Sync failed');
      }
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Sync failed'));
    } finally {
      setRunningId(null);
    }
  };

  const testConnection = async (connection: Connection) => {
    try {
      const res = await apiPost<any>(`/private/integrations/connections/${connection.id}/test`, {});
      if (res?.ok) toast.success(res.message || 'Connection healthy');
      else toast.error(res?.message || 'Connection test failed');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Connection test failed'));
    }
  };

  const toggleAutoSync = async (connection: Connection) => {
    if (connection.status !== 'active') return;
    const enabled = !connection.auto_sync;
    try {
      await apiPatch(`/private/integrations/connections/${connection.id}`, {
        auto_sync: enabled,
      });
      toast.success(enabled ? 'Scheduled digests enabled' : 'Scheduled digests disabled');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not update scheduled sync'));
    }
  };

  const rotateSigningSecret = async (connection: Connection) => {
    if (
      !window.confirm(
        'The current signing key stops working immediately. Update the receiving endpoint before its next digest.',
      )
    ) return;
    try {
      const result = await apiPost<{
        signing_secret: string;
      }>(`/private/integrations/connections/${connection.id}/signing-secret/rotate`, {});
      setSigningSecretResult({ name: connection.name, secret: result.signing_secret });
      toast.success('Signing key rotated');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not rotate the signing key'));
    }
  };

  const copySigningSecret = async () => {
    if (!signingSecretResult) return;
    try {
      await navigator.clipboard.writeText(signingSecretResult.secret);
      toast.success('Signing key copied');
    } catch {
      toast.error('Clipboard access is unavailable; select and copy the key manually');
    }
  };

  const togglePause = async (connection: Connection) => {
    try {
      const next = connection.status === 'active' ? 'paused' : 'active';
      await apiPost(`/private/integrations/connections/${connection.id}/status`, { status: next });
      toast.success(next === 'paused' ? 'Connection paused' : 'Connection resumed');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not update the connection'));
    }
  };

  const deleteConnection = async (connection: Connection) => {
    if (!window.confirm(`Remove ${connection.name}? Stored credentials are deleted.`)) return;
    try {
      await apiDelete(`/private/integrations/connections/${connection.id}`);
      toast.success('Connection removed');
      await fetchAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not remove the connection'));
    }
  };

  const filteredCatalog = useMemo(
    () =>
      catalog.filter(
        (c) => categoryFilter === 'all' || c.category === categoryFilter,
      ),
    [catalog, categoryFilter],
  );

  const connectionFor = (connectorKey: string) =>
    connections.find((c) => c.connector_key === connectorKey);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Integrations Hub</h1>
          <p className="mt-1 text-sm text-slate-500">
            Store provider credentials and run supported integrations. Each connector
            shows whether its test and sync adapter is available.
          </p>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'Connections',
            value: summary ? `${summary.connections.active}/${summary.connections.total}` : '—',
            icon: Plug,
          },
          {
            label: 'Runs (24h)',
            value: summary ? `${summary.runs_24h.succeeded}/${summary.runs_24h.total}` : '—',
            icon: Zap,
          },
          {
            label: 'Records synced (24h)',
            value: summary ? summary.records_synced_24h : '—',
            icon: CheckCircle2,
          },
          {
            label: 'Failing',
            value: summary ? summary.connections.error : '—',
            icon: XCircle,
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {kpi.label}
              </p>
              <kpi.icon className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex items-center gap-2">
        {(['connections', 'runs'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {key === 'connections' ? 'Connections' : 'Sync ledger'}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Select
            label=""
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-48"
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : tab === 'connections' ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredCatalog.map((connector) => {
            const existing = connectionFor(connector.key);
            return (
              <Card
                key={connector.key}
                className="!rounded-none border-slate-200 bg-white p-4 shadow-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{connector.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{CATEGORY_LABELS[connector.category]}</Badge>
                      <Badge variant="outline">{directionLabel(connector.direction)}</Badge>
                      <Badge variant={connector.adapter_available ? 'success' : 'secondary'}>
                        {connector.adapter_available ? 'Execution ready' : 'Catalog only'}
                      </Badge>
                    </div>
                  </div>
                  {existing ? (
                    <Badge variant={existing.status === 'active' ? 'success' : existing.status === 'paused' ? 'secondary' : 'destructive'}>
                      {existing.status}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  {connector.description}
                </p>
                {!connector.adapter_available ? (
                  <p className="mt-2 text-[11px] text-amber-700">
                    Credentials can be stored securely, but provider tests and syncs are unavailable until this connector has an execution adapter.
                  </p>
                ) : null}

                {existing ? (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {connector.adapter_available ? 'Connected as' : 'Stored configuration'}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">{existing.name}</p>
                    <p className="text-[11px] text-slate-500">
                      Credential on file: {existing.credential_preview || 'n/a'}
                    </p>
                    {connector.adapter_available ? (
                      <p className="text-[11px] text-slate-500">
                        Signing key: {existing.signing_secret_preview || 'rotate to create'}
                      </p>
                    ) : null}
                    <p className="text-[11px] text-slate-500">
                      Last run: {existing.last_run_at ? new Date(existing.last_run_at).toLocaleString('en-IN') : 'never'}
                    </p>
                    {connector.scheduled_sync_supported ? (
                      <p className="text-[11px] text-slate-500">
                        Scheduled digest: {existing.auto_sync
                          ? `every ${existing.settings?.digest_interval_minutes || '15'} minutes`
                          : 'off'}
                      </p>
                    ) : null}
                    {existing.last_error ? (
                      <p className="text-[11px] text-red-600">{existing.last_error}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!connector.adapter_available}
                        loading={runningId === existing.id}
                        onClick={() => runNow(existing)}
                        leftIcon={<Play className="h-3.5 w-3.5" />}
                      >
                        Sync now
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!connector.adapter_available}
                        onClick={() => testConnection(existing)}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        Test
                      </Button>
                      {connector.scheduled_sync_supported ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={existing.status !== 'active'}
                          onClick={() => toggleAutoSync(existing)}
                        >
                          {existing.auto_sync ? 'Disable schedule' : 'Enable schedule'}
                        </Button>
                      ) : null}
                      {connector.adapter_available ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => rotateSigningSecret(existing)}
                          leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                        >
                          Rotate signing key
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!connector.adapter_available && existing.status !== 'active'}
                        onClick={() => togglePause(existing)}
                        leftIcon={<Pause className="h-3.5 w-3.5" />}
                      >
                        {existing.status === 'active' ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteConnection(existing)}
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => openCreate(connector)}
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Connect
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          {runs.length === 0 ? (
            <EmptyState
              icon={<Loader2 className="h-8 w-8" />}
              title="No sync runs yet"
              description="Run a manual sync or enable scheduled syncs to build history."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Run</th>
                    <th className="px-3 py-2 text-left">Connection</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-right">Records</th>
                    <th className="px-3 py-2 text-right">HTTP</th>
                    <th className="px-3 py-2 text-right">Duration</th>
                    <th className="px-3 py-2 text-left">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((run) => (
                    <tr key={run.id}>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                        {run.id.slice(0, 8)}
                      </td>
                      <td className="px-3 py-2 text-slate-900">{run.connection_name}</td>
                      <td className="px-3 py-2 text-slate-500">{run.run_type}</td>
                      <td className="px-3 py-2">
                        <Badge variant={run.status === 'succeeded' ? 'success' : run.status === 'failed' ? 'destructive' : 'secondary'}>
                          {run.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-900">
                        {run.records_processed}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {run.http_status ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {run.duration_ms != null ? `${run.duration_ms} ms` : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-500">
                        {new Date(run.created_at).toLocaleString('en-IN')}
                        {run.error_summary ? (
                          <span className="block text-[11px] text-red-600">{run.error_summary}</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Connect modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={selected ? `Connect ${selected.name}` : 'Connect'}
        size="lg"
      >
        {selected ? (
          <form onSubmit={createConnection} className="space-y-3">
            <Input
              label="Connection name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            {selected.credential_fields.map((field) => (
              <Input
                key={field.key}
                label={`${field.label}${field.required ? '' : ' (optional)'}`}
                type={field.secret ? 'password' : 'text'}
                value={form.credentials[field.key] || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    credentials: { ...form.credentials, [field.key]: e.target.value },
                  })
                }
                required={field.required}
              />
            ))}
            {selected.settings_fields.map((field) => (
              <Input
                key={field.key}
                label={field.label}
                type={field.key === 'digest_interval_minutes' ? 'number' : 'text'}
                value={form.settings[field.key] || ''}
                placeholder={field.placeholder}
                min={field.key === 'digest_interval_minutes' ? 1 : undefined}
                max={field.key === 'digest_interval_minutes' ? 1440 : undefined}
                onChange={(e) =>
                  setForm({
                    ...form,
                    settings: { ...form.settings, [field.key]: e.target.value },
                  })
                }
              />
            ))}
            {selected.scheduled_sync_supported ? (
              <label className="flex cursor-pointer items-start gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={form.auto_sync}
                  onChange={(e) => setForm({ ...form, auto_sync: e.target.checked })}
                />
                <span>
                  <span className="block font-semibold">Send scheduled digests</span>
                  <span className="mt-0.5 block text-slate-500">
                    Uses the interval above (1–1440 minutes). Only public HTTP(S) targets are allowed; production requires HTTPS.
                  </span>
                </span>
              </label>
            ) : null}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <p className="text-[11px] text-slate-500">
                Credentials are encrypted with AES-256-GCM before storage.
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={saving}>
                  Connect
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(signingSecretResult)}
        onClose={() => setSigningSecretResult(null)}
        title="Copy your integration signing key"
        size="md"
      >
        {signingSecretResult ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              <strong>{signingSecretResult.name}</strong> uses this key to sign
              <code className="mx-1 rounded bg-slate-100 px-1">x-indnet-signature</code>
              headers. The full key is shown once; store it in the receiving endpoint now.
            </p>
            <Input
              label="Signing key"
              value={signingSecretResult.secret}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={copySigningSecret}
                leftIcon={<Copy className="h-4 w-4" />}
              >
                Copy key
              </Button>
              <Button variant="primary" onClick={() => setSigningSecretResult(null)}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}
