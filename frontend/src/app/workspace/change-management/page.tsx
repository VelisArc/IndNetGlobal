'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, AlertTriangle, CheckCircle2, XCircle, Clock, Calendar, FileText, Search, Filter, ChevronLeft, ChevronRight } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/utils';

const BASE = '/private/change-management';

const CHANGE_TYPES = [
  { value: 'standard', label: 'Standard' },
  { value: 'normal', label: 'Normal' },
  { value: 'emergency', label: 'Emergency' },
] as const;

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'implementing', label: 'Implementing' },
  { value: 'implemented', label: 'Implemented' },
  { value: 'rolled_back', label: 'Rolled Back' },
  { value: 'closed', label: 'Closed' },
] as const;

const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  draft: 'outline',
  submitted: 'secondary',
  approved: 'default',
  rejected: 'destructive',
  scheduled: 'secondary',
  implementing: 'default',
  implemented: 'success',
  rolled_back: 'destructive',
  closed: 'outline',
};

export default function ChangeManagementPage() {
  const [changes, setChanges] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [cabAgenda, setCabAgenda] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState<{ open: boolean; changeId?: string }>({ open: false });
  const [approveOpen, setApproveOpen] = useState<{ open: boolean; changeId?: string }>({ open: false });
  const [rejectOpen, setRejectOpen] = useState<{ open: boolean; changeId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    change_type: 'normal',
    category: 'general',
    risk_level: 'medium',
    impact_score: 3,
    likelihood_score: 3,
    affected_systems: '',
    rollback_plan: '',
    implementation_plan: '',
    test_plan: '',
    cab_meeting_at: '',
    implementation_start: '',
    implementation_end: '',
    required_approvals: 1,
    assigned_to: '',
  });
  const [scheduleForm, setScheduleForm] = useState({ start: '', end: '' });
  const [approveForm, setApproveForm] = useState({ comment: '' });
  const [rejectForm, setRejectForm] = useState({ reason: '' });

  const loadChanges = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('change_type', typeFilter);
      if (riskFilter) params.set('risk_level', riskFilter);
      if (assignedFilter) params.set('assigned_to', assignedFilter);
      const res = await apiGet(`${BASE}/changes?${params.toString()}`);
      setChanges(res.data.changes || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load changes'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, riskFilter, assignedFilter]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await apiGet(`${BASE}/summary`);
      setSummary(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load summary'));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadCabAgenda = useCallback(async () => {
    try {
      const res = await apiGet(`${BASE}/cab-agenda`);
      setCabAgenda(res.data.items || []);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load CAB agenda'));
    }
  }, []);

  useEffect(() => {
    loadChanges();
    loadSummary();
    loadCabAgenda();
  }, [loadChanges, loadSummary, loadCabAgenda]);

  const handleCreate = async () => {
    if (!form.title || !form.description) {
      toast.error('Please fill required fields');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/changes`, {
        title: form.title,
        description: form.description,
        change_type: form.change_type,
        category: form.category,
        risk_level: form.risk_level,
        impact_score: form.impact_score,
        likelihood_score: form.likelihood_score,
        affected_systems: form.affected_systems ? form.affected_systems.split(',').map(s => s.trim()) : [],
        rollback_plan: form.rollback_plan,
        implementation_plan: form.implementation_plan,
        test_plan: form.test_plan,
        cab_meeting_at: form.cab_meeting_at || null,
        implementation_start: form.implementation_start || null,
        implementation_end: form.implementation_end || null,
        required_approvals: form.required_approvals,
        assigned_to: form.assigned_to || null,
      });
      toast.success('Change request created');
      setCreateOpen(false);
      setForm({
        title: '', description: '', change_type: 'normal', category: 'general', risk_level: 'medium',
        impact_score: 3, likelihood_score: 3, affected_systems: '', rollback_plan: '',
        implementation_plan: '', test_plan: '', cab_meeting_at: '', implementation_start: '',
        implementation_end: '', required_approvals: 1, assigned_to: '',
      });
      loadChanges();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create change request'));
    } finally {
      setCreating(false);
    }
  };

  const handleTransition = async (id: string, action: string, body?: any) => {
    try {
      await apiPost(`${BASE}/changes/${id}/${action}`, body);
      toast.success(`Change ${action}d`);
      loadChanges();
      loadSummary();
      loadCabAgenda();
    } catch (e) {
      toast.error(apiErrorMessage(e, `Failed to ${action}`));
    }
  };

  const handleSchedule = async () => {
    if (!scheduleForm.start || !scheduleForm.end || !scheduleOpen.changeId) return;
    await handleTransition(scheduleOpen.changeId, 'schedule', { start: scheduleForm.start, end: scheduleForm.end });
    setScheduleOpen({ open: false });
    setScheduleForm({ start: '', end: '' });
  };

  const handleApprove = async () => {
    if (!approveOpen.changeId) return;
    await handleTransition(approveOpen.changeId, 'approve', { comment: approveForm.comment });
    setApproveOpen({ open: false });
    setApproveForm({ comment: '' });
  };

  const handleReject = async () => {
    if (!rejectForm.reason || !rejectOpen.changeId) {
      toast.error('Rejection reason required');
      return;
    }
    await handleTransition(rejectOpen.changeId, 'reject', { reason: rejectForm.reason });
    setRejectOpen({ open: false });
    setRejectForm({ reason: '' });
  };

  const kpiData = summary ? [
    { title: 'Total Changes', value: String(summary.total_changes), icon: FileText, accent: 'blue' },
    { title: 'Open Changes', value: String(summary.open_changes), icon: Clock, accent: 'amber' },
    { title: 'Overdue Scheduled', value: String(summary.overdue_scheduled), icon: AlertTriangle, accent: 'rose' },
    { title: 'Emergency Changes', value: String(summary.emergency_changes), icon: AlertTriangle, accent: 'red' },
    { title: 'Avg Risk Score', value: summary.avg_risk_score?.toFixed(1) ?? '0', icon: AlertTriangle, accent: 'violet' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Change Management</h1>
          <p className="text-muted-foreground">ITIL change enablement: request, assess, approve, schedule, implement, close.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New Change Request
        </Button>
      </div>

      {!summaryLoading && kpiData.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpiData.map((kpi, idx) => (
            <Card key={idx}>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <kpi.icon className={`h-4 w-4 text-${kpi.accent}-600`} />
                  {kpi.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <p className="text-2xl font-bold text-foreground">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Tabs defaultValue="changes" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="by-status">By Status</TabsTrigger>
          <TabsTrigger value="by-type">By Type</TabsTrigger>
          <TabsTrigger value="cab-agenda">CAB Agenda</TabsTrigger>
        </TabsList>

        <TabsContent value="changes" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-5">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={STATUSES} />
                <Select value={typeFilter} onValueChange={setTypeFilter} placeholder="All Types" options={CHANGE_TYPES} />
                <Select value={riskFilter} onValueChange={setRiskFilter} placeholder="All Risks" options={RISK_LEVELS.map(r => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))} />
                <Input value={assignedFilter} onChange={(e) => setAssignedFilter(e.target.value)} placeholder="Assigned to..." />
                <Button variant="outline" className="w-full" leftIcon={<Loader2 className="h-3.5 w-3.5" />} onClick={() => { loadChanges(); loadSummary(); }}>Apply</Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : changes.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No change requests found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {changes.map((c) => (
                <Card key={c.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{c.change_type}</Badge>
                          <Badge variant={STATUS_COLORS[c.status] as any}>{c.status}</Badge>
                          <Badge variant="secondary">Risk: {c.risk_level} (Score: {c.risk_score})</Badge>
                          <span className="text-xs text-slate-400">{c.change_number} · v{c.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{c.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{c.description}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          {c.category && <span>Category: <span className="font-semibold">{c.category}</span></span>}
                          {c.assigned_to && <span>Assigned: <span className="font-semibold">{c.assigned_to}</span></span>}
                          {c.cab_meeting_at && <span>CAB: <span className="font-semibold">{formatDate(c.cab_meeting_at)}</span></span>}
                          {c.implementation_start && <span>Impl: <span className="font-semibold">{formatDate(c.implementation_start)} → {c.implementation_end ? formatDate(c.implementation_end) : 'TBD'}</span></span>}
                          {c.approvals && c.approvals.length > 0 && (
                            <span>Approvals: <span className="font-semibold">{c.approvals.filter((a: any) => a.decision === 'approved').length}/{c.required_approvals}</span></span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {c.status === 'draft' && <Button size="sm" variant="outline" onClick={() => handleTransition(c.id, 'submit')}>Submit</Button>}
                        {['submitted', 'approved'].includes(c.status) && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setApproveOpen({ open: true, changeId: c.id })}>Approve</Button>
                            <Button size="sm" variant="destructive" onClick={() => setRejectOpen({ open: true, changeId: c.id })}>Reject</Button>
                          </>
                        )}
                        {c.status === 'approved' && <Button size="sm" variant="outline" onClick={() => setScheduleOpen({ open: true, changeId: c.id })}>Schedule</Button>}
                        {c.status === 'scheduled' && <Button size="sm" variant="default" onClick={() => handleTransition(c.id, 'implement')}>Start Implementation</Button>}
                        {c.status === 'implementing' && (
                          <>
                            <Button size="sm" variant="default" onClick={() => handleTransition(c.id, 'complete', { rollback: false })}>Complete</Button>
                            <Button size="sm" variant="destructive" onClick={() => handleTransition(c.id, 'complete', { rollback: true })}>Rollback</Button>
                          </>
                        )}
                        {['implemented', 'rolled_back'].includes(c.status) && <Button size="sm" variant="outline" onClick={() => handleTransition(c.id, 'close')}>Close</Button>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Page {page} of {totalPages} · {totalRecords} records</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-status" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {Object.entries(summary.by_status || {}).map(([status, count]: [string, any]) => (
                <Card key={status}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{status.replace('_', ' ')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_changes || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-type" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              {Object.entries(summary.by_type || {}).map(([type, count]: [string, any]) => (
                <Card key={type}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{type}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_changes || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="cab-agenda" className="space-y-4">
          {cabAgenda.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Calendar className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No CAB meetings scheduled.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {cabAgenda.map((item: any) => (
                <Card key={item.change_id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{item.type}</Badge>
                          <Badge variant="secondary">Risk: {item.risk} ({item.risk_score})</Badge>
                          <Badge variant="default">{item.status}</Badge>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{item.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono">{item.change_number}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>CAB Meeting: <span className="font-semibold">{formatDate(item.meeting_at)}</span></span>
                          <span>Approvals: <span className="font-semibold">{item.approvals_count}/{item.required_approvals}</span></span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create Change Request</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Title *</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Brief title" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Description *</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Detailed description of the change" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Type *</Label>
                <Select value={form.change_type} onValueChange={(v: string) => setForm({ ...form, change_type: v })} options={CHANGE_TYPES} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Category</Label>
                <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="general" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Risk Level *</Label>
                <Select value={form.risk_level} onValueChange={(v: string) => setForm({ ...form, risk_level: v })} options={RISK_LEVELS.map(r => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <Label className="text-xs">Impact Score (1-5)</Label>
                  <Input type="number" min={1} max={5} value={form.impact_score} onChange={(e) => setForm({ ...form, impact_score: Number(e.target.value) })} />
                </label>
                <label className="flex flex-col gap-1">
                  <Label className="text-xs">Likelihood Score (1-5)</Label>
                  <Input type="number" min={1} max={5} value={form.likelihood_score} onChange={(e) => setForm({ ...form, likelihood_score: Number(e.target.value) })} />
                </label>
              </div>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Affected Systems (comma-separated)</Label>
                <Input value={form.affected_systems} onChange={(e) => setForm({ ...form, affected_systems: e.target.value })} placeholder="sys-a, sys-b, sys-c" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Rollback Plan</Label>
                <Input value={form.rollback_plan} onChange={(e) => setForm({ ...form, rollback_plan: e.target.value })} placeholder="Steps to rollback if needed" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Implementation Plan</Label>
                <Input value={form.implementation_plan} onChange={(e) => setForm({ ...form, implementation_plan: e.target.value })} placeholder="Step-by-step implementation" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Test Plan</Label>
                <Input value={form.test_plan} onChange={(e) => setForm({ ...form, test_plan: e.target.value })} placeholder="How to validate the change" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">CAB Meeting Date</Label>
                <Input type="datetime-local" value={form.cab_meeting_at} onChange={(e) => setForm({ ...form, cab_meeting_at: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Required Approvals</Label>
                <Input type="number" min={1} max={10} value={form.required_approvals} onChange={(e) => setForm({ ...form, required_approvals: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Assigned To</Label>
                <Input value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} placeholder="User ID or name" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Implementation Start</Label>
                <Input type="datetime-local" value={form.implementation_start} onChange={(e) => setForm({ ...form, implementation_start: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Implementation End</Label>
                <Input type="datetime-local" value={form.implementation_end} onChange={(e) => setForm({ ...form, implementation_end: e.target.value })} />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreate}>Create Change Request</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Dialog */}
      <Dialog open={scheduleOpen.open} onOpenChange={() => setScheduleOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Implementation</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Start Date/Time *</Label>
              <Input type="datetime-local" value={scheduleForm.start} onChange={(e) => setScheduleForm({ ...scheduleForm, start: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">End Date/Time *</Label>
              <Input type="datetime-local" value={scheduleForm.end} onChange={(e) => setScheduleForm({ ...scheduleForm, end: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setScheduleOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleSchedule}>Schedule</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={approveOpen.open} onOpenChange={() => setApproveOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Change</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Comment (optional)</Label>
              <Input value={approveForm.comment} onChange={(e) => setApproveForm({ ...approveForm, comment: e.target.value })} placeholder="Approval comment..." />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setApproveOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleApprove}>Approve</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectOpen.open} onOpenChange={() => setRejectOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Change</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Reason *</Label>
              <Input value={rejectForm.reason} onChange={(e) => setRejectForm({ ...rejectForm, reason: e.target.value })} placeholder="Reason for rejection" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectOpen({ open: false })}>Cancel</Button>
              <Button variant="destructive" onClick={handleReject}>Reject</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Change lifecycle: Draft → Submitted → Approved → Scheduled → Implementing → Implemented/Rolled Back → Closed.
        Emergency changes skip to Scheduled automatically. Risk Score = Impact × Likelihood (1-25).
      </p>
    </div>
  );
}
