'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  Loader2,
  Mail,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  User,
  UserCheck,
  UserMinus,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SelectTrigger, SelectValue, SelectItem, SelectContent } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const JOB_STATUSES = ['draft', 'open', 'paused', 'closed', 'filled'] as const;
const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'freelance'] as const;
const CANDIDATE_STATUSES = ['applied', 'screening', 'interviewing', 'offer', 'hired', 'rejected', 'withdrawn'] as const;
const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected'] as const;
const INTERVIEW_STAGES = ['phone_screen', 'technical', 'manager', 'final', 'offer_discussion'] as const;
const INTERVIEW_OUTCOMES = ['pass', 'fail', 'hold', 'pending'] as const;
const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'withdrawn', 'expired'] as const;

type Tab = 'dashboard' | 'jobs' | 'candidates' | 'applications' | 'interviews' | 'offers';
type Action = 'job' | 'candidate' | 'application_status' | 'interview' | 'interview_outcome' | 'offer' | 'offer_status';

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    draft: 'secondary', open: 'default', paused: 'outline', closed: 'default', filled: 'default',
    applied: 'secondary', screening: 'outline', interviewing: 'default', offer: 'default', hired: 'default', rejected: 'destructive', withdrawn: 'destructive',
    submitted: 'secondary', under_review: 'outline', shortlisted: 'default',
    pass: 'default', fail: 'destructive', hold: 'outline', pending: 'secondary',
    sent: 'outline', accepted: 'default', expired: 'destructive',
  };
  return map[status] ?? 'outline';
};

const emptyForm = () => ({
  title: '',
  description: '',
  requirements: '',
  responsibilities: '',
  job_type: 'full_time',
  employment_type: '',
  department: '',
  location: '',
  remote_policy: '',
  salary_min: '',
  salary_max: '',
  currency_code: 'INR',
  openings_count: '1',
  open_date: today(),
  close_date: '',
  hiring_manager_id: '',
  recruiter_id: '',
  full_name: '',
  email: '',
  phone: '',
  headline: '',
  summary: '',
  resume_url: '',
  linkedin_url: '',
  current_employer: '',
  current_title: '',
  years_experience: '0',
  notice_period_days: '0',
  expected_ctc: '',
  current_ctc: '',
  skills: '[]',
  source: '',
  referred_by: '',
  job_id: '',
  candidate_id: '',
  cover_letter: '',
  status: 'submitted',
  screening_notes: '',
  screened_by: '',
  application_id: '',
  stage: 'phone_screen',
  scheduled_at: today(),
  duration_minutes: '30',
  interviewer_id: '',
  interviewer_name: '',
  location: '',
  meeting_url: '',
  agenda: '',
  outcome: 'pending',
  recommendation: '',
  feedback: '',
  offered_ctc: '',
  currency_code: 'INR',
  variable_pay: '0',
  signing_bonus: '0',
  start_date: today(),
  expiry_date: today(),
  terms: '',
  note: '',
});

export default function RecruitmentPage() {
  const [stats, setStats] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<any>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [st, j, c, a, i, o] = await Promise.all([
        apiGet<any>('/private/recruitment/stats'),
        apiGet<any>('/private/recruitment/jobs'),
        apiGet<any>('/private/recruitment/candidates'),
        apiGet<any>('/private/recruitment/applications'),
        apiGet<any>('/private/recruitment/interviews'),
        apiGet<any>('/private/recruitment/offers'),
      ]);
      setStats(st);
      setJobs(j?.items || []);
      setCandidates(c?.items || []);
      setApplications(a?.items || []);
      setInterviews(i?.items || []);
      setOffers(o?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load recruitment data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'job': {
          await apiPost('/private/recruitment/jobs', {
            title: form.title,
            description: form.description || undefined,
            requirements: form.requirements || undefined,
            responsibilities: form.responsibilities || undefined,
            job_type: form.job_type,
            employment_type: form.employment_type || undefined,
            department: form.department || undefined,
            location: form.location || undefined,
            remote_policy: form.remote_policy || undefined,
            salary_min: form.salary_min || undefined,
            salary_max: form.salary_max || undefined,
            currency_code: form.currency_code,
            openings_count: num(form.openings_count, 1),
            open_date: form.open_date || undefined,
            close_date: form.close_date || undefined,
            hiring_manager_id: form.hiring_manager_id || undefined,
            recruiter_id: form.recruiter_id || undefined,
          });
          break;
        }
        case 'candidate': {
          await apiPost('/private/recruitment/candidates', {
            full_name: form.full_name,
            email: form.email,
            phone: form.phone || undefined,
            headline: form.headline || undefined,
            summary: form.summary || undefined,
            resume_url: form.resume_url || undefined,
            linkedin_url: form.linkedin_url || undefined,
            current_employer: form.current_employer || undefined,
            current_title: form.current_title || undefined,
            years_experience: num(form.years_experience),
            notice_period_days: num(form.notice_period_days),
            expected_ctc: form.expected_ctc || undefined,
            current_ctc: form.current_ctc || undefined,
            currency_code: form.currency_code,
            skills: JSON.parse(form.skills || '[]'),
            source: form.source || undefined,
            referred_by: form.referred_by || undefined,
          });
          break;
        }
        case 'application_status': {
          await apiPatch(`/private/recruitment/applications/${targetId}/status`, {
            status: form.status,
            screening_notes: form.screening_notes || undefined,
            screened_by: form.screened_by || undefined,
          });
          break;
        }
        case 'interview': {
          await apiPost('/private/recruitment/interviews', {
            application_id: form.application_id,
            candidate_id: form.candidate_id,
            job_id: form.job_id,
            stage: form.stage,
            scheduled_at: form.scheduled_at,
            duration_minutes: num(form.duration_minutes, 30),
            interviewer_id: form.interviewer_id,
            interviewer_name: form.interviewer_name,
            location: form.location || undefined,
            meeting_url: form.meeting_url || undefined,
            agenda: form.agenda || undefined,
          });
          break;
        }
        case 'interview_outcome': {
          await apiPatch(`/private/recruitment/interviews/${targetId}/outcome`, {
            outcome: form.outcome,
            recommendation: form.recommendation || undefined,
            feedback: form.feedback || undefined,
          });
          break;
        }
        case 'offer': {
          await apiPost('/private/recruitment/offers', {
            application_id: form.application_id,
            offered_ctc: num(form.offered_ctc),
            currency_code: form.currency_code,
            variable_pay: num(form.variable_pay),
            signing_bonus: num(form.signing_bonus),
            start_date: form.start_date,
            expiry_date: form.expiry_date,
            terms: form.terms || undefined,
          });
          break;
        }
        case 'offer_status': {
          await apiPatch(`/private/recruitment/offers/${targetId}/status`, {
            status: form.status,
            response_note: form.note || undefined,
          });
          break;
        }
      }
      setAction(null);
      await load();
      toast.success('Saved successfully');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Recruitment & ATS</h1>
          <p className="text-muted-foreground">Jobs, candidates, applications, interviews & offers.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => open('job')}>New Job</Button>
          <Button onClick={() => open('candidate')}>New Candidate</Button>
          <Button onClick={() => open('offer')}>New Offer</Button>
        </div>
      </div>

      {tab === 'dashboard' && stats && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Open Jobs</CardTitle>
                <Briefcase className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.jobs.open}</div>
                <p className="text-xs text-muted-foreground">{stats.jobs.total} total</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Candidates</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.candidates.total}</div>
                <p className="text-xs text-muted-foreground">In talent pool</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Applications</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.applications.total}</div>
                <p className="text-xs text-muted-foreground">This period</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Offers Accepted</CardTitle>
                <UserCheck className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.offers.accepted}</div>
                <p className="text-xs text-muted-foreground">{stats.offers.total} total offers</p>
              </CardContent>
            </Card>
          </div>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardTitle className="text-sm">Conversion Funnel</CardTitle>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Application → Interview</span>
                  <span className="font-medium">{stats.conversion.application_to_interview}%</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Interview → Offer</span>
                  <span className="font-medium">{stats.conversion.interview_to_offer}%</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Offer → Hire</span>
                  <span className="font-medium">{stats.conversion.offer_to_hire}%</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Total Offered CTC</span>
                  <span className="font-medium">₹{stats.offers.total_offered_ctc?.toLocaleString() || 0}</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardTitle className="text-sm">Applications by Status</CardTitle>
              <CardContent className="space-y-1">
                {Object.entries(stats.applications.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex justify-between text-sm">
                    <Badge variant={statusBadge(status)}>{status}</Badge>
                    <span>{count}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardTitle className="text-sm">Offers by Status</CardTitle>
              <CardContent className="space-y-1">
                {Object.entries(stats.offers.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex justify-between text-sm">
                    <Badge variant={statusBadge(status)}>{status}</Badge>
                    <span>{count}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {tab === 'jobs' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job No.</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Openings</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-4">
                      <EmptyState title="No job openings" description="Create your first job requisition." />
                    </TableCell>
                  </TableRow>
                ) : (
                  jobs.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell className="font-mono">{j.jobNumber}</TableCell>
                      <TableCell>{j.title}</TableCell>
                      <TableCell>{j.department || '-'}</TableCell>
                      <TableCell>{j.jobType}</TableCell>
                      <TableCell>{j.openingsFilled}/{j.openingsCount}</TableCell>
                      <TableCell><Badge variant={statusBadge(j.status)}>{j.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm(j); open('job', j.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'candidates' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Current Role</TableHead>
                  <TableHead>Experience</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {candidates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No candidates" description="Add candidates to your talent pool." />
                    </TableCell>
                  </TableRow>
                ) : (
                  candidates.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.fullName}</TableCell>
                      <TableCell>{c.email}</TableCell>
                      <TableCell>{c.currentTitle || '-'}</TableCell>
                      <TableCell>{c.yearsExperience} yrs</TableCell>
                      <TableCell><Badge variant={statusBadge(c.status)}>{c.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm(c); open('candidate', c.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'applications' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>App No.</TableHead>
                  <TableHead>Job</TableHead>
                  <TableHead>Candidate</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Applied</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No applications" description="Candidates will appear here when they apply." />
                    </TableCell>
                  </TableRow>
                ) : (
                  applications.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono">{a.applicationNumber}</TableCell>
                      <TableCell>{a.jobId}</TableCell>
                      <TableCell>{a.candidateId}</TableCell>
                      <TableCell><Badge variant={statusBadge(a.status)}>{a.status}</Badge></TableCell>
                      <TableCell>{a.appliedAt?.split('T')[0] || '-'}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm({ ...a, status: a.status }); open('application_status', a.id); }}>Update</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'interviews' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Interviewer</TableHead>
                  <TableHead>Scheduled</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {interviews.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No interviews scheduled" description="Schedule interviews for candidates." />
                    </TableCell>
                  </TableRow>
                ) : (
                  interviews.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell>{i.applicationId}</TableCell>
                      <TableCell>{i.stage}</TableCell>
                      <TableCell>{i.interviewerName}</TableCell>
                      <TableCell>{i.scheduledAt?.split('T')[0] || '-'}</TableCell>
                      <TableCell><Badge variant={statusBadge(i.outcome || 'pending')}>{i.outcome || 'pending'}</Badge></TableCell>
                      <TableCell className="text-right">
                        {i.outcome === null || i.outcome === 'pending' ? (
                          <Button size="sm" onClick={() => { setForm(i); open('interview_outcome', i.id); }}>Record</Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => { setForm(i); open('interview_outcome', i.id); }}>Edit</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'offers' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Offer No.</TableHead>
                  <TableHead>Candidate</TableHead>
                  <TableHead>CTC</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No offers" description="Create offers for candidates." />
                    </TableCell>
                  </TableRow>
                ) : (
                  offers.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono">{o.offerNumber}</TableCell>
                      <TableCell>{o.candidateId}</TableCell>
                      <TableCell>₹{num(o.offeredCtc).toLocaleString()}</TableCell>
                      <TableCell><Badge variant={statusBadge(o.status)}>{o.status}</Badge></TableCell>
                      <TableCell>{o.expiryDate?.split('T')[0] || '-'}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm(o); open('offer_status', o.id); }}>Update</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {(action === 'job' || action === 'candidate' || action === 'application_status' || action === 'interview' || action === 'interview_outcome' || action === 'offer' || action === 'offer_status') && (
        <Modal open={!!action} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">{action.replace('_', ' ')}</h2>
              <Button size="sm" onClick={() => setAction(null)}>Close</Button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <div className="space-y-3">
                {action === 'job' && (
                  <>
                    <Input placeholder="Job title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    <Textarea placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Select value={form.job_type} onValueChange={(v: string) => setForm({ ...form, job_type: v })}>
                        <SelectTrigger><SelectValue placeholder="Job type" /></SelectTrigger>
                        <SelectContent>{JOB_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                      </Select>
                      <Select value={form.status || 'draft'} onValueChange={(v: string) => setForm({ ...form, status: v })}>
                        <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                        <SelectContent>{JOB_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Input placeholder="Department" value={form.department || ''} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                    <Input placeholder="Location" value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="number" placeholder="Min salary" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} />
                      <Input type="number" placeholder="Max salary" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" placeholder="Open date" value={form.open_date} onChange={(e) => setForm({ ...form, open_date: e.target.value })} />
                      <Input type="date" placeholder="Close date" value={form.close_date} onChange={(e) => setForm({ ...form, close_date: e.target.value })} />
                    </div>
                  </>
                )}
                {action === 'candidate' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Input placeholder="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                      <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    </div>
                    <Input placeholder="Phone" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    <Input placeholder="Current title" value={form.current_title || ''} onChange={(e) => setForm({ ...form, current_title: e.target.value })} />
                    <Input placeholder="Current employer" value={form.current_employer || ''} onChange={(e) => setForm({ ...form, current_employer: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="number" placeholder="Years experience" value={form.years_experience} onChange={(e) => setForm({ ...form, years_experience: e.target.value })} />
                      <Input type="number" placeholder="Notice period (days)" value={form.notice_period_days} onChange={(e) => setForm({ ...form, notice_period_days: e.target.value })} />
                    </div>
                    <Input placeholder="Expected CTC" value={form.expected_ctc || ''} onChange={(e) => setForm({ ...form, expected_ctc: e.target.value })} />
                    <Textarea placeholder="Skills (JSON array)" value={form.skills || '[]'} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
                  </>
                )}
                {action === 'application_status' && (
                  <>
                    <p className="text-sm text-muted-foreground">Update application <span className="font-mono">{targetId}</span></p>
                    <Select value={form.status} onValueChange={(v: string) => setForm({ ...form, status: v })}>
                      <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>{APPLICATION_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                    <Textarea placeholder="Screening notes" value={form.screening_notes || ''} onChange={(e) => setForm({ ...form, screening_notes: e.target.value })} />
                  </>
                )}
                {action === 'interview' && (
                  <>
                    <Input placeholder="Application ID" value={form.application_id} onChange={(e) => setForm({ ...form, application_id: e.target.value })} />
                    <Input placeholder="Candidate ID" value={form.candidate_id} onChange={(e) => setForm({ ...form, candidate_id: e.target.value })} />
                    <Input placeholder="Job ID" value={form.job_id} onChange={(e) => setForm({ ...form, job_id: e.target.value })} />
                    <Select value={form.stage} onValueChange={(v: string) => setForm({ ...form, stage: v })}>
                      <SelectTrigger><SelectValue placeholder="Stage" /></SelectTrigger>
                      <SelectContent>{INTERVIEW_STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input type="datetime-local" placeholder="Scheduled at" value={form.scheduled_at?.slice(0, 16) || ''} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
                    <Input type="number" placeholder="Duration (min)" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} />
                    <Input placeholder="Interviewer ID" value={form.interviewer_id} onChange={(e) => setForm({ ...form, interviewer_id: e.target.value })} />
                    <Input placeholder="Interviewer name" value={form.interviewer_name} onChange={(e) => setForm({ ...form, interviewer_name: e.target.value })} />
                  </>
                )}
                {action === 'interview_outcome' && (
                  <>
                    <p className="text-sm text-muted-foreground">Record outcome for interview <span className="font-mono">{targetId}</span></p>
                    <Select value={form.outcome} onValueChange={(v: string) => setForm({ ...form, outcome: v })}>
                      <SelectTrigger><SelectValue placeholder="Outcome" /></SelectTrigger>
                      <SelectContent>{INTERVIEW_OUTCOMES.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input placeholder="Recommendation" value={form.recommendation || ''} onChange={(e) => setForm({ ...form, recommendation: e.target.value })} />
                    <Textarea placeholder="Feedback" value={form.feedback || ''} onChange={(e) => setForm({ ...form, feedback: e.target.value })} />
                  </>
                )}
                {action === 'offer' && (
                  <>
                    <Input placeholder="Application ID" value={form.application_id} onChange={(e) => setForm({ ...form, application_id: e.target.value })} />
                    <Input type="number" placeholder="Offered CTC" value={form.offered_ctc} onChange={(e) => setForm({ ...form, offered_ctc: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="number" placeholder="Variable pay" value={form.variable_pay} onChange={(e) => setForm({ ...form, variable_pay: e.target.value })} />
                      <Input type="number" placeholder="Signing bonus" value={form.signing_bonus} onChange={(e) => setForm({ ...form, signing_bonus: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" placeholder="Start date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                      <Input type="date" placeholder="Expiry date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
                    </div>
                    <Textarea placeholder="Terms" value={form.terms || ''} onChange={(e) => setForm({ ...form, terms: e.target.value })} />
                  </>
                )}
                {action === 'offer_status' && (
                  <>
                    <p className="text-sm text-muted-foreground">Update offer <span className="font-mono">{targetId}</span></p>
                    <Select value={form.status} onValueChange={(v: string) => setForm({ ...form, status: v })}>
                      <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>{OFFER_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                    <Textarea placeholder="Response note" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  </>
                )}
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}