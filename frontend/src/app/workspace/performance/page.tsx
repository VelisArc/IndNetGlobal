'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Target,
  TrendingUp,
  User,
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

const OBJECTIVE_STATUSES = ['draft', 'active', 'completed', 'archived', 'cancelled'] as const;
const OBJECTIVE_TYPES = ['company', 'team', 'individual'] as const;
const KEY_RESULT_STATUSES = ['not_started', 'in_progress', 'achieved', 'at_risk', 'missed'] as const;
const REVIEW_CYCLE_STATUSES = ['draft', 'open', 'closed', 'archived'] as const;
const REVIEW_STATUSES = ['self_assessment', 'manager_review', 'hr_review', 'finalized'] as const;
const FEEDBACK_TYPES = ['peer', 'manager', 'self', 'upward'] as const;
const FEEDBACK_VISIBILITIES = ['anonymous', 'attributed'] as const;

type Tab = 'dashboard' | 'objectives' | 'key-results' | 'cycles' | 'reviews' | 'feedback';
type Action = 'objective' | 'key_result' | 'cycle' | 'review' | 'feedback';

const today = () => new Date().toISOString().slice(0, 10);
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    draft: 'secondary', active: 'default', completed: 'default', archived: 'outline', cancelled: 'destructive',
    not_started: 'secondary', in_progress: 'outline', achieved: 'default', at_risk: 'destructive', missed: 'destructive',
    open: 'default', closed: 'default',
    self_assessment: 'secondary', manager_review: 'outline', hr_review: 'outline', finalized: 'default',
  };
  return map[status] ?? 'outline';
};

const emptyForm = () => ({
  title: '',
  description: '',
  objective_type: 'individual',
  parent_id: '',
  cycle_id: '',
  target_value: '',
  weight: '100',
  start_date: today(),
  end_date: today(),
  due_date: '',
  status: 'active',
  current_value: '',
  key_result_title: '',
  key_result_description: '',
  key_result_target: '',
  key_result_weight: '100',
  key_result_is_binary: 'false',
  key_result_status: 'not_started',
  cycle_name: '',
  cycle_start: today(),
  cycle_end: today(),
  cycle_self_due: '',
  cycle_manager_due: '',
  cycle_hr_due: '',
  reviewee_id: '',
  reviewee_name: '',
  reviewer_id: '',
  reviewer_name: '',
  self_rating: '',
  self_comments: '',
  manager_rating: '',
  manager_comments: '',
  final_rating: '',
  hr_comments: '',
  review_status: 'self_assessment',
  feedback_review_id: '',
  feedback_from_id: '',
  feedback_from_name: '',
  feedback_type: 'peer',
  feedback_visibility: 'attributed',
  feedback_rating: '',
  feedback_comments: '',
});

export default function PerformancePage() {
  const [stats, setStats] = useState<any>(null);
  const [objectives, setObjectives] = useState<any[]>([]);
  const [keyResults, setKeyResults] = useState<any[]>([]);
  const [cycles, setCycles] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<any>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [selectedObjective, setSelectedObjective] = useState<string>('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [st, obj, cyc, rev] = await Promise.all([
        apiGet<any>('/private/performance/stats'),
        apiGet<any>('/private/performance/objectives'),
        apiGet<any>('/private/performance/review-cycles'),
        apiGet<any>('/private/performance/reviews'),
      ]);
      setStats(st);
      setObjectives(obj?.items || []);
      setCycles(cyc || []);
      setReviews(rev?.items || []);
      // Load key results for first objective
      if (obj?.items?.[0]?.id) {
        await loadKeyResults(obj.items[0].id);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load performance data'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadKeyResults = async (objectiveId: string) => {
    try {
      const krs = await apiGet<any[]>(`/private/performance/objectives/${objectiveId}/key-results`);
      setKeyResults(krs || []);
    } catch (error) {
      setKeyResults([]);
    }
  };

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
        case 'objective': {
          await apiPost('/private/performance/objectives', {
            title: form.title,
            description: form.description || undefined,
            objective_type: form.objective_type,
            parent_id: form.parent_id || undefined,
            cycle_id: form.cycle_id || undefined,
            target_value: form.target_value || undefined,
            weight: num(form.weight, 100),
            start_date: form.start_date,
            end_date: form.end_date,
            due_date: form.due_date || undefined,
          });
          break;
        }
        case 'key_result': {
          await apiPost('/private/performance/key-results', {
            objective_id: form.objective_id || selectedObjective,
            title: form.key_result_title,
            description: form.key_result_description || undefined,
            target_value: num(form.key_result_target),
            weight: num(form.key_result_weight, 100),
            is_binary: form.key_result_is_binary === 'true',
            status: form.key_result_status,
            due_date: form.due_date || undefined,
          });
          break;
        }
        case 'cycle': {
          await apiPost('/private/performance/review-cycles', {
            name: form.cycle_name,
            description: form.cycle_name || undefined,
            start_date: form.cycle_start,
            end_date: form.cycle_end,
            self_assessment_due: form.cycle_self_due || undefined,
            manager_review_due: form.cycle_manager_due || undefined,
            hr_review_due: form.cycle_hr_due || undefined,
            is_default: false,
          });
          break;
        }
        case 'review': {
          await apiPost('/private/performance/reviews', {
            review_cycle_id: form.review_cycle_id,
            reviewee_id: form.reviewee_id,
            reviewee_name: form.reviewee_name,
            reviewer_id: form.reviewer_id || undefined,
            reviewer_name: form.reviewer_name || undefined,
          });
          break;
        }
        case 'feedback': {
          await apiPost('/private/performance/feedback', {
            review_id: form.feedback_review_id,
            from_id: form.feedback_from_id,
            from_name: form.feedback_from_name,
            feedback_type: form.feedback_type,
            visibility: form.feedback_visibility,
            rating: form.feedback_rating ? num(form.feedback_rating) : undefined,
            comments: form.feedback_comments,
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
          <h1 className="text-2xl font-bold tracking-tight">Performance & OKR</h1>
          <p className="text-muted-foreground">Objectives, key results, review cycles & 360° feedback.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => open('objective')}>New Objective</Button>
          <Button onClick={() => open('key_result')}>New Key Result</Button>
          <Button onClick={() => open('cycle')}>New Cycle</Button>
          <Button onClick={() => open('review')}>New Review</Button>
        </div>
      </div>

      {tab === 'dashboard' && stats && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Objectives</CardTitle>
                <Flag className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.objectives.active}</div>
                <p className="text-xs text-muted-foreground">{stats.objectives.total} total</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avg Progress</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.objectives.average_progress}%</div>
                <p className="text-xs text-muted-foreground">Across active objectives</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Key Results Achieved</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.key_results.achieved}</div>
                <p className="text-xs text-muted-foreground">{stats.key_results.total} total</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Reviews Finalized</CardTitle>
                <User className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.reviews.finalized}</div>
                <p className="text-xs text-muted-foreground">{stats.reviews.total} total</p>
              </CardContent>
            </Card>
          </div>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardTitle className="text-sm">Objectives by Status</CardTitle>
              <CardContent className="space-y-1">
                {Object.entries(stats.objectives.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex justify-between text-sm">
                    <Badge variant={statusBadge(status)}>{status}</Badge>
                    <span>{String(count)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardTitle className="text-sm">Key Results by Status</CardTitle>
              <CardContent className="space-y-1">
                {Object.entries(stats.key_results.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex justify-between text-sm">
                    <Badge variant={statusBadge(status)}>{status}</Badge>
                    <span>{String(count)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardTitle className="text-sm">Reviews by Status</CardTitle>
              <CardContent className="space-y-1">
                {Object.entries(stats.reviews.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex justify-between text-sm">
                    <Badge variant={statusBadge(status)}>{status}</Badge>
                    <span>{String(count)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {tab === 'objectives' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Key</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {objectives.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-4">
                      <EmptyState title="No objectives" description="Create your first objective (OKR)." />
                    </TableCell>
                  </TableRow>
                ) : (
                  objectives.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono">{o.objectiveKey}</TableCell>
                      <TableCell>{o.title}</TableCell>
                      <TableCell>{o.objectiveType}</TableCell>
                      <TableCell>{o.ownerName}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, num(o.currentValue) / num(o.targetValue) * 100 || 0))}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground w-10 text-right">
                            {o.targetValue ? `${Math.round(num(o.currentValue) / num(o.targetValue) * 100)}%` : '—'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant={statusBadge(o.status)}>{o.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setSelectedObjective(o.id); loadKeyResults(o.id); setTab('key-results'); }}>
                          Key Results
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => { setForm(o); open('objective', o.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'key-results' && (
        <div className="flex flex-col">
          <div className="mb-4">
            <Select value={selectedObjective} onValueChange={(v: string) => { setSelectedObjective(v); void loadKeyResults(v); }}>
              <SelectTrigger><SelectValue placeholder="Select objective" /></SelectTrigger>
              <SelectContent>
                {objectives.map((o) => <SelectItem key={o.id} value={o.id}>{o.objectiveKey} - {o.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Current</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keyResults.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4">
                      <EmptyState title="No key results" description="Add measurable key results for this objective." />
                    </TableCell>
                  </TableRow>
                ) : (
                  keyResults.map((k) => (
                    <TableRow key={k.id}>
                      <TableCell>{k.title}</TableCell>
                      <TableCell>{num(k.targetValue).toLocaleString()} {k.unit}</TableCell>
                      <TableCell>{num(k.currentValue).toLocaleString()} {k.unit}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary" style={{ width: `${k.targetValue ? Math.min(100, Math.max(0, num(k.currentValue) / num(k.targetValue) * 100)) : 0}%` }} />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant={statusBadge(k.status)}>{k.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm({ ...k, objective_id: k.objectiveId }); open('key_result', k.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'cycles' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cycle Key</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cycles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-4">
                      <EmptyState title="No review cycles" description="Create a review cycle to begin." />
                    </TableCell>
                  </TableRow>
                ) : (
                  cycles.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono">{c.cycleKey}</TableCell>
                      <TableCell>{c.name}</TableCell>
                      <TableCell>{c.startDate} – {c.endDate}</TableCell>
                      <TableCell><Badge variant={statusBadge(c.status)}>{c.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm(c); open('cycle', c.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reviewee</TableHead>
                  <TableHead>Cycle</TableHead>
                  <TableHead>Self</TableHead>
                  <TableHead>Manager</TableHead>
                  <TableHead>Final</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reviews.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-4">
                      <EmptyState title="No reviews" description="Create reviews for the current cycle." />
                    </TableCell>
                  </TableRow>
                ) : (
                  reviews.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.revieweeName}</TableCell>
                      <TableCell>{r.reviewCycleId}</TableCell>
                      <TableCell>{r.selfRating || '—'}</TableCell>
                      <TableCell>{r.managerRating || '—'}</TableCell>
                      <TableCell><span className="font-bold">{r.finalRating || '—'}</span></TableCell>
                      <TableCell><Badge variant={statusBadge(r.status)}>{r.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => { setForm(r); open('review', r.id); }}>Edit</Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'feedback' && (
        <div className="flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Review</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Comments</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feedback.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-4">
                      <EmptyState title="No feedback" description="360° feedback will appear here." />
                    </TableCell>
                  </TableRow>
                ) : (
                  feedback.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell>{f.reviewId}</TableCell>
                      <TableCell>{f.fromName}</TableCell>
                      <TableCell><Badge variant="outline">{f.feedbackType}</Badge></TableCell>
                      <TableCell>{f.rating || '—'}</TableCell>
                      <TableCell className="max-w-xs truncate">{f.comments}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {(action === 'objective' || action === 'key_result' || action === 'cycle' || action === 'review' || action === 'feedback') && (
        <Modal open={!!action} onOpenChange={(open) => { if (!open) setAction(null); }}>
          <div className="p-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">{action.replace('_', ' ')}</h2>
              <Button size="sm" onClick={() => setAction(null)}>Close</Button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <div className="space-y-3">
                {action === 'objective' && (
                  <>
                    <Input placeholder="Objective title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    <Textarea placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    <Select value={form.objective_type} onValueChange={(v: string) => setForm({ ...form, objective_type: v })}>
                      <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
                      <SelectContent>{OBJECTIVE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" placeholder="Start date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                      <Input type="date" placeholder="End date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                    </div>
                    <Input type="number" placeholder="Target value" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} />
                    <Input type="number" placeholder="Weight" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
                  </>
                )}
                {action === 'key_result' && (
                  <>
                    <Select value={selectedObjective} onValueChange={(v: string) => { setSelectedObjective(v); setForm({ ...form, objective_id: v }); }}>
                      <SelectTrigger><SelectValue placeholder="Objective" /></SelectTrigger>
                      <SelectContent>{objectives.map((o) => <SelectItem key={o.id} value={o.id}>{o.objectiveKey} - {o.title}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input placeholder="Key result title" value={form.key_result_title} onChange={(e) => setForm({ ...form, key_result_title: e.target.value })} />
                    <Textarea placeholder="Description" value={form.key_result_description || ''} onChange={(e) => setForm({ ...form, key_result_description: e.target.value })} />
                    <Input type="number" placeholder="Target value" value={form.key_result_target} onChange={(e) => setForm({ ...form, key_result_target: e.target.value })} />
                    <Select value={form.key_result_status} onValueChange={(v: string) => setForm({ ...form, key_result_status: v })}>
                      <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>{KEY_RESULT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </>
                )}
                {action === 'cycle' && (
                  <>
                    <Input placeholder="Cycle name" value={form.cycle_name} onChange={(e) => setForm({ ...form, cycle_name: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" placeholder="Start date" value={form.cycle_start} onChange={(e) => setForm({ ...form, cycle_start: e.target.value })} />
                      <Input type="date" placeholder="End date" value={form.cycle_end} onChange={(e) => setForm({ ...form, cycle_end: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input type="date" placeholder="Self assessment due" value={form.cycle_self_due} onChange={(e) => setForm({ ...form, cycle_self_due: e.target.value })} />
                      <Input type="date" placeholder="Manager review due" value={form.cycle_manager_due} onChange={(e) => setForm({ ...form, cycle_manager_due: e.target.value })} />
                    </div>
                    <Input type="date" placeholder="HR review due" value={form.cycle_hr_due} onChange={(e) => setForm({ ...form, cycle_hr_due: e.target.value })} />
                  </>
                )}
                {action === 'review' && (
                  <>
                    <Select value={form.review_cycle_id} onValueChange={(v: string) => setForm({ ...form, review_cycle_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Review cycle" /></SelectTrigger>
                      <SelectContent>{cycles.map((c) => <SelectItem key={c.id} value={c.id}>{c.cycleKey} - {c.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input placeholder="Reviewee ID" value={form.reviewee_id} onChange={(e) => setForm({ ...form, reviewee_id: e.target.value })} />
                    <Input placeholder="Reviewee name" value={form.reviewee_name} onChange={(e) => setForm({ ...form, reviewee_name: e.target.value })} />
                    <Input placeholder="Reviewer ID" value={form.reviewer_id || ''} onChange={(e) => setForm({ ...form, reviewer_id: e.target.value })} />
                    <Input placeholder="Reviewer name" value={form.reviewer_name || ''} onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })} />
                  </>
                )}
                {action === 'feedback' && (
                  <>
                    <Input placeholder="Review ID" value={form.feedback_review_id} onChange={(e) => setForm({ ...form, feedback_review_id: e.target.value })} />
                    <Input placeholder="From ID" value={form.feedback_from_id} onChange={(e) => setForm({ ...form, feedback_from_id: e.target.value })} />
                    <Input placeholder="From name" value={form.feedback_from_name} onChange={(e) => setForm({ ...form, feedback_from_name: e.target.value })} />
                    <Select value={form.feedback_type} onValueChange={(v: string) => setForm({ ...form, feedback_type: v })}>
                      <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
                      <SelectContent>{FEEDBACK_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select>
                    <Select value={form.feedback_visibility} onValueChange={(v: string) => setForm({ ...form, feedback_visibility: v })}>
                      <SelectTrigger><SelectValue placeholder="Visibility" /></SelectTrigger>
                      <SelectContent>{FEEDBACK_VISIBILITIES.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input type="number" min="1" max="5" placeholder="Rating (1-5)" value={form.feedback_rating} onChange={(e) => setForm({ ...form, feedback_rating: e.target.value })} />
                    <Textarea placeholder="Comments" value={form.feedback_comments || ''} onChange={(e) => setForm({ ...form, feedback_comments: e.target.value })} />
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