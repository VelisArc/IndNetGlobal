'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Users, Target, Star, BarChart2, FileText, Award } from '@/components/icons/lucide-fallback';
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

type Tab = 'overview' | 'cycles' | 'goals' | 'reviews' | 'competencies' | 'matrix';
type Action =
  | 'cycle'
  | 'goal'
  | 'review'
  | 'competency'
  | 'rating'
  | 'cycleStatus';

const CYCLE_STATUSES = ['draft', 'active', 'closed', 'archived'];
const GOAL_STATUSES = ['draft', 'active', 'achieved', 'not_achieved', 'paused', 'cancelled'];
const REVIEW_TYPES = ['self', 'manager', 'peer', 'subordinate'];
const REVIEW_STATUSES = ['draft', 'submitted', 'finalized'];
const COMP_LEVELS = ['foundation', 'intermediate', 'advanced', 'expert'];

const variant = (status: string): any => {
  if (['active', 'achieved', 'finalized', 'completed'].includes(status)) return 'default';
  if (['submitted', 'closed', 'pending'].includes(status)) return 'secondary';
  if (['archived', 'not_achieved', 'cancelled', 'paused', 'rejected'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const today = () => new Date().toISOString().slice(0, 10);

interface Form {
  cycle_code: string;
  name: string;
  frequency: string;
  start_date: string;
  end_date: string;
  self_review_deadline: string;
  manager_review_deadline: string;
  cycle_status: string;
  goal_weight_pct: string;
  competency_weight_pct: string;
  values_weight_pct: string;
  min_rating: string;
  max_rating: string;
  cycle_notes: string;
  goal_employee_id: string;
  goal_employee_name: string;
  cycle_id: string;
  goal_title: string;
  goal_description: string;
  goal_type: string;
  parent_goal_id: string;
  goal_status: string;
  target_value: string;
  current_value: string;
  unit: string;
  goal_start_date: string;
  goal_end_date: string;
  weight_pct: string;
  goal_notes: string;
  review_cycle_id: string;
  review_employee_id: string;
  review_employee_name: string;
  reviewer_id: string;
  reviewer_name: string;
  review_type: string;
  review_status: string;
  goal_score: string;
  competency_score: string;
  values_score: string;
  overall_score: string;
  overall_rating: string;
  strengths: string;
  improvements: string;
  development_plan: string;
  review_comments: string;
  competency_code: string;
  competency_name: string;
  competency_category: string;
  competency_description: string;
  default_level: string;
  is_core: string;
  competency_notes: string;
  rating_employee_id: string;
  rating_cycle_id: string;
  competency_id: string;
  review_id: string;
  rating_value: string;
  rating_comments: string;
  evidence: string;
  assessed_by: string;
  target_id: string;
}

const emptyForm = (): Form => ({
  cycle_code: '', name: '', frequency: 'quarterly', start_date: today(), end_date: today(),
  self_review_deadline: '', manager_review_deadline: '', cycle_status: 'draft',
  goal_weight_pct: '50', competency_weight_pct: '30', values_weight_pct: '20',
  min_rating: '1', max_rating: '5', cycle_notes: '',
  goal_employee_id: '', goal_employee_name: '', cycle_id: '', goal_title: '', goal_description: '',
  goal_type: 'individual', parent_goal_id: '', goal_status: 'draft', target_value: '0', current_value: '0',
  unit: 'number', goal_start_date: today(), goal_end_date: today(), weight_pct: '100', goal_notes: '',
  review_cycle_id: '', review_employee_id: '', review_employee_name: '', reviewer_id: '', reviewer_name: '',
  review_type: 'self', review_status: 'draft', goal_score: '0', competency_score: '0', values_score: '0',
  overall_score: '0', overall_rating: '0', strengths: '', improvements: '', development_plan: '', review_comments: '',
  competency_code: '', competency_name: '', competency_category: '', competency_description: '',
  default_level: 'intermediate', is_core: 'false', competency_notes: '',
  rating_employee_id: '', rating_cycle_id: '', competency_id: '', review_id: '', rating_value: '0',
  rating_comments: '', evidence: '', assessed_by: '',
  target_id: '',
});

export default function PerformanceManagementPage() {
  const [reviewStats, setReviewStats] = useState<any>(null);
  const [goalStats, setGoalStats] = useState<any>(null);
  const [matrix, setMatrix] = useState<any>(null);
  const [cycles, setCycles] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [competencies, setCompetencies] = useState<any[]>([]);
  const [ratings, setRatings] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rs, gs, mx, c, g, r, comp, rat] = await Promise.all([
        apiGet<any>('/private/performance-management/review-stats'),
        apiGet<any>('/private/performance-management/goal-stats'),
        apiGet<any>('/private/performance-management/nine-box'),
        apiGet<any>('/private/performance-management/cycles?limit=100'),
        apiGet<any>('/private/performance-management/goals?limit=100'),
        apiGet<any>('/private/performance-management/reviews?limit=100'),
        apiGet<any>('/private/performance-management/competencies?limit=100'),
        apiGet<any>('/private/performance-management/competency-ratings?limit=100'),
      ]);
      setReviewStats(rs);
      setGoalStats(gs);
      setMatrix(mx);
      setCycles(c?.items || []);
      setGoals(g?.items || []);
      setReviews(r?.items || []);
      setCompetencies(comp?.items || []);
      setRatings(rat?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (next: Action, target: any = {}) => {
    setForm({ ...emptyForm(), ...target });
    setAction(next);
  };

  const cycleName = (id: string) => cycles.find((c) => c.id === id)?.name || id.slice(0, 8);
  const empName = (id: string) => reviews.find((r) => r.employeeId === id)?.employeeName || id.slice(0, 8);
  const compName = (id: string) => competencies.find((c) => c.id === id)?.name || id.slice(0, 8);

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      switch (action) {
        case 'cycle':
          await apiPost('/private/performance-management/cycles', {
            cycle_code: form.cycle_code, name: form.name, frequency: form.frequency,
            start_date: form.start_date, end_date: form.end_date,
            self_review_deadline: form.self_review_deadline, manager_review_deadline: form.manager_review_deadline,
            status: form.cycle_status, goal_weight_pct: num(form.goal_weight_pct),
            competency_weight_pct: num(form.competency_weight_pct), values_weight_pct: num(form.values_weight_pct),
            min_rating: num(form.min_rating), max_rating: num(form.max_rating), notes: form.cycle_notes,
          });
          break;
        case 'goal':
          await apiPost('/private/performance-management/goals', {
            employee_id: form.goal_employee_id, employee_name: form.goal_employee_name, cycle_id: form.cycle_id,
            title: form.goal_title, description: form.goal_description, goal_type: form.goal_type,
            parent_goal_id: form.parent_goal_id, status: form.goal_status, target_value: num(form.target_value),
            current_value: num(form.current_value), unit: form.unit, start_date: form.goal_start_date,
            end_date: form.goal_end_date, weight_pct: num(form.weight_pct), notes: form.goal_notes,
          });
          break;
        case 'review':
          await apiPost('/private/performance-management/reviews', {
            cycle_id: form.review_cycle_id, employee_id: form.review_employee_id,
            employee_name: form.review_employee_name, reviewer_id: form.reviewer_id,
            reviewer_name: form.reviewer_name, review_type: form.review_type,
            status: form.review_status, goal_score: num(form.goal_score),
            competency_score: num(form.competency_score), values_score: num(form.values_score),
            overall_score: num(form.overall_score), overall_rating: num(form.overall_rating),
            strengths: form.strengths, improvements: form.improvements,
            development_plan: form.development_plan, comments: form.review_comments,
          });
          break;
        case 'competency':
          await apiPost('/private/performance-management/competencies', {
            competency_code: form.competency_code, name: form.competency_name, category: form.competency_category,
            description: form.competency_description, default_level: form.default_level,
            is_core: form.is_core === 'true', notes: form.competency_notes,
          });
          break;
        case 'rating':
          await apiPost('/private/performance-management/competency-ratings', {
            employee_id: form.rating_employee_id, cycle_id: form.rating_cycle_id,
            competency_id: form.competency_id, review_id: form.review_id,
            rating: num(form.rating_value), comments: form.rating_comments,
            evidence: form.evidence, assessed_by: form.assessed_by,
          });
          break;
        case 'cycleStatus':
          await apiPatch(`/private/performance-management/cycles/${form.target_id}`, { status: form.cycle_status });
          break;
      }
      toast.success('Saved successfully');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const statCards = [
    { label: 'Active cycles', value: cycles.filter((c) => c.status === 'active').length, icon: Target },
    { label: 'Total goals', value: goalStats?.total ?? '—', icon: Target },
    { label: 'Goals achieved', value: goalStats?.achieved ?? '—', icon: Award },
    { label: 'Avg attainment', value: goalStats?.avgAttainmentPct != null ? `${goalStats.avgAttainmentPct}%` : '—', icon: BarChart2 },
    { label: 'Reviews submitted', value: reviewStats?.submitted ?? '—', icon: FileText },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Performance Management</h1>
          <p className="text-sm text-muted-foreground">Cycles, goals/OKRs, reviews, competencies and 9-box matrix.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => open('cycle')}>
            <Plus className="h-4 w-4" /> New cycle
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {statCards.map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{card.label}</span>
              <card.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-2 text-2xl font-semibold">{card.value}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['overview', 'cycles', 'goals', 'reviews', 'competencies', 'matrix'] as Tab[]).map((item) => (
          <Button key={item} size="sm" variant={tab === item ? 'primary' : 'outline'} onClick={() => setTab(item)}>
            {item[0].toUpperCase() + item.slice(1)}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : (
        <Card className="overflow-hidden">
          {tab === 'overview' && (
            <div className="p-5">
              <div className="mb-4 flex justify-end gap-2">
                <Button size="sm" onClick={() => open('goal')}>
                  <Plus className="h-4 w-4" /> Create goal
                </Button>
                <Button size="sm" onClick={() => open('review')}>
                  <Plus className="h-4 w-4" /> Write review
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {cycles.slice(0, 6).map((cyc) => (
                  <Card key={cyc.id} className="p-4">
                    <div className="font-medium">{cyc.name}</div>
                    <div className="text-sm text-muted-foreground">{cyc.cycle_code} · {cyc.frequency}</div>
                    <div className="mt-2 flex gap-2">
                      <Badge variant={variant(cyc.status)}>{cyc.status}</Badge>
                      <span>{cyc.start_date} → {cyc.end_date}</span>
                    </div>
                  </Card>
                ))}
                {cycles.length === 0 && <p className="text-sm text-muted-foreground">No review cycles yet.</p>}
              </div>
            </div>
          )}

          {tab === 'cycles' && (
            <div className="p-5">
              {cycles.length === 0 ? <EmptyState title="No cycles" description="Create a performance review cycle." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Frequency</th><th>Period</th><th>Weights</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {cycles.map((cyc) => (
                      <tr key={cyc.id} className="border-t">
                        <td className="py-2 font-medium">{cyc.cycle_code}</td>
                        <td>{cyc.name}</td>
                        <td>{cyc.frequency}</td>
                        <td>{cyc.start_date} → {cyc.end_date}</td>
                        <td>G:{num(cyc.goal_weight_pct)}% C:{num(cyc.competency_weight_pct)}% V:{num(cyc.values_weight_pct)}%</td>
                        <td><Badge variant={variant(cyc.status)}>{cyc.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'goals' && (
            <div className="p-5">
              {goals.length === 0 ? <EmptyState title="No goals" description="Create a goal or OKR for an employee." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Cycle</th><th>Title</th><th>Type</th><th>Target</th><th>Current</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {goals.map((goal) => (
                      <tr key={goal.id} className="border-t">
                        <td className="py-2 font-medium">{goal.goal_code}</td>
                        <td>{goal.employeeName}</td>
                        <td>{cycleName(goal.cycle_id)}</td>
                        <td>{goal.title}</td>
                        <td>{goal.goal_type}</td>
                        <td>{num(goal.target_value)}</td>
                        <td>{num(goal.current_value)}</td>
                        <td><Badge variant={variant(goal.status)}>{goal.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'reviews' && (
            <div className="p-5">
              {reviews.length === 0 ? <EmptyState title="No reviews" description="Submit a performance review." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Cycle</th><th>Type</th><th>Reviewer</th><th>Overall</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {reviews.map((rev) => (
                      <tr key={rev.id} className="border-t">
                        <td className="py-2 font-medium">{rev.review_code}</td>
                        <td>{rev.employeeName}</td>
                        <td>{cycleName(rev.cycle_id)}</td>
                        <td>{rev.review_type}</td>
                        <td>{rev.reviewerName}</td>
                        <td>{num(rev.overallScore).toFixed(1)}/5</td>
                        <td><Badge variant={variant(rev.status)}>{rev.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'competencies' && (
            <div className="p-5">
              {competencies.length === 0 ? <EmptyState title="No competencies" description="Define competencies for your organization." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Category</th><th>Default Level</th><th>Core</th></tr>
                  </thead>
                  <tbody>
                    {competencies.map((comp) => (
                      <tr key={comp.id} className="border-t">
                        <td className="py-2 font-medium">{comp.competency_code}</td>
                        <td>{comp.name}</td>
                        <td>{comp.category}</td>
                        <td>{comp.default_level}</td>
                        <td>{comp.is_core ? 'Yes' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'matrix' && (
            <div className="p-5">
              {matrix?.matrix?.length === 0 ? <EmptyState title="No data" description="Run a review cycle to populate the 9-box." /> : (
                <div className="space-y-4">
                  <h3 className="font-medium">9-Box Performance / Potential Matrix</h3>
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted-foreground">
                      <tr><th className="py-2">Employee</th><th>Performance</th><th>Potential</th><th>Box</th><th>Quadrant</th></tr>
                    </thead>
                    <tbody>
                      {matrix.matrix.map((m: any) => (
                        <tr key={m.employeeId} className="border-t">
                          <td className="py-2">{empName(m.employeeId)}</td>
                          <td>{m.performance}/5</td>
                          <td>{m.potential}/5</td>
                          <td><Badge variant="default">{m.box}</Badge></td>
                          <td>{m.quadrant.replace('_', ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      <Modal open={Boolean(action)} onClose={() => setAction(null)} title={
        action === 'cycle' ? 'New review cycle' : action === 'goal' ? 'Create goal' : action === 'review' ? 'Write review' :
        action === 'competency' ? 'Define competency' : action === 'rating' ? 'Rate competency' : 'Review'
      }>
        <div className="space-y-3">
          {action === 'cycle' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Cycle code" value={form.cycle_code} onChange={(e) => set('cycle_code', e.target.value)} />
              <Input placeholder="Name" value={form.name} onChange={(e) => set('name', e.target.value)} />
              <Select value={form.frequency} onValueChange={(v) => set('frequency', v)}>
                {['quarterly', 'half_yearly', 'annual'].map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Input type="date" value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
              <Input type="date" value={form.self_review_deadline} onChange={(e) => set('self_review_deadline', e.target.value)} />
              <Input type="date" value={form.manager_review_deadline} onChange={(e) => set('manager_review_deadline', e.target.value)} />
              <Select value={form.cycle_status} onValueChange={(v) => set('cycle_status', v)}>
                {CYCLE_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="number" placeholder="Goal weight %" value={form.goal_weight_pct} onChange={(e) => set('goal_weight_pct', e.target.value)} />
              <Input type="number" placeholder="Competency weight %" value={form.competency_weight_pct} onChange={(e) => set('competency_weight_pct', e.target.value)} />
              <Input type="number" placeholder="Values weight %" value={form.values_weight_pct} onChange={(e) => set('values_weight_pct', e.target.value)} />
              <Input type="number" placeholder="Min rating" value={form.min_rating} onChange={(e) => set('min_rating', e.target.value)} />
              <Input type="number" placeholder="Max rating" value={form.max_rating} onChange={(e) => set('max_rating', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.cycle_notes} onChange={(e) => set('cycle_notes', e.target.value)} />
            </div>
          )}
          {action === 'goal' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.goal_employee_id} onChange={(e) => set('goal_employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.goal_employee_name} onChange={(e) => set('goal_employee_name', e.target.value)} />
              <Select value={form.cycle_id} onValueChange={(v) => set('cycle_id', v)}>
                <option value="">Select cycle</option>
                {cycles.map((c) => <option key={c.id} value={c.id}>{c.cycle_code} — {c.name}</option>)}
              </Select>
              <Input placeholder="Goal title" value={form.goal_title} onChange={(e) => set('goal_title', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Description" value={form.goal_description} onChange={(e) => set('goal_description', e.target.value)} />
              <Select value={form.goal_type} onValueChange={(v) => set('goal_type', v)}>
                {['individual', 'team', 'department', 'company'].map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.goal_status} onValueChange={(v) => set('goal_status', v)}>
                {GOAL_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="number" placeholder="Target value" value={form.target_value} onChange={(e) => set('target_value', e.target.value)} />
              <Input type="number" placeholder="Current value" value={form.current_value} onChange={(e) => set('current_value', e.target.value)} />
              <Input placeholder="Unit" value={form.unit} onChange={(e) => set('unit', e.target.value)} />
              <Input type="date" value={form.goal_start_date} onChange={(e) => set('goal_start_date', e.target.value)} />
              <Input type="date" value={form.goal_end_date} onChange={(e) => set('goal_end_date', e.target.value)} />
              <Input type="number" placeholder="Weight %" value={form.weight_pct} onChange={(e) => set('weight_pct', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.goal_notes} onChange={(e) => set('goal_notes', e.target.value)} />
            </div>
          )}
          {action === 'review' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.review_cycle_id} onValueChange={(v) => set('review_cycle_id', v)}>
                <option value="">Select cycle</option>
                {cycles.map((c) => <option key={c.id} value={c.id}>{c.cycle_code} — {c.name}</option>)}
              </Select>
              <Input placeholder="Employee id" value={form.review_employee_id} onChange={(e) => set('review_employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.review_employee_name} onChange={(e) => set('review_employee_name', e.target.value)} />
              <Input placeholder="Reviewer id" value={form.reviewer_id} onChange={(e) => set('reviewer_id', e.target.value)} />
              <Input placeholder="Reviewer name" value={form.reviewer_name} onChange={(e) => set('reviewer_name', e.target.value)} />
              <Select value={form.review_type} onValueChange={(v) => set('review_type', v)}>
                {REVIEW_TYPES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.review_status} onValueChange={(v) => set('review_status', v)}>
                {REVIEW_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="number" step="0.1" placeholder="Goal score (0-5)" value={form.goal_score} onChange={(e) => set('goal_score', e.target.value)} />
              <Input type="number" step="0.1" placeholder="Competency score (0-5)" value={form.competency_score} onChange={(e) => set('competency_score', e.target.value)} />
              <Input type="number" step="0.1" placeholder="Values score (0-5)" value={form.values_score} onChange={(e) => set('values_score', e.target.value)} />
              <Input type="number" step="0.1" placeholder="Overall score (0-5)" value={form.overall_score} onChange={(e) => set('overall_score', e.target.value)} />
              <Input type="number" step="0.1" placeholder="Overall rating (0-5)" value={form.overall_rating} onChange={(e) => set('overall_rating', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Strengths" value={form.strengths} onChange={(e) => set('strengths', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Improvements" value={form.improvements} onChange={(e) => set('improvements', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Development plan" value={form.development_plan} onChange={(e) => set('development_plan', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Comments" value={form.review_comments} onChange={(e) => set('review_comments', e.target.value)} />
            </div>
          )}
          {action === 'competency' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Competency code" value={form.competency_code} onChange={(e) => set('competency_code', e.target.value)} />
              <Input placeholder="Name" value={form.competency_name} onChange={(e) => set('competency_name', e.target.value)} />
              <Input placeholder="Category" value={form.competency_category} onChange={(e) => set('competency_category', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Description" value={form.competency_description} onChange={(e) => set('competency_description', e.target.value)} />
              <Select value={form.default_level} onValueChange={(v) => set('default_level', v)}>
                {COMP_LEVELS.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.is_core} onValueChange={(v) => set('is_core', v)}>
                <option value="false">No</option><option value="true">Yes</option>
              </Select>
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.competency_notes} onChange={(e) => set('competency_notes', e.target.value)} />
            </div>
          )}
          {action === 'rating' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.rating_employee_id} onChange={(e) => set('rating_employee_id', e.target.value)} />
              <Select value={form.rating_cycle_id} onValueChange={(v) => set('rating_cycle_id', v)}>
                <option value="">Select cycle</option>
                {cycles.map((c) => <option key={c.id} value={c.id}>{c.cycle_code} — {c.name}</option>)}
              </Select>
              <Select value={form.competency_id} onValueChange={(v) => set('competency_id', v)}>
                <option value="">Select competency</option>
                {competencies.map((c) => <option key={c.id} value={c.id}>{c.competency_code} — {c.name}</option>)}
              </Select>
              <Input type="number" step="0.1" placeholder="Rating (0-5)" value={form.rating_value} onChange={(e) => set('rating_value', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Comments" value={form.rating_comments} onChange={(e) => set('rating_comments', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Evidence" value={form.evidence} onChange={(e) => set('evidence', e.target.value)} />
              <Input placeholder="Assessed by" value={form.assessed_by} onChange={(e) => set('assessed_by', e.target.value)} />
            </div>
          )}
          {action === 'cycleStatus' && (
            <div className="space-y-3">
              <Select value={form.cycle_status} onValueChange={(v) => set('cycle_status', v)}>
                {CYCLE_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}