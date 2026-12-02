'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Users, Clock, CheckCircle2, UserX, Briefcase, Mail } from '@/components/icons/lucide-fallback';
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

type Tab = 'overview' | 'plans' | 'tasks' | 'instances' | 'offboarding';
type Action =
  | 'plan'
  | 'task'
  | 'instance'
  | 'offboard'
  | 'offboardTask'
  | 'instanceStatus'
  | 'offboardStatus'
  | 'completeInstance';

const PLAN_STATUSES = ['active', 'archived'];
const TASK_CATEGORIES = ['documentation', 'provisioning', 'training', 'introduction', 'compliance', 'equipment'];
const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'skipped', 'blocked'];
const INSTANCE_STATUSES = ['started', 'in_progress', 'completed', 'paused', 'cancelled'];
const OFF_STATUSES = ['initiated', 'in_progress', 'cleared', 'completed', 'cancelled'];
const OFF_REASONS = ['resignation', 'termination', 'retirement', 'layoff', 'end_of_contract'];
const OFF_TASK_STATUSES = ['pending', 'completed', 'waived'];

const variant = (status: string): any => {
  if (['completed', 'cleared', 'active'].includes(status)) return 'default';
  if (['in_progress', 'started', 'pending', 'initiated'].includes(status)) return 'secondary';
  if (['cancelled', 'blocked', 'skipped', 'waived'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const today = () => new Date().toISOString().slice(0, 10);

interface Form {
  plan_code: string;
  name: string;
  role: string;
  department: string;
  description: string;
  default_duration_days: string;
  plan_status: string;
  plan_id: string;
  title: string;
  task_description: string;
  category: string;
  task_status: string;
  assignee_id: string;
  assignee_name: string;
  due_date: string;
  order_index: string;
  task_notes: string;
  instance_id: string;
  employee_id: string;
  employee_name: string;
  instance_status: string;
  start_date: string;
  target_completion_date: string;
  buddy_id: string;
  buddy_name: string;
  instance_notes: string;
  off_employee_id: string;
  off_employee_name: string;
  off_reason: string;
  off_status: string;
  last_working_date: string;
  notice_period_days: string;
  off_notes: string;
  off_task_id: string;
  off_task_process_id: string;
  off_task_title: string;
  off_task_category: string;
  off_task_status: string;
  off_task_assignee_id: string;
  off_task_assignee_name: string;
  off_task_due_date: string;
  off_task_order_index: string;
  off_task_notes: string;
  target_id: string;
  status: string;
}

const emptyForm = (): Form => ({
  plan_code: '', name: '', role: '', department: '', description: '', default_duration_days: '30', plan_status: 'active',
  plan_id: '', title: '', task_description: '', category: 'documentation', task_status: 'pending', assignee_id: '',
  assignee_name: '', due_date: today(), order_index: '0', task_notes: '',
  instance_id: '', employee_id: '', employee_name: '', instance_status: 'started', start_date: today(),
  target_completion_date: '', buddy_id: '', buddy_name: '', instance_notes: '',
  off_employee_id: '', off_employee_name: '', off_reason: 'resignation', off_status: 'initiated', last_working_date: today(),
  notice_period_days: '30', off_notes: '', off_task_id: '', off_task_process_id: '', off_task_title: '',
  off_task_category: 'clearance', off_task_status: 'pending', off_task_assignee_id: '', off_task_assignee_name: '',
  off_task_due_date: today(), off_task_order_index: '0', off_task_notes: '',
  target_id: '', status: 'active',
});

export default function EmployeeOnboardingPage() {
  const [stats, setStats] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [instances, setInstances] = useState<any[]>([]);
  const [offProcesses, setOffProcesses] = useState<any[]>([]);
  const [offTasks, setOffTasks] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, t, i, o, ot] = await Promise.all([
        apiGet<any>('/private/employee-onboarding/instance-stats'),
        apiGet<any>('/private/employee-onboarding/plans?limit=100'),
        apiGet<any>('/private/employee-onboarding/tasks?limit=100'),
        apiGet<any>('/private/employee-onboarding/instances?limit=100'),
        apiGet<any>('/private/employee-onboarding/offboarding?limit=100'),
        apiGet<any>('/private/employee-onboarding/offboarding-tasks?limit=100'),
      ]);
      setStats(s);
      setPlans(p?.items || []);
      setTasks(t?.items || []);
      setInstances(i?.items || []);
      setOffProcesses(o?.items || []);
      setOffTasks(ot?.items || []);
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

  const planName = (id: string) => plans.find((p) => p.id === id)?.name || id.slice(0, 8);
  const empName = (id: string) => instances.find((x) => x.id === id)?.employeeName || id.slice(0, 8);

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      switch (action) {
        case 'plan':
          await apiPost('/private/employee-onboarding/plans', {
            plan_code: form.plan_code, name: form.name, role: form.role, department: form.department,
            description: form.description, default_duration_days: num(form.default_duration_days), status: form.plan_status,
          });
          break;
        case 'task':
          await apiPost('/private/employee-onboarding/tasks', {
            plan_id: form.plan_id, title: form.title, description: form.task_description, category: form.category,
            status: form.task_status, assignee_id: form.assignee_id, assignee_name: form.assignee_name,
            due_date: form.due_date, order_index: num(form.order_index), notes: form.task_notes,
          });
          break;
        case 'instance':
          await apiPost('/private/employee-onboarding/instances', {
            employee_id: form.employee_id, employee_name: form.employee_name, plan_id: form.plan_id,
            status: form.instance_status, start_date: form.start_date, target_completion_date: form.target_completion_date,
            buddy_id: form.buddy_id, buddy_name: form.buddy_name, notes: form.instance_notes,
          });
          break;
        case 'completeInstance':
          await apiPost(`/private/employee-onboarding/instances/${form.instance_id}/complete`);
          break;
        case 'offboard':
          await apiPost('/private/employee-onboarding/offboarding', {
            employee_id: form.off_employee_id, employee_name: form.off_employee_name, reason: form.off_reason,
            status: form.off_status, last_working_date: form.last_working_date, notice_period_days: num(form.notice_period_days),
            notes: form.off_notes,
          });
          break;
        case 'offboardTask':
          await apiPost('/private/employee-onboarding/offboarding-tasks', {
            process_id: form.off_task_process_id, title: form.off_task_title, description: form.off_task_notes,
            category: form.off_task_category, status: form.off_task_status, assignee_id: form.off_task_assignee_id,
            assignee_name: form.off_task_assignee_name, due_date: form.off_task_due_date,
            order_index: num(form.off_task_order_index), notes: form.off_task_notes,
          });
          break;
        case 'instanceStatus':
          await apiPatch(`/private/employee-onboarding/instances/${form.target_id}`, { status: form.instance_status });
          break;
        case 'offboardStatus':
          await apiPatch(`/private/employee-onboarding/offboarding/${form.target_id}`, { status: form.off_status });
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
    { label: 'Started', value: stats?.started ?? '—', icon: Clock },
    { label: 'In Progress', value: stats?.inProgress ?? '—', icon: Users },
    { label: 'Completed', value: stats?.completed ?? '—', icon: CheckCircle2 },
    { label: 'Completion Rate', value: stats?.completionRate != null ? `${stats.completionRate}%` : '—', icon: Briefcase },
    { label: 'Offboarding', value: stats?.cleared != null ? stats.cleared : '—', icon: UserX },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Employee Onboarding & Offboarding</h1>
          <p className="text-sm text-muted-foreground">Plans, checklists, instance runs and exit clearance.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => open('plan')}>
            <Plus className="h-4 w-4" /> New plan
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
        {(['overview', 'plans', 'tasks', 'instances', 'offboarding'] as Tab[]).map((item) => (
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
                <Button size="sm" onClick={() => open('instance')}>
                  <Plus className="h-4 w-4" /> Start onboarding
                </Button>
                <Button size="sm" onClick={() => open('offboard')}>
                  <Plus className="h-4 w-4" /> Initiate offboarding
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {instances.slice(0, 6).map((inst) => (
                  <Card key={inst.id} className="p-4">
                    <div className="font-medium">{inst.employeeName}</div>
                    <div className="text-sm text-muted-foreground">{planName(inst.plan_id)} · {inst.start_date}</div>
                    <div className="mt-2 flex gap-2">
                      <Badge variant={variant(inst.status)}>{inst.status}</Badge>
                      <span>{num(inst.completionPct)}% complete</span>
                    </div>
                  </Card>
                ))}
                {instances.length === 0 && <p className="text-sm text-muted-foreground">No onboarding instances yet.</p>}
              </div>
            </div>
          )}

          {tab === 'plans' && (
            <div className="p-5">
              {plans.length === 0 ? <EmptyState title="No plans" description="Create an onboarding plan template." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Role</th><th>Dept</th><th>Duration</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {plans.map((plan) => (
                      <tr key={plan.id} className="border-t">
                        <td className="py-2 font-medium">{plan.plan_code}</td>
                        <td>{plan.name}</td>
                        <td>{plan.role || '—'}</td>
                        <td>{plan.department || '—'}</td>
                        <td>{num(plan.default_duration_days)} days</td>
                        <td><Badge variant={variant(plan.status)}>{plan.status}</Badge></td>
                        <td className="text-right"><Button size="sm" variant="ghost" onClick={() => open('task', { plan_id: plan.id })}>Add task</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'tasks' && (
            <div className="p-5">
              {tasks.length === 0 ? <EmptyState title="No tasks" description="Add tasks to a plan." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Title</th><th>Plan</th><th>Category</th><th>Assignee</th><th>Due</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {tasks.map((task) => (
                      <tr key={task.id} className="border-t">
                        <td className="py-2 font-medium">{task.task_code}</td>
                        <td>{task.title}</td>
                        <td>{planName(task.plan_id)}</td>
                        <td>{task.category}</td>
                        <td>{task.assignee_name || '—'}</td>
                        <td>{task.due_date || '—'}</td>
                        <td><Badge variant={variant(task.status)}>{task.status}</Badge></td>
                        <td className="text-right">
                          {task.status === 'pending' && <Button size="sm" variant="ghost" onClick={() => open('task', { target_id: task.id, status: 'in_progress' })}>Start</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'instances' && (
            <div className="p-5">
              {instances.length === 0 ? <EmptyState title="No instances" description="Start an onboarding instance for an employee." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Plan</th><th>Started</th><th>Status</th><th>Progress</th><th></th></tr>
                  </thead>
                  <tbody>
                    {instances.map((inst) => (
                      <tr key={inst.id} className="border-t">
                        <td className="py-2 font-medium">{inst.instance_code}</td>
                        <td>{inst.employeeName}</td>
                        <td>{planName(inst.plan_id)}</td>
                        <td>{inst.start_date}</td>
                        <td><Badge variant={variant(inst.status)}>{inst.status}</Badge></td>
                        <td>{num(inst.completionPct)}%</td>
                        <td className="text-right">
                          {inst.status === 'in_progress' && <Button size="sm" variant="ghost" onClick={() => open('completeInstance', { instance_id: inst.id })}>Complete</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'offboarding' && (
            <div className="p-5">
              {offProcesses.length === 0 ? <EmptyState title="No offboarding" description="Initiate an offboarding process for an exiting employee." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Reason</th><th>Last Working</th><th>Status</th><th>Assets</th><th>Clearance</th><th></th></tr>
                  </thead>
                  <tbody>
                    {offProcesses.map((proc) => (
                      <tr key={proc.id} className="border-t">
                        <td className="py-2 font-medium">{proc.process_code}</td>
                        <td>{proc.employeeName}</td>
                        <td>{proc.reason}</td>
                        <td>{proc.last_working_date}</td>
                        <td><Badge variant={variant(proc.status)}>{proc.status}</Badge></td>
                        <td>{proc.assets_returned ? '✓' : '✗'}</td>
                        <td>{proc.clearance_certificate ? '✓' : '✗'}</td>
                        <td className="text-right"><Button size="sm" variant="ghost" onClick={() => open('offboardTask', { off_task_process_id: proc.id })}>Add task</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </Card>
      )}

      <Modal open={Boolean(action)} onClose={() => setAction(null)} title={
        action === 'plan' ? 'New onboarding plan' : action === 'task' ? 'Add task' : action === 'instance' ? 'Start onboarding' :
        action === 'offboard' ? 'Initiate offboarding' : action === 'offboardTask' ? 'Add offboarding task' : 'Review'
      }>
        <div className="space-y-3">
          {action === 'plan' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Plan code" value={form.plan_code} onChange={(e) => set('plan_code', e.target.value)} />
              <Input placeholder="Plan name" value={form.name} onChange={(e) => set('name', e.target.value)} />
              <Input placeholder="Role" value={form.role} onChange={(e) => set('role', e.target.value)} />
              <Input placeholder="Department" value={form.department} onChange={(e) => set('department', e.target.value)} />
              <Input type="number" placeholder="Default duration (days)" value={form.default_duration_days} onChange={(e) => set('default_duration_days', e.target.value)} />
              <Select value={form.plan_status} onValueChange={(v) => set('plan_status', v)}>
                {PLAN_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Textarea className="sm:col-span-2" placeholder="Description" value={form.description} onChange={(e) => set('description', e.target.value)} />
            </div>
          )}
          {action === 'task' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.plan_id} onValueChange={(v) => set('plan_id', v)}>
                <option value="">Select plan</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_code} — {p.name}</option>)}
              </Select>
              <Input placeholder="Task title" value={form.title} onChange={(e) => set('title', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Description" value={form.task_description} onChange={(e) => set('task_description', e.target.value)} />
              <Select value={form.category} onValueChange={(v) => set('category', v)}>
                {TASK_CATEGORIES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.task_status} onValueChange={(v) => set('task_status', v)}>
                {TASK_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input placeholder="Assignee id" value={form.assignee_id} onChange={(e) => set('assignee_id', e.target.value)} />
              <Input placeholder="Assignee name" value={form.assignee_name} onChange={(e) => set('assignee_name', e.target.value)} />
              <Input type="date" value={form.due_date} onChange={(e) => set('due_date', e.target.value)} />
              <Input type="number" placeholder="Order index" value={form.order_index} onChange={(e) => set('order_index', e.target.value)} />
              <Input placeholder="Notes" value={form.task_notes} onChange={(e) => set('task_notes', e.target.value)} />
            </div>
          )}
          {action === 'instance' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.employee_id} onChange={(e) => set('employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.employee_name} onChange={(e) => set('employee_name', e.target.value)} />
              <Select value={form.plan_id} onValueChange={(v) => set('plan_id', v)}>
                <option value="">Select plan</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_code} — {p.name}</option>)}
              </Select>
              <Select value={form.instance_status} onValueChange={(v) => set('instance_status', v)}>
                {INSTANCE_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Input type="date" value={form.target_completion_date} onChange={(e) => set('target_completion_date', e.target.value)} />
              <Input placeholder="Buddy id" value={form.buddy_id} onChange={(e) => set('buddy_id', e.target.value)} />
              <Input placeholder="Buddy name" value={form.buddy_name} onChange={(e) => set('buddy_name', e.target.value)} />
              <Input placeholder="Notes" value={form.instance_notes} onChange={(e) => set('instance_notes', e.target.value)} />
            </div>
          )}
          {action === 'offboard' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.off_employee_id} onChange={(e) => set('off_employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.off_employee_name} onChange={(e) => set('off_employee_name', e.target.value)} />
              <Select value={form.off_reason} onValueChange={(v) => set('off_reason', v)}>
                {OFF_REASONS.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.off_status} onValueChange={(v) => set('off_status', v)}>
                {OFF_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.last_working_date} onChange={(e) => set('last_working_date', e.target.value)} />
              <Input type="number" placeholder="Notice period (days)" value={form.notice_period_days} onChange={(e) => set('notice_period_days', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.off_notes} onChange={(e) => set('off_notes', e.target.value)} />
            </div>
          )}
          {action === 'offboardTask' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.off_task_process_id} onValueChange={(v) => set('off_task_process_id', v)}>
                <option value="">Select offboarding process</option>
                {offProcesses.map((p) => <option key={p.id} value={p.id}>{p.process_code} — {p.employeeName}</option>)}
              </Select>
              <Input placeholder="Task title" value={form.off_task_title} onChange={(e) => set('off_task_title', e.target.value)} />
              <Input placeholder="Category" value={form.off_task_category} onChange={(e) => set('off_task_category', e.target.value)} />
              <Select value={form.off_task_status} onValueChange={(v) => set('off_task_status', v)}>
                {OFF_TASK_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input placeholder="Assignee id" value={form.off_task_assignee_id} onChange={(e) => set('off_task_assignee_id', e.target.value)} />
              <Input placeholder="Assignee name" value={form.off_task_assignee_name} onChange={(e) => set('off_task_assignee_name', e.target.value)} />
              <Input type="date" value={form.off_task_due_date} onChange={(e) => set('off_task_due_date', e.target.value)} />
              <Input type="number" placeholder="Order index" value={form.off_task_order_index} onChange={(e) => set('off_task_order_index', e.target.value)} />
              <Input placeholder="Notes" value={form.off_task_notes} onChange={(e) => set('off_task_notes', e.target.value)} />
            </div>
          )}
          {(action === 'instanceStatus' || action === 'offboardStatus') && (
            <div className="space-y-3">
              <Select value={form.status} onValueChange={(v) => set('status', v)}>
                {(action === 'instanceStatus' ? INSTANCE_STATUSES : OFF_STATUSES).map((v) => <option key={v}>{v}</option>)}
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
