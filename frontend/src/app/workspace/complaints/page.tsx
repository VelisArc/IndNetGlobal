'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
  User,
  Plus,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

interface ComplaintItem {
  id: string;
  complaint_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  category: string;
  priority: string;
  status: string;
  channel: string;
  subject: string;
  description: string;
  sla: {
    first_response_due: string;
    resolution_due: string;
    first_response_at: string | null;
    resolved_at: string | null;
    breached: boolean;
  };
  assigned_to: string | null;
  assigned_to_team: string;
  escalated_to: string | null;
  tags: string[];
  customer_satisfaction_score: number;
  is_escalated: boolean;
  is_sla_breached: boolean;
  acknowledged_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  interactions: Array<{
    id: string;
    channel: string;
    direction: string;
    subject: string;
    message: string;
    created_at: string;
    created_by: string;
  }>;
}

interface Summary {
  total_complaints: number;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
  open_complaints: number;
  acknowledged_today: number;
  resolved_today: number;
  closed_today: number;
  escalated_complaints: number;
  sla_breached: number;
  average_csat: number;
  complaints_with_feedback: number;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: ShieldAlert },
  { id: 'open', label: 'Open Complaints', icon: Ticket },
  { id: 'escalated', label: 'Escalated', icon: AlertCircle },
  { id: 'sla', label: 'SLA Breaches', icon: Clock },
  { id: 'resolved', label: 'Resolved', icon: CheckCircle2 },
];

const emptyComplaint = {
  customer_name: '',
  customer_email: '',
  customer_phone: '',
  category: 'product_quality',
  priority: 'medium',
  channel: 'email',
  subject: '',
  description: '',
  assigned_to: '',
  assigned_to_team: '',
  tags: '',
  initial_interaction: '',
};

function num(value: unknown, digits = 2): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '0';
  return Number(parsed.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['rejected', 'closed'].includes(status)) return 'destructive';
  if (['resolved', 'acknowledged'].includes(status)) return 'default';
  if (['investigating', 'escalated'].includes(status)) return 'secondary';
  return 'outline';
}

function priorityVariant(priority: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (priority === 'critical') return 'destructive';
  if (priority === 'high') return 'secondary';
  return 'outline';
}

export default function ComplaintManagementPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [showComplaint, setShowComplaint] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [complaintForm, setComplaintForm] = useState(emptyComplaint);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintItem | null>(null);
  const [interactionChannel, setInteractionChannel] = useState('email');
  const [interactionSubject, setInteractionSubject] = useState('');
  const [interactionMessage, setInteractionMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, c] = await Promise.all([
        apiGet<Summary>('/private/complaints/summary'),
        apiGet<ComplaintItem[]>('/private/complaints'),
      ]);
      setSummary(s);
      setComplaints(c || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load complaint data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const statuses = useMemo(() => {
    const set = new Set<string>();
    complaints.forEach((c) => set.add(c.status));
    return Array.from(set);
  }, [complaints]);

  const priorities = useMemo(() => {
    const set = new Set<string>();
    complaints.forEach((c) => set.add(c.priority));
    return Array.from(set);
  }, [complaints]);

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      const matchQuery = `${c.complaint_number} ${c.customer_name} ${c.subject}`.toLowerCase().includes(query.toLowerCase());
      const matchStatus = !statusFilter || c.status === statusFilter;
      const matchPriority = !priorityFilter || c.priority === priorityFilter;
      return matchQuery && matchStatus && matchPriority;
    });
  }, [complaints, query, statusFilter, priorityFilter]);

  const createComplaint = async () => {
    try {
      await apiPost('/private/complaints', {
        ...complaintForm,
        tags: complaintForm.tags.split(',').map((t: string) => t.trim()).filter(Boolean),
        initial_interaction: complaintForm.initial_interaction || undefined,
      });
      toast.success('Complaint created');
      setShowComplaint(false);
      setComplaintForm(emptyComplaint);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to create complaint'));
    }
  };

  const openDetail = async (id: string) => {
    try {
      setSelectedComplaint(await apiGet<ComplaintItem>(`/private/complaints/${id}`));
      setShowDetail(true);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to open complaint details'));
    }
  };

  const act = async (url: string, body: unknown, message: string) => {
    try {
      await apiPost(url, body);
      toast.success(message);
      setShowDetail(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, message));
    }
  };

  const acknowledge = (id: string) => void act(`/private/complaints/${id}/acknowledge`, {}, 'Complaint acknowledged');
  const assign = (id: string) => {
    const assignee = prompt('Assign to (user ID):');
    if (assignee) void act(`/private/complaints/${id}/assign`, { assigned_to: assignee }, 'Complaint assigned');
  };
  const escalate = (id: string) => {
    const reason = prompt('Escalation reason:');
    const to = prompt('Escalate to (user ID):');
    if (reason && to) void act(`/private/complaints/${id}/escalate`, { reason, escalated_to: to }, 'Complaint escalated');
  };
  const resolve = (id: string) => {
    const resolution = prompt('Resolution summary:');
    if (resolution) void act(`/private/complaints/${id}/resolve`, { resolution }, 'Complaint resolved');
  };
  const reopen = (id: string) => void act(`/private/complaints/${id}/reopen`, {}, 'Complaint reopened');
  const close = (id: string) => void act(`/private/complaints/${id}/close`, {}, 'Complaint closed');
  const addInteraction = (id: string) => {
    void act(`/private/complaints/${id}/interaction`, {
      channel: interactionChannel,
      direction: 'outbound',
      subject: interactionSubject,
      message: interactionMessage,
    }, 'Interaction added');
    setInteractionChannel('email');
    setInteractionSubject('');
    setInteractionMessage('');
  };

  const submitFeedback = (id: string) => {
    const rating = prompt('Satisfaction rating (1-5):');
    const comment = prompt('Feedback comment:');
    if (rating) void act(`/private/complaints/${id}/feedback`, { rating: Number(rating), comment: comment || '' }, 'Feedback submitted');
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customer Complaint Management</h1>
          <p className="text-sm text-muted-foreground">Complaint intake, SLA tracking, escalation, resolution and customer feedback.</p>
        </div>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Total complaints</p><p className="text-2xl font-semibold">{num(summary?.total_complaints)}</p><p className="text-xs text-muted-foreground">{num(summary?.open_complaints)} open</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Escalated</p><p className="text-2xl font-semibold">{num(summary?.escalated_complaints)}</p><p className="text-xs text-muted-foreground">needs attention</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">SLA breached</p><p className="text-2xl font-semibold">{num(summary?.sla_breached)}</p><p className="text-xs text-muted-foreground">overdue</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Resolved today</p><p className="text-2xl font-semibold">{num(summary?.resolved_today)}</p><p className="text-xs text-muted-foreground">closed loop</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Avg CSAT</p><p className="text-2xl font-semibold">{num(summary?.average_csat)} / 5</p><p className="text-xs text-muted-foreground">{num(summary?.complaints_with_feedback)} responses</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Acknowledged today</p><p className="text-2xl font-semibold">{num(summary?.acknowledged_today)}</p><p className="text-xs text-muted-foreground">first response</p></Card>
          </div>
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Complaint register</h2>
              <Button size="sm" onClick={() => setShowComplaint(true)}><Plus className="mr-2 h-4 w-4" />New complaint</Button>
            </div>
            {filtered.length === 0 ? <EmptyState title="No complaints found." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Complaint</th><th>Customer</th><th>Category</th><th>Priority</th><th>Status</th><th>SLA</th><th>Actions</th></tr></thead>
                  <tbody>
                    {filtered.map((c) => (
                      <tr key={c.id} className="border-b last:border-0">
                        <td className="py-2 font-medium">{c.complaint_number}</td>
                        <td>{c.customer_name}</td>
                        <td>{c.category}</td>
                        <td><Badge variant={priorityVariant(c.priority)}>{c.priority}</Badge></td>
                        <td><Badge variant={statusVariant(c.status)}>{c.status}</Badge></td>
                        <td>{c.is_sla_breached ? <Badge variant="destructive">Breached</Badge> : <Badge variant="default">OK</Badge>}</td>
                        <td className="flex gap-1 py-2">
                          <Button size="sm" variant="outline" onClick={() => void openDetail(c.id)}>Open</Button>
                          {c.status === 'open' && <Button size="sm" onClick={() => acknowledge(c.id)}>Ack</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'open' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search complaints..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
              <option value="">All priorities</option>
              {priorities.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </div>
          {filtered.length === 0 ? <EmptyState title="No complaints match this view." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Complaint</th><th>Customer</th><th>Channel</th><th>Category</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Actions</th></tr></thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{c.complaint_number}</td>
                      <td>{c.customer_name}</td>
                      <td>{c.channel}</td>
                      <td>{c.category}</td>
                      <td><Badge variant={priorityVariant(c.priority)}>{c.priority}</Badge></td>
                      <td><Badge variant={statusVariant(c.status)}>{c.status}</Badge></td>
                      <td>{c.assigned_to_team || '—'}</td>
                      <td className="flex gap-1 py-2">
                        {c.status === 'open' && <Button size="sm" onClick={() => acknowledge(c.id)}>Acknowledge</Button>}
                        <Button size="sm" variant="outline" onClick={() => void openDetail(c.id)}>Open</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'escalated' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Escalated complaints</h2>
          <p className="text-sm text-muted-foreground mb-4">Complaints requiring management attention.</p>
          {complaints.filter((c) => c.is_escalated).length === 0 ? <EmptyState title="No escalated complaints." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Complaint</th><th>Customer</th><th>Priority</th><th>Status</th><th>Escalated to</th><th>Actions</th></tr></thead>
                <tbody>
                  {complaints.filter((c) => c.is_escalated).map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{c.complaint_number}</td>
                      <td>{c.customer_name}</td>
                      <td><Badge variant={priorityVariant(c.priority)}>{c.priority}</Badge></td>
                      <td><Badge variant={statusVariant(c.status)}>{c.status}</Badge></td>
                      <td>{c.escalated_to || '—'}</td>
                      <td className="flex gap-1 py-2">
                        <Button size="sm" variant="outline" onClick={() => void openDetail(c.id)}>Open</Button>
                        <Button size="sm" onClick={() => resolve(c.id)}>Resolve</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'sla' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">SLA breach monitor</h2>
          <p className="text-sm text-muted-foreground mb-4">Complaints with overdue response or resolution SLAs.</p>
          {complaints.filter((c) => c.is_sla_breached).length === 0 ? <EmptyState title="No SLA breaches." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Complaint</th><th>Customer</th><th>Priority</th><th>Response due</th><th>Resolution due</th><th>Actions</th></tr></thead>
                <tbody>
                  {complaints.filter((c) => c.is_sla_breached).map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{c.complaint_number}</td>
                      <td>{c.customer_name}</td>
                      <td><Badge variant={priorityVariant(c.priority)}>{c.priority}</Badge></td>
                      <td>{c.sla.first_response_due ? new Date(c.sla.first_response_due).toLocaleString('en-IN') : '—'}</td>
                      <td>{c.sla.resolution_due ? new Date(c.sla.resolution_due).toLocaleString('en-IN') : '—'}</td>
                      <td className="flex gap-1 py-2">
                        <Button size="sm" variant="outline" onClick={() => void openDetail(c.id)}>Open</Button>
                        <Button size="sm" onClick={() => escalate(c.id)}>Escalate</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'resolved' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Resolved complaints</h2>
          <p className="text-sm text-muted-foreground mb-4">Closed-loop complaints with customer feedback.</p>
          {complaints.filter((c) => c.status === 'resolved' || c.status === 'closed').length === 0 ? <EmptyState title="No resolved complaints." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Complaint</th><th>Customer</th><th>CSAT</th><th>Resolved</th><th>Actions</th></tr></thead>
                <tbody>
                  {complaints.filter((c) => c.status === 'resolved' || c.status === 'closed').map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{c.complaint_number}</td>
                      <td>{c.customer_name}</td>
                      <td>{c.customer_satisfaction_score > 0 ? num(c.customer_satisfaction_score) + '/5' : '—'}</td>
                      <td>{c.resolved_at ? new Date(c.resolved_at).toLocaleString('en-IN') : '—'}</td>
                      <td className="flex gap-1 py-2">
                        {c.customer_satisfaction_score === 0 && <Button size="sm" onClick={() => submitFeedback(c.id)}>Feedback</Button>}
                        <Button size="sm" variant="outline" onClick={() => void openDetail(c.id)}>Open</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {selectedComplaint && (
        <Modal isOpen={showDetail} onClose={() => setShowDetail(false)} title={`Complaint ${selectedComplaint.complaint_number}`}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div><p className="text-xs text-muted-foreground">Customer</p><p className="font-medium">{selectedComplaint.customer_name}</p></div>
              <div><p className="text-xs text-muted-foreground">Email</p><p className="font-medium">{selectedComplaint.customer_email}</p></div>
              <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium">{selectedComplaint.customer_phone || '—'}</p></div>
              <div><p className="text-xs text-muted-foreground">Channel</p><p className="font-medium">{selectedComplaint.channel}</p></div>
              <div><p className="text-xs text-muted-foreground">Category</p><p className="font-medium">{selectedComplaint.category}</p></div>
              <div><p className="text-xs text-muted-foreground">Priority</p><Badge variant={priorityVariant(selectedComplaint.priority)}>{selectedComplaint.priority}</Badge></div>
              <div><p className="text-xs text-muted-foreground">Status</p><Badge variant={statusVariant(selectedComplaint.status)}>{selectedComplaint.status}</Badge></div>
              <div><p className="text-xs text-muted-foreground">SLA breach</p><Badge variant={selectedComplaint.is_sla_breached ? 'destructive' : 'default'}>{selectedComplaint.is_sla_breached ? 'Yes' : 'No'}</Badge></div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold">Subject</p>
              <p className="text-sm">{selectedComplaint.subject}</p>
              <p className="text-xs font-semibold">Description</p>
              <p className="text-sm">{selectedComplaint.description}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold">Interactions ({selectedComplaint.interactions.length})</p>
              {selectedComplaint.interactions.length === 0 ? <p className="text-sm text-muted-foreground">No interactions logged.</p> : (
                <div className="space-y-2">
                  {selectedComplaint.interactions.map((int) => (
                    <div key={int.id} className="p-3 border rounded bg-slate-50">
                      <div className="flex justify-between text-xs text-muted-foreground mb-1">
                        <span>{int.channel} · {int.direction}</span>
                        <span>{new Date(int.created_at).toLocaleString('en-IN')}</span>
                        <span>{int.created_by}</span>
                      </div>
                      <div className="font-medium">{int.subject}</div>
                      <div className="text-sm">{int.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="pt-4 border-t">
              <h3 className="text-sm font-semibold mb-3">Log interaction</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Select value={interactionChannel} onChange={(e) => setInteractionChannel(e.target.value)}>
                  <option value="email">Email</option><option value="phone">Phone</option><option value="web">Web</option><option value="chat">Chat</option><option value="portal">Portal</option><option value="social">Social</option><option value="in_person">In person</option>
                </Select>
                <Input placeholder="Subject" value={interactionSubject} onChange={(e) => setInteractionSubject(e.target.value)} />
              </div>
              <Textarea placeholder="Message" rows={3} value={interactionMessage} onChange={(e) => setInteractionMessage(e.target.value)} />
              <Button className="w-full" onClick={() => void addInteraction(selectedComplaint.id)}>Add interaction</Button>
            </div>
            <div className="flex gap-2">
              {selectedComplaint.status === 'open' && <Button onClick={() => acknowledge(selectedComplaint.id)}>Acknowledge</Button>}
              {selectedComplaint.status === 'acknowledged' && (
                <>
                  <Button onClick={() => assign(selectedComplaint.id)}>Assign</Button>
                  <Button variant="outline" onClick={() => escalate(selectedComplaint.id)}>Escalate</Button>
                </>
              )}
              {['investigating', 'escalated', 'acknowledged'].includes(selectedComplaint.status) && (
                <Button onClick={() => resolve(selectedComplaint.id)}>Resolve</Button>
              )}
              {(selectedComplaint.status === 'resolved' || selectedComplaint.status === 'reopened') && (
                <Button variant="outline" onClick={() => close(selectedComplaint.id)}>Close</Button>
              )}
              {(selectedComplaint.status === 'closed' || selectedComplaint.status === 'rejected') && (
                <Button variant="outline" onClick={() => reopen(selectedComplaint.id)}>Reopen</Button>
              )}
              {selectedComplaint.customer_satisfaction_score === 0 && (
                <Button variant="outline" onClick={() => submitFeedback(selectedComplaint.id)}>Submit feedback</Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      <Modal isOpen={showComplaint} onClose={() => setShowComplaint(false)} title="Create complaint">
        <div className="space-y-3">
          <Input placeholder="Customer name" value={complaintForm.customer_name} onChange={(e) => setComplaintForm({ ...complaintForm, customer_name: e.target.value })} />
          <Input placeholder="Customer email" type="email" value={complaintForm.customer_email} onChange={(e) => setComplaintForm({ ...complaintForm, customer_email: e.target.value })} />
          <Input placeholder="Customer phone" value={complaintForm.customer_phone} onChange={(e) => setComplaintForm({ ...complaintForm, customer_phone: e.target.value })} />
          <Select value={complaintForm.category} onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value })}>
            <option value="product_quality">Product quality</option><option value="delivery_delay">Delivery delay</option><option value="billing_error">Billing error</option><option value="service_issue">Service issue</option><option value="product_defect">Product defect</option><option value="wrong_item">Wrong item</option><option value="return_issue">Return issue</option><option value="pricing_dispute">Pricing dispute</option><option value="technical_support">Technical support</option><option value="other">Other</option>
          </Select>
          <Select value={complaintForm.priority} onChange={(e) => setComplaintForm({ ...complaintForm, priority: e.target.value })}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
          </Select>
          <Select value={complaintForm.channel} onChange={(e) => setComplaintForm({ ...complaintForm, channel: e.target.value })}>
            <option value="email">Email</option><option value="phone">Phone</option><option value="web">Web</option><option value="chat">Chat</option><option value="portal">Portal</option><option value="social">Social</option><option value="in_person">In person</option>
          </Select>
          <Input placeholder="Subject" value={complaintForm.subject} onChange={(e) => setComplaintForm({ ...complaintForm, subject: e.target.value })} />
          <Textarea placeholder="Description" rows={4} value={complaintForm.description} onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })} />
          <Input placeholder="Assigned team" value={complaintForm.assigned_to_team} onChange={(e) => setComplaintForm({ ...complaintForm, assigned_to_team: e.target.value })} />
          <Input placeholder="Tags (comma-separated)" value={complaintForm.tags} onChange={(e) => setComplaintForm({ ...complaintForm, tags: e.target.value })} />
          <Textarea placeholder="Initial interaction message" rows={3} value={complaintForm.initial_interaction} onChange={(e) => setComplaintForm({ ...complaintForm, initial_interaction: e.target.value })} />
          <Button className="w-full" onClick={() => void createComplaint()}>Create complaint</Button>
        </div>
      </Modal>

      <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-3 w-3" />Complaint flow: open → acknowledged → investigating → escalated → resolved → closed. SLA breaches are auto-detected on check.</div>
    </div>
  );
}
