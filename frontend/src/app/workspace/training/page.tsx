'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldCheck,
  Target,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab =
  | 'overview'
  | 'courses'
  | 'requirements'
  | 'assignments'
  | 'certificates'
  | 'skills'
  | 'compliance'
  | 'events';

type Action =
  | 'course'
  | 'course_status'
  | 'requirement'
  | 'requirement_status'
  | 'assignment'
  | 'generate'
  | 'generate_workforce'
  | 'start'
  | 'complete'
  | 'assignment_status'
  | 'revoke'
  | 'skill'
  | 'matrix';

const DELIVERY = ['online', 'classroom', 'on_the_job', 'external'];
const ASSIGNEE_TYPES = ['employee', 'supplier_contact', 'user'];
const PRIORITIES = ['low', 'normal', 'high', 'critical'];

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const tone = (status: string): any => {
  if (['active', 'valid', 'completed', 'assigned'].includes(status)) return 'default';
  if (['draft', 'in_progress', 'assigned', 'normal'].includes(status)) return 'secondary';
  if (['expiring', 'high'].includes(status)) return 'outline';
  if (['expired', 'failed', 'revoked', 'critical', 'retired'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  title: '',
  category: '',
  description: '',
  delivery_mode: 'online',
  duration_minutes: '60',
  validity_months: '12',
  passing_score: '70',
  mandatory: 'false',
  status: 'active',
  course_id: '',
  role: '',
  department: '',
  recurrence_months: '12',
  effective_from: today(),
  assignee_type: 'employee',
  assignee_ref: '',
  assignee_name: '',
  due_date: today(),
  priority: 'normal',
  notes: '',
  score: '80',
  people: '[]',
  as_of: today(),
  holder_ref: '',
  holder_name: '',
  skill_code: '',
  skill_name: '',
  required_level: '3',
  current_level: '0',
  assessor: '',
  evidence: '',
  reason: '',
});

export default function TrainingPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [requirements, setRequirements] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [gaps, setGaps] = useState<any>(null);
  const [matrix, setMatrix] = useState<any[]>([]);
  const [matrixSource, setMatrixSource] = useState('');
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c, r, a, cert, s, comp, e, g] = await Promise.all([
        apiGet<any>('/private/training/dashboard'),
        apiGet<any>('/private/training/courses'),
        apiGet<any[]>('/private/training/requirements'),
        apiGet<any>('/private/training/assignments'),
        apiGet<any[]>('/private/training/certificates'),
        apiGet<any[]>('/private/training/skills'),
        apiGet<any[]>('/private/training/compliance'),
        apiGet<any>('/private/training/events'),
        apiGet<any>('/private/training/skills/gaps'),
      ]);
      setDashboard(d);
      setCourses(c?.items || []);
      setRequirements(r || []);
      setAssignments(a?.items || []);
      setCertificates(cert || []);
      setSkills(s || []);
      setCompliance(comp || []);
      setEvents(e?.items || []);
      setGaps(g);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load training data'));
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
    setSaving(false);
    if (next === 'start' || next === 'complete' || next === 'assignment_status') {
      try {
        setSelected(await apiGet<any>(`/private/training/assignments/${id}`));
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load assignment'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'course':
          await apiPost('/private/training/courses', {
            code: form.code,
            title: form.title,
            category: form.category || undefined,
            description: form.description || undefined,
            delivery_mode: form.delivery_mode,
            duration_minutes: Number(form.duration_minutes),
            validity_months: Number(form.validity_months),
            passing_score: Number(form.passing_score),
            mandatory: form.mandatory === 'true',
          });
          break;
        case 'course_status':
          await apiPost(`/private/training/courses/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'requirement':
          await apiPost('/private/training/requirements', {
            course_id: form.course_id,
            role: form.role,
            department: form.department || undefined,
            recurrence_months: Number(form.recurrence_months),
            effective_from: form.effective_from || undefined,
          });
          break;
        case 'requirement_status':
          await apiPatch(`/private/training/requirements/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'assignment':
          await apiPost('/private/training/assignments', {
            course_id: form.course_id,
            assignee_type: form.assignee_type,
            assignee_ref: form.assignee_ref,
            assignee_name: form.assignee_name || undefined,
            due_date: form.due_date || undefined,
            priority: form.priority,
          });
          break;
        case 'generate': {
          const people = JSON.parse(form.people);
          if (!Array.isArray(people)) throw new Error('People must be a JSON array');
          await apiPost('/private/training/assignments/generate', {
            people,
            due_date: form.due_date || undefined,
          });
          break;
        }
        case 'generate_workforce': {
          const result = await apiPost<any>('/private/training/assignments/generate-from-workforce', {
            due_date: form.due_date || undefined,
            department: form.department || undefined,
          });
          toast.success(
            `Created ${result.created} assignments; skipped ${result.skipped}. ${result.missing_designation} employees need a designation.`
          );
          setAction(null);
          await load();
          return;
        }
        case 'start':
          await apiPost(`/private/training/assignments/${targetId}/start`, {
            notes: form.notes || undefined,
          });
          break;
        case 'complete':
          await apiPost(`/private/training/assignments/${targetId}/complete`, {
            score: Number(form.score),
            notes: form.notes || undefined,
          });
          break;
        case 'assignment_status':
          await apiPatch(`/private/training/assignments/${targetId}/status`, {
            status: form.status === 'failed' ? 'failed' : 'waived',
            notes: form.notes || undefined,
          });
          break;
        case 'revoke':
          await apiPost(`/private/training/certificates/${targetId}/revoke`, {
            reason: form.reason,
          });
          break;
        case 'skill':
          await apiPost('/private/training/skills', {
            holder_ref: form.holder_ref,
            holder_name: form.holder_name || undefined,
            skill_code: form.skill_code,
            skill_name: form.skill_name,
            required_level: Number(form.required_level),
            current_level: Number(form.current_level),
            assessor: form.assessor || undefined,
            evidence: form.evidence || undefined,
          });
          break;
        case 'matrix': {
          const people = JSON.parse(form.people);
          if (!Array.isArray(people)) throw new Error('People must be a JSON array');
          setMatrix(
            await apiPost<any[]>('/private/training/compliance/matrix', {
              people,
              as_of: form.as_of,
            }),
          );
          setMatrixSource('Manually supplied roster');
          toast.success('Compliance matrix calculated');
          setAction(null);
          return;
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

  const calculateWorkforceMatrix = async () => {
    setMatrixLoading(true);
    try {
      const result = await apiGet<any>(
        `/private/training/compliance/workforce-matrix?as_of=${encodeURIComponent(today())}`,
      );
      setMatrix(result.matrix || []);
      setMatrixSource(
        `Workforce roster · ${result.roster_count} employees · as of ${result.as_of}`,
      );
      toast.success(`Compliance matrix calculated for ${result.roster_count} employees`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to calculate workforce compliance'));
    } finally {
      setMatrixLoading(false);
    }
  };

  const field = (
    key: string,
    label: string,
    type: 'text' | 'number' | 'select' | 'textarea' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <Input
          type={type}
          value={form[key]}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  const courseTitle = (id: string) =>
    courses.find((course) => course.id === id)?.title || id?.slice(0, 8) || '—';

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'course':
        return (
          <>
            {field('code', 'Code')}
            {field('title', 'Title')}
            {field('category', 'Category')}
            {field('delivery_mode', 'Delivery mode', 'select', DELIVERY)}
            {field('duration_minutes', 'Duration (minutes)', 'number')}
            {field('validity_months', 'Validity (months)', 'number')}
            {field('passing_score', 'Passing score', 'number')}
            {field('mandatory', 'Mandatory', 'select', ['false', 'true'])}
            {field('description', 'Description', 'textarea')}
          </>
        );
      case 'course_status':
        return field('status', 'New status', 'select', ['draft', 'active', 'retired']);
      case 'requirement':
        return (
          <>
            {field('course_id', 'Course ID (UUID)')}
            {field('role', 'Role')}
            {field('department', 'Department')}
            {field('recurrence_months', 'Recurrence (months)', 'number')}
            {field('effective_from', 'Effective from', 'text')}
          </>
        );
      case 'requirement_status':
        return field('status', 'New status', 'select', ['active', 'inactive']);
      case 'assignment':
        return (
          <>
            {field('course_id', 'Course ID (UUID)')}
            {field('assignee_ref', 'Assignee reference')}
            {field('assignee_name', 'Assignee name')}
            {field('assignee_type', 'Assignee type', 'select', ASSIGNEE_TYPES)}
            {field('due_date', 'Due date (YYYY-MM-DD)')}
            {field('priority', 'Priority', 'select', PRIORITIES)}
          </>
        );
      case 'generate':
        return (
          <>
            {field('people', 'Roster (JSON: [{ref,name,role,department}])', 'textarea')}
            {field('due_date', 'Default due date')}
          </>
        );
      case 'generate_workforce':
        return (
          <>
            {field('department', 'Department (optional)')}
            {field('due_date', 'Default due date')}
          </>
        );
      case 'complete':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {selected?.course?.title || ''} · {selected?.assignee_ref || ''}
            </div>
            {field('score', 'Score (0–100)', 'number')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'assignment_status':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Closing assignment for {selected?.assignee_ref || ''}
            </div>
            {field('status', 'Status', 'select', ['waived', 'failed'])}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'start':
      case 'revoke':
        return field(action === 'start' ? 'notes' : 'reason', action === 'start' ? 'Notes' : 'Revocation reason', 'textarea');
      case 'skill':
        return (
          <>
            {field('holder_ref', 'Holder reference')}
            {field('holder_name', 'Holder name')}
            {field('skill_code', 'Skill code')}
            {field('skill_name', 'Skill name')}
            {field('required_level', 'Required level (0–5)', 'number')}
            {field('current_level', 'Current level (0–5)', 'number')}
            {field('assessor', 'Assessor')}
            {field('evidence', 'Evidence', 'textarea')}
          </>
        );
      case 'matrix':
        return (
          <>
            {field('people', 'Roster (JSON: [{ref,name,role,department}])', 'textarea')}
            {field('as_of', 'As-of date')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    course: 'New course',
    course_status: 'Change course status',
    requirement: 'New training requirement',
    requirement_status: 'Change requirement status',
    assignment: 'Assign a course',
    generate: 'Generate assignments from requirements',
    generate_workforce: 'Generate assignments from workforce',
    start: 'Start assignment',
    complete: 'Record completion',
    assignment_status: 'Close assignment',
    revoke: 'Revoke certificate',
    skill: 'Assess a skill',
    matrix: 'Calculate compliance matrix',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'courses', label: 'Courses', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'requirements', label: 'Requirements', icon: <ListChecks className="h-4 w-4" /> },
    { id: 'assignments', label: 'Assignments', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'certificates', label: 'Certificates', icon: <Award className="h-4 w-4" /> },
    { id: 'skills', label: 'Skills', icon: <Target className="h-4 w-4" /> },
    { id: 'compliance', label: 'Compliance', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'events', label: 'Timeline', icon: <GraduationCap className="h-4 w-4" /> },
  ];

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => <th className="p-2 text-left font-medium" key={header}>{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length}><EmptyState title="No records yet" description="Create a record to get started." /></td></tr>
          ) : rows.map((row, index) => <tr className="border-b last:border-0" key={index}>{row}</tr>)}
        </tbody>
      </table>
    </div>
  );

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-24" /> <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Learning &amp; Certification</h1>
          <p className="text-sm text-muted-foreground">
            Governed courses, mandatory training, dated certificates, competency gaps and compliance evidence.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Active courses</p><p className="text-xl font-semibold">{dashboard?.courses?.active || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Assignments</p><p className="text-xl font-semibold">{dashboard?.assignments?.total || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Completion</p><p className="text-xl font-semibold">{num(dashboard?.assignments?.completion_pct)}%</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Certificates expiring</p><p className="text-xl font-semibold">{dashboard?.certificates?.expiring || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Skill coverage</p><p className="text-xl font-semibold">{num(dashboard?.skills?.coverage_pct)}%</p></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? 'default' : 'outline'}
            onClick={() => setTab(item.id)}
          >
            {item.icon}<span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      <Card className="p-4">
        {tab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Assignment states</p>
              <ul className="space-y-1 text-sm">
                <li>Open: {dashboard?.assignments?.in_progress || 0}</li>
                <li>Completed: {dashboard?.assignments?.completed || 0}</li>
                <li>Failed: {dashboard?.assignments?.failed || 0}</li>
                <li>Expired: {dashboard?.assignments?.expired || 0}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Certificate health</p>
              <ul className="space-y-1 text-sm">
                <li>Valid: {dashboard?.certificates?.valid || 0}</li>
                <li>Expiring: {dashboard?.certificates?.expiring || 0}</li>
                <li>Expired: {dashboard?.certificates?.expired || 0}</li>
                <li>Revoked: {dashboard?.certificates?.revoked || 0}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Assessment quality</p>
              <ul className="space-y-1 text-sm">
                <li>Average score: {num(dashboard?.assignments?.average_score)}</li>
                <li>Pass rate: {num(dashboard?.assignments?.pass_pct)}%</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Competency gaps</p>
              <ul className="space-y-1 text-sm">
                {(gaps?.gaps || []).slice(0, 4).map((gap: any, index: number) => (
                  <li key={index}>{gap.skill_code}: {gap.holder_ref} · {gap.severity}</li>
                ))}
                {(gaps?.gaps || []).length === 0 && <li>No skill gaps recorded</li>}
              </ul>
            </Card>
          </div>
        )}

        {tab === 'courses' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('course')}><Plus className="mr-2 h-3 w-3" /> New course</Button>
            </div>
            {table(
              ['Code', 'Title', 'Category', 'Delivery', 'Validity', 'Pass', 'Version', 'Status', 'Actions'],
              courses.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="title">{row.title}</td>,
                <td className="p-2" key="category">{row.category || '—'}</td>,
                <td className="p-2" key="delivery">{row.deliveryMode}</td>,
                <td className="p-2" key="validity">{row.validityMonths}m</td>,
                <td className="p-2" key="pass">{num(row.passingScore)}</td>,
                <td className="p-2" key="version">v{row.version}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {row.status !== 'retired' && (
                    <Button size="sm" variant="outline" onClick={() => void open('course_status', row.id)}>
                      {row.status === 'draft' ? 'Activate' : 'Retire'}
                    </Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'requirements' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('requirement')}><Plus className="mr-2 h-3 w-3" /> New requirement</Button>
            </div>
            {table(
              ['Role', 'Department', 'Course', 'Mandatory', 'Recurrence', 'Status', 'Actions'],
              requirements.map((row) => [
                <td className="p-2" key="role">{row.role}</td>,
                <td className="p-2" key="dept">{row.department || 'All'}</td>,
                <td className="p-2" key="course">{row.course?.title || courseTitle(row.courseId)}</td>,
                <td className="p-2" key="mandatory">{row.mandatory ? 'Yes' : 'No'}</td>,
                <td className="p-2" key="recurrence">{row.recurrenceMonths}m</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <Button size="sm" variant="outline" onClick={() => void open('requirement_status', row.id)}>
                    {row.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'assignments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => void open('generate')}>
                <Users className="mr-2 h-3 w-3" /> Generate from requirements
              </Button>
              <Button size="sm" variant="outline" onClick={() => void open('generate_workforce')}>
                <RefreshCw className="mr-2 h-3 w-3" /> Sync workforce roster
              </Button>
              <Button size="sm" onClick={() => void open('assignment')}><Plus className="mr-2 h-3 w-3" /> Assign course</Button>
            </div>
            {table(
              ['Assignee', 'Course', 'Due', 'Priority', 'Score', 'Attempts', 'Status', 'Actions'],
              assignments.map((row) => [
                <td className="p-2" key="ref">{row.assigneeName || row.assigneeRef}</td>,
                <td className="p-2" key="course">{courseTitle(row.courseId)}</td>,
                <td className="p-2" key="due">{row.dueDate || '—'}</td>,
                <td className="p-2" key="priority"><Badge variant={tone(row.priority)}>{row.priority}</Badge></td>,
                <td className="p-2" key="score">{num(row.score)}</td>,
                <td className="p-2" key="attempts">{row.attempts}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {['assigned', 'in_progress'].includes(row.status) && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('start', row.id)}>Start</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('complete', row.id)}>Complete</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('assignment_status', row.id)}>Close</Button>
                      </>
                    )}
                    {row.certificateId && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'certificates' && (
          <div className="space-y-4">
            {table(
              ['Number', 'Holder', 'Course', 'Issued', 'Expires', 'Score', 'State', 'Actions'],
              certificates.map((row) => [
                <td className="p-2 font-mono" key="number">{row.certificateNumber}</td>,
                <td className="p-2" key="holder">{row.holderName || row.holderRef}</td>,
                <td className="p-2" key="course">{courseTitle(row.courseId)}</td>,
                <td className="p-2" key="issued">{row.issuedAt ? new Date(row.issuedAt).toLocaleDateString() : '—'}</td>,
                <td className="p-2" key="expires">{row.expiresAt ? new Date(row.expiresAt).toLocaleDateString() : '—'}</td>,
                <td className="p-2" key="score">{num(row.score)}</td>,
                <td className="p-2" key="state"><Badge variant={tone(row.expiry_state || row.status)}>{row.expiry_state || row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {row.status === 'valid' && (
                    <Button size="sm" variant="outline" onClick={() => void open('revoke', row.id)}>Revoke</Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'skills' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('skill')}><Plus className="mr-2 h-3 w-3" /> Assess skill</Button>
            </div>
            {table(
              ['Holder', 'Skill', 'Required', 'Current', 'Assessed', 'Assessor'],
              skills.map((row) => [
                <td className="p-2" key="holder">{row.holderName || row.holderRef}</td>,
                <td className="p-2" key="skill">{row.skillName} ({row.skillCode})</td>,
                <td className="p-2" key="required">{row.requiredLevel}</td>,
                <td className="p-2" key="current">{row.currentLevel}</td>,
                <td className="p-2" key="assessed">{row.assessedAt || '—'}</td>,
                <td className="p-2" key="assessor">{row.assessor || '—'}</td>,
              ]),
            )}
          </div>
        )}

        {tab === 'compliance' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => void open('matrix')}>
                <ShieldCheck className="mr-2 h-3 w-3" /> Calculate roster matrix
              </Button>
              <Button size="sm" variant="outline" disabled={matrixLoading} onClick={() => void calculateWorkforceMatrix()}>
                <RefreshCw className="mr-2 h-3 w-3" />
                {matrixLoading ? 'Loading workforce…' : 'Use workforce roster'}
              </Button>
            </div>
            {matrix.length > 0 && (
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">{matrixSource || 'Roster compliance matrix'}</p>
                {table(
                  ['Role', 'Course', 'Required', 'Completed', 'Missing', 'Expired', 'Compliance'],
                  matrix.map((row, index) => [
                    <td className="p-2" key={`role-${index}`}>{row.role}</td>,
                    <td className="p-2" key={`course-${index}`}>{courseTitle(row.course_id)}</td>,
                    <td className="p-2" key={`required-${index}`}>{row.required}</td>,
                    <td className="p-2" key={`completed-${index}`}>{row.completed}</td>,
                    <td className="p-2" key={`missing-${index}`}>{row.missing}</td>,
                    <td className="p-2" key={`expired-${index}`}>{row.expired}</td>,
                    <td className="p-2" key={`pct-${index}`}>{num(row.compliance_pct)}%</td>,
                  ]),
                )}
              </Card>
            )}
            {table(
              ['Requirement', 'Role', 'Assigned', 'Completed', 'Open', 'Expired', 'Compliance'],
              compliance.map((row) => [
                <td className="p-2" key="course">{row.course_title || courseTitle(row.course_id)}</td>,
                <td className="p-2" key="role">{row.role}</td>,
                <td className="p-2" key="assigned">{row.assigned}</td>,
                <td className="p-2" key="completed">{row.completed}</td>,
                <td className="p-2" key="open">{row.open}</td>,
                <td className="p-2" key="expired">{row.expired}</td>,
                <td className="p-2" key="pct">{num(row.compliance_pct)}%</td>,
              ]),
            )}
          </div>
        )}

        {tab === 'events' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <EmptyState title="No timeline events" description="Training actions will appear here." />
            ) : events.map((event) => (
              <Card className="flex items-center justify-between p-3 text-sm" key={event.id}>
                <div>
                  <p className="font-medium">{event.action} · {event.entityType}</p>
                  <p className="text-xs text-muted-foreground">{event.detail || '—'}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {new Date(event.createdAt).toLocaleString()}
                </p>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Modal
        isOpen={action !== null}
        onClose={() => setAction(null)}
        title={action ? modalTitle[action] : ''}
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
