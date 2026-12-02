'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  LifeBuoy,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MessageSquarePlus,
  Timer,
  Star,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const STATUSES = ['open', 'pending', 'awaiting_customer', 'solved', 'closed'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const CATEGORIES = ['billing', 'orders', 'technical', 'account', 'quality', 'logistics', 'other'];
const CHANNELS = ['workspace', 'email'];

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'> = {
  open: 'info',
  pending: 'warning',
  awaiting_customer: 'warning',
  solved: 'success',
  closed: 'default',
};

const PRIORITY_TONE: Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'> = {
  low: 'default',
  normal: 'info',
  high: 'warning',
  urgent: 'danger',
};

const emptyTicketForm = {
  subject: '',
  description: '',
  category: 'technical',
  priority: 'normal',
  channel: 'workspace',
};

const emptySlaForm = {
  name: '',
  priority: 'normal',
  first_response_minutes: '60',
  resolution_minutes: '480',
  escalation_role: '',
};

export default function SupportDeskPage() {
  const [summary, setSummary] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'queue' | 'sla'>('queue');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');

  const [ticketForm, setTicketForm] = useState({ ...emptyTicketForm });
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [activeTicket, setActiveTicket] = useState<any>(null);
  const [replyBody, setReplyBody] = useState('');

  const [slaForm, setSlaForm] = useState({ ...emptySlaForm });
  const [slaOpen, setSlaOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sum, list, sla] = await Promise.allSettled([
      apiGet<any>('/private/support/summary'),
      apiGet<any>('/private/support/tickets', {
        limit: 100,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: priorityFilter } : {}),
        ...(search ? { q: search } : {}),
      }),
      apiGet<any[]>('/private/support/sla-policies'),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (list.status === 'fulfilled') {
      const value = list.value as any;
      setTickets(Array.isArray(value) ? value : value?.tickets || []);
    }
    if (sla.status === 'fulfilled') {
      const value = sla.value as any;
      setPolicies(Array.isArray(value) ? value : value?.policies || []);
    }
    setLoading(false);
  }, [statusFilter, priorityFilter, search]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const openTicket = async (ticket: any) => {
    try {
      const detail = await apiGet<any>(`/private/support/tickets/${ticket.id}`, { include_internal: 'true' });
      setActiveTicket(detail?.ticket ? { ...detail.ticket, messages: detail.messages || [] } : detail);
      setReplyBody('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not open the ticket');
    }
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/support/tickets', {
        subject: ticketForm.subject.trim(),
        description: ticketForm.description.trim(),
        category: ticketForm.category,
        priority: ticketForm.priority,
        channel: ticketForm.channel,
      });
      toast.success('Support ticket raised');
      setTicketForm({ ...emptyTicketForm });
      setCreateOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not raise the ticket');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (ticket: any, status: string) => {
    try {
      await apiPatch(`/private/support/tickets/${ticket.id}`, { status });
      toast.success(`Ticket marked ${status.replace('_', ' ')}`);
      await fetchAll();
      if (activeTicket?.id === ticket.id) {
        setActiveTicket({ ...activeTicket, status });
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Status update failed');
    }
  };

  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyBody.trim()) return;
    setSaving(true);
    try {
      await apiPost(`/private/support/tickets/${activeTicket.id}/messages`, { body: replyBody.trim() });
      toast.success('Reply posted');
      setReplyBody('');
      await openTicket(activeTicket);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Reply failed');
    } finally {
      setSaving(false);
    }
  };

  const submitCsat = async (score: number) => {
    if (!activeTicket) return;
    try {
      await apiPost(`/private/support/tickets/${activeTicket.id}/csat`, { score });
      toast.success('Thanks for the rating');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Rating failed');
    }
  };

  const createSlaPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/support/sla-policies', {
        name: slaForm.name.trim(),
        priority: slaForm.priority,
        first_response_minutes: Number(slaForm.first_response_minutes),
        resolution_minutes: Number(slaForm.resolution_minutes),
        escalation_role: slaForm.escalation_role.trim() || undefined,
      });
      toast.success('SLA policy saved');
      setSlaForm({ ...emptySlaForm });
      setSlaOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not save the SLA policy');
    } finally {
      setSaving(false);
    }
  };

  const togglePolicy = async (policy: any) => {
    try {
      await apiPost(`/private/support/sla-policies/${policy.id}/status`, { is_active: !policy.is_active });
      toast.success(policy.is_active ? 'Policy paused' : 'Policy activated');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Policy update failed');
    }
  };

  const sla = summary?.sla || summary || {};

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Support Desk</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Raise, triage and resolve workspace support tickets with SLA first-response and resolution
            targets, internal notes and satisfaction ratings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSlaOpen(true)} leftIcon={<Timer className="h-4 w-4" />}>
            SLA Policy
          </Button>
          <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Ticket
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Open Tickets</p>
          <p className="mt-1 text-2xl font-bold text-text">{summary?.open ?? summary?.by_status?.open ?? '—'}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Overdue First Response</p>
          <p className="mt-1 text-2xl font-bold text-danger-600">{sla.overdue_first_response ?? '—'}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Overdue Resolution</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{sla.overdue_resolution ?? '—'}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Avg Satisfaction</p>
          <p className="mt-1 text-2xl font-bold text-success-700">{summary?.avg_csat ? `${summary.avg_csat}/5` : '—'}</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          onClick={() => setTab('queue')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'queue' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <LifeBuoy className="h-4 w-4" /> Ticket Queue ({tickets.length})
        </button>
        <button
          onClick={() => setTab('sla')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'sla' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Timer className="h-4 w-4" /> SLA Policies ({policies.length})
        </button>
      </div>

      {loading ? (
        <Card className="p-6">
          <Skeleton variant="text" className="mb-3 w-1/3" />
          <Skeleton variant="text" className="mb-2" />
          <Skeleton variant="text" className="w-2/3" />
        </Card>
      ) : tab === 'queue' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Input
              placeholder="Search subject or ticket number"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
              placeholder="All statuses"
              className="max-w-[180px]"
            />
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={PRIORITIES.map((p) => ({ value: p, label: p }))}
              placeholder="All priorities"
              className="max-w-[160px]"
            />
          </div>

          {tickets.length === 0 ? (
            <EmptyState
              icon={<LifeBuoy className="h-8 w-8 text-text-light" />}
              title="No tickets in this view"
              description="Raise a ticket or clear the filters to see the full queue."
              action={{ label: 'New Ticket', onClick: () => setCreateOpen(true) }}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">SLA</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tickets.map((ticket: any) => (
                    <tr key={ticket.id} className="hover:bg-surface-muted/60">
                      <td className="px-4 py-3">
                        <button className="text-left" onClick={() => void openTicket(ticket)}>
                          <p className="font-semibold text-primary-700 hover:underline">{ticket.subject}</p>
                          <p className="text-xs text-text-muted">{ticket.ticket_number}</p>
                        </button>
                      </td>
                      <td className="px-4 py-3 capitalize text-text-muted">{ticket.category}</td>
                      <td className="px-4 py-3">
                        <Badge variant={PRIORITY_TONE[ticket.priority] || 'default'}>{ticket.priority}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_TONE[ticket.status] || 'default'}>{ticket.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        {ticket.sla_breached ? (
                          <span className="flex items-center gap-1 text-xs font-semibold text-danger-600">
                            <AlertTriangle className="h-3.5 w-3.5" /> Breached
                          </span>
                        ) : ticket.first_response_at ? (
                          <span className="flex items-center gap-1 text-xs text-success-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Responded
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-text-muted">
                            <Clock className="h-3.5 w-3.5" /> Awaiting
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-muted">
                        {ticket.updated_at ? new Date(ticket.updated_at).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Select
                          value={ticket.status}
                          onChange={(e) => void updateStatus(ticket, e.target.value)}
                          options={STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
                          className="min-w-[150px]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : policies.length === 0 ? (
        <EmptyState
          icon={<Timer className="h-8 w-8 text-text-light" />}
          title="No SLA policies"
          description="Define first-response and resolution targets per priority."
          action={{ label: 'Create Policy', onClick: () => setSlaOpen(true) }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {policies.map((policy: any) => (
            <Card key={policy.id} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold text-text">{policy.name}</p>
                  <p className="text-xs capitalize text-text-muted">Priority {policy.priority}</p>
                </div>
                <Badge variant={policy.is_active ? 'success' : 'default'}>{policy.is_active ? 'Active' : 'Paused'}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-text-muted">First response</p>
                  <p className="font-semibold text-text">{policy.first_response_minutes} min</p>
                </div>
                <div>
                  <p className="text-xs text-text-muted">Resolution</p>
                  <p className="font-semibold text-text">{policy.resolution_minutes} min</p>
                </div>
              </div>
              {policy.escalation_role && (
                <p className="mt-3 text-xs text-text-muted">Escalates to: {policy.escalation_role}</p>
              )}
              <div className="mt-4">
                <Button size="sm" variant="outline" onClick={() => void togglePolicy(policy)}>
                  {policy.is_active ? 'Pause policy' : 'Activate policy'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Raise a support ticket" size="lg">
        <form className="space-y-4" onSubmit={createTicket}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Subject *</label>
            <Input
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              placeholder="Invoice mismatch for PO-2026-114"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Description *</label>
            <Textarea
              required
              rows={4}
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              placeholder="Describe the issue with references"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Category</label>
              <Select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Priority</label>
              <Select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Channel</label>
              <Select
                value={ticketForm.channel}
                onChange={(e) => setTicketForm({ ...ticketForm, channel: e.target.value })}
                options={CHANNELS.map((c) => ({ value: c, label: c }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Raise ticket
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={slaOpen} onClose={() => setSlaOpen(false)} title="Create SLA policy" size="md">
        <form className="space-y-4" onSubmit={createSlaPolicy}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Name *</label>
            <Input
              required
              value={slaForm.name}
              onChange={(e) => setSlaForm({ ...slaForm, name: e.target.value })}
              placeholder="Standard support"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Priority</label>
            <Select
              value={slaForm.priority}
              onChange={(e) => setSlaForm({ ...slaForm, priority: e.target.value })}
              options={PRIORITIES.map((p) => ({ value: p, label: p }))}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">First response (minutes)</label>
              <Input
                type="number"
                min={1}
                value={slaForm.first_response_minutes}
                onChange={(e) => setSlaForm({ ...slaForm, first_response_minutes: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Resolution (minutes)</label>
              <Input
                type="number"
                min={1}
                value={slaForm.resolution_minutes}
                onChange={(e) => setSlaForm({ ...slaForm, resolution_minutes: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Escalation role</label>
            <Input
              value={slaForm.escalation_role}
              onChange={(e) => setSlaForm({ ...slaForm, escalation_role: e.target.value })}
              placeholder="org_admin"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSlaOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save policy
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={activeTicket ? `${activeTicket.ticket_number} — ${activeTicket.subject}` : ''}
        size="lg"
      >
        {activeTicket && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_TONE[activeTicket.status] || 'default'}>{activeTicket.status.replace('_', ' ')}</Badge>
              <Badge variant={PRIORITY_TONE[activeTicket.priority] || 'default'}>{activeTicket.priority}</Badge>
              <span className="text-xs capitalize text-text-muted">{activeTicket.category}</span>
            </div>
            <p className="whitespace-pre-wrap rounded-lg bg-surface-muted p-3 text-sm text-text">
              {activeTicket.description}
            </p>

            <div className="max-h-64 space-y-3 overflow-y-auto">
              {(activeTicket.messages || []).length === 0 ? (
                <p className="text-sm text-text-muted">No replies yet.</p>
              ) : (
                (activeTicket.messages || []).map((message: any) => (
                  <div
                    key={message.id}
                    className={`rounded-lg border p-3 text-sm ${
                      message.author_type === 'agent' ? 'border-primary-200 bg-primary-50' : 'border-border'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs text-text-muted">
                      <span className="font-semibold capitalize">{message.author_type || 'author'}</span>
                      <span>
                        {message.created_at ? new Date(message.created_at).toLocaleString('en-IN') : ''}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-text">{message.body}</p>
                  </div>
                ))
              )}
            </div>

            <form className="space-y-3" onSubmit={submitReply}>
              <Textarea
                rows={3}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write a reply to the requester"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-text-muted">Rate this resolution:</span>
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      aria-label={`Rate ${score}`}
                      onClick={() => void submitCsat(score)}
                      className="text-text-muted hover:text-amber-500"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  ))}
                </div>
                <Button type="submit" isLoading={saving} leftIcon={<MessageSquarePlus className="h-4 w-4" />}>
                  Post reply
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}