'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Brain,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Code2,
  LayoutTemplate,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';

const BASE = '/private/ai-agent-orchestration';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'agents' | 'executions' | 'workflows' | 'conversations' | 'memories' | 'tools' | 'templates' | 'analytics';

interface Agent {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  capabilities?: string[];
  version?: string;
  executionCount?: number;
  successCount?: number;
  errorCount?: number;
  averageExecutionTimeMs?: number;
  totalCostUsd?: number;
  lastExecutedAt?: string;
  createdAt: string;
}

interface Execution {
  id: string;
  agentId: string;
  status: string;
  trigger?: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  executionTimeMs?: number;
  costUsd?: number;
  tokenUsage?: Record<string, number>;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

interface WorkflowRecord { id: string; agentId: string; name: string; description?: string; status: string; version?: string; executionCount?: number; successCount?: number }
interface Conversation { id: string; agentId: string; title?: string; status: string; messageCount?: number; totalTokens?: number; totalCostUsd?: number; lastMessageAt?: string; createdAt: string }
interface Message { id: string; conversationId: string; role: string; content: string; createdAt: string }
interface Memory { id: string; agentId: string; type: string; content: string; importance?: number; accessCount?: number; createdAt: string }
interface Tool { id: string; agentId: string; name: string; description?: string; type: string; enabled: boolean; usageCount?: number }
interface Template { id: string; name: string; description?: string; category: string; agentType: string; isPublic: boolean; usageCount?: number; rating?: number }
interface AnalyticsRow { id: string; agentId: string; date: string; executionCount: number; successCount: number; errorCount: number; totalTokens: number; totalCostUsd: number }

const BADGE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  deployed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border border-amber-200',
  queued: 'bg-amber-50 text-amber-700 border border-amber-200',
  paused: 'bg-amber-50 text-amber-700 border border-amber-200',
  inactive: 'bg-slate-100 text-slate-600 border border-slate-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  deprecated: 'bg-slate-100 text-slate-600 border border-slate-200',
  running: 'bg-blue-50 text-blue-700 border border-blue-200',
  training: 'bg-blue-50 text-blue-700 border border-blue-200',
  failed: 'bg-rose-50 text-rose-700 border border-rose-200',
  error: 'bg-rose-50 text-rose-700 border border-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 border border-slate-200',
  timeout: 'bg-rose-50 text-rose-700 border border-rose-200',
  new: 'bg-sky-50 text-sky-700 border border-sky-200',
  in_progress: 'bg-blue-50 text-blue-700 border border-blue-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toFixed(4)}`;

function Badge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${BADGE[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}
const inputClass = 'w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400';

function Dialog({ title, onClose, onSubmit, busy, children }: { title: string; onClose: () => void; onSubmit: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{title}</h2><button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={onSubmit} disabled={busy}>{busy ? <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
        </div>
      </div>
    </div>
  );
}

export default function AiAgentOrchestrationPage() {
  const [tab, setTab] = useState<TabId>('agents');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState<'agent' | 'workflow' | 'memory' | 'tool' | 'conversation' | 'template' | false>(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [selected, setSelected] = useState<Agent | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [executeText, setExecuteText] = useState('What can you help me with?');
  const [lastExecution, setLastExecution] = useState<Execution | null>(null);
  const [messageText, setMessageText] = useState('');
  const [memorySearch, setMemorySearch] = useState('');

  const [agentForm, setAgentForm] = useState({ name: '', description: '', type: 'chat', systemPrompt: '', model: 'gpt-4o-mini', temperature: '0.7' });
  const [workflowForm, setWorkflowForm] = useState({ name: '', description: '', steps: '[{"type":"prompt","content":"Summarise the input"}]' });
  const [memoryForm, setMemoryForm] = useState({ type: 'long_term', content: '', importance: '0.5' });
  const [toolForm, setToolForm] = useState({ name: '', description: '', type: 'function', configuration: '{}' });
  const [conversationForm, setConversationForm] = useState({ title: '', agentId: '' });
  const [templateForm, setTemplateForm] = useState({ name: '', description: '', category: 'general', agentType: 'chat', isPublic: false });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet<{ data: Agent[] }>(`${BASE}/agents?page=1&limit=50`),
        apiGet<{ data: Execution[] }>(`${BASE}/executions?page=1&limit=50`),
        apiGet<{ data: Conversation[] }>(`${BASE}/conversations?page=1&limit=50`),
        apiGet<Template[]>(`${BASE}/templates`),
        apiGet<{ data: AnalyticsRow[] }>(`${BASE}/analytics`),
      ]);
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      setAgents(pick(0, { data: [] }).data ?? []);
      setExecutions(pick(1, { data: [] }).data ?? []);
      setConversations(pick(2, { data: [] }).data ?? []);
      setTemplates(pick<Template[]>(3, []));
      setAnalytics(pick(4, { data: [] }).data ?? []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load agent workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadAgentChildren = useCallback(async (agent: Agent) => {
    setSelected(agent);
    setMemories([]); setTools([]); setWorkflows([]);
    try {
      const [w, m, t] = await Promise.allSettled([
        apiGet<WorkflowRecord[]>(`${BASE}/agents/${agent.id}/workflows`),
        apiGet<Memory[]>(`${BASE}/agents/${agent.id}/memories`),
        apiGet<Tool[]>(`${BASE}/agents/${agent.id}/tools`),
      ]);
      if (w.status === 'fulfilled') setWorkflows(Array.isArray(w.value) ? w.value : ((w.value as any)?.data ?? []));
      if (m.status === 'fulfilled') setMemories(Array.isArray(m.value) ? m.value : ((m.value as any)?.data ?? []));
      if (t.status === 'fulfilled') setTools(Array.isArray(t.value) ? t.value : ((t.value as any)?.data ?? []));
    } catch { /* degrade gracefully */ }
  }, []);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      const result = await work();
      if (result && typeof result === 'object') {
        if ('status' in result && 'agentId' in result) setLastExecution(result as Execution);
        else setDetail(result);
      }
      toast.success(success);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    } finally {
      setBusyId(null);
    }
  };

  const submitCreate = async () => {
    setCreateBusy(true);
    try {
      if (createOpen === 'agent') {
        await apiPost(`${BASE}/agents`, {
          organizationId: orgId(),
          name: agentForm.name,
          description: agentForm.description || undefined,
          type: agentForm.type,
          configuration: { model: agentForm.model, temperature: Number(agentForm.temperature), maxTokens: 4096, topP: 1, frequencyPenalty: 0, presencePenalty: 0, systemPrompt: agentForm.systemPrompt },
        });
      } else if (createOpen === 'workflow' && selected) {
        await apiPost(`${BASE}/agents/${selected.id}/workflows`, { name: workflowForm.name, description: workflowForm.description || undefined, definition: JSON.parse(workflowForm.steps) });
      } else if (createOpen === 'memory' && selected) {
        await apiPost(`${BASE}/agents/${selected.id}/memories`, { type: memoryForm.type, content: memoryForm.content, importance: Number(memoryForm.importance) });
      } else if (createOpen === 'tool' && selected) {
        await apiPost(`${BASE}/agents/${selected.id}/tools`, { name: toolForm.name, description: toolForm.description || undefined, type: toolForm.type, configuration: JSON.parse(toolForm.configuration) });
      } else if (createOpen === 'conversation') {
        await apiPost(`${BASE}/conversations`, { title: conversationForm.title || undefined, agentId: conversationForm.agentId || undefined });
      } else if (createOpen === 'template') {
        await apiPost(`${BASE}/templates`, { name: templateForm.name, description: templateForm.description || undefined, category: templateForm.category, agentType: templateForm.agentType, isPublic: templateForm.isPublic });
      }
      toast.success('Created successfully');
      setCreateOpen(false);
      await load();
      if (selected) await loadAgentChildren(selected);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not save record'));
    } finally {
      setCreateBusy(false);
    }
  };

  const tabs = useMemo(() => [
    { id: 'agents', label: 'Agents', count: agents.length },
    { id: 'executions', label: 'Executions', count: executions.length },
    { id: 'workflows', label: 'Workflows' },
    { id: 'conversations', label: 'Conversations', count: conversations.length },
    { id: 'memories', label: 'Memories' },
    { id: 'tools', label: 'Tools' },
    { id: 'templates', label: 'Templates', count: templates.length },
    { id: 'analytics', label: 'Analytics' },
  ], [agents.length, executions.length, conversations.length, templates.length]);

  const visibleAgents = agents.filter((a) => `${a.name} ${a.description ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const childScoped = ['workflows', 'memories', 'tools'].includes(tab);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AI Agent Orchestration</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Define agents with models, tools, memory and guardrails; execute them, run workflows,
            inspect conversations, search long-term memory and track cost and quality analytics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          <Button size="sm" onClick={() => setCreateOpen(childScoped ? tab === 'workflows' ? 'workflow' : tab === 'memories' ? 'memory' : 'tool' : tab === 'conversations' ? 'conversation' : tab === 'templates' ? 'template' : 'agent')}
            disabled={childScoped && !selected} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            New {humanize(tab).replace(/s$/, '')}
          </Button>
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {childScoped && !selected && <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">Select an agent from the Agents tab first.</div>}

          {tab === 'agents' && (
            <div className="space-y-3">
              <div className="relative"><Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" /><input className={inputClass + ' w-64 pl-7'} placeholder="Search agents" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
              {visibleAgents.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No agents found.</div> : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleAgents.map((a) => (
                    <Card key={a.id}>
                      <button type="button" className="w-full p-4 text-left" onClick={() => void loadAgentChildren(a)}>
                        <div className="mb-2 flex flex-wrap gap-2"><Badge value={a.status} /><Badge value={a.type} /></div>
                        <h3 className="text-sm font-semibold text-slate-900">{a.name}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{a.description || 'No description'}</p>
                        <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-slate-400">
                          <span className="flex items-center gap-1"><Activity className="h-3 w-3" /> {a.executionCount ?? 0} runs</span>
                          <span className="flex items-center gap-1"><CircleDollarSign className="h-3 w-3" /> {money(a.totalCostUsd)}</span>
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {Math.round(a.averageExecutionTimeMs ?? 0)}ms</span>
                        </div>
                      </button>
                      <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3">
                        <Button size="sm" variant="outline" disabled={busyId === a.id} onClick={() => void runAction(a.id, () => apiPost(`${BASE}/agents/${a.id}/activate`), 'Agent activated')} leftIcon={<Sparkles className="h-3.5 w-3.5" />}>Activate</Button>
                        <Button size="sm" variant="outline" disabled={busyId === a.id} onClick={() => void runAction(a.id, () => apiPost(`${BASE}/agents/${a.id}/deactivate`), 'Agent deactivated')}>Deactivate</Button>
                        <Button size="sm" variant="outline" disabled={busyId === a.id} onClick={() => void runAction(a.id, () => apiDelete(`${BASE}/agents/${a.id}`), 'Agent deleted')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}

              {selected && (
                <Card>
                  <CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">Execute {selected.name}</CardTitle><button type="button" onClick={() => setSelected(null)} className="text-slate-400" aria-label="Close"><X className="h-4 w-4" /></button></div></CardHeader>
                  <CardContent className="space-y-3 p-4 pt-0">
                    <Field label="Prompt"><textarea className={inputClass + ' h-24'} value={executeText} onChange={(e) => setExecuteText(e.target.value)} /></Field>
                    <Button size="sm" disabled={busyId === selected.id || !executeText.trim()} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/agents/${selected.id}/execute`, {
                      messages: [{ role: 'user', content: executeText }], context: {}, parameters: {},
                    }), 'Agent executed')} leftIcon={<Play className="h-3.5 w-3.5" />}>Execute agent</Button>
                    {lastExecution && <pre className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 text-[11px] font-mono text-slate-700">{JSON.stringify(lastExecution, null, 2)}</pre>}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {tab === 'executions' && (
            executions.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No executions yet. Execute an agent to see runs here.</div> : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {executions.map((e) => (
                  <article key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(e)}><div className="mb-1 flex gap-2"><Badge value={e.status} />{e.trigger && <Badge value={e.trigger} />}</div><p className="text-sm font-semibold text-slate-900">{e.id}</p><p className="mt-1 text-xs text-slate-500">{humanize(e.trigger)} · {e.executionTimeMs ?? 0}ms · {money(e.costUsd)} · {formatDate(e.createdAt)}</p></button>
                    {e.error && <span className="text-xs text-rose-600">{e.error}</span>}
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'workflows' && selected && (
            <div className="space-y-3">
              <div className="flex items-center justify-between"><p className="text-xs text-slate-500">Workflows for <strong className="text-slate-800">{selected.name}</strong></p><Button size="sm" variant="outline" onClick={() => setCreateOpen('workflow')} leftIcon={<Plus className="h-3.5 w-3.5" />}>New workflow</Button></div>
              {workflows.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No workflows defined.</div> : workflows.map((w) => (
                <article key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(w)}><div className="mb-1 flex gap-2"><Badge value={w.status} />{w.version && <span className="text-[10px] text-slate-400">v{w.version}</span>}</div><p className="text-sm font-semibold text-slate-900">{w.name}</p><p className="mt-1 text-xs text-slate-500">{w.description || 'No description'} · {w.executionCount ?? 0} runs, {w.successCount ?? 0} successful</p></button>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={busyId === w.id} onClick={() => void runAction(w.id, () => apiPost(`${BASE}/workflows/${w.id}/execute`, { input: {} }), 'Workflow executed')} leftIcon={<Play className="h-3.5 w-3.5" />}>Run</Button>
                    <Button size="sm" variant="outline" disabled={busyId === w.id} onClick={() => void runAction(w.id, () => apiDelete(`${BASE}/workflows/${w.id}`), 'Workflow deleted')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === 'conversations' && (
            <div className="space-y-3">
              <div className="flex justify-end"><Button size="sm" onClick={() => setCreateOpen('conversation')} leftIcon={<Plus className="h-3.5 w-3.5" />}>New conversation</Button></div>
              {conversations.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No conversations yet.</div> : conversations.map((c) => (
                <article key={c.id} className="rounded-lg border border-slate-200 bg-white p-4">
                  <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => void runAction(c.id, async () => {
                    const res = await apiGet<{ data: Message[] }>(`${BASE}/conversations/${c.id}/messages`);
                    setMessages(res?.data ?? []);
                    return c;
                  }, 'Conversation loaded')}><div><div className="mb-1 flex gap-2"><Badge value={c.status} /></div><p className="text-sm font-semibold text-slate-900">{c.title || 'Untitled conversation'}</p><p className="mt-1 text-xs text-slate-500">{c.messageCount ?? 0} messages · {c.totalTokens ?? 0} tokens · {money(c.totalCostUsd)} · {formatDate(c.lastMessageAt)}</p></div><ChevronRight className="h-4 w-4 text-slate-400" /></button>
                  {messages.length > 0 && <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    {messages.slice(-8).map((m) => <div key={m.id} className={`max-w-[80%] rounded p-2 text-xs ${m.role === 'user' ? 'ml-auto bg-slate-100 text-slate-800' : 'bg-sky-50 text-slate-700'}`}><span className="mr-2 text-[10px] font-semibold uppercase text-slate-400">{m.role}</span>{m.content}</div>)}
                    <div className="flex gap-2 pt-2"><input className={inputClass} placeholder="Send a message" value={messageText} onChange={(e) => setMessageText(e.target.value)} /><Button size="sm" disabled={!messageText.trim() || busyId === c.id} onClick={() => void runAction(c.id, () => apiPost(`${BASE}/conversations/${c.id}/messages`, { role: 'user', content: messageText }).then(() => setMessageText('')), 'Message sent')} leftIcon={<Send className="h-3.5 w-3.5" />}>Send</Button></div>
                  </div>}
                </article>
              ))}
            </div>
          )}

          {tab === 'memories' && selected && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Memories for <strong className="text-slate-800">{selected.name}</strong></p><div className="flex gap-2"><input className={inputClass + ' w-56'} placeholder="Search memories" value={memorySearch} onChange={(e) => setMemorySearch(e.target.value)} /><Button size="sm" variant="outline" disabled={!memorySearch.trim()} onClick={() => void runAction('search', async () => {
                const res = await apiGet<Memory[]>(`${BASE}/agents/${selected.id}/memories/search?q=${encodeURIComponent(memorySearch)}`);
                setMemories(Array.isArray(res) ? res : ((res as any)?.data ?? []));
              }, 'Search complete')} leftIcon={<Search className="h-3.5 w-3.5" />}>Search</Button><Button size="sm" onClick={() => setCreateOpen('memory')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add memory</Button></div></div>
              {memories.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No memories recorded.</div> : memories.map((m) => (
                <article key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"><div className="min-w-0 flex-1"><Badge value={m.type} /><p className="mt-1 text-sm text-slate-700">{m.content}</p><p className="mt-1 text-[10px] text-slate-400">importance {m.importance ?? 0} · accessed {m.accessCount ?? 0} times · {formatDate(m.createdAt)}</p></div></article>
              ))}
            </div>
          )}

          {tab === 'tools' && selected && (
            <div className="space-y-3">
              <div className="flex justify-end"><Button size="sm" onClick={() => setCreateOpen('tool')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Register tool</Button></div>
              {tools.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No tools registered for this agent.</div> : tools.map((t) => (
                <article key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"><div><div className="mb-1 flex gap-2"><Badge value={t.enabled ? 'active' : 'inactive'} /><Badge value={t.type} /></div><p className="text-sm font-semibold text-slate-900">{t.name}</p><p className="mt-1 text-xs text-slate-500">{t.description || 'No description'} · {t.usageCount ?? 0} uses</p></div><Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, () => apiPut(`${BASE}/agents/${selected.id}/tools/${t.id}`, { enabled: !t.enabled }), 'Tool toggled')}>{t.enabled ? 'Disable' : 'Enable'}</Button></article>
              ))}
            </div>
          )}

          {tab === 'templates' && (
            templates.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No templates yet.</div> : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {templates.map((t) => (
                  <Card key={t.id}><button type="button" className="w-full p-4 text-left" onClick={() => setDetail(t)}><div className="mb-2 flex gap-2"><Badge value={t.category} />{t.isPublic && <Badge value="active" />}</div><h3 className="text-sm font-semibold text-slate-900">{t.name}</h3><p className="mt-1 text-xs text-slate-500">{t.description || 'No description'}</p><p className="mt-2 text-[10px] text-slate-400">{t.usageCount ?? 0} uses · rating {t.rating ?? '—'}</p></button>
                    <div className="border-t border-slate-100 px-4 py-3"><Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, () => apiPost(`${BASE}/templates/${t.id}/use`, {}), 'Agent created from template')} leftIcon={<LayoutTemplate className="h-3.5 w-3.5" />}>Use template</Button></div>
                  </Card>
                ))}
              </div>
            )
          )}

          {tab === 'analytics' && (
            analytics.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No analytics recorded.</div> : (
              <Card><CardHeader className="p-4"><CardTitle className="text-sm">Agent usage & cost</CardTitle></CardHeader><CardContent className="p-4 pt-0"><div className="space-y-1">{analytics.map((a) => <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-xs last:border-0"><span className="text-slate-500">{formatDate(a.date)} · agent {a.agentId.slice(0, 8)}</span><span className="text-slate-700">{a.executionCount} runs · {a.successCount} ok · {a.errorCount} failed · {a.totalTokens} tokens · {money(a.totalCostUsd)}</span></div>)}</div></CardContent></Card>
            )
          )}
        </>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm" onClick={() => setDetail(null)}>
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between"><h2 className="text-base font-semibold text-slate-900">{detail.name || detail.title || 'Record detail'}</h2><button type="button" onClick={() => setDetail(null)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
            <pre className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 text-[11px] font-mono text-slate-700">{JSON.stringify(detail, null, 2)}</pre>
          </div>
        </div>
      )}

      {createOpen && (
        <Dialog title={`New ${humanize(createOpen)}`} onClose={() => setCreateOpen(false)} onSubmit={() => void submitCreate()} busy={createBusy}>
          {createOpen === 'agent' && <>
            <Field label="Name"><input className={inputClass} value={agentForm.name} onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={agentForm.description} onChange={(e) => setAgentForm({ ...agentForm, description: e.target.value })} /></Field>
            <Field label="Type"><select className={inputClass} value={agentForm.type} onChange={(e) => setAgentForm({ ...agentForm, type: e.target.value })}>{['chat', 'task', 'workflow', 'analysis', 'code', 'research', 'automation', 'specialist'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Model"><input className={inputClass} value={agentForm.model} onChange={(e) => setAgentForm({ ...agentForm, model: e.target.value })} /></Field>
            <Field label="Temperature"><input className={inputClass} type="number" min="0" max="2" step="0.1" value={agentForm.temperature} onChange={(e) => setAgentForm({ ...agentForm, temperature: e.target.value })} /></Field>
            <Field label="System prompt"><textarea className={inputClass + ' h-24'} value={agentForm.systemPrompt} onChange={(e) => setAgentForm({ ...agentForm, systemPrompt: e.target.value })} /></Field>
          </>}
          {createOpen === 'workflow' && <>
            <Field label="Name"><input className={inputClass} value={workflowForm.name} onChange={(e) => setWorkflowForm({ ...workflowForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={workflowForm.description} onChange={(e) => setWorkflowForm({ ...workflowForm, description: e.target.value })} /></Field>
            <Field label="Steps (JSON)"><textarea className={inputClass + ' h-28 font-mono text-xs'} value={workflowForm.steps} onChange={(e) => setWorkflowForm({ ...workflowForm, steps: e.target.value })} /></Field>
          </>}
          {createOpen === 'memory' && <>
            <Field label="Type"><select className={inputClass} value={memoryForm.type} onChange={(e) => setMemoryForm({ ...memoryForm, type: e.target.value })}>{['short_term', 'long_term', 'episodic', 'semantic', 'procedural', 'working'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Content"><textarea className={inputClass + ' h-24'} value={memoryForm.content} onChange={(e) => setMemoryForm({ ...memoryForm, content: e.target.value })} /></Field>
            <Field label="Importance"><input className={inputClass} type="number" min="0" max="1" step="0.1" value={memoryForm.importance} onChange={(e) => setMemoryForm({ ...memoryForm, importance: e.target.value })} /></Field>
          </>}
          {createOpen === 'tool' && <>
            <Field label="Name"><input className={inputClass} value={toolForm.name} onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={toolForm.description} onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })} /></Field>
            <Field label="Type"><select className={inputClass} value={toolForm.type} onChange={(e) => setToolForm({ ...toolForm, type: e.target.value })}>{['function', 'api', 'mcp', 'webhook', 'builtin'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Configuration (JSON)"><textarea className={inputClass + ' h-24 font-mono text-xs'} value={toolForm.configuration} onChange={(e) => setToolForm({ ...toolForm, configuration: e.target.value })} /></Field>
          </>}
          {createOpen === 'conversation' && <>
            <Field label="Title"><input className={inputClass} value={conversationForm.title} onChange={(e) => setConversationForm({ ...conversationForm, title: e.target.value })} /></Field>
            <Field label="Agent"><select className={inputClass} value={conversationForm.agentId} onChange={(e) => setConversationForm({ ...conversationForm, agentId: e.target.value })}><option value="">No agent</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          </>}
          {createOpen === 'template' && <>
            <Field label="Name"><input className={inputClass} value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={templateForm.description} onChange={(e) => setTemplateForm({ ...templateForm, description: e.target.value })} /></Field>
            <Field label="Category"><input className={inputClass} value={templateForm.category} onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })} /></Field>
            <Field label="Agent type"><select className={inputClass} value={templateForm.agentType} onChange={(e) => setTemplateForm({ ...templateForm, agentType: e.target.value })}>{['chat', 'task', 'workflow', 'analysis', 'code', 'research'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={templateForm.isPublic} onChange={(e) => setTemplateForm({ ...templateForm, isPublic: e.target.checked })} />Public template</label>
          </>}
        </Dialog>
      )}

      <p className="text-[11px] text-slate-400">
        Agent execution records the prompt, token usage, tool calls, latency and cost for every run.
        Workflows chain steps, conversations retain message history, and memory stores reusable context.
      </p>
    </div>
  );
}
