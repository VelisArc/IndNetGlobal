'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  Handshake,
  Inbox,
  ListChecks,
  Mail,
  Phone,
  Plus,
  Trash2,
  TrendingUp,
  UserRound,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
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

/* ------------------------------------------------------------------ types */

interface CrmSummary {
  stage_funnel: Array<{ stage: string; count: number; value: number }>;
  open_pipeline_value: number;
  weighted_forecast: number;
  win_rate_pct: number;
  won_this_quarter: { count: number; value: number };
  lost_this_quarter: number;
  open_deals: number;
  contacts_total: number;
  activities_overdue: number;
  activities_due_7d: number;
  new_leads_30d: number;
}

interface CrmContact {
  id: string;
  contact_type: string;
  name: string;
  company_name: string;
  designation: string;
  email: string | null;
  phone: string | null;
  source: string;
  lifecycle: string;
  tags: string[];
  owner_user_id: string | null;
  notes: string;
  next_follow_up_at: string | null;
  created_at: string;
}

interface CrmDeal {
  id: string;
  deal_number: string;
  title: string;
  contact_id: string;
  supplier_name: string;
  stage: string;
  probability: number;
  amount: number;
  currency: string;
  expected_close_date: string | null;
  actual_close_date: string | null;
  lost_reason: string | null;
  version: number;
  created_at: string;
}

interface CrmActivity {
  id: string;
  type: string;
  subject: string;
  body: string;
  status: string;
  due_at: string | null;
  completed_at: string | null;
  contact_id: string | null;
  deal_id: string | null;
  created_at: string;
}

/* -------------------------------------------------------------- constants */

const BOARD_STAGES = [
  { id: 'lead', label: 'Lead' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
] as const;

const LIFECYCLE_OPTIONS = [
  { value: 'lead', label: 'Lead' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'opportunity', label: 'Opportunity' },
  { value: 'customer', label: 'Customer' },
  { value: 'churned', label: 'Churned' },
  { value: 'lost', label: 'Lost' },
];

const LIFECYCLE_VARIANT: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary'> = {
  lead: 'default',
  contacted: 'info',
  qualified: 'primary',
  opportunity: 'warning',
  customer: 'success',
  churned: 'danger',
  lost: 'danger',
};

const SOURCE_OPTIONS = [
  { value: 'manual', label: 'Manual' },
  { value: 'inquiry', label: 'Inquiry' },
  { value: 'rfx', label: 'RFx' },
  { value: 'referral', label: 'Referral' },
  { value: 'import', label: 'Import' },
];

const CONTACT_TYPE_OPTIONS = [
  { value: 'person', label: 'Person' },
  { value: 'company', label: 'Company' },
];

const ACTIVITY_TYPE_OPTIONS = [
  { value: 'note', label: 'Note' },
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'task', label: 'Task' },
];

const ACTIVITY_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const shortDate = (value?: string | null): string => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const errorMessage = (err: any, fallback: string): string => {
  const raw = err?.response?.data?.message ?? err?.message;
  if (Array.isArray(raw)) return raw.filter(Boolean).join(', ') || fallback;
  return typeof raw === 'string' && raw.trim() ? raw : fallback;
};

const emptyContactForm = {
  contact_type: 'person',
  name: '',
  company_name: '',
  designation: '',
  email: '',
  phone: '',
  source: 'manual',
  lifecycle: 'lead',
  tags: '',
  notes: '',
  next_follow_up_at: '',
};

const emptyDealForm = {
  title: '',
  contact_id: '',
  supplier_name: '',
  amount: '',
  currency: 'INR',
  expected_close_date: '',
  notes: '',
};

const emptyActivityForm = {
  subject: '',
  type: 'task',
  contact_id: '',
  deal_id: '',
  body: '',
  due_at: '',
};

export default function CrmPage() {
  const [summary, setSummary] = useState<CrmSummary | null>(null);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pipeline' | 'contacts' | 'activities'>('pipeline');
  const [saving, setSaving] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [activityStatusFilter, setActivityStatusFilter] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState('');

  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<CrmContact | null>(null);
  const [contactForm, setContactForm] = useState({ ...emptyContactForm });

  const [captureModal, setCaptureModal] = useState(false);
  const [inquiryId, setInquiryId] = useState('');

  const [dealModal, setDealModal] = useState(false);
  const [dealForm, setDealForm] = useState({ ...emptyDealForm });

  const [activityModal, setActivityModal] = useState(false);
  const [activityForm, setActivityForm] = useState({ ...emptyActivityForm });

  const [lostModal, setLostModal] = useState<{ deal: CrmDeal; stage: string } | null>(null);
  const [lostReason, setLostReason] = useState('');

  const contactNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const contact of contacts) map.set(contact.id, contact.name);
    return map;
  }, [contacts]);

  const fetchAll = async () => {
    const [summaryRes, contactsRes, dealsRes, activitiesRes] = await Promise.allSettled([
      apiGet<CrmSummary>('/private/crm/summary'),
      apiGet<{ items: CrmContact[]; total: number }>('/private/crm/contacts', {
        limit: 100,
        ...(contactSearch ? { q: contactSearch } : {}),
      }),
      apiGet<{ items: CrmDeal[]; total: number }>('/private/crm/deals', { limit: 200 }),
      apiGet<{ items: CrmActivity[]; total: number }>('/private/crm/activities', {
        limit: 200,
        ...(activityStatusFilter ? { status: activityStatusFilter } : {}),
        ...(activityTypeFilter ? { type: activityTypeFilter } : {}),
      }),
    ]);
    if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value);
    if (contactsRes.status === 'fulfilled' && Array.isArray(contactsRes.value?.items)) {
      setContacts(contactsRes.value.items);
    }
    if (dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value?.items)) {
      setDeals(dealsRes.value.items);
    }
    if (activitiesRes.status === 'fulfilled' && Array.isArray(activitiesRes.value?.items)) {
      setActivities(activitiesRes.value.items);
    }
    if (summaryRes.status === 'rejected') {
      toast.error(errorMessage(summaryRes.reason, 'Could not load the CRM summary'));
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactSearch, activityStatusFilter, activityTypeFilter]);

  /* ------------------------------------------------------------- contacts */

  const openCreateContact = () => {
    setEditingContact(null);
    setContactForm({ ...emptyContactForm });
    setContactModal(true);
  };

  const openEditContact = (contact: CrmContact) => {
    setEditingContact(contact);
    setContactForm({
      contact_type: contact.contact_type || 'person',
      name: contact.name || '',
      company_name: contact.company_name || '',
      designation: contact.designation || '',
      email: contact.email || '',
      phone: contact.phone || '',
      source: contact.source || 'manual',
      lifecycle: contact.lifecycle || 'lead',
      tags: (contact.tags || []).join(', '),
      notes: contact.notes || '',
      next_follow_up_at: contact.next_follow_up_at
        ? new Date(contact.next_follow_up_at).toISOString().slice(0, 10)
        : '',
    });
    setContactModal(true);
  };

  const saveContact = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        contact_type: contactForm.contact_type,
        name: contactForm.name.trim(),
        company_name: contactForm.company_name.trim() || undefined,
        designation: contactForm.designation.trim() || undefined,
        email: contactForm.email.trim() || undefined,
        phone: contactForm.phone.trim() || undefined,
        source: contactForm.source,
        lifecycle: contactForm.lifecycle,
        tags: contactForm.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        notes: contactForm.notes.trim() || undefined,
        next_follow_up_at: contactForm.next_follow_up_at || undefined,
      };
      if (editingContact) {
        await apiPatch(`/private/crm/contacts/${editingContact.id}`, payload);
        toast.success(`${payload.name} updated`);
      } else {
        await apiPost('/private/crm/contacts', payload);
        toast.success(`${payload.name} added to the pipeline`);
      }
      setContactModal(false);
      setEditingContact(null);
      setContactForm({ ...emptyContactForm });
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not save the contact'));
    } finally {
      setSaving(false);
    }
  };

  const deleteContact = async (contact: CrmContact) => {
    try {
      await apiDelete(`/private/crm/contacts/${contact.id}`);
      toast.success(`${contact.name} removed`);
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not delete the contact'));
    }
  };

  const captureFromInquiry = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      // The route carries the inquiry id in both the path and the body so the
      // endpoint works for clients that only read one of the two.
      await apiPost(`/private/crm/contacts/${inquiryId.trim()}/from-inquiry`, {
        inquiry_id: inquiryId.trim(),
      });
      toast.success('Inquiry captured as a CRM contact');
      setCaptureModal(false);
      setInquiryId('');
      setTab('contacts');
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not capture the inquiry'));
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------------- deals */

  const openCreateDeal = () => {
    setDealForm({ ...emptyDealForm });
    setDealModal(true);
  };

  const saveDeal = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/crm/deals', {
        title: dealForm.title.trim(),
        contact_id: dealForm.contact_id.trim(),
        supplier_name: dealForm.supplier_name.trim() || undefined,
        amount: Number(dealForm.amount || 0),
        currency: dealForm.currency,
        expected_close_date: dealForm.expected_close_date || undefined,
        notes: dealForm.notes.trim() || undefined,
      });
      toast.success('Deal added to the board');
      setDealModal(false);
      setDealForm({ ...emptyDealForm });
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not create the deal'));
    } finally {
      setSaving(false);
    }
  };

  const moveDeal = async (deal: CrmDeal, stage: string, lost_reason?: string) => {
    try {
      await apiPost(`/private/crm/deals/${deal.id}/stage`, { stage, lost_reason });
      toast.success(`${deal.deal_number} moved to ${stage}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Stage change rejected'));
    }
  };

  const onStageSelect = (deal: CrmDeal, stage: string) => {
    if (!stage || stage === deal.stage) return;
    if (stage === 'lost') {
      setLostModal({ deal, stage });
      setLostReason('');
      return;
    }
    void moveDeal(deal, stage);
  };

  const confirmLost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lostModal) return;
    setSaving(true);
    try {
      await moveDeal(lostModal.deal, lostModal.stage, lostReason.trim());
      setLostModal(null);
      setLostReason('');
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------- activities */

  const openCreateActivity = () => {
    setActivityForm({ ...emptyActivityForm });
    setActivityModal(true);
  };

  const saveActivity = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/crm/activities', {
        subject: activityForm.subject.trim(),
        type: activityForm.type,
        contact_id: activityForm.contact_id.trim() || undefined,
        deal_id: activityForm.deal_id.trim() || undefined,
        body: activityForm.body.trim() || undefined,
        due_at: activityForm.due_at || undefined,
      });
      toast.success('Activity logged');
      setActivityModal(false);
      setActivityForm({ ...emptyActivityForm });
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not log the activity'));
    } finally {
      setSaving(false);
    }
  };

  const completeActivity = async (activity: CrmActivity) => {
    try {
      await apiPost(`/private/crm/activities/${activity.id}/complete`, {});
      toast.success('Activity completed');
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not complete the activity'));
    }
  };

  const cancelActivity = async (activity: CrmActivity) => {
    try {
      await apiPost(`/private/crm/activities/${activity.id}/cancel`, {});
      toast.success('Activity cancelled');
      await fetchAll();
    } catch (err: any) {
      toast.error(errorMessage(err, 'Could not cancel the activity'));
    }
  };

  /* ----------------------------------------------------------------- view */

  const overdueCount = summary?.activities_overdue ?? 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <Toaster position="top-right" />
        <div className="space-y-2">
          <Skeleton variant="text" className="w-1/3" />
          <Skeleton variant="text" className="w-2/3" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/2" />
              <Skeleton variant="text" className="w-3/4" />
            </Card>
          ))}
        </div>
        <Card>
          <Skeleton variant="chart" />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">CRM & Sales Pipeline</h2>
          <p className="mt-1 text-sm text-text-muted">
            Contacts, staged deals with weighted forecasting, and the follow-up activity ledger that keeps both honest.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportCsv('crm-deals.csv', [
                ['Deal #', 'Title', 'Contact', 'Stage', 'Probability', 'Amount', 'Expected Close'],
                ...deals.map((deal) => [
                  deal.deal_number,
                  deal.title,
                  contactNameById.get(deal.contact_id) || deal.contact_id,
                  deal.stage,
                  deal.probability,
                  Number(deal.amount || 0),
                  deal.expected_close_date || '',
                ]),
              ])
            }
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Deals
          </Button>
          <Button variant="outline" onClick={() => setCaptureModal(true)} leftIcon={<Inbox className="h-4 w-4" />}>
            Capture from Inquiry
          </Button>
          <Button onClick={openCreateDeal} leftIcon={<Plus className="h-4 w-4" />}>
            New Deal
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Open Pipeline</p>
            <p className="mt-1 text-2xl font-bold text-text">{money.format(Number(summary.open_pipeline_value || 0))}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.open_deals || 0} open deals</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Weighted Forecast</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">{money.format(Number(summary.weighted_forecast || 0))}</p>
            <p className="mt-1 text-xs text-text-muted">Probability-adjusted open value</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Win Rate</p>
            <p className="mt-1 text-2xl font-bold text-success-700">{summary.win_rate_pct ?? 0}%</p>
            <p className="mt-1 text-xs text-text-muted">{summary.lost_this_quarter || 0} lost this quarter</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Won This Quarter</p>
            <p className="mt-1 text-2xl font-bold text-success-700">{money.format(Number(summary.won_this_quarter?.value || 0))}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.won_this_quarter?.count || 0} closed-won deals</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Overdue Follow-ups</p>
            <p className={`mt-1 text-2xl font-bold ${overdueCount ? 'text-danger-600' : 'text-text'}`}>{overdueCount}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.activities_due_7d || 0} due in 7 days</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {[
          { id: 'pipeline' as const, label: 'Pipeline', icon: TrendingUp },
          { id: 'contacts' as const, label: `Contacts (${contacts.length})`, icon: Building2 },
          { id: 'activities' as const, label: `Activities (${activities.length})`, icon: ListChecks },
        ].map((entry) => (
          <button
            key={entry.id}
            onClick={() => setTab(entry.id)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === entry.id
                ? 'bg-primary-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <entry.icon className="h-4 w-4" />
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'pipeline' && (
        deals.length === 0 ? (
          <EmptyState
            icon={<Handshake className="h-8 w-8 text-text-light" />}
            title="No deals in the pipeline"
            description="Create a deal against a contact to track stage, probability and the expected close date."
            action={{ label: 'New Deal', onClick: openCreateDeal }}
          />
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[1100px] grid-cols-6 gap-3">
              {BOARD_STAGES.map((column) => {
                const columnDeals = deals.filter((deal) => deal.stage === column.id);
                const columnValue = columnDeals.reduce(
                  (sum, deal) => sum + Number(deal.amount || 0),
                  0,
                );
                return (
                  <div key={column.id} className="rounded-lg border border-border bg-surface-muted/40">
                    <div className="border-b border-border px-3 py-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase text-text-muted">{column.label}</p>
                        <span className="text-xs font-semibold text-text">{columnDeals.length}</span>
                      </div>
                      <p className="text-xs text-text-muted">{money.format(columnValue)}</p>
                    </div>
                    <div className="space-y-2 p-2">
                      {columnDeals.length === 0 ? (
                        <p className="px-1 py-3 text-center text-xs text-text-muted">No deals</p>
                      ) : (
                        columnDeals.map((deal) => (
                          <Card key={deal.id} className="space-y-2 p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-text">{deal.title}</p>
                                <p className="font-mono text-xs text-text-muted">{deal.deal_number}</p>
                              </div>
                              <Badge variant={deal.stage === 'won' ? 'success' : deal.stage === 'lost' ? 'danger' : 'info'}>
                                {deal.stage}
                              </Badge>
                            </div>
                            <p className="text-sm font-bold text-text">{money.format(Number(deal.amount || 0))}</p>
                            <dl className="space-y-1 text-xs text-text-muted">
                              <div className="flex items-center gap-1">
                                <dt className="sr-only">Contact</dt>
                                <UserRound className="h-3 w-3" aria-hidden="true" />
                                <dd>{contactNameById.get(deal.contact_id) || deal.supplier_name || 'Unassigned'}</dd>
                              </div>
                              <div className="flex items-center gap-1">
                                <dt className="sr-only">Probability</dt>
                                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                                <dd>{deal.probability}% probability</dd>
                              </div>
                              <div className="flex items-center gap-1">
                                <dt className="sr-only">Expected close</dt>
                                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                                <dd>
                                  {deal.actual_close_date
                                    ? `Closed ${shortDate(deal.actual_close_date)}`
                                    : `Expected ${shortDate(deal.expected_close_date)}`}
                                </dd>
                              </div>
                            </dl>
                            {deal.stage === 'lost' && deal.lost_reason && (
                              <p className="text-xs text-danger-600">Lost: {deal.lost_reason}</p>
                            )}
                            <label className="block text-xs font-medium text-text-muted" htmlFor={`stage-${deal.id}`}>
                              Move to stage
                              <select
                                id={`stage-${deal.id}`}
                                className="mt-1 w-full rounded-lg border border-border bg-white px-2 py-1.5 text-xs"
                                value={deal.stage}
                                onChange={(event) => onStageSelect(deal, event.target.value)}
                              >
                                {BOARD_STAGES.map((stage) => (
                                  <option key={stage.id} value={stage.id} disabled={stage.id === deal.stage}>
                                    {stage.id === deal.stage ? `${stage.label} (current)` : stage.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </Card>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {tab === 'contacts' && (
        contacts.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-8 w-8 text-text-light" />}
            title="No CRM contacts yet"
            description="Add a contact manually or capture an inbound marketplace inquiry to start the pipeline."
            action={{ label: 'New Contact', onClick: openCreateContact }}
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3">
              <input
                className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
                placeholder="Search name, company, email…"
                aria-label="Search contacts"
                value={contactSearch}
                onChange={(event) => setContactSearch(event.target.value)}
              />
              <Button size="sm" onClick={openCreateContact} leftIcon={<Plus className="h-3 w-3" />}>
                New Contact
              </Button>
            </div>
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Reach</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Lifecycle</th>
                  <th className="px-4 py-3">Next follow-up</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => (
                  <tr key={contact.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium text-text">{contact.name}</p>
                      {contact.designation && (
                        <p className="text-xs text-text-muted">{contact.designation}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-muted">{contact.company_name || '—'}</td>
                    <td className="px-4 py-3 text-xs text-text-muted">
                      {contact.email && (
                        <span className="flex items-center gap-1">
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          {contact.email}
                        </span>
                      )}
                      {contact.phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          {contact.phone}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-muted capitalize">{contact.source}</td>
                    <td className="px-4 py-3">
                      <Badge variant={LIFECYCLE_VARIANT[contact.lifecycle] || 'default'}>
                        {contact.lifecycle}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-text-muted">{shortDate(contact.next_follow_up_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEditContact(contact)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void deleteContact(contact)}
                          leftIcon={<Trash2 className="h-3 w-3" />}
                          aria-label={`Delete ${contact.name}`}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}

      {tab === 'activities' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full max-w-[220px]">
              <Select
                label="Status"
                value={activityStatusFilter}
                options={[{ value: '', label: 'All statuses' }, ...ACTIVITY_STATUS_OPTIONS]}
                onChange={(event) => setActivityStatusFilter(event.target.value)}
              />
            </div>
            <div className="w-full max-w-[220px]">
              <Select
                label="Type"
                value={activityTypeFilter}
                options={[{ value: '', label: 'All types' }, ...ACTIVITY_TYPE_OPTIONS]}
                onChange={(event) => setActivityTypeFilter(event.target.value)}
              />
            </div>
            <div className="ml-auto">
              <Button onClick={openCreateActivity} leftIcon={<Plus className="h-4 w-4" />}>
                Log Activity
              </Button>
            </div>
          </div>

          {activities.length === 0 ? (
            <EmptyState
              icon={<ListChecks className="h-8 w-8 text-text-light" />}
              title="No activities logged"
              description="Log calls, emails, meetings and follow-up tasks against a contact or a deal."
              action={{ label: 'Log Activity', onClick: openCreateActivity }}
            />
          ) : (
            activities.map((activity) => {
              const now = Date.now();
              const dueTime = activity.due_at ? new Date(activity.due_at).getTime() : null;
              const overdue = activity.status === 'open' && dueTime !== null && dueTime < now;
              const dueSoon =
                activity.status === 'open' &&
                dueTime !== null &&
                dueTime >= now &&
                dueTime <= now + 7 * 86_400_000;
              return (
                <Card key={activity.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize">{activity.type}</span>
                        <h3 className="font-semibold text-text">{activity.subject}</h3>
                        {activity.status === 'open' ? (
                          <Badge variant="warning">Open</Badge>
                        ) : activity.status === 'completed' ? (
                          <Badge variant="success">Completed</Badge>
                        ) : (
                          <Badge variant="default">Cancelled</Badge>
                        )}
                        {overdue && (
                          <Badge variant="danger">
                            <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                            Overdue
                          </Badge>
                        )}
                        {dueSoon && <Badge variant="info">Due in 7 days</Badge>}
                      </div>
                      <p className="text-xs text-text-muted">
                        {activity.contact_id
                          ? `Contact: ${contactNameById.get(activity.contact_id) || activity.contact_id}`
                          : 'Deal-level activity'}
                        {' · '}
                        Due {shortDate(activity.due_at)}
                        {activity.completed_at ? ` · Completed ${shortDate(activity.completed_at)}` : ''}
                      </p>
                      {activity.body && <p className="text-xs text-text-muted">{activity.body}</p>}
                    </div>
                    {activity.status === 'open' && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void completeActivity(activity)}
                          leftIcon={<CheckCircle2 className="h-3 w-3" />}
                        >
                          Complete
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void cancelActivity(activity)}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* ------------------------------------------------------- contacts */}

      <Modal
        isOpen={contactModal}
        onClose={() => setContactModal(false)}
        title={editingContact ? `Edit ${editingContact.name}` : 'New CRM Contact'}
        size="lg"
      >
        <form onSubmit={saveContact} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Contact type"
              value={contactForm.contact_type}
              options={CONTACT_TYPE_OPTIONS}
              onChange={(event) => setContactForm({ ...contactForm, contact_type: event.target.value })}
            />
            <Select
              label="Lifecycle stage"
              value={contactForm.lifecycle}
              options={LIFECYCLE_OPTIONS}
              onChange={(event) => setContactForm({ ...contactForm, lifecycle: event.target.value })}
            />
            <Input
              label="Name"
              required
              value={contactForm.name}
              onChange={(event) => setContactForm({ ...contactForm, name: event.target.value })}
              placeholder="Acme Manufacturing"
            />
            <Input
              label="Company name"
              value={contactForm.company_name}
              onChange={(event) => setContactForm({ ...contactForm, company_name: event.target.value })}
            />
            <Input
              label="Designation"
              value={contactForm.designation}
              onChange={(event) => setContactForm({ ...contactForm, designation: event.target.value })}
              placeholder="Procurement Head"
            />
            <Select
              label="Source"
              value={contactForm.source}
              options={SOURCE_OPTIONS}
              onChange={(event) => setContactForm({ ...contactForm, source: event.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={contactForm.email}
              onChange={(event) => setContactForm({ ...contactForm, email: event.target.value })}
              placeholder="buyer@acme.test"
            />
            <Input
              label="Phone"
              value={contactForm.phone}
              onChange={(event) => setContactForm({ ...contactForm, phone: event.target.value })}
              placeholder="+91 98765 43210"
            />
            <Input
              label="Tags (comma separated)"
              value={contactForm.tags}
              onChange={(event) => setContactForm({ ...contactForm, tags: event.target.value })}
              placeholder="enterprise, q1-campaign"
            />
            <Input
              label="Next follow-up date"
              type="date"
              value={contactForm.next_follow_up_at}
              onChange={(event) => setContactForm({ ...contactForm, next_follow_up_at: event.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            value={contactForm.notes}
            onChange={(event) => setContactForm({ ...contactForm, notes: event.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setContactModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {editingContact ? 'Save Contact' : 'Create Contact'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={captureModal}
        onClose={() => setCaptureModal(false)}
        title="Capture Inquiry as Contact"
        size="md"
      >
        <form onSubmit={captureFromInquiry} className="space-y-4">
          <p className="text-xs text-text-muted">
            Paste the marketplace inquiry UUID. Inquiries that were already captured are refused, so the pipeline never receives the same lead twice.
          </p>
          <Input
            label="Inquiry UUID"
            required
            value={inquiryId}
            onChange={(event) => setInquiryId(event.target.value)}
            placeholder="e.g. 6f1c…-4b2a"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCaptureModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} rightIcon={<ArrowRight className="h-4 w-4" />}>
              Capture Inquiry
            </Button>
          </div>
        </form>
      </Modal>

      {/* ----------------------------------------------------------- deals */}

      <Modal isOpen={dealModal} onClose={() => setDealModal(false)} title="New Deal" size="lg">
        <form onSubmit={saveDeal} className="space-y-4">
          <Input
            label="Deal title"
            required
            value={dealForm.title}
            onChange={(event) => setDealForm({ ...dealForm, title: event.target.value })}
            placeholder="Annual bracket supply agreement"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Contact"
              required
              value={dealForm.contact_id}
              options={[
                { value: '', label: contacts.length ? 'Select a contact' : 'No contacts yet' },
                ...contacts.map((contact) => ({ value: contact.id, label: contact.name })),
              ]}
              onChange={(event) => setDealForm({ ...dealForm, contact_id: event.target.value })}
            />
            <Input
              label="Counterparty (optional)"
              value={dealForm.supplier_name}
              onChange={(event) => setDealForm({ ...dealForm, supplier_name: event.target.value })}
            />
            <Input
              label="Deal value"
              type="number"
              min={0}
              step="0.01"
              value={dealForm.amount}
              onChange={(event) => setDealForm({ ...dealForm, amount: event.target.value })}
            />
            <Input
              label="Currency"
              value={dealForm.currency}
              onChange={(event) => setDealForm({ ...dealForm, currency: event.target.value.toUpperCase() })}
            />
            <Input
              label="Expected close date"
              type="date"
              value={dealForm.expected_close_date}
              onChange={(event) => setDealForm({ ...dealForm, expected_close_date: event.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            value={dealForm.notes}
            onChange={(event) => setDealForm({ ...dealForm, notes: event.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDealModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Create Deal
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!lostModal}
        onClose={() => setLostModal(null)}
        title={`Mark ${lostModal?.deal.deal_number || 'deal'} as lost`}
        size="md"
      >
        <form onSubmit={confirmLost} className="space-y-4">
          <p className="text-xs text-text-muted">
            A lost deal is settled and can never be reopened. Record why it was lost (2–300 characters).
          </p>
          <Textarea
            label="Lost reason"
            required
            value={lostReason}
            onChange={(event) => setLostReason(event.target.value)}
            rows={3}
            placeholder="Lost on price to an incumbent supplier"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLostModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" isLoading={saving}>
              Mark Lost
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------------ activities */}

      <Modal isOpen={activityModal} onClose={() => setActivityModal(false)} title="Log Activity" size="lg">
        <form onSubmit={saveActivity} className="space-y-4">
          <Input
            label="Subject"
            required
            value={activityForm.subject}
            onChange={(event) => setActivityForm({ ...activityForm, subject: event.target.value })}
            placeholder="Send revised quotation"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Type"
              value={activityForm.type}
              options={ACTIVITY_TYPE_OPTIONS}
              onChange={(event) => setActivityForm({ ...activityForm, type: event.target.value })}
            />
            <Input
              label="Due date"
              type="date"
              value={activityForm.due_at}
              onChange={(event) => setActivityForm({ ...activityForm, due_at: event.target.value })}
              helperText="Tasks default to three days out"
            />
            <Select
              label="Contact (either contact or deal)"
              value={activityForm.contact_id}
              options={[
                { value: '', label: activityForm.deal_id ? 'Deal-level activity' : 'Select a contact' },
                ...contacts.map((contact) => ({ value: contact.id, label: contact.name })),
              ]}
              onChange={(event) =>
                setActivityForm({ ...activityForm, contact_id: event.target.value, deal_id: '' })
              }
            />
            <Select
              label="Deal (either contact or deal)"
              value={activityForm.deal_id}
              options={[
                { value: '', label: activityForm.contact_id ? 'Contact-level activity' : 'Select a deal' },
                ...deals.map((deal) => ({ value: deal.id, label: `${deal.deal_number} · ${deal.title}` })),
              ]}
              onChange={(event) =>
                setActivityForm({ ...activityForm, deal_id: event.target.value, contact_id: '' })
              }
            />
          </div>
          <Textarea
            label="Details"
            value={activityForm.body}
            onChange={(event) => setActivityForm({ ...activityForm, body: event.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setActivityModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Log Activity
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}