'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  Calendar,
  ClipboardList,
  FileText,
  FileTypeText,
  LayoutGrid,
  Landmark,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal, ModalContent, ModalHeader, ModalDescription, ModalFooter } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab =
  | 'overview'
  | 'requisitions'
  | 'candidates'
  | 'applications'
  | 'interviews'
  | 'offers'
  | 'events';
type Action =
  | 'requisition'
  | 'candidate'
  | 'application'
  | 'stage'
  | 'interview'
  | 'score'
  | 'offer'
  | 'offerStatus'
  | 'reqStatus'
  | 'detail'
  | null;

const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern', 'apprentice'];
const REQUISITION_STATUSES = ['draft', 'open', 'on_hold', 'closed', 'cancelled'];
const CANDIDATE_STATUSES = ['active', 'hired', 'rejected', 'withdrawn', 'blacklisted'];
const APPLICATION_STAGES = ['applied', 'screen', 'assess', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];
const INTERVIEW_TYPES = ['phone', 'technical', 'behavioural', 'panel', 'onsite'];
const INTERVIEW_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'];
const RECOMMENDATIONS = ['strong_hire', 'hire', 'no_hire', 'strong_no_hire'];
const OFFER_STATUSES = ['draft', 'approved', 'sent', 'accepted', 'declined', 'withdrawn'];

const today = () => new Date().toISOString().slice(0, 10);

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'USD') =>
  `${currency} ${num(value).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

const statusTone = (status: string): any => {
  if (['open', 'active', 'completed', 'accepted', 'hired', 'posted'].includes(status))
    return 'default';
  if (['draft', 'scheduled', 'applied', 'screen', 'assess', 'interview', 'offer'].includes(status))
    return 'secondary';
  if (['on_hold', 'withdrawn', 'declined', 'cancelled', 'no_show'].includes(status)) return 'outline';
  return 'destructive';
};

interface Form {
  [key: string]: string | number | boolean;
}

const emptyForm = (): Form => ({
  code: '',
  title: '',
  department: '',
  location: '',
  employment_type: 'full_time',
  openings: '1',
  budget_min: '',
  budget_max: '',
  currency: 'USD',
  hiring_manager: '',
  target_date: today(),
  status: 'draft',
  onboarding_course_id: '',
  description: '',
  notes: '',
  ref: '',
  name: '',
  email: '',
  phone: '',
  source: '',
  candidate_location: '',
  current_employer: '',
  current_title: '',
  expected_salary: '',
  tags: '',
  candidate_status: 'active',
  candidate_notes: '',
  requisition_id: '',
  candidate_id: '',
  application_stage: 'applied',
  application_rating: '0',
  application_source: '',
  applied_at: today(),
  cover_note: '',
  application_notes: '',
  interview_application_id: '',
  interview_round: '1',
  interview_type: 'technical',
  interview_scheduled_at: today(),
  interviewer: '',
  interview_status: 'scheduled',
  interview_score: '',
  interview_recommendation: '',
  interview_notes: '',
  offer_application_id: '',
  offer_salary: '0',
  offer_currency: 'USD',
  offer_joining_date: today(),
  offer_notes: '',
});

export default function RecruitingPage() {
  const [stats, setStats] = useState<any>(null);
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [action, setAction] = useState<Action>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, r, c, a, i, o] = await Promise.all([
        apiGet<any>('/private/recruiting/dashboard'),
        apiGet<any>('/private/recruiting/requisitions'),
        apiGet<any>('/private/recruiting/candidates'),
        apiGet<any>('/private/recruiting/applications?page=1&limit=200'),
        apiGet<any>('/private/recruiting/interviews?page=1&limit=200'),
        apiGet<any>('/private/recruiting/offers?page=1&limit=200'),
      ]);
      setStats(d);
      setRequisitions(r?.items || []);
      setCandidates(c?.items || []);
      setApplications(a?.items || []);
      setInterviews(i?.items || []);
      setOffers(o?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load recruiting data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSelected(null);
    setSaving(false);
    if (next === 'detail' && id) {
      try {
        // detail handled per-tab via selected
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load detail'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'requisition': {
          await apiPost('/private/recruiting/requisitions', {
            code: form.code,
            title: form.title,
            department: form.department || undefined,
            location: form.location || undefined,
            employment_type: form.employment_type,
            openings: Number(form.openings),
            budget_min: form.budget_min ? Number(form.budget_min) : undefined,
            budget_max: form.budget_max ? Number(form.budget_max) : undefined,
            currency: form.currency || undefined,
            hiring_manager: form.hiring_manager || undefined,
            target_date: form.target_date || undefined,
            status: form.status,
            onboarding_course_id: form.onboarding_course_id || undefined,
            description: form.description || undefined,
            notes: form.notes || undefined,
          });
          break;
        }
        case 'candidate': {
          await apiPost('/private/recruiting/candidates', {
            ref: form.ref,
            name: form.name,
            email: form.email,
            phone: form.phone || undefined,
            source: form.source || undefined,
            location: form.candidate_location || undefined,
            current_employer: form.current_employer || undefined,
            current_title: form.current_title || undefined,
            expected_salary: form.expected_salary ? Number(form.expected_salary) : undefined,
            tags: form.tags || undefined,
            status: form.candidate_status,
            notes: form.candidate_notes || undefined,
          });
          break;
        }
        case 'application': {
          await apiPost('/private/recruiting/applications', {
            requisition_id: form.requisition_id,
            candidate_id: form.candidate_id,
            stage: form.application_stage,
            rating: form.application_rating ? Number(form.application_rating) : undefined,
            source: form.application_source || undefined,
            applied_at: form.applied_at || today(),
            cover_note: form.cover_note || undefined,
            notes: form.application_notes || undefined,
          });
          break;
        }
        case 'stage': {
          await apiPost(`/private/recruiting/applications/${targetId}/stage`, {
            stage: form.application_stage,
            rating: form.application_rating ? Number(form.application_rating) : undefined,
            notes: form.application_notes || undefined,
          });
          break;
        }
        case 'interview': {
          await apiPost('/private/recruiting/interviews', {
            application_id: form.interview_application_id,
            round: Number(form.interview_round),
            type: form.interview_type,
            scheduled_at: form.interview_scheduled_at,
            interviewer: form.interviewer || undefined,
            status: form.interview_status,
            score: form.interview_score ? Number(form.interview_score) : undefined,
            recommendation: form.interview_recommendation || undefined,
            notes: form.interview_notes || undefined,
          });
          break;
        }
        case 'score': {
          await apiPost(`/private/recruiting/interviews/${targetId}/score`, {
            score: Number(form.interview_score),
            recommendation: form.interview_recommendation || undefined,
            notes: form.interview_notes || undefined,
          });
          break;
        }
        case 'offer': {
          await apiPost('/private/recruiting/offers', {
            application_id: form.offer_application_id,
            salary: Number(form.offer_salary),
            currency: form.offer_currency,
            joining_date: form.offer_joining_date || undefined,
            notes: form.offer_notes || undefined,
          });
          break;
        }
        case 'offerStatus': {
          await apiPost(`/private/recruiting/offers/${targetId}/status`, {
            status: form.offer_notes ? 'sent' : 'draft',
            notes: form.offer_notes || undefined,
          });
          break;
        }
        case 'reqStatus': {
          await apiPost(`/private/recruiting/requisitions/${targetId}/status`, {
            status: form.status,
          });
          break;
        }
      }
      toast.success('Action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' | 'date' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select
          value={String(form[key] || '')}
          onValueChange={(value) => setForm({ ...form, [key]: value })}
        >
          <option value="">— select —</option>
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea
          value={String(form[key] || '')}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <Input
          type={type}
          value={String(form[key] || '')}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  const reqName = (id: string) =>
    requisitions.find((r) => r.id === id)?.code || id?.slice(0, 8) || '—';
  const candName = (id: string) =>
    candidates.find((c) => c.id === id)?.name || id?.slice(0, 8) || '—';
  const appLabel = (id: string) => {
    const app = applications.find((a) => a.id === id);
    if (!app) return id?.slice(0, 8) || '—';
    return `${candName(app.candidate_id)} → ${reqName(app.requisition_id)}`;
  };

  const tbody = (items: any[], render: (row: any) => React.ReactNode) =>
    items.length ? (
      items.map((row) => (
        <tr key={row.id} className="border-b text-sm">
          <td className="px-3 py-2">{render(row)}</td>
        </tr>
      ))
    ) : (
      <tr>
        <td className="px-3 py-4 text-center text-muted-foreground">No records</td>
      </tr>
    );

  const statCard = (title: string, value: string | number, subtitle?: string) => (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-xl font-semibold">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="text-right"></div>
      </div>
    </Card>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'requisition':
        return (
          <>
            {field('code', 'Requisition code')}
            {field('title', 'Job title')}
            {field('department', 'Department')}
            {field('location', 'Location')}
            {field('employment_type', 'Employment type', 'select', EMPLOYMENT_TYPES)}
            {field('openings', 'Openings', 'number')}
            {field('budget_min', 'Budget min', 'number')}
            {field('budget_max', 'Budget max', 'number')}
            {field('currency', 'Currency')}
            {field('hiring_manager', 'Hiring manager')}
            {field('target_date', 'Target date', 'date')}
            {field('status', 'Status', 'select', REQUISITION_STATUSES)}
            {field('description', 'Description', 'textarea')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'candidate':
        return (
          <>
            {field('ref', 'Reference ID')}
            {field('name', 'Full name')}
            {field('email', 'Email')}
            {field('phone', 'Phone')}
            {field('source', 'Source')}
            {field('candidate_location', 'Location')}
            {field('current_employer', 'Current employer')}
            {field('current_title', 'Current title')}
            {field('expected_salary', 'Expected salary', 'number')}
            {field('tags', 'Tags')}
            {field('candidate_status', 'Status', 'select', CANDIDATE_STATUSES)}
            {field('candidate_notes', 'Notes', 'textarea')}
          </>
        );
      case 'application':
        return (
          <>
            {field('requisition_id', 'Requisition ID')}
            {field('candidate_id', 'Candidate ID')}
            {field('application_stage', 'Stage', 'select', APPLICATION_STAGES)}
            {field('application_rating', 'Rating (0-100)', 'number')}
            {field('application_source', 'Source')}
            {field('applied_at', 'Applied at', 'date')}
            {field('cover_note', 'Cover note', 'textarea')}
            {field('application_notes', 'Notes', 'textarea')}
          </>
        );
      case 'stage':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {appLabel(targetId)}
            </div>
            {field('application_stage', 'New stage', 'select', APPLICATION_STAGES)}
            {field('application_rating', 'Rating (0-100)', 'number')}
            {field('application_notes', 'Notes', 'textarea')}
          </>
        );
      case 'interview':
        return (
          <>
            {field('interview_application_id', 'Application ID')}
            {field('interview_round', 'Round', 'number')}
            {field('interview_type', 'Type', 'select', INTERVIEW_TYPES)}
            {field('interview_scheduled_at', 'Scheduled at', 'date')}
            {field('interviewer', 'Interviewer')}
            {field('interview_status', 'Status', 'select', INTERVIEW_STATUSES)}
            {field('interview_score', 'Score (0-100)', 'number')}
            {field('interview_recommendation', 'Recommendation', 'select', RECOMMENDATIONS)}
            {field('interview_notes', 'Notes', 'textarea')}
          </>
        );
      case 'score':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Interview {targetId.slice(0, 8)}
            </div>
            {field('interview_score', 'Score (0-100)', 'number')}
            {field('interview_recommendation', 'Recommendation', 'select', RECOMMENDATIONS)}
            {field('interview_notes', 'Notes', 'textarea')}
          </>
        );
      case 'offer':
        return (
          <>
            {field('offer_application_id', 'Application ID')}
            {field('offer_salary', 'Salary', 'number')}
            {field('offer_currency', 'Currency')}
            {field('offer_joining_date', 'Joining date', 'date')}
            {field('offer_notes', 'Notes', 'textarea')}
          </>
        );
      case 'offerStatus':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Offer {targetId.slice(0, 8)}
            </div>
            {field('offer_notes', 'Notes / decision', 'textarea')}
          </>
        );
      case 'reqStatus':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {reqName(targetId)}
            </div>
            {field('status', 'New status', 'select', REQUISITION_STATUSES)}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle = (): string => {
    const titles: Record<Exclude<Action, null>, string> = {
      requisition: 'New requisition',
      candidate: 'New candidate',
      application: 'New application',
      stage: 'Advance application',
      interview: 'Schedule interview',
      score: 'Score interview',
      offer: 'Draft offer',
      offerStatus: 'Offer decision',
      reqStatus: 'Requisition status',
      detail: 'Details',
    };
    return titles[action as Exclude<Action, null>] || 'Action';
  };

  const tabsCfg: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'requisitions', label: 'Requisitions', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'candidates', label: 'Candidates', icon: <User className="h-4 w-4" /> },
    { id: 'applications', label: 'Applications', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'interviews', label: 'Interviews', icon: <Calendar className="h-4 w-4" /> },
    { id: 'offers', label: 'Offers', icon: <FileText className="h-4 w-4" /> },
    { id: 'events', label: 'Timeline', icon: <TrendingUp className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Talent Acquisition</h1>
          <p className="text-muted-foreground text-sm">
            Requisitions, candidates, applications, interviews and offers.
          </p>
        </div>
        <Button onClick={() => open('requisition')}>
          <Plus className="mr-2 h-4 w-4" /> New requisition
        </Button>
      </div>

      {stats && tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            ['Requisitions', stats.requisitions, 'Total openings'],
            ['Open', stats.openRequisitions, 'Currently hiring'],
            ['Candidates', stats.candidates, 'Talent pool'],
            ['Active', stats.activeCandidates, 'Available'],
            ['Applications', stats.applications, 'In progress'],
            ['Offers accepted', stats.acceptedOffers, 'Hired'],
          ].map(([title, value, subtitle]) => statCard(title, value, subtitle))}
        </div>
      )}

      <div className="flex gap-2 border-b border-border pb-2">
        {tabsCfg.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(t.id)}
          >
            {t.icon} {t.label}
          </Button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              {tab === 'overview' ? (
                <>
                  <th className="pb-2">Requisition</th>
                  <th className="pb-2">Title</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Openings</th>
                  <th className="pb-2">Filled</th>
                  <th className="pb-2">Health</th>
                  <th className="pb-2"></th>
                </>
              ) : tab === 'candidates' ? (
                <>
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Email</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Source</th>
                  <th className="pb-2"></th>
                </>
              ) : tab === 'applications' ? (
                <>
                  <th className="pb-2">Application</th>
                  <th className="pb-2">Stage</th>
                  <th className="pb-2">Rating</th>
                  <th className="pb-2"></th>
                </>
              ) : tab === 'interviews' ? (
                <>
                  <th className="pb-2">Application</th>
                  <th className="pb-2">Round</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2"></th>
                </>
              ) : tab === 'offers' ? (
                <>
                  <th className="pb-2">Offer</th>
                  <th className="pb-2">Salary</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2"></th>
                </>
              ) : (
                <>
                  <th className="pb-2">Entity</th>
                  <th className="pb-2">Action</th>
                  <th className="pb-2">Time</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center">
                  <Skeleton className="h-8 w-32" />
                </td>
              </tr>
            ) : tab === 'overview' ? (
              tbody(requisitions, (r) => (
                <>
                  <td className="px-3 py-2">{r.code}</td>
                  <td className="px-3 py-2">{r.title}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusTone(r.status)}>{r.status}</Badge>
                  </td>
                  <td className="px-3 py-2">{r.openings}</td>
                  <td className="px-3 py-2">{r.filled}</td>
                  <td className="px-3 py-2">{r.status === 'open' ? 'Hiring' : r.status}</td>
                  <td className="px-3 py-2">
                    <Button size="sm" onClick={() => setSelected(r)}>View</Button>
                  </td>
                </>
              ))
            ) : tab === 'candidates' ? (
              tbody(candidates, (c) => (
                <>
                  <td className="px-3 py-2">{c.name}</td>
                  <td className="px-3 py-2">{c.email}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusTone(c.status)}>{c.status}</Badge>
                  </td>
                  <td className="px-3 py-2">{c.source || '—'}</td>
                  <td className="px-3 py-2">
                    <Button size="sm" onClick={() => setSelected(c)}>View</Button>
                  </td>
                </>
              ))
            ) : tab === 'applications' ? (
              tbody(applications, (a) => (
                <>
                  <td className="px-3 py-2">{appLabel(a.id)}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusTone(a.stage)}>{a.stage}</Badge>
                  </td>
                  <td className="px-3 py-2">{a.rating}</td>
                  <td className="px-3 py-2">
                    <Button
                      size="sm"
                      onClick={() => open('stage', a.id)}
                    >
                      Advance
                    </Button>
                  </td>
                </>
              ))
            ) : tab === 'interviews' ? (
              tbody(interviews, (i) => (
                <>
                  <td className="px-3 py-2">{appLabel(i.application_id)}</td>
                  <td className="px-3 py-2">{i.round}</td>
                  <td className="px-3 py-2">{i.type}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusTone(i.status)}>{i.status}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    <Button size="sm" onClick={() => open('score', i.id)}>
                      Score
                    </Button>
                  </td>
                </>
              ))
            ) : tab === 'offers' ? (
              tbody(offers, (o) => (
                <>
                  <td className="px-3 py-2">{appLabel(o.application_id)}</td>
                  <td className="px-3 py-2">{money(o.salary, o.currency)}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusTone(o.status)}>{o.status}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    <Button size="sm" onClick={() => open('offerStatus', o.id)}>
                      Decide
                    </Button>
                  </td>
                </>
              ))
            ) : (
              tbody(events, (e) => (
                <>
                  <td className="px-3 py-2">{e.entityType}</td>
                  <td className="px-3 py-2">{e.action}</td>
                  <td className="px-3 py-2">{new Date(e.created_at).toLocaleString()}</td>
                </>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && tab !== 'overview' && (
        <Card className="mt-4 p-4">
          <p className="font-medium mb-2">{selected.name || selected.title || selected.code}</p>
          <pre className="text-xs text-muted-foreground overflow-auto max-h-48">{JSON.stringify(selected, null, 2)}</pre>
        </Card>
      )}

      <Modal open={action !== null} onOpenChange={(open) => open || setAction(null)}>
        <ModalContent>
          <ModalHeader>{modalTitle()}</ModalHeader>
          <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <ModalDescription className="mb-4">{modalFields()}</ModalDescription>
            <ModalFooter>
              <Button type="button" onClick={() => setAction(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
