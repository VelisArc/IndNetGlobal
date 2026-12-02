'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CalendarDays, ClipboardCheck, Clock3, DollarSign, Plus, RefreshCw, Users } from 'lucide-react';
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

type Tab = 'overview' | 'employees' | 'attendance' | 'leaves' | 'payroll' | 'payslips';
type Action = 'employee' | 'shift' | 'clock' | 'leave' | 'period' | 'calculate' | 'payrollStatus' | 'leaveStatus' | 'entryStatus';

const EMPLOYEE_STATUSES = ['active', 'on_leave', 'suspended', 'terminated'];
const LEAVE_TYPES = ['casual', 'sick', 'earned', 'unpaid', 'maternity'];
const LEAVE_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'cancelled'];
const PERIOD_STATUSES = ['draft', 'calculated', 'approved', 'paid', 'locked'];

const variant = (status: string): any => {
  if (['active', 'approved', 'paid', 'completed'].includes(status)) return 'default';
  if (['submitted', 'calculated', 'on_leave', 'suspended'].includes(status)) return 'secondary';
  if (['rejected', 'cancelled', 'terminated', 'locked'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;

interface Form {
  employee_code: string;
  full_name: string;
  email: string;
  department: string;
  designation: string;
  employment_type: string;
  joining_date: string;
  base_salary: string;
  overtime_eligible: string;
  pf_rate_pct: string;
  status: string;
  employee_id: string;
  shift_date: string;
  clock_in: string;
  clock_out: string;
  break_minutes: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  decision_notes: string;
  period_code: string;
  period_start: string;
  period_end: string;
  working_days: string;
  use_progressive_tax: string;
  target_id: string;
}

const emptyForm = (): Form => ({
  employee_code: '', full_name: '', email: '', department: '', designation: '',
  employment_type: 'full_time', joining_date: today(), base_salary: '0',
  overtime_eligible: 'false', pf_rate_pct: '12', status: 'active', employee_id: '',
  shift_date: today(), clock_in: '', clock_out: '', break_minutes: '0',
  leave_type: 'casual', start_date: today(), end_date: today(), reason: '',
  decision_notes: '', period_code: '', period_start: monthStart(), period_end: today(),
  working_days: '22', use_progressive_tax: 'true', target_id: '',
});

export default function WorkforcePage() {
  const [summary, setSummary] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, e, sh, en, l, p, ps] = await Promise.all([
        apiGet<any>('/private/workforce/dashboard'),
        apiGet<any>('/private/workforce/employees?limit=100'),
        apiGet<any>('/private/workforce/shifts?limit=100'),
        apiGet<any>('/private/workforce/time-entries?limit=100'),
        apiGet<any>('/private/workforce/leaves?limit=100'),
        apiGet<any>('/private/workforce/payroll-periods?limit=100'),
        apiGet<any>('/private/workforce/payslips?limit=100'),
      ]);
      setSummary(s);
      setEmployees(e?.items || []);
      setShifts(sh?.items || []);
      setEntries(en?.items || []);
      setLeaves(l?.items || []);
      setPeriods(p?.items || []);
      setPayslips(ps?.items || []);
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

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      switch (action) {
        case 'employee':
          await apiPost('/private/workforce/employees', {
            employee_code: form.employee_code, full_name: form.full_name, email: form.email,
            department: form.department, designation: form.designation,
            employment_type: form.employment_type, joining_date: form.joining_date,
            base_salary: num(form.base_salary), overtime_eligible: form.overtime_eligible === 'true',
            pf_rate_pct: num(form.pf_rate_pct),
          });
          break;
        case 'shift':
          await apiPost('/private/workforce/shifts', {
            employee_id: form.employee_id, shift_date: form.shift_date,
            planned_start: form.clock_in || undefined, planned_end: form.clock_out || undefined,
            break_minutes: num(form.break_minutes),
          });
          break;
        case 'clock':
          await apiPost('/private/workforce/time-entries', {
            employee_id: form.employee_id, clock_in: form.clock_in,
            clock_out: form.clock_out || undefined, break_minutes: num(form.break_minutes),
          });
          break;
        case 'leave':
          await apiPost('/private/workforce/leaves', {
            employee_id: form.employee_id, leave_type: form.leave_type,
            start_date: form.start_date, end_date: form.end_date, reason: form.reason,
          });
          break;
        case 'period':
          await apiPost('/private/workforce/payroll-periods', {
            period_code: form.period_code, period_start: form.period_start,
            period_end: form.period_end, working_days: num(form.working_days),
          });
          break;
        case 'calculate':
          await apiPost(`/private/workforce/payroll-periods/${form.target_id}/calculate`, {
            working_days: num(form.working_days),
            use_progressive_tax: form.use_progressive_tax === 'true',
          });
          break;
        case 'payrollStatus':
          await apiPatch(`/private/workforce/payroll-periods/${form.target_id}/status`, { status: form.status });
          break;
        case 'leaveStatus':
          await apiPatch(`/private/workforce/leaves/${form.target_id}/review`, {
            status: form.status, decision_notes: form.decision_notes,
          });
          break;
        case 'entryStatus':
          await apiPatch(`/private/workforce/time-entries/${form.target_id}/review`, {
            status: form.status, notes: form.decision_notes,
          });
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

  const employeeName = (id: string) =>
    employees.find((employee) => employee.id === id)?.full_name || id.slice(0, 8);

  const statCards = [
    { label: 'Active employees', value: summary?.active_employees ?? '—', icon: Users },
    { label: 'Pending leaves', value: summary?.pending_leave_requests ?? '—', icon: CalendarDays },
    { label: 'Pending entries', value: summary?.pending_time_entries ?? '—', icon: ClipboardCheck },
    { label: 'Month work hours', value: summary?.month_work_hours ?? '—', icon: Clock3 },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Workforce & Payroll</h1>
          <p className="text-sm text-muted-foreground">Employees, attendance, leave approvals and governed payroll runs.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
          <Button onClick={() => open('employee')}><Plus className="h-4 w-4" /> Add employee</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        {(['overview', 'employees', 'attendance', 'leaves', 'payroll', 'payslips'] as Tab[]).map((item) => (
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
            <div className="grid gap-4 p-5 md:grid-cols-2">
              <div className="space-y-2">
                <h2 className="font-medium">Latest payroll period</h2>
                {summary?.latest_period ? (
                  <div className="rounded-lg border p-4 text-sm">
                    <div className="font-medium">{summary.latest_period.period_code}</div>
                    <div className="text-muted-foreground">{summary.latest_period.period_start} → {summary.latest_period.period_end}</div>
                    <div className="mt-2 flex gap-2"><Badge variant={variant(summary.latest_period.status)}>{summary.latest_period.status}</Badge><span>{money(summary.latest_period.net_total)}</span></div>
                  </div>
                ) : <p className="text-sm text-muted-foreground">No payroll period yet.</p>}
              </div>
              <div className="space-y-2">
                <h2 className="font-medium">Quick actions</h2>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('clock')}>Record attendance</Button>
                  <Button size="sm" variant="outline" onClick={() => open('leave')}>Request leave</Button>
                  <Button size="sm" variant="outline" onClick={() => open('period')}>New payroll period</Button>
                </div>
              </div>
            </div>
          )}

          {tab === 'employees' && (
            <div className="p-5">
              <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => open('employee')}><Plus className="h-4 w-4" /> Add employee</Button></div>
              {employees.length === 0 ? <EmptyState title="No employees" description="Add an employee to start tracking attendance." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Code</th><th>Name</th><th>Department</th><th>Salary</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {employees.map((employee) => (
                      <tr key={employee.id} className="border-t">
                        <td className="py-2 font-medium">{employee.employee_code}</td>
                        <td>{employee.full_name}</td>
                        <td>{employee.department || '—'}</td>
                        <td>{money(employee.base_salary, employee.currency)}</td>
                        <td><Badge variant={variant(employee.status)}>{employee.status}</Badge></td>
                        <td className="text-right"><Button size="sm" variant="ghost" onClick={() => open('clock', { employee_id: employee.id })}>Clock in</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'attendance' && (
            <div className="p-5">
              <div className="mb-3 flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => open('shift')}>New shift</Button>
                <Button size="sm" onClick={() => open('clock')}>Record time</Button>
              </div>
              {entries.length === 0 && shifts.length === 0 ? <EmptyState title="No attendance" description="Record a clock entry to begin." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Employee</th><th>Clock in</th><th>Clock out</th><th>Work</th><th>OT</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {entries.map((entry) => (
                      <tr key={entry.id} className="border-t">
                        <td className="py-2">{employeeName(entry.employee_id)}</td>
                        <td>{new Date(entry.clock_in).toLocaleString()}</td>
                        <td>{entry.clock_out ? new Date(entry.clock_out).toLocaleString() : '—'}</td>
                        <td>{num(entry.work_minutes)} min</td>
                        <td>{num(entry.overtime_minutes)} min</td>
                        <td><Badge variant={variant(entry.status)}>{entry.status}</Badge></td>
                        <td className="text-right">{entry.status === 'draft' && <Button size="sm" variant="ghost" onClick={() => open('entryStatus', { target_id: entry.id, status: 'approved' })}>Approve</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'leaves' && (
            <div className="p-5">
              <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => open('leave')}><Plus className="h-4 w-4" /> Request leave</Button></div>
              {leaves.length === 0 ? <EmptyState title="No leave requests" description="Create a request to see accrual and approval here." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Employee</th><th>Type</th><th>Period</th><th>Chargeable</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {leaves.map((leave) => (
                      <tr key={leave.id} className="border-t">
                        <td className="py-2">{employeeName(leave.employee_id)}</td>
                        <td>{leave.leave_type}</td>
                        <td>{leave.start_date} → {leave.end_date}</td>
                        <td>{num(leave.chargeable_days)} days</td>
                        <td><Badge variant={variant(leave.status)}>{leave.status}</Badge></td>
                        <td className="text-right">{leave.status === 'submitted' && <Button size="sm" variant="ghost" onClick={() => open('leaveStatus', { target_id: leave.id, status: 'approved' })}>Review</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'payroll' && (
            <div className="p-5">
              <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => open('period')}><Plus className="h-4 w-4" /> New period</Button></div>
              {periods.length === 0 ? <EmptyState title="No payroll periods" description="Create a period, then calculate payslips." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Code</th><th>Period</th><th>Employees</th><th>Gross</th><th>Net</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {periods.map((period) => (
                      <tr key={period.id} className="border-t">
                        <td className="py-2 font-medium">{period.period_code}</td>
                        <td>{period.period_start} → {period.period_end}</td>
                        <td>{num(period.employee_count)}</td>
                        <td>{money(period.gross_total, period.currency)}</td>
                        <td>{money(period.net_total, period.currency)}</td>
                        <td><Badge variant={variant(period.status)}>{period.status}</Badge></td>
                        <td className="text-right space-x-1">
                          {['draft', 'calculated'].includes(period.status) && <Button size="sm" variant="ghost" onClick={() => open('calculate', { target_id: period.id, working_days: String(period.working_days) })}>Calculate</Button>}
                          {period.status === 'calculated' && <Button size="sm" variant="ghost" onClick={() => open('payrollStatus', { target_id: period.id, status: 'approved' })}>Approve</Button>}
                          {period.status === 'approved' && <Button size="sm" variant="ghost" onClick={() => open('payrollStatus', { target_id: period.id, status: 'paid' })}>Mark paid</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'payslips' && (
            <div className="p-5">
              {payslips.length === 0 ? <EmptyState title="No payslips" description="Calculate a payroll period to generate payslips." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Number</th><th>Employee</th><th>Present</th><th>OT</th><th>Gross</th><th>Deductions</th><th>Net</th><th>Score</th></tr></thead>
                  <tbody>
                    {payslips.map((slip) => (
                      <tr key={slip.id} className="border-t">
                        <td className="py-2 font-medium">{slip.payslip_number}</td>
                        <td>{slip.employee_name}</td>
                        <td>{num(slip.present_days)} / {num(slip.working_days)}</td>
                        <td>{num(slip.overtime_minutes)} min</td>
                        <td>{money(slip.gross_salary)}</td>
                        <td>{money(slip.total_deductions)}</td>
                        <td className="font-medium">{money(slip.net_salary)}</td>
                        <td>{num(slip.attendance_score)}</td>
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
        action === 'employee' ? 'Add employee' : action === 'shift' ? 'New shift' : action === 'clock' ? 'Record attendance' :
        action === 'leave' ? 'Request leave' : action === 'period' ? 'New payroll period' : action === 'calculate' ? 'Calculate payroll' : 'Review'
      }>
        <div className="space-y-3">
          {action === 'employee' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee code" value={form.employee_code} onChange={(e) => set('employee_code', e.target.value)} />
              <Input placeholder="Full name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} />
              <Input placeholder="Email" value={form.email} onChange={(e) => set('email', e.target.value)} />
              <Input placeholder="Department" value={form.department} onChange={(e) => set('department', e.target.value)} />
              <Input placeholder="Designation" value={form.designation} onChange={(e) => set('designation', e.target.value)} />
              <Input type="date" value={form.joining_date} onChange={(e) => set('joining_date', e.target.value)} />
              <Input type="number" placeholder="Base salary" value={form.base_salary} onChange={(e) => set('base_salary', e.target.value)} />
              <Input type="number" placeholder="PF rate %" value={form.pf_rate_pct} onChange={(e) => set('pf_rate_pct', e.target.value)} />
              <Select value={form.employment_type} onValueChange={(value) => set('employment_type', value)}>
                {['full_time', 'part_time', 'contract', 'intern'].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
              <Select value={form.overtime_eligible} onValueChange={(value) => set('overtime_eligible', value)}>
                <option value="false">No overtime</option><option value="true">Overtime eligible</option>
              </Select>
            </div>
          )}
          {(action === 'shift' || action === 'clock' || action === 'leave') && (
            <Select value={form.employee_id} onValueChange={(value) => set('employee_id', value)}>
              <option value="">Select employee</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employee_code} — {employee.full_name}</option>)}
            </Select>
          )}
          {action === 'shift' && <Input type="date" value={form.shift_date} onChange={(e) => set('shift_date', e.target.value)} />}
          {action === 'clock' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Input type="datetime-local" value={form.clock_in} onChange={(e) => set('clock_in', e.target.value)} />
              <Input type="datetime-local" value={form.clock_out} onChange={(e) => set('clock_out', e.target.value)} />
              <Input type="number" placeholder="Break minutes" value={form.break_minutes} onChange={(e) => set('break_minutes', e.target.value)} />
            </div>
          )}
          {action === 'leave' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Select value={form.leave_type} onValueChange={(value) => set('leave_type', value)}>{LEAVE_TYPES.map((value) => <option key={value}>{value}</option>)}</Select>
              <Input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Input type="date" value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
              <Textarea className="sm:col-span-3" placeholder="Reason" value={form.reason} onChange={(e) => set('reason', e.target.value)} />
            </div>
          )}
          {action === 'period' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Period code" value={form.period_code} onChange={(e) => set('period_code', e.target.value)} />
              <Input type="number" placeholder="Working days" value={form.working_days} onChange={(e) => set('working_days', e.target.value)} />
              <Input type="date" value={form.period_start} onChange={(e) => set('period_start', e.target.value)} />
              <Input type="date" value={form.period_end} onChange={(e) => set('period_end', e.target.value)} />
            </div>
          )}
          {action === 'calculate' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input type="number" placeholder="Working days" value={form.working_days} onChange={(e) => set('working_days', e.target.value)} />
              <Select value={form.use_progressive_tax} onValueChange={(value) => set('use_progressive_tax', value)}>
                <option value="true">Progressive tax</option><option value="false">Flat tax</option>
              </Select>
            </div>
          )}
          {(action === 'leaveStatus' || action === 'entryStatus' || action === 'payrollStatus') && (
            <div className="space-y-3">
              <Select value={form.status} onValueChange={(value) => set('status', value)}>
                {(action === 'payrollStatus' ? PERIOD_STATUSES : action === 'leaveStatus' ? LEAVE_STATUSES : ['approved', 'rejected']).map((value) => <option key={value}>{value}</option>)}
              </Select>
              {action !== 'payrollStatus' && <Textarea placeholder="Decision notes" value={form.decision_notes} onChange={(e) => set('decision_notes', e.target.value)} />}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={busy || !form.employee_id && ['shift', 'clock', 'leave'].includes(action || '')}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
