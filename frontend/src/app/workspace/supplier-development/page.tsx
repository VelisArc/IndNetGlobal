'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  apiGet,
  apiPost,
  apiPatch,
  apiErrorMessage,
} from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { cn } from '@/lib/utils';
import { SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

type Tab = 'programs' | 'enrollments' | 'assessments' | 'actions' | 'trainings';
type Status = 'default' | 'secondary' | 'destructive' | 'outline';

const tone = (status: string): Status => {
  if (['active', 'enrolled', 'attended', 'completed', 'graduated'].includes(status)) return 'default';
  if (['draft', 'paused', 'registered', 'open', 'in_progress'].includes(status)) return 'secondary';
  if (['suspended', 'dropped', 'cancelled', 'overdue', 'absent', 'completed'].includes(status)) return 'destructive';
  return 'outline';
};

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-blue-100 text-blue-800',
  paused: 'bg-amber-100 text-amber-800',
  completed: 'bg-emerald-100 text-emerald-800',
  enrolled: 'bg-blue-100 text-blue-800',
  graduated: 'bg-emerald-100 text-emerald-800',
  dropped: 'bg-red-100 text-red-800',
  registered: 'bg-blue-100 text-blue-800',
  attended: 'bg-emerald-100 text-emerald-800',
  absent: 'bg-red-100 text-red-800',
  open: 'bg-amber-100 text-amber-800',
  in_progress: 'bg-blue-100 text-blue-800',
  overdue: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-600',
};

interface ProgramForm {
  program_name: string;
  description: string;
  status: string;
  start_date: string;
  end_date: string;
  budget_allocated: string;
  currency: string;
  goals: string;
}

const emptyProgramForm = (): ProgramForm => ({
  program_name: '', description: '', status: 'active', start_date: '', end_date: '',
  budget_allocated: '', currency: 'INR', goals: '',
});

interface EnrollmentForm {
  supplier_id: string;
  supplier_name: string;
  expected_graduation: string;
  assigned_mentor_id: string;
  baseline_score: string;
}

const emptyEnrollmentForm = (): EnrollmentForm => ({
  supplier_id: '', supplier_name: '', expected_graduation: '',
  assigned_mentor_id: '', baseline_score: '',
});

interface AssessmentForm {
  assessment_type: string;
  assessment_date: string;
  dimensions: string;
  recommendations: string;
  next_assessment_date: string;
}

const emptyAssessmentForm = (): AssessmentForm => ({
  assessment_type: 'periodic', assessment_date: new Date().toISOString().split('T')[0],
  dimensions: JSON.stringify([{ dimension: '', score: 0, max_score: 10, remarks: '' }]),
  recommendations: '', next_assessment_date: '',
});

interface ActionForm {
  action_title: string;
  action_description: string;
  priority: string;
  due_date: string;
  owner_name: string;
}

const emptyActionForm = (): ActionForm => ({
  action_title: '', action_description: '', priority: 'medium', due_date: '', owner_name: '',
});

interface TrainingForm {
  training_title: string;
  training_type: string;
  delivery_date: string;
  duration_hours: string;
  trainer_name: string;
  materials_url: string;
  max_participants: string;
}

const emptyTrainingForm = (): TrainingForm => ({
  training_title: '', training_type: 'workshop', delivery_date: '',
  duration_hours: '', trainer_name: '', materials_url: '', max_participants: '',
});

export default function SupplierDevelopmentPage() {
  const [programs, setPrograms] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [actions, setActions] = useState<any[]>([]);
  const [trainings, setTrainings] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('programs');
  const [loading, setLoading] = useState(true);
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [action, setAction] = useState<'program' | 'enrollment' | 'assessment' | 'action' | 'training' | null>(null);
  const [targetId, setTargetId] = useState('');
  const [programForm, setProgramForm] = useState<ProgramForm>(emptyProgramForm());
  const [enrollmentForm, setEnrollmentForm] = useState<EnrollmentForm>(emptyEnrollmentForm());
  const [assessmentForm, setAssessmentForm] = useState<AssessmentForm>(emptyAssessmentForm());
  const [actionForm, setActionForm] = useState<ActionForm>(emptyActionForm());
  const [trainingForm, setTrainingForm] = useState<TrainingForm>(emptyTrainingForm());

  const fetchPrograms = useCallback(async () => {
    try {
      const data = await apiGet('/private/supplier-development/programs');
      setPrograms(data.items || data || []);
      if (!selectedProgramId && data.items?.[0]?.id) {
        setSelectedProgramId(data.items[0].id);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  }, [selectedProgramId]);

  const fetchEnrollments = useCallback(async () => {
    if (!selectedProgramId) return;
    try {
      const data = await apiGet(`/private/supplier-development/programs/${selectedProgramId}/enrollments`);
      setEnrollments(data.items || data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  }, [selectedProgramId]);

  const fetchAssessments = useCallback(async (enrollmentId: string) => {
    try {
      const data = await apiGet(`/private/supplier-development/enrollments/${enrollmentId}/assessments`);
      setAssessments(data.items || data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  }, []);

  const fetchActions = useCallback(async (enrollmentId: string) => {
    try {
      const data = await apiGet(`/private/supplier-development/enrollments/${enrollmentId}/actions`);
      setActions(data.items || data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  }, []);

  const fetchTrainings = useCallback(async () => {
    if (!selectedProgramId) return;
    try {
      const data = await apiGet(`/private/supplier-development/programs/${selectedProgramId}/trainings`);
      setTrainings(data.items || data || []);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  }, [selectedProgramId]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      await fetchPrograms();
      setLoading(false);
    };
    load();
  }, [fetchPrograms]);

  useEffect(() => {
    if (selectedProgramId) {
      fetchEnrollments();
      fetchTrainings();
    }
  }, [selectedProgramId, fetchEnrollments, fetchTrainings]);

  const handleProgramSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const goals = programForm.goals.split('\n').filter(g => g.trim()).map(g => ({
        goal: g.trim(), metric: '', target_value: 0,
      }));
      if (targetId) {
        await apiPatch(`/private/supplier-development/programs/${targetId}`, { ...programForm, goals });
        toast.success('Program updated');
      } else {
        await apiPost('/private/supplier-development/programs', { ...programForm, goals });
        toast.success('Program created');
      }
      setProgramForm(emptyProgramForm());
      setTargetId('');
      setAction(null);
      await fetchPrograms();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleEnrollmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId) return;
    try {
      if (targetId) {
        await apiPatch(`/private/supplier-development/enrollments/${targetId}`, enrollmentForm);
        toast.success('Enrollment updated');
      } else {
        await apiPost(`/private/supplier-development/programs/${selectedProgramId}/enrollments`, enrollmentForm);
        toast.success('Supplier enrolled');
      }
      setEnrollmentForm(emptyEnrollmentForm());
      setTargetId('');
      setAction(null);
      await fetchEnrollments();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleGraduate = async (id: string) => {
    if (!window.confirm('Mark this supplier as graduated?')) return;
    try {
      await apiPost(`/private/supplier-development/enrollments/${id}/graduate`);
      toast.success('Supplier graduated');
      await fetchEnrollments();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleAssessmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId) return;
    try {
      const dims = JSON.parse(assessmentForm.dimensions || '[]');
      await apiPost(`/private/supplier-development/enrollments/${targetId}/assessments`, {
        ...assessmentForm, dimensions: dims,
      });
      toast.success('Assessment recorded');
      setAssessmentForm(emptyAssessmentForm());
      setTargetId('');
      setAction(null);
      await fetchAssessments(targetId);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (targetId) {
        await apiPatch(`/private/supplier-development/actions/${targetId}`, actionForm);
        toast.success('Action plan updated');
      } else {
        await apiPost(`/private/supplier-development/enrollments/${targetId}/actions`, actionForm);
        toast.success('Action plan created');
      }
      setActionForm(emptyActionForm());
      setTargetId('');
      setAction(null);
      await fetchActions(targetId);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleTrainingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId) return;
    try {
      await apiPost(`/private/supplier-development/programs/${selectedProgramId}/trainings`, trainingForm);
      toast.success('Training added');
      setTrainingForm(emptyTrainingForm());
      setAction(null);
      await fetchTrainings();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const handleAttendance = async (trainingId: string, enrollmentId: string) => {
    try {
      await apiPost(`/private/supplier-development/trainings/${trainingId}/register/${enrollmentId}`);
      toast.success('Attendance registered');
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Supplier Development</h1>
          <p className="text-muted-foreground">Development programs, supplier enrollment, assessments, action plans and training management.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => { fetchPrograms(); }}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {/* Program selector */}
      <div className="flex items-center gap-4 p-4 bg-card border rounded-lg">
        <label className="font-medium">Active Program:</label>
        <Select value={selectedProgramId} onValueChange={(v) => setSelectedProgramId(v as string)}>
          <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            {programs.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.program_name} ({p.status})</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => { setAction('program'); setTargetId(''); setProgramForm(emptyProgramForm()); }} size="sm">
          <Plus className="w-4 h-4 mr-2" /> New Program
        </Button>
      </div>

      <div className="flex gap-2">
        {['programs', 'enrollments', 'assessments', 'actions', 'trainings'].map((t) => (
          <Button
            key={t}
            variant={tab === t ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(t as Tab)}
            disabled={!selectedProgramId && t !== 'programs'}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Button>
        ))}
      </div>

      {/* Programs tab */}
      {tab === 'programs' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <CardTitle>Development Programs</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th>Name</th><th>Status</th><th>Dates</th><th>Budget</th><th>Goals</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {programs.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No programs found.</td></tr>
                ) : (
                  programs.map((p) => (
                    <tr key={p.id} className="border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => setSelectedProgramId(p.id)}>
                      <td className="font-medium">{p.program_name}</td>
                      <td><Badge variant={tone(p.status) as any} className={STATUS_BADGE[p.status] || 'bg-muted'}>{p.status}</Badge></td>
                      <td className="text-xs">{p.start_date || '—'} → {p.end_date || '—'}</td>
                      <td>{p.currency} {p.budget_allocated || 0}</td>
                      <td className="text-xs text-muted-foreground">{Array.isArray(p.goals) ? p.goals.length : 0} goals</td>
                      <td className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setAction('program'); setTargetId(p.id); setProgramForm({ program_name: p.program_name, description: p.description || '', status: p.status, start_date: p.start_date || '', end_date: p.end_date || '', budget_allocated: p.budget_allocated || '', currency: p.currency, goals: (p.goals || []).map((g: any) => g.goal).join('\n') }); }}>Edit</Button>
                        <Button size="sm" variant="destructive" onClick={(e) => { e.stopPropagation(); }}>Delete</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Enrollments tab */}
      {tab === 'enrollments' && selectedProgramId && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <CardTitle>Enrolled Suppliers</CardTitle>
            <Button onClick={() => { setAction('enrollment'); setTargetId(''); setEnrollmentForm(emptyEnrollmentForm()); }} size="sm">
              <Plus className="w-4 h-4 mr-2" /> Enroll Supplier
            </Button>
          </CardHeader>
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th>Supplier</th><th>Status</th><th>Enrollment</th><th>Graduation</th><th>Baseline</th><th>Current</th><th>Improvement</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {enrollments.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-8 text-muted-foreground">No enrollments. Enroll a supplier to begin.</td></tr>
                ) : (
                  enrollments.map((e) => (
                    <tr key={e.id} className="border-b hover:bg-muted/50">
                      <td className="font-medium">{e.supplier_name}</td>
                      <td><Badge variant={tone(e.enrollment_status) as any} className={STATUS_BADGE[e.enrollment_status] || 'bg-muted'}>{e.enrollment_status}</Badge></td>
                      <td>{e.enrollment_date || '—'}</td>
                      <td>{e.actual_graduation || e.expected_graduation || '—'}</td>
                      <td>{e.baseline_score || '—'}</td>
                      <td>{e.current_score || '—'}</td>
                      <td>{e.improvement_pct || '—'}%</td>
                      <td className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => { setAction('assessment'); setTargetId(e.id); setAssessmentForm(emptyAssessmentForm()); }}>Assess</Button>
                        <Button size="sm" variant="outline" onClick={() => { setAction('action'); setTargetId(e.id); setActionForm(emptyActionForm()); }}>Actions</Button>
                        {e.enrollment_status !== 'graduated' && (
                          <Button size="sm" variant="default" onClick={() => handleGraduate(e.id)}>Graduate</Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Assessments tab */}
      {tab === 'assessments' && selectedProgramId && (
        <Card>
          <CardHeader>
            <CardTitle>Assessments</CardTitle>
            <p className="text-sm text-muted-foreground">Select an enrollment to view/add assessments.</p>
          </CardHeader>
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th>Type</th><th>Date</th><th>Score</th><th>Max</th><th>%</th><th>Recommendations</th>
                </tr>
              </thead>
              <tbody>
                {assessments.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No assessments yet.</td></tr>
                ) : (
                  assessments.map((a) => (
                    <tr key={a.id} className="border-b hover:bg-muted/50">
                      <td>{a.assessment_type}</td>
                      <td>{a.assessment_date}</td>
                      <td>{a.total_score || 0}</td>
                      <td>{a.max_possible || 0}</td>
                      <td>{a.pct_score || 0}%</td>
                      <td className="text-xs text-muted-foreground max-w-xs truncate">{a.recommendations || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Actions tab */}
      {tab === 'actions' && selectedProgramId && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <CardTitle>Action Plans</CardTitle>
            <Button onClick={() => { setAction('action'); setTargetId(''); setActionForm(emptyActionForm()); }} size="sm" disabled={!targetId}>
              <Plus className="w-4 h-4 mr-2" /> Add Action
            </Button>
          </CardHeader>
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th>Title</th><th>Priority</th><th>Due</th><th>Status</th><th>Owner</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {actions.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No action plans. Create one to track improvements.</td></tr>
                ) : (
                  actions.map((a) => (
                    <tr key={a.id} className="border-b hover:bg-muted/50">
                      <td className="font-medium">{a.action_title}</td>
                      <td><Badge variant={tone(a.priority) as any}>{a.priority}</Badge></td>
                      <td>{a.due_date || '—'}</td>
                      <td><Badge variant={tone(a.status) as any} className={STATUS_BADGE[a.status] || 'bg-muted'}>{a.status}</Badge></td>
                      <td>{a.owner_name || '—'}</td>
                      <td className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => { setAction('action'); setTargetId(a.id); setActionForm({ action_title: a.action_title, action_description: a.action_description || '', priority: a.priority, due_date: a.due_date || '', owner_name: a.owner_name || '' }); }}>Edit</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Trainings tab */}
      {tab === 'trainings' && selectedProgramId && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <CardTitle>Training Sessions</CardTitle>
            <Button onClick={() => { setAction('training'); setTargetId(''); setTrainingForm(emptyTrainingForm()); }} size="sm">
              <Plus className="w-4 h-4 mr-2" /> Add Training
            </Button>
          </CardHeader>
          <div className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th>Title</th><th>Type</th><th>Date</th><th>Duration</th><th>Trainer</th><th>Max</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {trainings.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-8 text-muted-foreground">No trainings scheduled.</td></tr>
                ) : (
                  trainings.map((t) => (
                    <tr key={t.id} className="border-b hover:bg-muted/50">
                      <td className="font-medium">{t.training_title}</td>
                      <td>{t.training_type}</td>
                      <td>{t.delivery_date || '—'}</td>
                      <td>{t.duration_hours || '—'}h</td>
                      <td>{t.trainer_name || '—'}</td>
                      <td>{t.max_participants || '—'}</td>
                      <td className="flex gap-1">
                        {enrollments.map((e) => (
                          <Button key={e.id} size="sm" variant="outline" onClick={() => handleAttendance(t.id, e.id)}>Register {e.supplier_name}</Button>
                        ))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modals */}
      {action === 'program' && (
        <Modal open={true} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-6 max-w-xl">
            <form onSubmit={handleProgramSubmit} className="space-y-4">
              <h2 className="text-lg font-semibold mb-2">{targetId ? 'Edit Program' : 'New Development Program'}</h2>
              <Input label="Program Name" value={programForm.program_name} onChange={(e) => setProgramForm({ ...programForm, program_name: e.target.value })} required />
              <Textarea label="Description" value={programForm.description} onChange={(e) => setProgramForm({ ...programForm, description: e.target.value })} />
              <Select label="Status" value={programForm.status} onValueChange={(v) => setProgramForm({ ...programForm, status: v as string })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
              <div className="grid grid-cols-2 gap-4">
                <Input label="Start Date" type="date" value={programForm.start_date} onChange={(e) => setProgramForm({ ...programForm, start_date: e.target.value })} />
                <Input label="End Date" type="date" value={programForm.end_date} onChange={(e) => setProgramForm({ ...programForm, end_date: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Input label="Budget" type="number" step="0.01" value={programForm.budget_allocated} onChange={(e) => setProgramForm({ ...programForm, budget_allocated: e.target.value })} />
                <Input label="Currency" value={programForm.currency} onChange={(e) => setProgramForm({ ...programForm, currency: e.target.value })} />
              </div>
              <Textarea label="Goals (one per line)" value={programForm.goals} onChange={(e) => setProgramForm({ ...programForm, goals: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit">{targetId ? 'Update' : 'Create'}</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {action === 'enrollment' && (
        <Modal open={true} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-6 max-w-xl">
            <form onSubmit={handleEnrollmentSubmit} className="space-y-4">
              <h2 className="text-lg font-semibold mb-2">{targetId ? 'Edit Enrollment' : 'Enroll Supplier'}</h2>
              <Input label="Supplier ID" value={enrollmentForm.supplier_id} onChange={(e) => setEnrollmentForm({ ...enrollmentForm, supplier_id: e.target.value })} required />
              <Input label="Supplier Name" value={enrollmentForm.supplier_name} onChange={(e) => setEnrollmentForm({ ...enrollmentForm, supplier_name: e.target.value })} required />
              <Input label="Expected Graduation" type="date" value={enrollmentForm.expected_graduation} onChange={(e) => setEnrollmentForm({ ...enrollmentForm, expected_graduation: e.target.value })} />
              <Input label="Mentor ID" value={enrollmentForm.assigned_mentor_id} onChange={(e) => setEnrollmentForm({ ...enrollmentForm, assigned_mentor_id: e.target.value })} />
              <Input label="Baseline Score" type="number" step="0.01" value={enrollmentForm.baseline_score} onChange={(e) => setEnrollmentForm({ ...enrollmentForm, baseline_score: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit">{targetId ? 'Update' : 'Enroll'}</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {action === 'assessment' && (
        <Modal open={true} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-6 max-w-xl">
            <form onSubmit={handleAssessmentSubmit} className="space-y-4">
              <h2 className="text-lg font-semibold mb-2">Record Assessment</h2>
              <Select label="Type" value={assessmentForm.assessment_type} onValueChange={(v) => setAssessmentForm({ ...assessmentForm, assessment_type: v as string })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baseline">Baseline</SelectItem>
                  <SelectItem value="periodic">Periodic</SelectItem>
                  <SelectItem value="final">Final</SelectItem>
                  <SelectItem value="capability_audit">Capability Audit</SelectItem>
                </SelectContent>
              </Select>
              <Input label="Assessment Date" type="date" value={assessmentForm.assessment_date} onChange={(e) => setAssessmentForm({ ...assessmentForm, assessment_date: e.target.value })} />
              <Textarea label="Dimensions (JSON array)" value={assessmentForm.dimensions} onChange={(e) => setAssessmentForm({ ...assessmentForm, dimensions: e.target.value })} />
              <Textarea label="Recommendations" value={assessmentForm.recommendations} onChange={(e) => setAssessmentForm({ ...assessmentForm, recommendations: e.target.value })} />
              <Input label="Next Assessment Date" type="date" value={assessmentForm.next_assessment_date} onChange={(e) => setAssessmentForm({ ...assessmentForm, next_assessment_date: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit">Record</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {action === 'action' && (
        <Modal open={true} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-6 max-w-xl">
            <form onSubmit={handleActionSubmit} className="space-y-4">
              <h2 className="text-lg font-semibold mb-2">{targetId ? 'Edit Action Plan' : 'New Action Plan'}</h2>
              <Input label="Action Title" value={actionForm.action_title} onChange={(e) => setActionForm({ ...actionForm, action_title: e.target.value })} required />
              <Textarea label="Description" value={actionForm.action_description} onChange={(e) => setActionForm({ ...actionForm, action_description: e.target.value })} />
              <Select label="Priority" value={actionForm.priority} onValueChange={(v) => setActionForm({ ...actionForm, priority: v as string })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
              <Input label="Due Date" type="date" value={actionForm.due_date} onChange={(e) => setActionForm({ ...actionForm, due_date: e.target.value })} />
              <Input label="Owner" value={actionForm.owner_name} onChange={(e) => setActionForm({ ...actionForm, owner_name: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit">{targetId ? 'Update' : 'Create'}</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {action === 'training' && (
        <Modal open={true} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-6 max-w-xl">
            <form onSubmit={handleTrainingSubmit} className="space-y-4">
              <h2 className="text-lg font-semibold mb-2">Add Training Session</h2>
              <Input label="Title" value={trainingForm.training_title} onChange={(e) => setTrainingForm({ ...trainingForm, training_title: e.target.value })} required />
              <Select label="Type" value={trainingForm.training_type} onValueChange={(v) => setTrainingForm({ ...trainingForm, training_type: v as string })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="workshop">Workshop</SelectItem>
                  <SelectItem value="e_learning">E-Learning</SelectItem>
                  <SelectItem value="on_site">On-Site</SelectItem>
                  <SelectItem value="webinar">Webinar</SelectItem>
                </SelectContent>
              </Select>
              <Input label="Delivery Date" type="date" value={trainingForm.delivery_date} onChange={(e) => setTrainingForm({ ...trainingForm, delivery_date: e.target.value })} />
              <Input label="Duration (hours)" type="number" step="0.5" value={trainingForm.duration_hours} onChange={(e) => setTrainingForm({ ...trainingForm, duration_hours: e.target.value })} />
              <Input label="Trainer" value={trainingForm.trainer_name} onChange={(e) => setTrainingForm({ ...trainingForm, trainer_name: e.target.value })} />
              <Input label="Materials URL" value={trainingForm.materials_url} onChange={(e) => setTrainingForm({ ...trainingForm, materials_url: e.target.value })} />
              <Input label="Max Participants" type="number" value={trainingForm.max_participants} onChange={(e) => setTrainingForm({ ...trainingForm, max_participants: e.target.value })} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit">Add</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CardHeader({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 items-start gap-4 border-b px-4 pt-4 pb-2 ${className}`}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-lg font-semibold">{children}</h3>;
}