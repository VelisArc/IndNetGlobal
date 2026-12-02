'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileText,
  HelpCircle,
  LayoutGrid,
  ListChecks,
  MoreHorizontal,
  Plus,
  Target,
  TrendingUp,
  Users,
  Warning,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { DataTable } from '@/components/ui/data-table';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Toaster, toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';

const today = () => new Date().toISOString().slice(0, 10);

type Tab =
  | 'overview'
  | 'programs'
  | 'applications'
  | 'awards'
  | 'milestones'
  | 'compliance'
  | 'calculators'
  | 'events';

type ModalKind =
  | null
  | 'program'
  | 'application'
  | 'award'
  | 'milestone'
  | 'compliance'
  | 'program_status'
  | 'application_status'
  | 'award_status'
  | 'milestone_status'
  | 'compliance_status';

type StatusTone = 'default' | 'secondary' | 'destructive' | 'outline' | 'success';

const tone = (status?: string): StatusTone => {
  switch (status) {
    case 'awarded':
    case 'active':
    case 'completed':
    case 'accepted':
    case 'open':
    case 'submitted':
      return 'default';
    case 'draft':
    case 'pending':
    case 'on_track':
    case 'on_hold':
    case 'due_soon':
      return 'secondary';
    case 'archived':
    case 'closed':
    case 'rejected':
    case 'withdrawn':
    case 'terminated':
    case 'clawed_back':
      return 'outline';
    case 'overdue':
    case 'missed':
      return 'destructive';
    default:
      return 'outline';
  }
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

interface ProgramForm {
  code: string;
  title: string;
  type: string;
  description: string;
  funder: string;
  total_budget: string;
  owner: string;
  notes: string;
}

interface ApplicationForm {
  program_id: string;
  applicant_name: string;
  applicant_email: string;
  applicant_ref: string;
  proposal_title: string;
  proposal_summary: string;
  requested_amount: string;
}

interface AwardForm {
  application_id: string;
  awarded_amount: string;
  start_date: string;
  end_date: string;
  close_out_due: string;
  reporting_cadence: string;
  grant_manager: string;
  terms_conditions: string;
}

interface MilestoneForm {
  award_id: string;
  title: string;
  description: string;
  amount: string;
  due_date: string;
  status: string;
}

interface ComplianceForm {
  award_id: string;
  obligation_title: string;
  description: string;
  due_date: string;
}

const emptyProgramForm = (): ProgramForm => ({
  code: '',
  title: '',
  type: 'research',
  description: '',
  funder: '',
  total_budget: '',
  owner: '',
  notes: '',
});

const emptyApplicationForm = (): ApplicationForm => ({
  program_id: '',
  applicant_name: '',
  applicant_email: '',
  applicant_ref: '',
  proposal_title: '',
  proposal_summary: '',
  requested_amount: '',
});

const emptyAwardForm = (): AwardForm => ({
  application_id: '',
  awarded_amount: '',
  start_date: '',
  end_date: '',
  close_out_due: '',
  reporting_cadence: 'quarterly',
  grant_manager: '',
  terms_conditions: '',
});

const emptyMilestoneForm = (): MilestoneForm => ({
  award_id: '',
  title: '',
  description: '',
  amount: '',
  due_date: today(),
  status: 'pending',
});

const emptyComplianceForm = (): ComplianceForm => ({
  award_id: '',
  obligation_title: '',
  description: '',
  due_date: today(),
});

export default function GrantsPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<any>(null);
  const [programs, setPrograms] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [awards, setAwards] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [programsTotal, setProgramsTotal] = useState(0);
  const [applicationsTotal, setApplicationsTotal] = useState(0);
  const [awardsTotal, setAwardsTotal] = useState(0);
  const [milestonesTotal, setMilestonesTotal] = useState(0);
  const [complianceTotal, setComplianceTotal] = useState(0);

  const [modalKind, setModalKind] = useState<ModalKind>(null);
  const [modalTarget, setModalTarget] = useState<any>(null);
  const [programForm, setProgramForm] = useState<ProgramForm>(emptyProgramForm());
  const [applicationForm, setApplicationForm] = useState<ApplicationForm>(emptyApplicationForm());
  const [awardForm, setAwardForm] = useState<AwardForm>(emptyAwardForm());
  const [milestoneForm, setMilestoneForm] = useState<MilestoneForm>(emptyMilestoneForm());
  const [complianceForm, setComplianceForm] = useState<ComplianceForm>(emptyComplianceForm());
  const [saving, setSaving] = useState(false);
  const [statusForm, setStatusForm] = useState<{
    status: string;
    reason?: string;
    reviewer?: string;
    outcome_notes?: string;
    submitted_at?: string;
    due_date?: string;
    amount?: string;
    evidence_ref?: string;
    waiver_reason?: string;
    termination_reason?: string;
  }>({
    status: '',
    reason: '',
    reviewer: '',
    outcome_notes: '',
    submitted_at: '',
    due_date: '',
    amount: '',
    evidence_ref: '',
    waiver_reason: '',
    termination_reason: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, p, a, aw, m, c, e] = await Promise.all([
        apiGet<any>('/private/grants/dashboard'),
        apiGet<any>('/private/grants/programs?limit=100'),
        apiGet<any>('/private/grants/applications?limit=100'),
        apiGet<any>('/private/grants/awards?limit=100'),
        apiGet<any>('/private/grants/milestones?limit=100'),
        apiGet<any>('/private/grants/compliance?limit=100'),
        apiGet<any>('/private/grants/events?limit=50'),
      ]);
      setDashboard(d);
      setPrograms(p?.items || []);
      setProgramsTotal(p?.total || 0);
      setApplications(a?.items || []);
      setApplicationsTotal(a?.total || 0);
      setAwards(aw?.items || []);
      setAwardsTotal(aw?.total || 0);
      setMilestones(m?.items || []);
      setMilestonesTotal(m?.total || 0);
      setCompliance(c?.items || []);
      setComplianceTotal(c?.total || 0);
      setEvents(e?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load grants data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForms = () => {
    setProgramForm(emptyProgramForm());
    setApplicationForm(emptyApplicationForm());
    setAwardForm(emptyAwardForm());
    setMilestoneForm(emptyMilestoneForm());
    setComplianceForm(emptyComplianceForm());
    setStatusForm({
      status: '',
      reason: '',
      reviewer: '',
      outcome_notes: '',
      submitted_at: '',
      due_date: '',
      amount: '',
      evidence_ref: '',
      waiver_reason: '',
      termination_reason: '',
    });
  };

  const openModal = (kind: ModalKind, target?: any) => {
    resetForms();
    setModalTarget(target);
    setModalKind(kind);
  };

  const closeModal = () => {
    setModalKind(null);
    setModalTarget(null);
    resetForms();
  };

  // ---------------- Programs ----------------

  const createProgram = async () => {
    setSaving(true);
    try {
      await apiPost('/private/grants/programs', {
        code: programForm.code,
        title: programForm.title,
        type: programForm.type,
        description: programForm.description,
        funder: programForm.funder,
        total_budget: num(programForm.total_budget),
        owner: programForm.owner,
        notes: programForm.notes,
      });
      toast.success('Grant program created');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create program'));
    } finally {
      setSaving(false);
    }
  };

  const updateProgramStatus = async (status: string, reason?: string) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/programs/${modalTarget.id}/status`, {
        status,
        reason,
      });
      toast.success(`Program ${status}`);
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update program status'));
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Applications ----------------

  const createApplication = async () => {
    setSaving(true);
    try {
      await apiPost('/private/grants/applications', {
        program_id: applicationForm.program_id,
        applicant_name: applicationForm.applicant_name,
        applicant_email: applicationForm.applicant_email,
        applicant_ref: applicationForm.applicant_ref,
        proposal_title: applicationForm.proposal_title,
        proposal_summary: applicationForm.proposal_summary,
        requested_amount: num(applicationForm.requested_amount),
      });
      toast.success('Grant application created');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create application'));
    } finally {
      setSaving(false);
    }
  };

  const updateApplicationStatus = async (status: string, decision_reason?: string, reviewer?: string) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/applications/${modalTarget.id}/status`, {
        status,
        decision_reason,
        reviewer,
      });
      toast.success(`Application ${status}`);
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update application status'));
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Awards ----------------

  const createAward = async () => {
    setSaving(true);
    try {
      await apiPost('/private/grants/awards', {
        application_id: awardForm.application_id,
        awarded_amount: num(awardForm.awarded_amount),
        start_date: awardForm.start_date,
        end_date: awardForm.end_date,
        close_out_due: awardForm.close_out_due,
        reporting_cadence: awardForm.reporting_cadence,
        grant_manager: awardForm.grant_manager,
        terms_conditions: awardForm.terms_conditions,
      });
      toast.success('Grant award created');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create award'));
    } finally {
      setSaving(false);
    }
  };

  const disburseAward = async (amount: number, reference?: string) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/awards/${modalTarget.id}/disburse`, {
        amount,
        reference,
      });
      toast.success(`Disbursed ${amount}`);
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to disburse award'));
    } finally {
      setSaving(false);
    }
  };

  const updateAwardStatus = async (status: string, termination_reason?: string) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/awards/${modalTarget.id}/status`, {
        status,
        termination_reason,
      });
      toast.success(`Award ${status}`);
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update award status'));
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Milestones ----------------

  const createMilestone = async () => {
    setSaving(true);
    try {
      await apiPost('/private/grants/milestones', {
        award_id: milestoneForm.award_id,
        title: milestoneForm.title,
        description: milestoneForm.description,
        amount: num(milestoneForm.amount),
        due_date: milestoneForm.due_date,
        status: milestoneForm.status,
      });
      toast.success('Milestone created');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create milestone'));
    } finally {
      setSaving(false);
    }
  };

  const updateMilestoneStatus = async (payload: any) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/milestones/${modalTarget.id}/status`, payload);
      toast.success('Milestone updated');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update milestone'));
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Compliance ----------------

  const createCompliance = async () => {
    setSaving(true);
    try {
      await apiPost('/private/grants/compliance', {
        award_id: complianceForm.award_id,
        obligation_title: complianceForm.obligation_title,
        description: complianceForm.description,
        due_date: complianceForm.due_date,
      });
      toast.success('Compliance obligation created');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create compliance obligation'));
    } finally {
      setSaving(false);
    }
  };

  const updateComplianceStatus = async (payload: any) => {
    if (!modalTarget) return;
    setSaving(true);
    try {
      await apiPost(`/private/grants/compliance/${modalTarget.id}/status`, payload);
      toast.success('Compliance obligation updated');
      closeModal();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update compliance obligation'));
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Calculators ----------------

  const [calcMode, setCalcMode] = useState<'schedule' | 'expenses' | 'matching' | 'ratio'>('schedule');
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  const runCalculator = async (payload: any) => {
    setCalcLoading(true);
    try {
      if (calcMode === 'schedule') {
        const result = await apiPost<any>(
          '/private/grants/calculate/milestone-schedule',
          payload,
        );
        setCalcResult(result);
      } else if (calcMode === 'expenses') {
        const result = await apiPost<any>(
          '/private/grants/calculate/allowable-expenses',
          payload,
        );
        setCalcResult(result);
      } else if (calcMode === 'matching') {
        const result = await apiPost<any>(
          '/private/grants/calculate/matching-requirement',
          payload,
        );
        setCalcResult(result);
      } else {
        const result = await apiPost<any>(
          '/private/grants/calculate/matching-ratio',
          payload,
        );
        setCalcResult(result);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Calculation failed'));
    } finally {
      setCalcLoading(false);
    }
  };

  // ---------------- Export ----------------

  const downloadCsv = async (kind: string) => {
    try {
      const result = await apiGet<{ data?: string }>(`/private/grants/export?kind=${kind}`);
      const content = result?.data || '';
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `grants-${kind}-${today()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Export failed'));
    }
  };

  const renderStatCard = (title: string, value: React.ReactNode, icon: any, color: string) => {
    const Icon = icon;
    return (
    <Card className="p-4 border border-border bg-background">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg ${color}`}><Icon size={18} /></div>
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">{title}</span>
          <span className="text-lg font-semibold">{value}</span>
        </div>
      </div>
    </Card>
  );
  };

  const renderStatCards = () => {
    if (!dashboard) return [];
    return [
      renderStatCard('Programs', dashboard.programs, LayoutGrid, 'bg-slate-100 text-slate-600 border-slate-200'),
      renderStatCard('Applications', dashboard.applications, FileText, 'bg-blue-100 text-blue-700 border-blue-200'),
      renderStatCard('Awards', dashboard.awards, CreditCard, 'bg-indigo-100 text-indigo-700 border-indigo-200'),
      renderStatCard('Awarded Total', `${dashboard.awarded_total ?? 0}`, TrendingUp, 'bg-green-100 text-green-700 border-green-200'),
      renderStatCard('Disbursed Total', `${dashboard.disbursed_total ?? 0}`, CheckCircle2, 'bg-blue-100 text-blue-700 border-blue-200'),
      renderStatCard('Utilization', `${dashboard.utilization_pct ?? 0}%`, Target, 'bg-purple-100 text-purple-700 border-purple-200'),
    ];
  };

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutGrid },
    { key: 'programs', label: 'Programs', icon: FileText },
    { key: 'applications', label: 'Applications', icon: ClipboardList },
    { key: 'awards', label: 'Awards', icon: CreditCard },
    { key: 'milestones', label: 'Milestones', icon: ListChecks },
    { key: 'compliance', label: 'Compliance', icon: Calendar },
    { key: 'calculators', label: 'Calculators', icon: Target },
    { key: 'events', label: 'Timeline', icon: Users },
  ];

  const emptyState = (label: string) => (
    <EmptyState
      title={`No ${label} yet`}
      description={`Create your first ${label} to get started.`}
      action={
        <Button onClick={() => {
          const kind = label === 'Programs' ? 'program' : label === 'Applications' ? 'application' : label === 'Awards' ? 'award' : null;
          setModalKind(kind);
        }}>
          Create
        </Button>
      }
    />
  );

  const statusBadge = (status?: string) => (
    <Badge variant={tone(status) as any} className="capitalize">
      {status || '-'}
    </Badge>
  );

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Grants Management"
        description="Funding programs, applications, awards, milestones, disbursements and compliance obligations."
      />

      <div className="grid grid-cols-3 gap-4">
        {loading ? (
          [0, 1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-4"><div className="space-y-2">
              <Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-full" />
            </div></Card>
          ))
        ) : renderStatCards()}
      </div>

      <div className="flex items-center justify-between mb-3">
        <TabsContent>
          <div className="flex gap-1">
            {tabs.map((t) => (
              <Button
                key={t.key}
                variant={tab === t.key ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </Button>
            ))}
          </div>
        </TabsContent>
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 gap-4">
          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Programs by status</h3>
            <div className="space-y-2">
              {dashboard && dashboard.programs_by_status ? (
                Object.entries(dashboard.programs_by_status as Record<string, number>).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground capitalize">{status}</span>
                    <span className="font-medium">{count}</span>
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground text-sm">Loading…</div>
              )}
            </div>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Applications by status</h3>
            <div className="space-y-2">
              {dashboard && dashboard.applications_by_status ? (
                Object.entries(dashboard.applications_by_status as Record<string, number>).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground capitalize">{status}</span>
                    <span className="font-medium">{count}</span>
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground text-sm">Loading…</div>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'programs' && (
        <>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Grant Programs</h3>
          <Button onClick={() => openModal('program')}>+ New Program</Button>
        </div>
        {loading || programs.length === 0 ? (
          <EmptyState title="No programs" description="Create your first grant program." action={<Button onClick={() => openModal('program')}>Create Program</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Funder</TableHead>
                  <TableHead>Budget</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {programs.map((program) => (
                  <TableRow key={program.id}>
                    <TableCell className="font-medium">{program.code}</TableCell>
                    <TableCell>{program.title}</TableCell>
                    <TableCell>{program.type}</TableCell>
                    <TableCell>{program.funder || '-'}</TableCell>
                    <TableCell>{program.total_budget}</TableCell>
                    <TableCell>{statusBadge(program.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => openModal('program_status', program)}>
                        {program.status === 'open' ? 'Close' : 'Reopen'}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setModalTarget(program)}>
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </>
      )}

      {tab === 'applications' && (
        <>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Grant Applications</h3>
          <Button onClick={() => openModal('application')}>+ New Application</Button>
        </div>
        {loading || applications.length === 0 ? (
          <EmptyState title="No applications" description="Create your first grant application." action={<Button onClick={() => openModal('application')}>Create Application</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="font-medium">{app.code}</TableCell>
                    <TableCell>{app.applicant_name}</TableCell>
                    <TableCell>{app.applicant_ref}</TableCell>
                    <TableCell>{app.requested_amount}</TableCell>
                    <TableCell>{statusBadge(app.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => openModal('application_status', app)}>
                        Decide
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setModalTarget(app)}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </>
      )}

      {tab === 'awards' && (
        <>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Grant Awards</h3>
          <Button onClick={() => openModal('award')}>+ New Award</Button>
        </div>
        {loading || awards.length === 0 ? (
          <EmptyState title="No awards" description="Create your first grant award." action={<Button onClick={() => openModal('award')}>Create Award</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Application</TableHead>
                  <TableHead>Awarded</TableHead>
                  <TableHead>Disbursed</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {awards.map((award) => (
                  <TableRow key={award.id}>
                    <TableCell className="font-medium">{award.code}</TableCell>
                    <TableCell>{award.applicationId}</TableCell>
                    <TableCell>{award.awardedAmount}</TableCell>
                    <TableCell>{award.disbursedAmount}</TableCell>
                    <TableCell>{statusBadge(award.status)}</TableCell>
                    <TableCell className="text-right">
                      {award.status === 'active' ? (
                        <Button size="sm" onClick={() => openModal('award_status', award)}>
                          Disburse / Hold
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => openModal('award_status', award)}>
                          Manage
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setModalTarget(award)}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </>
      )}

      {tab === 'milestones' && (
        <>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Milestones</h3>
          <Button onClick={() => openModal('milestone')}>+ New Milestone</Button>
        </div>
        {loading || milestones.length === 0 ? (
          <EmptyState title="No milestones" description="Create your first milestone." action={<Button onClick={() => openModal('milestone')}>Create Milestone</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Award</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {milestones.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.title}</TableCell>
                    <TableCell>{m.awardId}</TableCell>
                    <TableCell>{m.amount}</TableCell>
                    <TableCell>{m.dueDate || '-'}</TableCell>
                    <TableCell>{statusBadge(m.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => openModal('milestone_status', m)}>
                        Update
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setModalTarget(m)}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </>
      )}

      {tab === 'compliance' && (
        <>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Compliance Obligations</h3>
          <Button onClick={() => openModal('compliance')}>+ New Obligation</Button>
        </div>
        {loading || compliance.length === 0 ? (
          <EmptyState title="No compliance obligations" description="Create your first compliance obligation." action={<Button onClick={() => openModal('compliance')}>Create Obligation</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Obligation</TableHead>
                  <TableHead>Award</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {compliance.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.obligation_title}</TableCell>
                    <TableCell>{c.awardId}</TableCell>
                    <TableCell>{c.dueDate || '-'}</TableCell>
                    <TableCell>{statusBadge(c.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => openModal('compliance_status', c)}>
                        Update
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setModalTarget(c)}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </>
      )}

      {tab === 'calculators' && (
        <div className="grid grid-cols-3 gap-4">
          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Milestone Schedule</h3>
            <div className="space-y-2">
              <Input placeholder="Award amount" defaultValue="" />
              <Button onClick={() => {}}>Calculate</Button>
              {calcResult && (
                <div className="mt-3 p-3 rounded border bg-muted/50">
                  <div className="text-sm text-muted-foreground">Total: {calcResult.total}</div>
                  <div className="text-sm text-muted-foreground">Remaining: {calcResult.remaining}</div>
                </div>
              )}
            </div>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Allowable Expenses</h3>
            <div className="space-y-2">
              <Input placeholder="Expenses JSON" />
              <Button onClick={() => {}}>Calculate</Button>
            </div>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold mb-3">Matching Ratio</h3>
            <div className="space-y-2">
              <Input placeholder="Grant amount" />
              <Input placeholder="Matching amount" />
              <Button onClick={() => {}}>Calculate</Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'events' && (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.action}</TableCell>
                  <TableCell>{e.entityType}</TableCell>
                  <TableCell>{e.actorId || '-'}</TableCell>
                  <TableCell>{e.createdAt}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {modalKind && (
        <Modal open={!!modalKind} onOpenChange={open => { if (!open) closeModal(); }}>
          <div className="p-4">
            <h3 className="text-lg font-semibold mb-3">{modalKind.replace(/_/g, ' ')}</h3>
            {modalKind === 'program' && (
              <form onSubmit={(e) => { e.preventDefault(); createProgram(); }}>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <Input label="Code" value={programForm.code} onChange={(e) => setProgramForm({...programForm, code: e.target.value})} />
                  <Input label="Title" value={programForm.title} onChange={(e) => setProgramForm({...programForm, title: e.target.value})} />
                </div>
                <Select label="Type" value={programForm.type} onValueChange={(v: string) => setProgramForm({...programForm, type: v})}>
                  <SelectItem value="research">Research</SelectItem>
                  <SelectItem value="development">Development</SelectItem>
                  <SelectItem value="innovation">Innovation</SelectItem>
                  <SelectItem value="community">Community</SelectItem>
                  <SelectItem value="infrastructure">Infrastructure</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </Select>
                <Input label="Funder" value={programForm.funder} onChange={(e) => setProgramForm({...programForm, funder: e.target.value})} />
                <Input label="Total Budget" type="number" value={programForm.total_budget} onChange={(e) => setProgramForm({...programForm, total_budget: e.target.value})} />
                <Input label="Owner" value={programForm.owner} onChange={(e) => setProgramForm({...programForm, owner: e.target.value})} />
                <Textarea label="Description" value={programForm.description} onChange={(e) => setProgramForm({...programForm, description: e.target.value})} />
                <Textarea label="Notes" value={programForm.notes} onChange={(e) => setProgramForm({...programForm, notes: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Program'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'application' && (
              <form onSubmit={(e) => { e.preventDefault(); createApplication(); }}>
                <Select label="Program" value={applicationForm.program_id} onValueChange={(v: string) => setApplicationForm({...applicationForm, program_id: v})}>
                  {programs.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                  ))}
                </Select>
                <Input label="Applicant Name" value={applicationForm.applicant_name} onChange={(e) => setApplicationForm({...applicationForm, applicant_name: e.target.value})} />
                <Input label="Applicant Email" type="email" value={applicationForm.applicant_email} onChange={(e) => setApplicationForm({...applicationForm, applicant_email: e.target.value})} />
                <Input label="Applicant Ref" value={applicationForm.applicant_ref} onChange={(e) => setApplicationForm({...applicationForm, applicant_ref: e.target.value})} />
                <Input label="Proposal Title" value={applicationForm.proposal_title} onChange={(e) => setApplicationForm({...applicationForm, proposal_title: e.target.value})} />
                <Textarea label="Proposal Summary" value={applicationForm.proposal_summary} onChange={(e) => setApplicationForm({...applicationForm, proposal_summary: e.target.value})} />
                <Input label="Requested Amount" type="number" value={applicationForm.requested_amount} onChange={(e) => setApplicationForm({...applicationForm, requested_amount: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Application'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'award' && (
              <form onSubmit={(e) => { e.preventDefault(); createAward(); }}>
                <Select label="Application" value={awardForm.application_id} onValueChange={(v: string) => setAwardForm({...awardForm, application_id: v})}>
                  {applications.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.code} - {a.applicant_name}</SelectItem>
                  ))}
                </Select>
                <Input label="Awarded Amount" type="number" value={awardForm.awarded_amount} onChange={(e) => setAwardForm({...awardForm, awarded_amount: e.target.value})} />
                <Input label="Start Date" type="date" value={awardForm.start_date} onChange={(e) => setAwardForm({...awardForm, start_date: e.target.value})} />
                <Input label="End Date" type="date" value={awardForm.end_date} onChange={(e) => setAwardForm({...awardForm, end_date: e.target.value})} />
                <Input label="Close Out Due" type="date" value={awardForm.close_out_due} onChange={(e) => setAwardForm({...awardForm, close_out_due: e.target.value})} />
                <Input label="Reporting Cadence" value={awardForm.reporting_cadence} onChange={(e) => setAwardForm({...awardForm, reporting_cadence: e.target.value})} />
                <Input label="Grant Manager" value={awardForm.grant_manager} onChange={(e) => setAwardForm({...awardForm, grant_manager: e.target.value})} />
                <Textarea label="Terms &amp; Conditions" value={awardForm.terms_conditions} onChange={(e) => setAwardForm({...awardForm, terms_conditions: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Award'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'milestone' && (
              <form onSubmit={(e) => { e.preventDefault(); createMilestone(); }}>
                <Select label="Award" value={milestoneForm.award_id} onValueChange={(v: string) => setMilestoneForm({...milestoneForm, award_id: v})}>
                  {awards.map((aw) => (
                    <SelectItem key={aw.id} value={aw.id}>{aw.code}</SelectItem>
                  ))}
                </Select>
                <Input label="Title" value={milestoneForm.title} onChange={(e) => setMilestoneForm({...milestoneForm, title: e.target.value})} />
                <Textarea label="Description" value={milestoneForm.description} onChange={(e) => setMilestoneForm({...milestoneForm, description: e.target.value})} />
                <Input label="Amount" type="number" value={milestoneForm.amount} onChange={(e) => setMilestoneForm({...milestoneForm, amount: e.target.value})} />
                <Input label="Due Date" type="date" value={milestoneForm.due_date} onChange={(e) => setMilestoneForm({...milestoneForm, due_date: e.target.value})} />
                <Select label="Status" value={milestoneForm.status} onValueChange={(v: string) => setMilestoneForm({...milestoneForm, status: v})}>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </Select>
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Milestone'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'compliance' && (
              <form onSubmit={(e) => { e.preventDefault(); createCompliance(); }}>
                <Select label="Award" value={complianceForm.award_id} onValueChange={(v: string) => setComplianceForm({...complianceForm, award_id: v})}>
                  {awards.map((aw) => (
                    <SelectItem key={aw.id} value={aw.id}>{aw.code}</SelectItem>
                  ))}
                </Select>
                <Input label="Obligation Title" value={complianceForm.obligation_title} onChange={(e) => setComplianceForm({...complianceForm, obligation_title: e.target.value})} />
                <Textarea label="Description" value={complianceForm.description} onChange={(e) => setComplianceForm({...complianceForm, description: e.target.value})} />
                <Input label="Due Date" type="date" value={complianceForm.due_date} onChange={(e) => setComplianceForm({...complianceForm, due_date: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Obligation'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'program_status' && (
              <form onSubmit={(e) => { e.preventDefault(); updateProgramStatus(statusForm.status, statusForm.reason); }}>
                <Select label="New Status" value={statusForm.status} onValueChange={(v: string) => setStatusForm({...statusForm, status: v})}>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </Select>
                <Input label="Reason" value={statusForm.reason ?? ''} onChange={(e) => setStatusForm({...statusForm, reason: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update Status'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'application_status' && (
              <form onSubmit={(e) => { e.preventDefault(); updateApplicationStatus(statusForm.status, statusForm.reason, statusForm.reviewer); }}>
                <Select label="New Status" value={statusForm.status} onValueChange={(v: string) => setStatusForm({...statusForm, status: v})}>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="under_review">Under Review</SelectItem>
                  <SelectItem value="awarded">Awarded</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="withdrawn">Withdrawn</SelectItem>
                </Select>
                <Input label="Decision Reason" value={statusForm.reason ?? ''} onChange={(e) => setStatusForm({...statusForm, reason: e.target.value})} />
                <Input label="Reviewer" value={statusForm.reviewer ?? ''} onChange={(e) => setStatusForm({...statusForm, reviewer: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update Status'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'award_status' && (
              <form onSubmit={(e) => { e.preventDefault(); updateAwardStatus(statusForm.status, statusForm.termination_reason); }}>
                <Select label="New Status" value={statusForm.status} onValueChange={(v: string) => setStatusForm({...statusForm, status: v})}>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="terminated">Terminated</SelectItem>
                  <SelectItem value="clawed_back">Clawed Back</SelectItem>
                </Select>
                <Input label="Termination Reason" value={statusForm.termination_reason ?? ''} onChange={(e) => setStatusForm({...statusForm, termination_reason: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update Status'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'milestone_status' && (
              <form onSubmit={(e) => { e.preventDefault(); updateMilestoneStatus({ status: statusForm.status, reviewer: statusForm.reviewer, outcome_notes: statusForm.outcome_notes, submitted_at: statusForm.submitted_at, due_date: statusForm.due_date, amount: statusForm.amount }); }}>
                <Select label="New Status" value={statusForm.status} onValueChange={(v: string) => setStatusForm({...statusForm, status: v})}>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </Select>
                <Input label="Reviewer" value={statusForm.reviewer ?? ''} onChange={(e) => setStatusForm({...statusForm, reviewer: e.target.value})} />
                <Textarea label="Outcome Notes" value={statusForm.outcome_notes ?? ''} onChange={(e) => setStatusForm({...statusForm, outcome_notes: e.target.value})} />
                <Input label="Submitted At" type="date" value={statusForm.submitted_at ?? ''} onChange={(e) => setStatusForm({...statusForm, submitted_at: e.target.value})} />
                <Input label="Due Date" type="date" value={statusForm.due_date ?? ''} onChange={(e) => setStatusForm({...statusForm, due_date: e.target.value})} />
                <Input label="Amount" type="number" value={statusForm.amount ?? ''} onChange={(e) => setStatusForm({...statusForm, amount: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update Status'}</Button>
                </div>
              </form>
            )}
            {modalKind === 'compliance_status' && (
              <form onSubmit={(e) => { e.preventDefault(); updateComplianceStatus({ status: statusForm.status, evidence_ref: statusForm.evidence_ref, reviewer: statusForm.reviewer, waiver_reason: statusForm.waiver_reason }); }}>
                <Select label="New Status" value={statusForm.status} onValueChange={(v: string) => setStatusForm({...statusForm, status: v})}>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                  <SelectItem value="waived">Waived</SelectItem>
                </Select>
                <Input label="Evidence Ref" value={statusForm.evidence_ref ?? ''} onChange={(e) => setStatusForm({...statusForm, evidence_ref: e.target.value})} />
                <Input label="Reviewer" value={statusForm.reviewer ?? ''} onChange={(e) => setStatusForm({...statusForm, reviewer: e.target.value})} />
                <Input label="Waiver Reason" value={statusForm.waiver_reason ?? ''} onChange={(e) => setStatusForm({...statusForm, waiver_reason: e.target.value})} />
                <Separator />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeModal}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update Status'}</Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

function TabsContent({ children, label }: { children: React.ReactNode; label?: string }) {
  return <div aria-label={label} className="space-y-4">{children}</div>;
}

function SelectTrigger(props: any) {
  return <Select.Trigger {...props} />;
}
function SelectContent(props: any) {
  return <Select.Content {...props} />;
}
function SelectItem(props: any) {
  return <Select.Item {...props} />;
}
function SelectValue(props: any) {
  return <Select.Value {...props} />;
}
