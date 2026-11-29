'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Target,
  Plus,
  Users,
  Handshake,
  PhoneCall,
  RefreshCw,
  ArrowRightLeft,
  CalendarClock,
  Trash2,
  ListChecks,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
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

const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
  'disqualified',
] as const;

const OPEN_LEAD_STATUSES = ['new', 'contacted', 'qualified', 'proposal', 'negotiation'];

const STAGES = ['qualification', 'needs_analysis', 'proposal', 'negotiation', 'won', 'lost'] as const;

const STAGE_LABELS: Record<string, string> = {
  qualification: 'Qualification',
  needs_analysis: 'Needs Analysis',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

const LEAD_SOURCES = ['direct', 'marketplace', 'referral', 'campaign', 'trade_show', 'website', 'import', 'other'];

const ACTIVITY_TYPES = ['call', 'email', 'meeting', 'note', 'task', 'visit', 'demo'];

const ACTIVITY_OUTCOMES = ['neutral', 'positive', 'negative', 'no_response', 'follow_up'];

function money(value: unknown): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  if (status === 'won') return 'success';
  if (status === 'lost' || status === 'disqualified') return 'danger';
  if (status === 'negotiation' || status === 'proposal') return 'info';
  if (status === 'qualified' || status === 'contacted') return 'warning';
  return 'neutral';
}

const emptyLeadForm = {
  company_name: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  source: 'direct',
  industry: '',
  region: '',
  country: 'India',
  estimated_value: '',
  owner_name: '',
  next_follow_up_at: '',
  notes: '',
};

const emptyActivityForm = {
  lead_id: '',
  opportunity_id: '',
  subject: '',
  activity_type: 'note',
  outcome: 'neutral',
  body: '',
  duration_minutes: '30',
  follow_up_at: '',
};

export default function SalesPipelinePage() {
  const [summary, setSummary] = useState<any>(null);
  const [leadPage, setLeadPage] = useState<any>(null);
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<{ overdue: any[]; upcoming: any[] }>({ overdue: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pipeline' | 'leads' | 'activities'>('pipeline');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [leadForm, setLeadForm] = useState({ ...emptyLeadForm });
  const [createLeadOpen, setCreateLeadOpen] = useState(false);
  const [activityForm, setActivityForm] = useState({ ...emptyActivityForm });
  const [logActivityOpen, setLogActivityOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<any>(null);
  const [convertForm, setConvertForm] = useState({ title: '', amount: '', expected_close_date: '', notes: '' });
  const [saving, setSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sum, leads, opps, follow] = await Promise.allSettled([
      apiGet<any>('/private/crm/summary'),
      apiGet<any>('/private/crm/leads', { limit: 100, ...(statusFilter ? { status: statusFilter } : {}), ...(search ? { q: search } : {}) }),
      apiGet<any>('/private/crm/opportunities', { limit: 100 }),
      apiGet<any>('/private/crm/follow-ups'),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (leads.status === 'fulfilled') setLeadPage(leads.value);
    if (opps.status === 'fulfilled') {
      const value = opps.value;
      setOpportunities(Array.isArray(value) ? value : value?.opportunities || []);
    }
    if (follow.status === 'fulfilled' && follow.value) {
      setFollowUps({ overdue: follow.value.overdue || [], upcoming: follow.value.upcoming || [] });
    }
    setLoading(false);
  }, [statusFilter, search]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const leads: any[] = leadPage?.leads || [];
  const pipeline = summary?.pipeline || [];
  const opportunityStats = summary?.opportunities || {};

  const createLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/crm/leads', {
        company_name: leadForm.company_name.trim(),
        contact_name: leadForm.contact_name.trim() || undefined,
        contact_email: leadForm.contact_email.trim() || undefined,
        contact_phone: leadForm.contact_phone.trim() || undefined,
        source: leadForm.source,
        industry: leadForm.industry.trim() || undefined,
        region: leadForm.region.trim() || undefined,
        country: leadForm.country.trim() || undefined,
        estimated_value: leadForm.estimated_value ? Number(leadForm.estimated_value) : undefined,
        owner_name: leadForm.owner_name.trim() || undefined,
        next_follow_up_at: leadForm.next_follow_up_at || undefined,
        notes: leadForm.notes.trim() || undefined,
      });
      toast.success('Lead captured');
      setLeadForm({ ...emptyLeadForm });
      setCreateLeadOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create the lead');
    } finally {
      setSaving(false);
    }
  };

  const advanceLead = async (lead: any, status: string) => {
    try {
      await apiPatch(`/private/crm/leads/${lead.id}`, { status, version: lead.version });
      toast.success(`Lead moved to ${status.replace('_', ' ')}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Lead update failed');
    }
  };

  const deleteLead = async (lead: any) => {
    try {
      await apiDelete(`/private/crm/leads/${lead.id}`);
      toast.success('Lead removed');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Lead could not be deleted');
    }
  };

  const convertLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/crm/leads/${convertTarget.id}/convert`, {
        title: convertForm.title.trim() || undefined,
        amount: convertForm.amount ? Number(convertForm.amount) : undefined,
        expected_close_date: convertForm.expected_close_date || undefined,
        notes: convertForm.notes.trim() || undefined,
      });
      toast.success('Lead converted into an opportunity');
      setConvertTarget(null);
      setConvertForm({ title: '', amount: '', expected_close_date: '', notes: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Conversion failed');
    } finally {
      setSaving(false);
    }
  };

  const logActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/crm/activities', {
        lead_id: activityForm.lead_id || undefined,
        opportunity_id: activityForm.opportunity_id || undefined,
        subject: activityForm.subject.trim(),
        activity_type: activityForm.activity_type,
        outcome: activityForm.outcome,
        body: activityForm.body.trim() || undefined,
        duration_minutes: activityForm.duration_minutes ? Number(activityForm.duration_minutes) : undefined,
        follow_up_at: activityForm.follow_up_at || undefined,
      });
      toast.success('Activity logged');
      setActivityForm({ ...emptyActivityForm });
      setLogActivityOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not log the activity');
    } finally {
      setSaving(false);
    }
  };

  const logFollowUpFor = (lead: any) => {
    setActivityForm({
      ...emptyActivityForm,
      lead_id: lead.id,
      subject: `Follow up with ${lead.company_name}`,
      activity_type: 'task',
      outcome: 'follow_up',
      follow_up_at: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    });
    setLogActivityOpen(true);
  };

  const weightedForecast = useMemo(
    () => pipeline.reduce((s: number, stage: any) => s + Number(stage.weighted || 0), 0),
    [pipeline],
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Sales Pipeline</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Track inbound leads, qualify opportunities and log every interaction. Deterministic scoring
            keeps triage consistent across the workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { setLogActivityOpen(true); setTab('activities'); }} leftIcon={<ListChecks className="h-4 w-4" />}>
            Log Activity
          </Button>
          <Button onClick={() => setCreateLeadOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Lead
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Open Leads</p>
          <p className="mt-1 text-2xl font-bold text-text">{summary?.leads?.open ?? '—'}</p>
          <p className="mt-1 text-xs text-text-muted">{summary?.leads?.total ?? 0} total captured</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Open Opportunities</p>
          <p className="mt-1 text-2xl font-bold text-primary-700">{opportunityStats.open ?? '—'}</p>
          <p className="mt-1 text-xs text-text-muted">{money(opportunityStats.open_value)} open value</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Weighted Forecast</p>
          <p className="mt-1 text-2xl font-bold text-success-700">{money(weightedForecast)}</p>
          <p className="mt-1 text-xs text-text-muted">Stage-probability adjusted</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Win Rate</p>
          <p className="mt-1 text-2xl font-bold text-text">{opportunityStats.win_rate_pct ?? 0}%</p>
          <p className="mt-1 text-xs text-text-muted">
            {opportunityStats.won ?? 0} won · {opportunityStats.lost ?? 0} lost
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {([
          ['pipeline', 'Pipeline', Target],
          ['leads', 'Leads', Users],
          ['activities', 'Follow-ups', CalendarClock],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key as any)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === key ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton variant="text" className="mb-3 w-1/3" />
              <Skeleton variant="text" className="mb-2" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'pipeline' ? (
        pipeline.length === 0 ? (
          <EmptyState
            icon={<Target className="h-8 w-8 text-text-light" />}
            title="No pipeline stages yet"
            description="Convert a qualified lead to open the first opportunity stage."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
            {pipeline.map((stage: any) => (
              <Card key={stage.stage} className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-text">{STAGE_LABELS[stage.stage] || stage.stage}</p>
                  <Badge tone={stage.stage === 'won' ? 'success' : stage.stage === 'lost' ? 'danger' : 'neutral'}>
                    {stage.count}
                  </Badge>
                </div>
                <p className="mt-3 text-lg font-bold text-text">{money(stage.amount)}</p>
                <p className="text-xs text-text-muted">Weighted {money(stage.weighted)}</p>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'leads' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Input
              placeholder="Search company, contact or lead number"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="max-w-[180px]">
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={() => void fetchAll()} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Refresh
            </Button>
          </div>
          {leads.length === 0 ? (
            <EmptyState
              icon={<Users className="h-8 w-8 text-text-light" />}
              title="No leads in this view"
              description="Capture a lead or clear the filters to see the full list."
              action={{ label: 'New Lead', onClick: () => setCreateLeadOpen(true) }}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Next Follow-up</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leads.map((lead: any) => (
                    <tr key={lead.id} className="hover:bg-surface-muted/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-text">{lead.company_name}</p>
                        <p className="text-xs text-text-muted">{lead.lead_number}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-text">{lead.contact_name || '—'}</p>
                        <p className="text-xs text-text-muted">{lead.contact_email || lead.contact_phone || ''}</p>
                      </td>
                      <td className="px-4 py-3 capitalize text-text-muted">{lead.source}</td>
                      <td className="px-4 py-3 font-semibold text-text">{money(lead.estimated_value)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={lead.score >= 70 ? 'success' : lead.score >= 40 ? 'warning' : 'neutral'}>{lead.score}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(lead.status)}>{lead.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{shortDate(lead.next_follow_up_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {OPEN_LEAD_STATUSES.includes(lead.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => logFollowUpFor(lead)}
                              leftIcon={<PhoneCall className="h-3.5 w-3.5" />}
                            >
                              Follow up
                            </Button>
                          )}
                          {lead.status === 'qualified' && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setConvertTarget(lead);
                                setConvertForm({
                                  title: lead.company_name,
                                  amount: String(lead.estimated_value || ''),
                                  expected_close_date: '',
                                  notes: '',
                                });
                              }}
                              leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                            >
                              Convert
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label="Delete lead"
                            onClick={() => void deleteLead(lead)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-danger-600" />
              <h3 className="text-sm font-bold text-text">Overdue follow-ups ({followUps.overdue.length})</h3>
            </div>
            {followUps.overdue.length === 0 ? (
              <p className="text-sm text-text-muted">Nothing overdue. Follow-ups land here when their date passes.</p>
            ) : (
              <ul className="space-y-2">
                {followUps.overdue.map((a: any) => (
                  <li key={a.id} className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm">
                    <p className="font-semibold text-text">{a.subject}</p>
                    <p className="text-xs text-text-muted">
                      Due {shortDate(a.follow_up_at)} · {a.actor_name || 'workspace'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Handshake className="h-4 w-4 text-primary-700" />
              <h3 className="text-sm font-bold text-text">Upcoming follow-ups ({followUps.upcoming.length})</h3>
            </div>
            {followUps.upcoming.length === 0 ? (
              <p className="text-sm text-text-muted">No scheduled touchpoints. Log an activity with a follow-up date.</p>
            ) : (
              <ul className="space-y-2">
                {followUps.upcoming.slice(0, 12).map((a: any) => (
                  <li key={a.id} className="rounded-lg border border-border p-3 text-sm">
                    <p className="font-semibold text-text">{a.subject}</p>
                    <p className="text-xs text-text-muted">Scheduled {shortDate(a.follow_up_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Modal
        isOpen={createLeadOpen}
        onClose={() => setCreateLeadOpen(false)}
        title="Capture a lead"
        size="lg"
      >
        <form className="space-y-4" onSubmit={createLead}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Company *</label>
              <Input
                required
                value={leadForm.company_name}
                onChange={(e) => setLeadForm({ ...leadForm, company_name: e.target.value })}
                placeholder="Acme Manufacturing"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Contact person</label>
              <Input
                value={leadForm.contact_name}
                onChange={(e) => setLeadForm({ ...leadForm, contact_name: e.target.value })}
                placeholder="Priya Nair"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Email</label>
              <Input
                type="email"
                value={leadForm.contact_email}
                onChange={(e) => setLeadForm({ ...leadForm, contact_email: e.target.value })}
                placeholder="priya@acme.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Phone</label>
              <Input
                value={leadForm.contact_phone}
                onChange={(e) => setLeadForm({ ...leadForm, contact_phone: e.target.value })}
                placeholder="+91 98xxx xxxxx"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Source</label>
              <Select value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Estimated value (₹)</label>
              <Input
                type="number"
                min={0}
                value={leadForm.estimated_value}
                onChange={(e) => setLeadForm({ ...leadForm, estimated_value: e.target.value })}
                placeholder="500000"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Industry</label>
              <Input
                value={leadForm.industry}
                onChange={(e) => setLeadForm({ ...leadForm, industry: e.target.value })}
                placeholder="Automotive components"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Region</label>
              <Input
                value={leadForm.region}
                onChange={(e) => setLeadForm({ ...leadForm, region: e.target.value })}
                placeholder="Pune, Maharashtra"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Country</label>
              <Input
                value={leadForm.country}
                onChange={(e) => setLeadForm({ ...leadForm, country: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Owner</label>
              <Input
                value={leadForm.owner_name}
                onChange={(e) => setLeadForm({ ...leadForm, owner_name: e.target.value })}
                placeholder="Sales owner"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Next follow-up</label>
              <Input
                type="date"
                value={leadForm.next_follow_up_at}
                onChange={(e) => setLeadForm({ ...leadForm, next_follow_up_at: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={3}
              value={leadForm.notes}
              onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
              placeholder="Context, requirements, next steps"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateLeadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save lead
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={logActivityOpen}
        onClose={() => setLogActivityOpen(false)}
        title="Log an interaction"
        size="lg"
      >
        <form className="space-y-4" onSubmit={logActivity}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Lead</label>
              <Select
                value={activityForm.lead_id}
                onChange={(e) => setActivityForm({ ...activityForm, lead_id: e.target.value, opportunity_id: '' })}
              >
                <option value="">Select a lead</option>
                {leads.map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.company_name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Opportunity</label>
              <Select
                value={activityForm.opportunity_id}
                onChange={(e) => setActivityForm({ ...activityForm, opportunity_id: e.target.value, lead_id: '' })}
              >
                <option value="">Select an opportunity</option>
                {opportunities.map((o: any) => (
                  <option key={o.id} value={o.id}>
                    {o.title || o.customer_name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Type</label>
              <Select
                value={activityForm.activity_type}
                onChange={(e) => setActivityForm({ ...activityForm, activity_type: e.target.value })}
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Outcome</label>
              <Select
                value={activityForm.outcome}
                onChange={(e) => setActivityForm({ ...activityForm, outcome: e.target.value })}
              >
                {ACTIVITY_OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {o.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-text">Subject *</label>
              <Input
                required
                value={activityForm.subject}
                onChange={(e) => setActivityForm({ ...activityForm, subject: e.target.value })}
                placeholder="Discovery call with procurement head"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Duration (minutes)</label>
              <Input
                type="number"
                min={0}
                value={activityForm.duration_minutes}
                onChange={(e) => setActivityForm({ ...activityForm, duration_minutes: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Follow-up date</label>
              <Input
                type="date"
                value={activityForm.follow_up_at}
                onChange={(e) => setActivityForm({ ...activityForm, follow_up_at: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={3}
              value={activityForm.body}
              onChange={(e) => setActivityForm({ ...activityForm, body: e.target.value })}
              placeholder="What was discussed and agreed"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLogActivityOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Log activity
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title={`Convert ${convertTarget?.company_name || 'lead'}`}
        size="md"
      >
        <form className="space-y-4" onSubmit={convertLead}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Opportunity title</label>
            <Input
              value={convertForm.title}
              onChange={(e) => setConvertForm({ ...convertForm, title: e.target.value })}
              placeholder="Annual component supply agreement"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Amount (₹)</label>
            <Input
              type="number"
              min={0}
              value={convertForm.amount}
              onChange={(e) => setConvertForm({ ...convertForm, amount: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Expected close date</label>
            <Input
              type="date"
              value={convertForm.expected_close_date}
              onChange={(e) => setConvertForm({ ...convertForm, expected_close_date: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={3}
              value={convertForm.notes}
              onChange={(e) => setConvertForm({ ...convertForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConvertTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Convert to opportunity
            </Button>
          </div>
        </form>
      </Modal>

      {opportunities.length > 0 && tab === 'pipeline' && (
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold text-text">Open opportunities</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="text-left text-xs font-semibold uppercase text-text-muted">
                <tr>
                  <th className="py-2 pr-4">Opportunity</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Expected close</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {opportunities
                  .filter((o: any) => STAGES.includes(o.stage))
                  .slice(0, 12)
                  .map((o: any) => (
                    <tr key={o.id}>
                      <td className="py-2 pr-4 font-medium text-text">{o.title}</td>
                      <td className="py-2 pr-4 text-text-muted">{o.customer_name || '—'}</td>
                      <td className="py-2 pr-4">
                        <Badge tone={o.stage === 'won' ? 'success' : 'info'}>{STAGE_LABELS[o.stage] || o.stage}</Badge>
                      </td>
                      <td className="py-2 pr-4 font-semibold text-text">{money(o.amount)}</td>
                      <td className="py-2 pr-4 text-text-muted">{shortDate(o.expected_close_date)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}