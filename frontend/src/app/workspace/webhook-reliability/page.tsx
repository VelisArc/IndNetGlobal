'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Mail, RefreshCw, Plus, Clock, Shield, Terminal, Activity } from 'lucide-react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';

interface WebhookRetry {
  id: string;
  endpoint_url: string;
  event_type: string;
  attempt: number;
  max_attempts: number;
  status: 'pending' | 'sent' | 'failed' | 'dead_lettered';
  next_retry_at: string;
  last_error: string;
  response_status_code: number;
  created_at: string;
}

interface DeadLetter {
  id: string;
  endpoint_url: string;
  event_type: string;
  attempts: number;
  last_error: string;
  last_response_status: number;
  status: 'pending_review' | 'replayed' | 'discarded';
  replayed_at: string | null;
  created_at: string;
}

interface Circuit {
  id: string;
  endpoint_url: string;
  state: 'closed' | 'open' | 'half_open';
  failures: number;
  successes: number;
  failure_threshold: number;
  success_threshold: number;
  timeout_seconds: number;
  opened_at: string | null;
  last_error: string;
  updated_at: string;
}

export default function WebhookReliabilityPage() {
  const [retries, setRetries] = useState<WebhookRetry[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetter[]>([]);
  const [circuits, setCircuits] = useState<Circuit[]>([]);
  const [loading, setLoading] = useState(true);
  const [openAttempt, setOpenAttempt] = useState(false);
  const [attemptForm, setAttemptForm] = useState({
    endpoint_url: '',
    event_type: '',
    payload: '{}',
    max_attempts: '5',
  });

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const [r, d, c] = await Promise.all([
        apiGet<WebhookRetry[]>('/private/webhook-reliability/retries/due?limit=50'),
        apiGet<DeadLetter[]>('/private/webhook-reliability/dead-letters'),
        apiGet<Circuit[]>('/private/webhook-reliability/circuits'),
      ]);
      setRetries(r);
      setDeadLetters(d);
      setCircuits(c);
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to load webhook reliability data');
    } finally {
      setLoading(false);
    }
  }

  async function recordAttempt() {
    try {
      const payload = JSON.parse(attemptForm.payload || '{}');
      await apiPost('/private/webhook-reliability/attempts', {
        endpoint_url: attemptForm.endpoint_url,
        event_type: attemptForm.event_type,
        payload,
        max_attempts: Number(attemptForm.max_attempts),
      });
      toast.success('Webhook attempt recorded');
      setOpenAttempt(false);
      setAttemptForm({ endpoint_url: '', event_type: '', payload: '{}', max_attempts: '5' });
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to record attempt');
    }
  }

  async function markSent(id: string) {
    try {
      await apiPost(`/private/webhook-reliability/attempts/${id}/sent`, { status: 200, body: '' });
      toast.success('Marked as sent');
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to mark sent');
    }
  }

  async function markFailed(id: string) {
    try {
      await apiPost(`/private/webhook-reliability/attempts/${id}/failed`, { error: 'manual failure', status: 500 });
      toast.success('Marked as failed');
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to mark failed');
    }
  }

  async function replay(id: string) {
    try {
      await apiPost(`/private/webhook-reliability/dead-letters/${id}/replay`);
      toast.success('Dead letter replayed');
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to replay');
    }
  }

  async function discard(id: string) {
    try {
      await apiPost(`/private/webhook-reliability/dead-letters/${id}/discard`);
      toast.success('Dead letter discarded');
      load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || 'Failed to discard');
    }
  }

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      pending: 'secondary',
      sent: 'default',
      failed: 'outline',
      dead_lettered: 'destructive',
      pending_review: 'secondary',
      replayed: 'default',
      discarded: 'outline',
    };
    return map[status] ?? 'secondary';
  };

  const circuitBadge = (state: string) => {
    const map: Record<string, string> = { closed: 'default', open: 'destructive', half_open: 'outline' };
    return map[state] ?? 'secondary';
  };

  if (loading) {
    return (
      <div className="p-6">
        <Toaster position="top-right" />
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-32" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Webhook Reliability</h1>
          <p className="text-slate-500">Retry logic, dead-letter queue, and circuit breakers for webhook delivery.</p>
        </div>
        <Button onClick={() => setOpenAttempt(true)}><Plus size={18} /> Record Attempt</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-6">
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Pending Retries</h2>
              <p className="text-xs text-slate-500">{retries.filter((r) => r.status === 'pending').length}</p>
            </div>
            <Activity size={28} className="text-slate-400" />
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Dead Letters</h2>
              <p className="text-xs text-slate-500">{deadLetters.filter((d) => d.status === 'pending_review').length}</p>
            </div>
            <Mail size={28} className="text-slate-400" />
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Open Circuits</h2>
              <p className="text-xs text-slate-500">{circuits.filter((c) => c.state === 'open').length}</p>
            </div>
            <Shield size={28} className="text-slate-400" />
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Total Endpoints</h2>
              <p className="text-xs text-slate-500">{new Set([...circuits.map((c) => c.endpoint_url)]).size}</p>
            </div>
            <Terminal size={28} className="text-slate-400" />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Retries */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-semibold">Due Retries</h2>
            <Button size="sm" onClick={load} variant="outline"><RefreshCw size={16} /></Button>
          </div>
          {retries.length === 0 ? (
            <EmptyState title="No due retries" description="All webhook deliveries are up to date." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b">
                    <th className="pb-2 pr-4 font-medium">Endpoint</th>
                    <th className="pb-2 font-medium">Event</th>
                    <th className="pb-2 font-medium">Attempt</th>
                    <th className="pb-2 font-medium">Next Retry</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {retries.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-3 text-slate-600 truncate max-w-xs">{r.endpoint_url}</td>
                      <td className="py-3 font-mono">{r.event_type}</td>
                      <td className="py-3">{r.attempt}/{r.max_attempts}</td>
                      <td className="py-3 text-slate-600 text-sm">{new Date(r.next_retry_at).toLocaleString()}</td>
                      <td className="py-3"><Badge variant={statusBadge(r.status)}>{r.status}</Badge></td>
                      <td className="py-3">
                        <div className="flex gap-1">
                          <Button size="sm" onClick={() => markSent(r.id)}>Sent</Button>
                          <Button size="sm" onClick={() => markFailed(r.id)}>Failed</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Dead letters */}
        <Card className="lg:col-span-1">
          <h2 className="font-semibold mb-4">Dead Letters</h2>
          {deadLetters.length === 0 ? (
            <EmptyState title="No dead letters" description="No failed deliveries awaiting review." />
          ) : (
            <div className="space-y-3">
              {deadLetters.map((d) => (
                <div key={d.id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-mono text-xs text-slate-600 truncate">{d.endpoint_url}</div>
                    <Badge variant={statusBadge(d.status)} className="capitalize">{d.status}</Badge>
                  </div>
                  <div className="text-xs text-slate-500 mb-2">{d.event_type}</div>
                  <div className="text-xs text-slate-600 mb-3">{d.attempts} attempts • last error: {d.last_error || 'none'}</div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => replay(d.id)}>Replay</Button>
                    <Button size="sm" variant="outline" onClick={() => discard(d.id)}>Discard</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Circuits */}
        <Card className="lg:col-span-1">
          <h2 className="font-semibold mb-4">Circuit Breakers</h2>
          {circuits.length === 0 ? (
            <EmptyState title="No circuits" description="No circuit breakers tracked yet." />
          ) : (
            <div className="space-y-3">
              {circuits.map((c) => (
                <div key={c.id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-mono text-xs text-slate-600 truncate">{c.endpoint_url}</div>
                    <Badge variant={circuitBadge(c.state)} className="capitalize">{c.state}</Badge>
                  </div>
                  <div className="text-xs text-slate-500 mb-2">{c.failures} failures / {c.successes} successes</div>
                  <div className="text-xs text-slate-600 mb-3">threshold {c.failure_threshold} • timeout {c.timeout_seconds}s</div>
                  {c.last_error && (
                    <div className="text-xs text-destructive mb-2">{c.last_error}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Record attempt modal */}
      <Modal isOpen={openAttempt} onClose={() => setOpenAttempt(false)} title="Record Webhook Attempt" size="lg">
        <form onSubmit={(e) => { e.preventDefault(); recordAttempt(); }} className="space-y-4">
          <Input label="Endpoint URL" value={attemptForm.endpoint_url} onChange={(e) => setAttemptForm({ ...attemptForm, endpoint_url: e.target.value })} placeholder="https://hooks.indnet.in/webhooks/order" required />
          <Input label="Event Type" value={attemptForm.event_type} onChange={(e) => setAttemptForm({ ...attemptForm, event_type: e.target.value })} placeholder="order.created" required />
          <Textarea label="Payload (JSON)" value={attemptForm.payload} onChange={(e) => setAttemptForm({ ...attemptForm, payload: e.target.value })} placeholder='{"order_id": "..."}' />
          <Input label="Max Attempts" type="number" value={attemptForm.max_attempts} onChange={(e) => setAttemptForm({ ...attemptForm, max_attempts: e.target.value })} />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setOpenAttempt(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
