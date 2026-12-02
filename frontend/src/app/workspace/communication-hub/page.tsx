'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageSquare,
  Mail,
  Phone,
  Globe,
  Radio,
  Users,
  MessageCircle,
  Inbox,
  RefreshCw,
  Send,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  StickyNote,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiPut, apiErrorMessage } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface CommChannel {
  id: string;
  channel_code: string;
  name: string;
  channel_type: string;
  address: string;
  status: string;
  first_response_minutes: number;
  window_start_hour: number;
  window_end_hour: number;
}

interface CommContact {
  id: string;
  display_name: string;
  primary_email: string;
  primary_phone: string;
  company_name: string;
  engagement_score: number;
  open_conversations: number;
  sla_breaches: number;
  do_not_disturb: boolean;
  status: string;
}

interface CommConversation {
  id: string;
  conversation_number: string;
  channel_name: string;
  contact_name: string;
  subject: string;
  state: string;
  priority: string;
  assigned_to: string | null;
  assigned_to_name: string;
  message_count: number;
  sla_breached: boolean;
  first_responded_at: string | null;
  last_message_at: string | null;
}

interface CommMessage {
  id: string;
  direction: string;
  author: string;
  body: string;
  status: string;
  is_internal_note: boolean;
  created_at: string;
}

interface ChannelAnalyticsRow {
  channel_code: string;
  name: string;
  channel_type: string;
  status: string;
  conversations: number;
  open: number;
  breached: number;
  compliance_pct: number;
  sla_target_minutes: number;
  messages: number;
}

const CHANNEL_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  email: Mail,
  whatsapp: MessageCircle,
  sms: Phone,
  voice: Phone,
  web_chat: MessageSquare,
  portal: Globe,
  social: Radio,
};

const PRIORITY_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  low: 'outline',
  normal: 'secondary',
  high: 'default',
  urgent: 'destructive',
};

const STATE_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  open: 'default',
  pending: 'secondary',
  escalated: 'destructive',
  resolved: 'outline',
  closed: 'outline',
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

export default function CommunicationHubPage() {
  const [channels, setChannels] = useState<CommChannel[]>([]);
  const [contacts, setContacts] = useState<CommContact[]>([]);
  const [conversations, setConversations] = useState<CommConversation[]>([]);
  const [analytics, setAnalytics] = useState<{ channels: ChannelAnalyticsRow[]; totals: Record<string, number> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState('');
  const [breachedOnly, setBreachedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<{ conversation: CommConversation; messages: CommMessage[] } | null>(null);
  const [reply, setReply] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (stateFilter) query.set('state', stateFilter);
      if (breachedOnly) query.set('breached_only', 'true');
      query.set('limit', '100');

      const [channelRows, contactRows, conversationRows, analyticsRow] = await Promise.all([
        apiGet<CommChannel[]>('/private/communication-hub/channels'),
        apiGet<CommContact[]>('/private/communication-hub/contacts'),
        apiGet<CommConversation[]>(`/private/communication-hub/conversations?${query.toString()}`),
        apiGet<any>('/private/communication-hub/analytics/channels').catch(() => null),
      ]);
      setChannels(Array.isArray(channelRows) ? channelRows : []);
      setContacts(Array.isArray(contactRows) ? contactRows : []);
      setConversations(Array.isArray(conversationRows) ? conversationRows : []);
      setAnalytics(analyticsRow ?? null);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load the communication hub'));
    } finally {
      setLoading(false);
    }
  }, [stateFilter, breachedOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const openThread = useCallback(async (id: string) => {
    setSelectedId(id);
    try {
      const data = await apiGet<{ conversation: CommConversation; messages: CommMessage[] }>(
        `/private/communication-hub/conversations/${id}`,
      );
      setThread(data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load the conversation'));
    }
  }, []);

  const sendReply = useCallback(async () => {
    if (!selectedId || !reply.trim()) return;
    setSending(true);
    try {
      await apiPost(`/private/communication-hub/conversations/${selectedId}/replies`, {
        body: reply,
        is_internal_note: internalNote,
      });
      toast.success(internalNote ? 'Internal note added' : 'Reply sent');
      setReply('');
      setInternalNote(false);
      await openThread(selectedId);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to send the reply'));
    } finally {
      setSending(false);
    }
  }, [selectedId, reply, internalNote, openThread, load]);

  const assignToMe = useCallback(
    async (id: string) => {
      try {
        await apiPost(`/private/communication-hub/conversations/${id}/auto-assign`, {});
        toast.success('Routing applied');
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Auto-assignment failed'));
      }
    },
    [load],
  );

  const resolveConversation = useCallback(
    async (id: string) => {
      try {
        await apiPost(`/private/communication-hub/conversations/${id}/state`, {
          state: 'resolved',
          note: 'Resolved from the communication console',
        });
        toast.success('Conversation resolved');
        setThread(null);
        setSelectedId(null);
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err, 'Could not resolve the conversation'));
      }
    },
    [load],
  );

  const createChannel = useCallback(async () => {
    const code = window.prompt('Channel code (unique, e.g. sales-inbox)');
    if (!code) return;
    const name = window.prompt('Channel name', code) || code;
    try {
      await apiPost('/private/communication-hub/channels', {
        channel_code: code,
        name,
        channel_type: 'email',
        first_response_minutes: 60,
      });
      toast.success('Channel created');
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create the channel'));
    }
  }, [load]);

  const openCount = useMemo(
    () => conversations.filter((c) => c.state === 'open' || c.state === 'pending').length,
    [conversations],
  );
  const breachedCount = useMemo(() => conversations.filter((c) => c.sla_breached).length, [conversations]);
  const unassignedCount = useMemo(() => conversations.filter((c) => !c.assigned_to).length, [conversations]);

  if (loading && conversations.length === 0 && channels.length === 0) {
    return (
      <div className="p-6">
        <Toaster />
        <Skeleton className="h-8 w-64 mb-4" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Communication Hub</h1>
          <p className="text-muted-foreground">
            One inbox for every channel: SLA-tracked conversations, resolved contacts and reply snippets.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}>
            <RefreshCw size={16} className="mr-2" /> Refresh
          </Button>
          <Button onClick={createChannel}>
            <Plus size={16} className="mr-2" /> New Channel
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Channels</CardDescription>
            <CardTitle className="text-2xl">{channels.filter((c) => c.status === 'active').length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open conversations</CardDescription>
            <CardTitle className="text-2xl">{openCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>SLA breaches</CardDescription>
            <CardTitle className="text-2xl text-destructive">{breachedCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unassigned</CardDescription>
            <CardTitle className="text-2xl">{unassignedCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="conversations">
        <TabsList>
          <TabsTrigger value="conversations">
            <Inbox size={16} className="mr-2" /> Conversations
          </TabsTrigger>
          <TabsTrigger value="channels">
            <Radio size={16} className="mr-2" /> Channels
          </TabsTrigger>
          <TabsTrigger value="contacts">
            <Users size={16} className="mr-2" /> Contacts
          </TabsTrigger>
          <TabsTrigger value="analytics">
            <CheckCircle2 size={16} className="mr-2" /> SLA Health
          </TabsTrigger>
        </TabsList>

        <TabsContent value="conversations" className="mt-4">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Card className="xl:col-span-2">
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Inbox</CardTitle>
                  <div className="flex-1" />
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={stateFilter}
                    onChange={(event) => setStateFilter(event.target.value)}
                  >
                    <option value="">All states</option>
                    <option value="open">Open</option>
                    <option value="pending">Pending</option>
                    <option value="escalated">Escalated</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  <Button
                    size="sm"
                    variant={breachedOnly ? 'default' : 'outline'}
                    onClick={() => setBreachedOnly((value) => !value)}
                  >
                    <AlertTriangle size={14} className="mr-1" /> Breached
                  </Button>
                </div>
                <CardDescription>
                  {conversations.length} conversation{conversations.length === 1 ? '' : 's'} in view
                </CardDescription>
              </CardHeader>
              <CardContent>
                {conversations.length === 0 ? (
                  <EmptyState
                    title="No conversations"
                    description="Conversations appear here as soon as a channel receives a message."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Number</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Channel</TableHead>
                        <TableHead>State</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>SLA</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {conversations.map((conversation) => (
                        <TableRow
                          key={conversation.id}
                          className={`cursor-pointer ${selectedId === conversation.id ? 'bg-muted' : ''}`}
                          onClick={() => openThread(conversation.id)}
                        >
                          <TableCell className="font-mono text-xs">{conversation.conversation_number}</TableCell>
                          <TableCell>
                            <div className="font-medium">{conversation.contact_name}</div>
                            <div className="text-xs text-muted-foreground">{conversation.subject || '—'}</div>
                          </TableCell>
                          <TableCell>{conversation.channel_name}</TableCell>
                          <TableCell>
                            <Badge variant={STATE_VARIANT[conversation.state] || 'secondary'}>
                              {conversation.state}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={PRIORITY_VARIANT[conversation.priority] || 'secondary'}>
                              {conversation.priority}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {conversation.sla_breached ? (
                              <Badge variant="destructive">breached</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {conversation.message_count} msgs
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Thread</CardTitle>
                <CardDescription>
                  {thread ? thread.conversation.conversation_number : 'Select a conversation'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!thread ? (
                  <EmptyState
                    title="Nothing selected"
                    description="Pick a conversation to read the full thread and reply."
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => assignToMe(thread.conversation.id)}>
                        <UserPlus size={14} className="mr-1" /> Auto-assign
                      </Button>
                      {thread.conversation.state !== 'resolved' && thread.conversation.state !== 'closed' && (
                        <Button size="sm" variant="outline" onClick={() => resolveConversation(thread.conversation.id)}>
                          <CheckCircle2 size={14} className="mr-1" /> Resolve
                        </Button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto space-y-3 border rounded-md p-3">
                      {thread.messages.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No messages yet.</p>
                      ) : (
                        thread.messages.map((message) => (
                          <div
                            key={message.id}
                            className={`rounded-md p-2 text-sm ${
                              message.direction === 'outbound' ? 'bg-primary/10' : 'bg-muted'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>
                                {message.direction === 'outbound' ? 'Reply' : 'Inbound'} · {message.author}
                              </span>
                              {message.is_internal_note && (
                                <Badge variant="outline" className="gap-1">
                                  <StickyNote size={10} /> note
                                </Badge>
                              )}
                            </div>
                            <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
                          </div>
                        ))
                      )}
                    </div>

                    <Textarea
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder={internalNote ? 'Write an internal note…' : 'Write a reply…'}
                      rows={3}
                    />
                    <div className="flex items-center gap-2">
                      <Button onClick={sendReply} disabled={sending || !reply.trim()}>
                        <Send size={14} className="mr-2" />
                        {internalNote ? 'Add note' : 'Send reply'}
                      </Button>
                      <Button
                        size="sm"
                        variant={internalNote ? 'default' : 'outline'}
                        onClick={() => setInternalNote((value) => !value)}
                      >
                        Internal note
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="channels" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {channels.map((channel) => {
              const Icon = CHANNEL_ICONS[channel.channel_type] || MessageSquare;
              const row = analytics?.channels.find((item) => item.channel_code === channel.channel_code);
              return (
                <Card key={channel.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <Icon size={18} />
                      <CardTitle className="text-base">{channel.name}</CardTitle>
                      <Badge variant={channel.status === 'active' ? 'default' : 'secondary'}>
                        {channel.status}
                      </Badge>
                    </div>
                    <CardDescription>
                      {channel.channel_type} · {channel.address || channel.channel_code}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-sm space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">First response target</span>
                      <span className="font-medium">{channel.first_response_minutes} min</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Business window</span>
                      <span className="font-medium">
                        {channel.window_start_hour}:00 – {channel.window_end_hour}:00
                      </span>
                    </div>
                    {row ? (
                      <>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Conversations</span>
                          <span className="font-medium">{row.conversations}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">SLA compliance</span>
                          <span className="font-medium">{row.compliance_pct}%</span>
                        </div>
                      </>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
            {channels.length === 0 && (
              <EmptyState title="No channels" description="Create a channel to start receiving conversations." />
            )}
          </div>
        </TabsContent>

        <TabsContent value="contacts" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Resolved contacts</CardTitle>
              <CardDescription>Identities merged across every channel handle</CardDescription>
            </CardHeader>
            <CardContent>
              {contacts.length === 0 ? (
                <EmptyState title="No contacts" description="Contacts are created automatically from inbound messages." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Engagement</TableHead>
                      <TableHead>Open</TableHead>
                      <TableHead>SLA breaches</TableHead>
                      <TableHead>Suppressed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contacts.map((contact) => (
                      <TableRow key={contact.id}>
                        <TableCell className="font-medium">{contact.display_name}</TableCell>
                        <TableCell>{contact.company_name || '—'}</TableCell>
                        <TableCell className="text-xs">{contact.primary_email || '—'}</TableCell>
                        <TableCell>{Math.round(Number(contact.engagement_score) || 0)}</TableCell>
                        <TableCell>{contact.open_conversations}</TableCell>
                        <TableCell>{contact.sla_breaches}</TableCell>
                        <TableCell>
                          {contact.do_not_disturb ? <Badge variant="destructive">DND</Badge> : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total conversations</CardDescription>
                <CardTitle className="text-2xl">{analytics?.totals?.conversations ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Avg first response</CardDescription>
                <CardTitle className="text-2xl">
                  {analytics?.totals?.avg_first_response_minutes ?? 0} min
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Breached</CardDescription>
                <CardTitle className="text-2xl text-destructive">{analytics?.totals?.breached ?? 0}</CardTitle>
              </CardHeader>
            </Card>
          </div>
          {analytics?.channels && analytics.channels.length > 0 && (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Channel health</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Channel</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Conversations</TableHead>
                      <TableHead>Open</TableHead>
                      <TableHead>Breached</TableHead>
                      <TableHead>Compliance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analytics.channels.map((row) => (
                      <TableRow key={row.channel_code}>
                        <TableCell className="font-medium">{row.name}</TableCell>
                        <TableCell>{row.channel_type}</TableCell>
                        <TableCell>{row.conversations}</TableCell>
                        <TableCell>{row.open}</TableCell>
                        <TableCell>{row.breached}</TableCell>
                        <TableCell>{row.compliance_pct}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
          <div className="mt-4">
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await apiPost('/private/communication-hub/analytics/sla-refresh', {});
                  toast.success('SLA flags refreshed');
                  await load();
                } catch (err) {
                  toast.error(apiErrorMessage(err, 'SLA refresh failed'));
                }
              }}
            >
              <Clock size={16} className="mr-2" /> Refresh SLA flags
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}