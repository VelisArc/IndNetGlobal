'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Brain,
  Calendar,
  CheckCircle,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Filter,
  Loader2,
  Lock,
  Maximize2,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  TrendingDown,
  Unlock,
  UserCheck,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/private/financial-close';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'dashboard' | 'periods' | 'tasks' | 'signoffs' | 'locks' | 'checklist';

interface ClosePeriod {
  id: string;
  organizationId: string;
  fiscalYear: number;
  period: string;
  startDate: string;
  endDate: string;
  status: 'open' | 'closing' | 'closed' | 'locked';
  closedAt?: string;
  closedBy?: string;
  createdAt: string;
  tasks?: CloseTask[];
  signoffs?: CloseSignoff[];
  locks?: CloseLock[];
}

interface CloseTask {
  id: string;
  organizationId: string;
  periodId: string;
  name: string;
  category: string;
  status: 'pending' | 'in_progress' | 'done' | 'blocked';
  assigneeId?: string;
  dueDate?: string;
  completedAt?: string;
  evidence?: string;
  createdAt: string;
}

interface CloseSignoff {
  id: string;
  organizationId: string;
  periodId: string;
  role: string;
  signedBy: string;
  signedAt: string;
  notes?: string;
}

interface CloseLock {
  id: string;
  organizationId: string;
  periodId: string;
  module: string;
  locked: boolean;
  lockedBy?: string;
  lockedAt?: string;
}

interface ChecklistData {
  period: ClosePeriod;
  taskCompletion: number;
  totalTasks: number;
  doneTasks: number;
  pendingTasks: number;
  signoffs: CloseSignoff[];
  signedRoles: string[];
  locks: CloseLock[];
  readyToClose: boolean;
}

interface DashboardData {
  periods: { total: number; open: number; closing: number; closed: number; locked: number };
  tasks: { total: number; done: number; pending: number };
  signoffs: number;
  currentPeriod: { id: string; period: string; status: string } | null;
}

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  closing: 'bg-amber-50 text-amber-700 border border-amber-200',
  closed: 'bg-blue-50 text-blue-700 border border-blue-200',
  locked: 'bg-slate-50 text-slate-700 border border-slate-200',
  pending: 'bg-slate-100 text-slate-600 border border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border border-blue-200',
  done: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  blocked: 'bg-rose-50 text-rose-700 border border-rose-200',
};

const CATEGORY_STYLES: Record<string, string> = {
  gl: 'bg-slate-100 text-slate-700',
  ar: 'bg-blue-100 text-blue-700',
  ap: 'bg-amber-100 text-amber-700',
  inventory: 'bg-emerald-100 text-emerald-700',
  tax: 'bg-rose-100 text-rose-700',
  payroll: 'bg-purple-100 text-purple-700',
  fixed_assets: 'bg-indigo-100 text-indigo-700',
  treasury: 'bg-cyan-100 text-cyan-700',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const percent = (v?: number) => `${(v ?? 0).toFixed(1)}%`;

function StatusBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function CategoryBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${CATEGORY_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700'}`}>{humanize(value)}</span>;
}

function KPICard({ title, value, change, icon: Icon, trend }: { title: string; value: string | number; change?: { value: number; label: string }; icon: React.ComponentType<{ className?: string }>; trend?: 'up' | 'down' | 'neutral' }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            {change && (
              <div className="mt-2 flex items-center gap-1">
                <span className={`text-sm font-medium ${trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-rose-600' : 'text-slate-500'}`}>
                  {trend === 'up' ? <TrendingUp className="h-3.5 w-3.5" /> : trend === 'down' ? <TrendingDown className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                  {change.value >= 0 ? '+' : ''}{change.value.toFixed(1)}% {change.label}
                </span>
              </div>
            )}
          </div>
          <div className="p-2 rounded-lg bg-slate-100"><Icon className="h-5 w-5 text-slate-600" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function FinancialClosePage() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Data
  const [periods, setPeriods] = useState<ClosePeriod[]>([]);
  const [tasks, setTasks] = useState<CloseTask[]>([]);
  const [signoffs, setSignoffs] = useState<CloseSignoff[]>([]);
  const [locks, setLocks] = useState<CloseLock[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [checklist, setChecklist] = useState<ChecklistData | null>(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');

  // Forms
  const [createPeriodOpen, setCreatePeriodOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState({ period: '', fiscalYear: new Date().getFullYear(), startDate: '', endDate: '' });
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({ name: '', category: 'gl', assigneeId: '', dueDate: '' });
  const [signoffOpen, setSignoffOpen] = useState(false);
  const [signoffForm, setSignoffForm] = useState({ role: '', notes: '' });
  const [lockOpen, setLockOpen] = useState(false);
  const [lockForm, setLockForm] = useState({ module: '', locked: true });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [periodsRes, dashboardRes] = await Promise.allSettled([
        apiGet(`${BASE}/periods?limit=100`),
        apiGet(`${BASE}/dashboard`),
      ]);
      
      const results = [periodsRes, dashboardRes];
      const pick = <T,>(i: number, fallback: T): T => results[i]?.status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      
      setPeriods(pick(0, { items: [] }).items ?? []);
      setDashboard(pick(1, null));
      
      // Load tasks, signoffs, locks for selected period
      if (selectedPeriodId) {
        const [tasksRes, signoffsRes, locksRes, checklistRes] = await Promise.allSettled([
          apiGet(`${BASE}/periods/${selectedPeriodId}/tasks`),
          apiGet(`${BASE}/periods/${selectedPeriodId}/signoffs`),
          apiGet(`${BASE}/periods/${selectedPeriodId}/locks`),
          apiGet(`${BASE}/periods/${selectedPeriodId}/checklist`),
        ]);
        setTasks(tasksRes.status === 'fulfilled' ? tasksRes.value : []);
        setSignoffs(signoffsRes.status === 'fulfilled' ? signoffsRes.value : []);
        setLocks(locksRes.status === 'fulfilled' ? locksRes.value : []);
        setChecklist(checklistRes.status === 'fulfilled' ? checklistRes.value : null);
      }
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load financial close workspace.'));
    } finally {
      setLoading(false);
    }
  }, [selectedPeriodId]);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    try {
      await work();
      toast.success(success);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    }
  };

  const handleCreatePeriod = async () => {
    await runAction('create-period', () => apiPost(`${BASE}/periods`, {
      period: periodForm.period,
      fiscalYear: periodForm.fiscalYear,
      startDate: periodForm.startDate,
      endDate: periodForm.endDate,
    }), 'Close period created');
    setCreatePeriodOpen(false);
    setPeriodForm({ period: '', fiscalYear: new Date().getFullYear(), startDate: '', endDate: '' });
  };

  const handleCreateTask = async () => {
    if (!selectedPeriodId) return;
    await runAction('create-task', () => apiPost(`${BASE}/periods/${selectedPeriodId}/tasks`, taskForm), 'Task created');
    setCreateTaskOpen(false);
    setTaskForm({ name: '', category: 'gl', assigneeId: '', dueDate: '' });
  };

  const handleSignoff = async () => {
    if (!selectedPeriodId) return;
    await runAction('signoff', () => apiPost(`${BASE}/periods/${selectedPeriodId}/signoffs`, signoffForm), 'Sign-off recorded');
    setSignoffOpen(false);
    setSignoffForm({ role: '', notes: '' });
  };

  const handleLock = async () => {
    if (!selectedPeriodId) return;
    await runAction('lock', () => apiPost(`${BASE}/periods/${selectedPeriodId}/locks`, lockForm), 'Lock updated');
    setLockOpen(false);
    setLockForm({ module: '', locked: true });
  };

  const handleClosePeriod = (periodId: string) => {
    if (confirm('Close this period? All tasks must be completed.')) {
      runAction(`close-${periodId}`, () => apiPost(`${BASE}/periods/${periodId}/close`), 'Period closed');
    }
  };

  const handleReopenPeriod = (periodId: string) => {
    if (confirm('Reopen this period?')) {
      runAction(`reopen-${periodId}`, () => apiPost(`${BASE}/periods/${periodId}/reopen`), 'Period reopened');
    }
  };

  const handleCompleteTask = (taskId: string, status: 'pending' | 'in_progress' | 'done' | 'blocked') => {
    runAction(`task-${taskId}`, () => apiPut(`${BASE}/periods/${selectedPeriodId}/tasks/${taskId}`, { status }), `Task marked ${status}`);
  };

  const periodsByStatus = useMemo(() => {
    const groups: Record<string, ClosePeriod[]> = { open: [], closing: [], closed: [], locked: [] };
    periods.forEach(p => { groups[p.status]?.push(p); });
    return groups;
  }, [periods]);

  const tasksByCategory = useMemo(() => {
    const groups: Record<string, CloseTask[]> = {};
    tasks.forEach(t => { (groups[t.category] ||= []).push(t); });
    return groups;
  }, [tasks]);

  const tabs = useMemo(() => [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'periods', label: 'Periods', count: periods.length, icon: Calendar },
    { id: 'tasks', label: 'Tasks', count: tasks.length, icon: CheckCircle },
    { id: 'signoffs', label: 'Sign-offs', count: signoffs.length, icon: UserCheck },
    { id: 'locks', label: 'Module Locks', count: locks.filter(l => l.locked).length, icon: Lock },
    { id: 'checklist', label: 'Checklist', icon: Shield },
  ], [periods.length, tasks.length, signoffs.length, locks.length]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Financial Close Management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Manage period close calendar, task checklists, role-based sign-offs, and module-level locks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          {tab === 'periods' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Period</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Close Period</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Period (YYYY-MM)</span><Input value={periodForm.period} onChange={e => setPeriodForm({...periodForm, period: e.target.value})} placeholder="2024-01" maxLength={7} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Fiscal Year</span><Input type="number" value={periodForm.fiscalYear} onChange={e => setPeriodForm({...periodForm, fiscalYear: parseInt(e.target.value)})} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Start Date</span><Input type="date" value={periodForm.startDate} onChange={e => setPeriodForm({...periodForm, startDate: e.target.value})} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">End Date</span><Input type="date" value={periodForm.endDate} onChange={e => setPeriodForm({...periodForm, endDate: e.target.value})} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'tasks' && selectedPeriodId && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Task</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Close Task</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={taskForm.name} onChange={e => setTaskForm({...taskForm, name: e.target.value})} placeholder="Task name" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Category</span><Select value={taskForm.category} onValueChange={v => setTaskForm({...taskForm, category: v})} options={[{value:'gl',label:'GL'}, {value:'ar',label:'AR'}, {value:'ap',label:'AP'}, {value:'inventory',label:'Inventory'}, {value:'tax',label:'Tax'}, {value:'payroll',label:'Payroll'}, {value:'fixed_assets',label:'Fixed Assets'}, {value:'treasury',label:'Treasury'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Assignee ID (optional)</span><Input value={taskForm.assigneeId} onChange={e => setTaskForm({...taskForm, assigneeId: e.target.value})} placeholder="User ID" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Due Date (optional)</span><Input type="date" value={taskForm.dueDate} onChange={e => setTaskForm({...taskForm, dueDate: e.target.value})} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'signoffs' && selectedPeriodId && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>Record Sign-off</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Record Sign-off</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Role</span><Select value={signoffForm.role} onValueChange={v => setSignoffForm({...signoffForm, role: v})} options={[{value:'',label:'Select Role'}, {value:'controller',label:'Controller'}, {value:'cfo',label:'CFO'}, {value:'auditor',label:'Auditor'}, {value:'treasurer',label:'Treasurer'}, {value:'tax_manager',label:'Tax Manager'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Notes</span><Textarea value={signoffForm.notes} onChange={e => setSignoffForm({...signoffForm, notes: e.target.value})} placeholder="Optional notes" rows={3} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'locks' && selectedPeriodId && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>Set Lock</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Set Module Lock</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Module</span><Select value={lockForm.module} onValueChange={v => setLockForm({...lockForm, module: v})} options={[{value:'',label:'Select Module'}, {value:'gl',label:'GL'}, {value:'ar',label:'AR'}, {value:'ap',label:'AP'}, {value:'inventory',label:'Inventory'}, {value:'tax',label:'Tax'}, {value:'payroll',label:'Payroll'}, {value:'fixed_assets',label:'Fixed Assets'}, {value:'treasury',label:'Treasury'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Action</span><Select value={lockForm.locked ? 'lock' : 'unlock'} onValueChange={v => setLockForm({...lockForm, locked: v === 'lock'})} options={[{value:'lock',label:'Lock'}, {value:'unlock',label:'Unlock'}]} /></label>
              </div>
            </DialogContent>
          </Dialog>}
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'dashboard' && dashboard && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Total Periods" value={dashboard.periods.total} icon={Calendar} />
                <KPICard title="Open Periods" value={dashboard.periods.open} icon={Calendar} change={{ value: 0, label: 'current' }} trend="neutral" />
                <KPICard title="Closed Periods" value={dashboard.periods.closed} icon={CheckCircle} />
                <KPICard title="Locked Periods" value={dashboard.periods.locked} icon={Lock} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Total Tasks" value={dashboard.tasks.total} icon={CheckCircle} />
                <KPICard title="Completed" value={dashboard.tasks.done} icon={CheckCircle} change={{ value: dashboard.tasks.total > 0 ? (dashboard.tasks.done / dashboard.tasks.total) * 100 : 0, label: 'completion' }} trend="up" />
                <KPICard title="Pending" value={dashboard.tasks.pending} icon={Clock} />
                <KPICard title="Sign-offs" value={dashboard.signoffs} icon={UserCheck} />
              </div>

              {dashboard.currentPeriod && (
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Current Open Period</CardTitle></CardHeader>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-slate-100"><Calendar className="h-5 w-5 text-slate-600" /></div>
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{dashboard.currentPeriod.period}</h3>
                          <p className="text-sm text-slate-500">Fiscal Year: {periods.find(p => p.id === dashboard.currentPeriod!.id)?.fiscalYear}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge value={dashboard.currentPeriod.status} />
                        <Button size="sm" onClick={() => setSelectedPeriodId(dashboard.currentPeriod!.id)}>Manage</Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {tab === 'periods' && (
            <div className="space-y-4">
              {Object.entries(periodsByStatus).map(([status, periodList]) => (
                <div key={status} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 font-medium text-slate-700">
                      <StatusBadge value={status} />
                      {periodList.length} {humanize(status)}
                    </h3>
                  </div>
                  {periodList.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No {humanize(status)} periods</div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {periodList.map(p => (
                        <Card key={p.id}>
                          <CardHeader className="p-4">
                            <div className="flex items-start justify-between">
                              <div>
                                <h3 className="text-sm font-semibold text-slate-900">{p.period}</h3>
                                <p className="mt-1 text-xs text-slate-500">FY {p.fiscalYear} · {formatDate(p.startDate)} – {formatDate(p.endDate)}</p>
                              </div>
                              <StatusBadge value={p.status} />
                            </div>
                          </CardHeader>
                          <CardContent className="p-4 pt-0 space-y-2">
                            <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                              <span>{p.tasks?.length ?? 0} tasks</span>
                              <span>{p.signoffs?.length ?? 0} sign-offs</span>
                              <span>{p.locks?.length ?? 0} locks</span>
                            </div>
                            <div className="flex gap-2">
                              {p.status === 'open' && (
                                <>
                                  <Button size="sm" variant="outline" className="flex-1" onClick={() => handleClosePeriod(p.id)} leftIcon={<Lock className="h-3.5 w-3.5" />}>Close</Button>
                                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setSelectedPeriodId(p.id); setTab('tasks'); }}>Tasks</Button>
                                </>
                              )}
                              {p.status === 'closing' && (
                                <Button size="sm" variant="outline" className="flex-1" disabled>Closing...</Button>
                              )}
                              {(p.status === 'closed' || p.status === 'locked') && (
                                <>
                                  <Button size="sm" variant="outline" className="flex-1" onClick={() => handleReopenPeriod(p.id)} leftIcon={<Unlock className="h-3.5 w-3.5" />}>Reopen</Button>
                                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setSelectedPeriodId(p.id); setTab('checklist'); }}>View</Button>
                                </>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'tasks' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={selectedPeriodId} onValueChange={v => setSelectedPeriodId(v)} placeholder="Select Period" options={periods.map(p => ({value: p.id, label: `${p.period} (${p.status})`}))} />
              </div>
              {!selectedPeriodId ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">Select a period to manage tasks</div>
              ) : tasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No tasks for this period. Create tasks to build the close checklist.</div>
              ) : (
                <div className="space-y-3">
                  {Object.entries(tasksByCategory).map(([category, taskList]) => (
                    <Card key={category}>
                      <CardHeader className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CategoryBadge value={category} />
                            <h3 className="text-sm font-semibold text-slate-900">{humanize(category)}</h3>
                          </div>
                          <span className="text-xs text-slate-500">{taskList.length} tasks</span>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0">
                        <div className="divide-y divide-slate-100">
                          {taskList.map(t => (
                            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2"><StatusBadge value={t.status} /></div>
                                <h4 className="mt-1 text-sm font-semibold text-slate-900">{t.name}</h4>
                                <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                                  {t.assigneeId && <span>Assignee: <span className="font-medium">{t.assigneeId}</span></span>}
                                  {t.dueDate && <span>Due: <span className="font-medium">{formatDate(t.dueDate)}</span></span>}
                                  {t.completedAt && <span>Completed: <span className="font-medium">{formatDateTime(t.completedAt)}</span></span>}
                                </div>
                              </div>
                              <div className="flex gap-2">
                                {t.status !== 'done' && (
                                  <>
                                    <Button size="sm" variant="outline" onClick={() => handleCompleteTask(t.id, 'in_progress')} leftIcon={<Activity className="h-3.5 w-3.5" />}>Start</Button>
                                    <Button size="sm" onClick={() => handleCompleteTask(t.id, 'done')} leftIcon={<CheckCircle className="h-3.5 w-3.5" />}>Complete</Button>
                                    <Button size="sm" variant="outline" onClick={() => handleCompleteTask(t.id, 'blocked')} leftIcon={<XCircle className="h-3.5 w-3.5" />}>Block</Button>
                                  </>
                                )}
                                {t.status === 'done' && (
                                  <Button size="sm" variant="outline" onClick={() => handleCompleteTask(t.id, 'pending')} leftIcon={<Activity className="h-3.5 w-3.5" />}>Reopen</Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'signoffs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={selectedPeriodId} onValueChange={v => setSelectedPeriodId(v)} placeholder="Select Period" options={periods.map(p => ({value: p.id, label: `${p.period} (${p.status})`}))} />
              </div>
              {signoffs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No sign-offs recorded for this period.</div>
              ) : (
                <div className="space-y-3">
                  {signoffs.map(s => (
                    <Card key={s.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{humanize(s.role)}</Badge><StatusBadge value="done" /><span className="text-xs text-slate-400">{formatDateTime(s.signedAt)}</span></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{s.signedBy}</h3>
                            {s.notes && <p className="mt-1 text-sm text-slate-600">{s.notes}</p>}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'locks' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={selectedPeriodId} onValueChange={v => setSelectedPeriodId(v)} placeholder="Select Period" options={periods.map(p => ({value: p.id, label: `${p.period} (${p.status})`}))} />
              </div>
              {locks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No module locks for this period.</div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {locks.map(l => (
                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${l.locked ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                          {l.locked ? <Lock className="h-5 w-5 text-rose-600" /> : <Unlock className="h-5 w-5 text-emerald-600" />}
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">{humanize(l.module)}</h4>
                          <p className="text-xs text-slate-500">{l.locked ? 'Locked' : 'Unlocked'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        {l.lockedBy && <span>By: <span className="font-medium">{l.lockedBy}</span></span>}
                        {l.lockedAt && <span>At: <span className="font-medium">{formatDateTime(l.lockedAt)}</span></span>}
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => runAction(`lock-${l.id}`, () => apiPost(`${BASE}/periods/${selectedPeriodId}/locks`, { module: l.module, locked: !l.locked }), 'Lock updated')}>
                          {l.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                          {l.locked ? 'Unlock' : 'Lock'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'checklist' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={selectedPeriodId} onValueChange={v => { setSelectedPeriodId(v); load(); }} placeholder="Select Period" options={periods.map(p => ({value: p.id, label: `${p.period} (${p.status})`}))} />
              </div>
              {checklist ? (
                <div className="space-y-5">
                  <Card>
                    <CardHeader className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">Close Checklist: {checklist.period.period}</h3>
                          <p className="mt-1 text-sm text-slate-500">FY {checklist.period.fiscalYear} · Status: {humanize(checklist.period.status)}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="w-32"><Progress value={checklist.taskCompletion} className="h-3" /></div>
                          <span className="font-mono text-slate-700">{checklist.taskCompletion}%</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 pt-0 space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <KPICard title="Total Tasks" value={checklist.totalTasks} icon={CheckCircle} />
                        <KPICard title="Completed" value={checklist.doneTasks} icon={CheckCircle} />
                        <KPICard title="Pending" value={checklist.pendingTasks} icon={Clock} />
                        <KPICard title="Sign-offs" value={checklist.signedRoles.length} icon={UserCheck} />
                      </div>

                      {checklist.locks.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <p className="text-xs font-medium text-slate-500">Module Locks</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {checklist.locks.map(l => (
                              <Badge key={l.id} variant={l.locked ? 'destructive' : 'outline'} className="text-[10px]">
                                {humanize(l.module)}: {l.locked ? 'Locked' : 'Unlocked'}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {checklist.signoffs.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <p className="text-xs font-medium text-slate-500">Sign-offs</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {checklist.signoffs.map(s => (
                              <Badge key={s.id} variant="outline" className="text-[10px]">
                                {humanize(s.role)}: {s.signedBy}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {checklist.period.status === 'open' && checklist.readyToClose && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 flex items-center justify-between">
                          <span className="text-sm font-medium text-emerald-700">All tasks completed. Ready to close period.</span>
                          <Button size="sm" onClick={() => handleClosePeriod(checklist.period.id)} leftIcon={<Lock className="h-3.5 w-3.5" />}>Close Period</Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">Select a period to view the close checklist</div>
              )}
            </div>
          )}

        </>
      )}
    </div>
  );
}