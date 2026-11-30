'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquare, Clock, User, RefreshCw, ShieldCheck, X, ChevronRight } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type ThreadStatus = 'open' | 'resolved' | 'archived';

interface CollabWorkspace {
  id: string;
  name: string;
  description?: string | null;
  member_count: number;
  thread_count: number;
  created_at: string;
}

interface CollabThread {
  id: string;
  workspace_id?: string | null;
  title: string;
  status: ThreadStatus;
  message_count: number;
  last_message_at?: string | null;
  created_by?: string | null;
  created_at: string;
}

interface CollabMessage {
  id: string;
  thread_id: string;
  body: string;
  sender_name?: string | null;
  created_at: string;
}

interface DashboardStats {
  total_workspaces: number;
  total_threads: number;
  open_threads: number;
  total_messages: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  open: { label: 'Open', color: 'bg-blue-100 text-blue-700' },
  resolved: { label: 'Resolved', color: 'bg-emerald-100 text-emerald-700' },
  archived: { label: 'Archived', color: 'bg-slate-100 text-slate-500' },
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function CollaborationPage() {
  const [workspaces, setWorkspaces] = useState<CollabWorkspace[]>([]);
  const [threads, setThreads] = useState<CollabThread[]>([]);
  const [messages, setMessages] = useState<CollabMessage[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedThread, setSelectedThread] = useState<CollabThread | null>(null);
  const [newMessage, setNewMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [wsRes, thRes, statsRes] = await Promise.all([
        apiGet<CollabWorkspace[]>('/private/collaboration/workspaces?limit=50'),
        apiGet<CollabThread[]>('/private/collaboration/threads?limit=50'),
        apiGet<DashboardStats>('/private/collaboration/analytics'),
      ]);
      setWorkspaces(Array.isArray(wsRes) ? wsRes : []);
      setThreads(Array.isArray(thRes) ? thRes : []);
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load collaboration data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadThreadMessages = async (threadId: string) => {
    try {
      const res = await apiGet<CollabMessage[]>(`/private/collaboration/threads/${threadId}/messages?limit=50`);
      setMessages(Array.isArray(res) ? res : []);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not load messages.'));
    }
  };

  const visibleThreads = useMemo(() => {
    return [...threads].sort(
      (a, b) => new Date(b.last_message_at || b.created_at).getTime() - new Date(a.last_message_at || a.created_at).getTime(),
    );
  }, [threads]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const t of threads) tally[t.status] = (tally[t.status] || 0) + 1;
    return tally;
  }, [threads]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Collaboration</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Team workspaces, discussion threads and threaded messages for
            cross-functional coordination.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Workspaces</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_workspaces}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Threads</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_threads}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Open</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.open_threads}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Messages</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_messages}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Members</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {workspaces.reduce((sum, w) => sum + w.member_count, 0)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4">
        {/* Workspaces */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Workspaces</h2>
          </div>
          <div className="space-y-2">
            {workspaces.map((w) => (
              <div key={w.id} className="p-3 rounded border border-slate-200 bg-slate-50/50 cursor-pointer group">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900">{w.name}</div>
                  <span className="text-[10px] font-medium text-slate-500">{w.thread_count} threads</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">{w.description || 'No description'}</div>
                <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                  <User className="h-3 w-3" /> {w.member_count} members
                </div>
              </div>
            ))}
            {workspaces.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No workspaces</p>}
          </div>
        </section>

        {/* Threads */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Threads</h2>
          </div>
          <div className="space-y-2">
            {visibleThreads.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer group"
                onClick={() => {
                  setSelectedThread(t);
                  void loadThreadMessages(t.id);
                }}
              >
                <div className="flex justify-between items-start">
                  <div className="font-medium text-slate-900">{t.title}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[t.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[t.status]?.label ?? t.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {t.message_count} messages &bull; {formatDate(t.last_message_at)}
                </div>
              </div>
            ))}
            {visibleThreads.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No threads</p>}
          </div>
        </section>
      </div>

      {/* Thread detail / messages */}
      {selectedThread && (
        <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{selectedThread.title}</h2>
              <p className="text-xs text-slate-500">Thread messages</p>
            </div>
            <Button size="sm" onClick={() => setSelectedThread(null)} variant="outline" leftIcon={<X className="h-3.5 w-3.5" />}>Close</Button>
          </div>
          <div className="h-64 overflow-y-auto border border-slate-200 rounded-lg bg-slate-50 p-4 mb-3 space-y-3">
            {messages.length > 0 ? (
              messages.map((m) => (
                <div key={m.id} className="flex gap-3">
                  <User className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="flex-1">
                    <div className="text-xs font-medium text-slate-700">{m.sender_name || 'User'}</div>
                    <div className="text-sm text-slate-900 whitespace-pre-wrap">{m.body}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{formatDate(m.created_at)}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex h-full items-center justify-center">
                <p className="text-slate-400 text-xs">No messages yet</p>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Write a message…"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              disabled={!selectedThread}
            />
            <Button
              size="sm"
              disabled={!newMessage.trim() || !selectedThread}
              onClick={() => {
                toast.info('Send wired to backend in next build');
                setNewMessage('');
              }}
            >
              Send
            </Button>
          </div>
        </section>
      )}

      <p className="text-[11px] text-slate-400">
        Workspaces group related threads. Threads carry messages and a resolution
        status. Click a thread to read its conversation.
      </p>
    </div>
  );
}
