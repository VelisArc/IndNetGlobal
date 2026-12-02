'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Code,
  Database,
  List,
  PaperPlane,
  RefreshCw,
  Share2,
  Watch,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';

type Tab = 'messages' | 'schemas' | 'routing' | 'transformations' | 'dead-letters' | 'replay' | 'metrics';

interface Message {
  id: string;
  topic: string;
  status: string;
  message_type?: string;
  correlation_id?: string;
  payload?: any;
  created_at?: string;
}

interface Schema {
  id: string;
  name: string;
  version: string;
  topic?: string;
  description?: string;
  schema: any;
  created_at?: string;
}

interface RoutingRule {
  id: string;
  name: string;
  source_topic: string;
  condition?: string;
  target_topics: string[];
  action: string;
  priority?: number;
  created_at?: string;
}

interface Transformation {
  id: string;
  name: string;
  source_topic: string;
  target_topic: string;
  mapping: any;
  created_at?: string;
}

interface DeadLetter {
  id: string;
  topic: string;
  error_message?: string;
  retry_count: number;
  created_at?: string;
}

interface ReplayJob {
  id: string;
  name: string;
  source_topic: string;
  status?: string;
  created_at?: string;
}

export default function EnterpriseIntegrationBusPage() {
  const [tab, setTab] = useState<Tab>('metrics');
  const [messages, setMessages] = useState<Message[]>([]);
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [routingRules, setRoutingRules] = useState<RoutingRule[]>([]);
  const [transformations, setTransformations] = useState<Transformation[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetter[]>([]);
  const [replayJobs, setReplayJobs] = useState<ReplayJob[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [newMessage, setNewMessage] = useState<{
    topic: string;
    payload: any;
    subject?: string;
    message_type?: string;
  }>({ topic: '', payload: {}, subject: '', message_type: 'event' });

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any>('/private/eib/metrics');
      setMetrics(data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load bus metrics'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: Message[] } | Message[]>('/private/eib/messages');
      const arr = Array.isArray(data) ? data : data.items ?? [];
      setMessages(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load messages'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSchemas = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Schema[] } | Schema[]>('/private/eib/schemas');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setSchemas(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load schemas'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRoutingRules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: RoutingRule[] } | RoutingRule[]>('/private/eib/routing');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setRoutingRules(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load routing rules'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTransformations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Transformation[] } | Transformation[]>('/private/eib/transformations');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setTransformations(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load transformations'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDeadLetters = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: DeadLetter[] } | DeadLetter[]>('/private/eib/dead-letters');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setDeadLetters(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load dead letters'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReplayJobs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: ReplayJob[] } | ReplayJob[]>('/private/eib/replay');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setReplayJobs(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load replay jobs'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'metrics') loadMetrics();
    if (tab === 'messages') loadMessages();
    if (tab === 'schemas') loadSchemas();
    if (tab === 'routing') loadRoutingRules();
    if (tab === 'transformations') loadTransformations();
    if (tab === 'dead-letters') loadDeadLetters();
    if (tab === 'replay') loadReplayJobs();
  }, [tab, loadMetrics, loadMessages, loadSchemas, loadRoutingRules, loadTransformations, loadDeadLetters, loadReplayJobs]);

  const publishMessage = async () => {
    if (!newMessage.topic.trim()) return;
    setLoading(true);
    try {
      await apiPost('/private/eib/publish', {
        topic: newMessage.topic.trim(),
        payload: newMessage.payload,
        subject: newMessage.subject || undefined,
        message_type: newMessage.message_type,
      });
      setNewMessage({ topic: '', payload: {}, subject: '', message_type: 'event' });
      await loadMessages();
      await loadMetrics();
      toast.success('Message published');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to publish message'));
    } finally {
      setLoading(false);
    }
  };

  const createSchema = async () => {
    const name = window.prompt('Schema name');
    if (!name) return;
    const version = window.prompt('Version (e.g. 1.0.0)');
    if (!version) return;
    const schemaText = window.prompt('JSON schema');
    if (!schemaText) return;
    let parsed: any;
    try { parsed = JSON.parse(schemaText); } catch { toast.error('Invalid JSON schema'); return; }
    setLoading(true);
    try {
      await apiPost('/private/eib/schemas', { name, version, schema: parsed });
      await loadSchemas();
      toast.success('Schema created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create schema'));
    } finally {
      setLoading(false);
    }
  };

  const replayDeadLetter = async (id: string) => {
    if (!window.confirm('Replay this dead-lettered message?')) return;
    setLoading(true);
    try {
      await apiPost(`/private/eib/dead-letters/${id}/replay`);
      await loadDeadLetters();
      await loadMetrics();
      toast.success('Dead letter replayed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to replay dead letter'));
    } finally {
      setLoading(false);
    }
  };

  const STATUS_VARIANT = (status: string) => {
    switch (status) {
      case 'published': return 'success';
      case 'failed': return 'destructive';
      case 'pending': return 'default';
      default: return 'outline';
    }
  };

  const totalPublished = useMemo(() =>
    messages.filter(m => m.status === 'published').length, [messages]);
  const totalFailed = useMemo(() =>
    messages.filter(m => m.status === 'failed').length, [messages]);

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Enterprise Integration Bus"
        description="Publish messages, manage schemas, routing rules, transformations, dead-letter replay and bus metrics"
        actions={
          <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>
            Metrics
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Messages</p>
              <h2 className="text-2xl font-bold text-slate-900">{messages.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Watch size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Published</p>
              <h2 className="text-2xl font-bold text-slate-900">{totalPublished}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
              <PaperPlane size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Failed</p>
              <h2 className="text-2xl font-bold text-slate-900">{totalFailed}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <AlertTriangle size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Dead Letters</p>
              <h2 className="text-2xl font-bold text-slate-900">{deadLetters.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Database size={20} />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 mb-4">
        {(['metrics', 'messages', 'schemas', 'routing', 'transformations', 'dead-letters', 'replay'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? 'border-b-2 border-indigo-600 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'metrics' ? 'Metrics' : t === 'messages' ? 'Messages' : t === 'schemas' ? 'Schemas' : t === 'routing' ? 'Routing' : t === 'transformations' ? 'Transformations' : t === 'dead-letters' ? 'Dead Letters' : 'Replay'}
          </button>
        ))}
      </div>

      {/* Metrics Tab */}
      {tab === 'metrics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Messages Published</h3>
              <p className="text-2xl font-bold text-slate-900">{totalPublished}</p>
              <p className="text-xs text-slate-500 mt-2">Successfully published messages</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Messages Failed</h3>
              <p className="text-2xl font-bold text-slate-900">{totalFailed}</p>
              <p className="text-xs text-slate-500 mt-2">Failed delivery attempts</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Dead Letters</h3>
              <p className="text-2xl font-bold text-slate-900">{deadLetters.length}</p>
              <p className="text-xs text-slate-500 mt-2">Messages awaiting replay</p>
            </Card>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={loadMetrics} loading={loading} variant="outline" size="sm">Refresh Metrics</Button>
            <Button variant="outline" size="sm" onClick={() => setTab('messages')}>View Messages</Button>
          </div>
        </div>
      )}

      {/* Messages Tab */}
      {tab === 'messages' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input placeholder="Topic" value={newMessage.topic} onChange={(e) => setNewMessage({ ...newMessage, topic: e.target.value })} />
              <Input placeholder="Subject" value={newMessage.subject || ''} onChange={(e) => setNewMessage({ ...newMessage, subject: e.target.value })} />
              <Textarea placeholder="Payload (JSON)" className="h-24" value={typeof newMessage.payload === 'string' ? newMessage.payload : JSON.stringify(newMessage.payload, null, 2)} onChange={(e) => { try { setNewMessage({ ...newMessage, payload: JSON.parse(e.target.value) }); } catch { /* keep raw */ } }} />
            </div>
            <Button onClick={publishMessage} loading={loading}>Publish</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Type</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<PaperPlane className="h-6 w-6" />} title="No messages" description="Publish your first integration message to the enterprise bus." />
                    </td>
                  </tr>
                ) : (
                  messages.map((m) => (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{m.topic}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(m.status)}>{m.status}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{m.message_type || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{m.created_at ? new Date(m.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Schemas Tab */}
      {tab === 'schemas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Message Schemas</h3>
            <Button variant="outline" size="sm" onClick={createSchema}>Create Schema</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Version</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {schemas.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Code className="h-6 w-6" />} title="No schemas" description="Define JSON schemas to validate messages on the bus." />
                    </td>
                  </tr>
                ) : (
                  schemas.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{s.name}</td>
                      <td className="p-3 text-xs text-slate-600">{s.version}</td>
                      <td className="p-3 text-xs text-slate-600">{s.topic || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{s.created_at ? new Date(s.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Routing Tab */}
      {tab === 'routing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Routing Rules</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Source Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Target Topics</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Action</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Priority</th>
                </tr>
              </thead>
              <tbody>
                {routingRules.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Share2 className="h-6 w-6" />} title="No routing rules" description="Route messages between topics based on conditions." />
                    </td>
                  </tr>
                ) : (
                  routingRules.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{r.name}</td>
                      <td className="p-3 text-xs text-slate-600">{r.source_topic}</td>
                      <td className="p-3 text-xs text-slate-600">{r.target_topics.join(', ')}</td>
                      <td className="p-3 text-xs text-slate-600">{r.action}</td>
                      <td className="p-3 text-xs text-slate-600">{r.priority || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transformations Tab */}
      {tab === 'transformations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Transformations</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Source Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Target Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {transformations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Code className="h-6 w-6" />} title="No transformations" description="Transform message payloads between topics." />
                    </td>
                  </tr>
                ) : (
                  transformations.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{t.name}</td>
                      <td className="p-3 text-xs text-slate-600">{t.source_topic}</td>
                      <td className="p-3 text-xs text-slate-600">{t.target_topic}</td>
                      <td className="p-3 text-xs text-slate-500">{t.created_at ? new Date(t.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dead Letters Tab */}
      {tab === 'dead-letters' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Dead Letters</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Error</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Retries</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                  <th className="p-3 text-right text-xs font-semibold text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody>
                {deadLetters.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Database className="h-6 w-6" />} title="No dead letters" description="Failed messages land here for inspection and replay." />
                    </td>
                  </tr>
                ) : (
                  deadLetters.map((d) => (
                    <tr key={d.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{d.topic}</td>
                      <td className="p-3 text-xs text-slate-600">{d.error_message || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{d.retry_count}</td>
                      <td className="p-3 text-xs text-slate-500">{d.created_at ? new Date(d.created_at).toLocaleDateString() : '-'}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" onClick={() => replayDeadLetter(d.id)}>Replay</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Replay Tab */}
      {tab === 'replay' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Replay Jobs</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Source Topic</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {replayJobs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<RefreshCw className="h-6 w-6" />} title="No replay jobs" description="Replay historical messages from a source topic." />
                    </td>
                  </tr>
                ) : (
                  replayJobs.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{r.name}</td>
                      <td className="p-3 text-xs text-slate-600">{r.source_topic}</td>
                      <td className="p-3 text-xs text-slate-600">{r.status || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{r.created_at ? new Date(r.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
