'use client';

import React, { useEffect, useState } from 'react';
import {
  Webhook,
  Plus,
  Send,
  RotateCw,
  Trash2,
  RefreshCw,
  Copy,
  CheckCircle2,
  AlertCircle,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

export default function WebhooksPage() {
  const [summary, setSummary] = useState<any>(null);
  const [endpoints, setEndpoints] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'endpoints' | 'deliveries'>('endpoints');
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    url: '',
    description: '',
    events: ['*'] as string[],
  });

  const fetchAll = async () => {
    const [sumRes, epRes, delRes, topRes] = await Promise.allSettled([
      apiGet<any>('/private/webhooks/summary'),
      apiGet<any[]>('/private/webhooks/endpoints'),
      apiGet<any[]>('/private/webhooks/deliveries', { limit: 100 }),
      apiGet<{ topics: string[] }>('/private/webhooks/topics'),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (epRes.status === 'fulfilled' && Array.isArray(epRes.value)) setEndpoints(epRes.value);
    if (delRes.status === 'fulfilled' && Array.isArray(delRes.value)) setDeliveries(delRes.value);
    if (topRes.status === 'fulfilled' && Array.isArray(topRes.value?.topics)) setTopics(topRes.value.topics);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const toggleTopic = (topic: string) => {
    if (topic === '*') {
      setForm({ ...form, events: ['*'] });
      return;
    }
    const base = form.events.filter((t) => t !== '*');
    const next = base.includes(topic)
      ? base.filter((t) => t !== topic)
      : [...base, topic];
    setForm({ ...form, events: next.length ? next : ['*'] });
  };

  const createEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiPost<any>('/private/webhooks/endpoints', {
        name: form.name.trim(),
        url: form.url.trim(),
        description: form.description.trim() || undefined,
        events: form.events,
      });
      setRevealedSecret(created.signing_secret || null);
      setCreateOpen(false);
      setForm({ name: '', url: '', description: '', events: ['*'] });
      toast.success('Webhook endpoint registered');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create webhook endpoint');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (ep: any) => {
    try {
      await apiPatch(`/private/webhooks/endpoints/${ep.id}`, {
        is_active: !ep.is_active,
      });
      toast.success(ep.is_active ? 'Endpoint paused' : 'Endpoint activated');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Update failed');
    }
  };

  const rotateSecret = async (ep: any) => {
    try {
      const res = await apiPost<any>(`/private/webhooks/endpoints/${ep.id}/rotate-secret`, {});
      setRevealedSecret(res.signing_secret || null);
      toast.success('Signing secret rotated');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Secret rotation failed');
    }
  };

  const sendTest = async (ep: any) => {
    try {
      const res = await apiPost<any>(`/private/webhooks/endpoints/${ep.id}/test`, {});
      toast.success(`Test ping dispatched (${res.status || 'sent'})`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Test ping failed');
    }
  };

  const deleteEndpoint = async (ep: any) => {
    try {
      await apiDelete(`/private/webhooks/endpoints/${ep.id}`);
      toast.success('Webhook endpoint deleted');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Delete failed');
    }
  };

  const retryDelivery = async (id: string) => {
    try {
      await apiPost(`/private/webhooks/deliveries/${id}/retry`, {});
      toast.success('Delivery retried');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Retry failed');
    }
  };

  const replayDeadLetters = async () => {
    setSaving(true);
    try {
      const res = await apiPost<any>('/private/webhooks/deliveries/replay-dead-letters', {});
      toast.success(`Queued ${res.queued || 0} dead-letter deliveries for replay`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Replay failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Outbound Webhooks & Automation</h2>
          <p className="mt-1 text-sm text-text-muted">
            Subscribe external ERPs, Slack/Teams bots, and integration pipelines to real-time signed HMAC-SHA256 supply-chain events.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" isLoading={saving} onClick={() => void replayDeadLetters()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Replay Dead Letters
          </Button>
          <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Register Endpoint
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Active Endpoints</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.active_endpoints || 0} / {summary.total_endpoints || 0}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Delivered</p>
            <p className="mt-1 text-2xl font-bold text-success-700">{summary.delivered_24h || 0}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Failed / Retrying</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.failed_24h || 0}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Queued</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">{summary.pending_count || 0}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Dead-Letter Queue</p>
            <p className="mt-1 text-2xl font-bold text-danger-600">{summary.dead_letter_count || 0}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Avg. Latency (24h)</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.avg_latency_ms == null ? '—' : `${summary.avg_latency_ms}ms`}</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          onClick={() => setTab('endpoints')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'endpoints' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Webhook className="h-4 w-4" /> Endpoints ({endpoints.length})
        </button>
        <button
          onClick={() => setTab('deliveries')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'deliveries' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Send className="h-4 w-4" /> Delivery Ledger ({deliveries.length})
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'endpoints' ? (
        endpoints.length === 0 ? (
          <EmptyState
            icon={<Webhook className="h-8 w-8 text-text-light" />}
            title="No webhook endpoints configured"
            description="Register an HTTPS endpoint to stream purchase order, inbound receiving, quality NCR, and invoice events."
            action={{
              label: 'Register Endpoint',
              onClick: () => setCreateOpen(true),
            }}
          />
        ) : (
          <div className="space-y-3">
            {endpoints.map((ep) => (
              <Card key={ep.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-text">{ep.name}</h3>
                      <Badge variant={ep.is_active ? 'success' : 'default'}>
                        {ep.is_active ? 'Active' : 'Paused'}
                      </Badge>
                      <span className="text-xs font-mono text-text-muted">Secret {ep.secret_preview}</span>
                    </div>
                    <p className="text-xs font-mono text-primary-700 break-all">{ep.url}</p>
                    <p className="text-xs text-text-muted">
                      Events: {(ep.events || []).join(', ')} · Failures: {ep.failure_count || 0}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => void sendTest(ep)} leftIcon={<Send className="h-3 w-3" />}>
                      Test Ping
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void rotateSecret(ep)} leftIcon={<RotateCw className="h-3 w-3" />}>
                      Rotate Secret
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void toggleActive(ep)}>
                      {ep.is_active ? 'Pause' : 'Enable'}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void deleteEndpoint(ep)} leftIcon={<Trash2 className="h-3 w-3" />}>
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : deliveries.length === 0 ? (
        <EmptyState
          icon={<Send className="h-8 w-8 text-text-light" />}
          title="No webhook deliveries yet"
          description="Test ping an endpoint or trigger a workflow event to inspect signed delivery attempts."
        />
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">HTTP</th>
                <th className="px-4 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-right">Attempts</th>
                <th className="px-4 py-3">Next attempt</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{d.event_type}</td>
                  <td className="px-4 py-3">
                    {d.status === 'pending' ? <Badge variant="info">Queued</Badge> : getStatusBadge(d.status)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">{d.http_status ?? '—'}</td>
                  <td className="px-4 py-3 text-right text-xs">{d.duration_ms != null ? `${d.duration_ms}ms` : '—'}</td>
                  <td className="px-4 py-3 text-right">{d.attempt_count}</td>
                  <td className="px-4 py-3 text-xs text-text-muted">
                    {d.status === 'pending'
                      ? d.attempt_count > 0
                        ? 'In progress'
                        : 'Queued'
                      : d.next_attempt_at
                        ? new Date(d.next_attempt_at).toLocaleString()
                        : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-text-muted max-w-xs truncate">{d.error_message || d.response_excerpt || 'OK'}</td>
                  <td className="px-4 py-3 text-right">
                    {(d.status === 'failed' || d.status === 'dead_letter') && (
                      <Button size="sm" variant="ghost" onClick={() => void retryDelivery(d.id)}>
                        Retry
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Register Webhook Endpoint" size="lg">
        <form onSubmit={createEndpoint} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Endpoint name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="SAP / ERP Event Listener" />
            <Input label="Target HTTPS URL" required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://erp.example.com/webhooks/indnet" />
          </div>
          <Input label="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div>
            <p className="text-sm font-medium mb-2">Subscribed topics</p>
            <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto rounded-lg border border-border p-3">
              {(topics.length ? topics : ['*', 'po.created', 'inbound.received', 'quality.ncr_opened']).map((topic) => {
                const selected = form.events.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition ${
                      selected ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Register Endpoint</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!revealedSecret} onClose={() => setRevealedSecret(null)} title="Signing Secret (Copy Now)" size="sm">
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p>This HMAC-SHA256 signing secret is shown only once. Verify incoming requests using the `X-IndNet-Signature-256` header.</p>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-slate-50 p-3 font-mono text-xs break-all">
            <span>{revealedSecret}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (revealedSecret) {
                  void navigator.clipboard.writeText(revealedSecret);
                  toast.success('Copied signing secret');
                }
              }}
              leftIcon={<Copy className="h-3 w-3" />}
            >
              Copy
            </Button>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setRevealedSecret(null)} leftIcon={<CheckCircle2 className="h-4 w-4" />}>Done</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
