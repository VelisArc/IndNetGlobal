'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, DollarSign, Briefcase, Shield, Users, Calculator, CreditCard } from 'lucide-react';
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

type Tab = 'overview' | 'paygrades' | 'plans' | 'benefits' | 'enrollments' | 'windows' | 'awards';
type Action =
  | 'paygrade'
  | 'plan'
  | 'benefit'
  | 'enrollment'
  | 'window'
  | 'award'
  | 'allocate'
  | 'compaRatio';

const PLAN_STATUSES = ['draft', 'active', 'closed', 'archived'];
const PLAN_TYPES = ['performance_bonus', 'signing_bonus', 'retention_bonus', 'referral_bonus', 'profit_sharing'];
const BENEFIT_TYPES = ['health_insurance', 'life_insurance', 'dental', 'vision', 'provident_fund', 'gratuity', 'meal_allowance', 'transport_allowance', 'other'];
const CONTRIBUTION_MODELS = ['employer_paid', 'employee_paid', 'shared'];
const ENROLLMENT_STATUSES = ['active', 'opted_out', 'suspended', 'terminated'];
const WINDOW_STATUSES = ['draft', 'open', 'closed'];
const AWARD_STATUSES = ['proposed', 'approved', 'paid', 'rejected'];

const variant = (status: string): any => {
  if (['active', 'approved', 'paid', 'open'].includes(status)) return 'default';
  if (['draft', 'closed', 'sent', 'proposed'].includes(status)) return 'secondary';
  if (['archived', 'rejected', 'opted_out', 'terminated'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);

interface Form {
  grade_code: string;
  grade_title: string;
  department: string;
  min_salary: string;
  mid_salary: string;
  max_salary: string;
  currency: string;
  pay_frequency: string;
  is_active: string;
  grade_notes: string;
  plan_code: string;
  plan_name: string;
  plan_type: string;
  plan_status: string;
  applies_to: string;
  start_date: string;
  end_date: string;
  pool_amount: string;
  pool_currency: string;
  distribution_rule: string;
  plan_notes: string;
  benefit_code: string;
  benefit_name: string;
  benefit_type: string;
  contribution_model: string;
  employer_share_pct: string;
  employee_share_pct: string;
  annual_cost: string;
  benefit_currency: string;
  eligibility_rule: string;
  benefit_notes: string;
  enrollment_employee_id: string;
  enrollment_employee_name: string;
  benefit_id: string;
  enrollment_status: string;
  enrolled_at: string;
  effective_from: string;
  effective_to: string;
  employer_contribution: string;
  employee_contribution: string;
  enrollment_currency: string;
  enrollment_notes: string;
  window_code: string;
  window_name: string;
  plan_year: string;
  window_status: string;
  starts_at: string;
  ends_at: string;
  auto_enroll_defaults: string;
  instructions: string;
  window_notes: string;
  award_employee_id: string;
  award_employee_name: string;
  award_plan_id: string;
  award_amount: string;
  award_currency: string;
  award_reason: string;
  award_status: string;
  award_date: string;
  award_notes: string;
  allocations: string;
}

const emptyForm = (): Form => ({
  grade_code: '', grade_title: '', department: '', min_salary: '0', mid_salary: '0', max_salary: '0',
  currency: 'INR', pay_frequency: 'monthly', is_active: 'true', grade_notes: '',
  plan_code: '', plan_name: '', plan_type: 'performance_bonus', plan_status: 'draft', applies_to: '',
  start_date: today(), end_date: '', pool_amount: '0', pool_currency: 'INR', distribution_rule: '', plan_notes: '',
  benefit_code: '', benefit_name: '', benefit_type: 'other', contribution_model: 'employer_paid',
  employer_share_pct: '100', employee_share_pct: '0', annual_cost: '0', benefit_currency: 'INR',
  eligibility_rule: '', benefit_notes: '',
  enrollment_employee_id: '', enrollment_employee_name: '', benefit_id: '', enrollment_status: 'active',
  enrolled_at: today(), effective_from: today(), effective_to: '', employer_contribution: '0',
  employee_contribution: '0', enrollment_currency: 'INR', enrollment_notes: '',
  window_code: '', window_name: '', plan_year: '', window_status: 'draft',
  starts_at: today(), ends_at: today(), auto_enroll_defaults: 'false', instructions: '', window_notes: '',
  award_employee_id: '', award_employee_name: '', award_plan_id: '', award_amount: '0',
  award_currency: 'INR', award_reason: '', award_status: 'proposed', award_date: today(), award_notes: '',
  allocations: '',
});

export default function CompensationBenefitsPage() {
  const [costStats, setCostStats] = useState<any>(null);
  const [meritStats, setMeritStats] = useState<any>(null);
  const [payGrades, setPayGrades] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [benefits, setBenefits] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [windows, setWindows] = useState<any[]>([]);
  const [awards, setAwards] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cs, ms, pg, p, b, e, w, a] = await Promise.all([
        apiGet<any>('/private/compensation-benefits/cost-stats'),
        apiGet<any>('/private/compensation-benefits/merit-stats'),
        apiGet<any>('/private/compensation-benefits/pay-grades?limit=100'),
        apiGet<any>('/private/compensation-benefits/plans?limit=100'),
        apiGet<any>('/private/compensation-benefits/benefits?limit=100'),
        apiGet<any>('/private/compensation-benefits/enrollments?limit=100'),
        apiGet<any>('/private/compensation-benefits/windows?limit=100'),
        apiGet<any>('/private/compensation-benefits/awards?limit=100'),
      ]);
      setCostStats(cs);
      setMeritStats(ms);
      setPayGrades(pg?.items || []);
      setPlans(p?.items || []);
      setBenefits(b?.items || []);
      setEnrollments(e?.items || []);
      setWindows(w?.items || []);
      setAwards(a?.items || []);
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
  const benefitName = (id: string) => benefits.find((b) => b.id === id)?.name || id.slice(0, 8);

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      switch (action) {
        case 'paygrade':
          await apiPost('/private/compensation-benefits/pay-grades', {
            grade_code: form.grade_code, title: form.grade_title, department: form.department,
            min_salary: num(form.min_salary), mid_salary: num(form.mid_salary), max_salary: num(form.max_salary),
            currency: form.currency, pay_frequency: form.pay_frequency, is_active: form.is_active === 'true',
            notes: form.grade_notes,
          });
          break;
        case 'plan':
          await apiPost('/private/compensation-benefits/plans', {
            plan_code: form.plan_code, name: form.plan_name, plan_type: form.plan_type, status: form.plan_status,
            applies_to: form.applies_to, start_date: form.start_date, end_date: form.end_date || undefined,
            pool_amount: num(form.pool_amount), pool_currency: form.pool_currency,
            distribution_rule: form.distribution_rule, notes: form.plan_notes,
          });
          break;
        case 'benefit':
          await apiPost('/private/compensation-benefits/benefits', {
            benefit_code: form.benefit_code, name: form.benefit_name, benefit_type: form.benefit_type,
            contribution_model: form.contribution_model, employer_share_pct: num(form.employer_share_pct),
            employee_share_pct: num(form.employee_share_pct), annual_cost: num(form.annual_cost),
            currency: form.benefit_currency, is_active: form.is_active === 'true',
            eligibility_rule: form.eligibility_rule, notes: form.benefit_notes,
          });
          break;
        case 'enrollment':
          await apiPost('/private/compensation-benefits/enrollments', {
            employee_id: form.enrollment_employee_id, employee_name: form.enrollment_employee_name,
            benefit_id: form.benefit_id, status: form.enrollment_status, enrolled_at: form.enrolled_at,
            effective_from: form.effective_from, effective_to: form.effective_to || undefined,
            employer_contribution: num(form.employer_contribution), employee_contribution: num(form.employee_contribution),
            currency: form.enrollment_currency, notes: form.enrollment_notes,
          });
          break;
        case 'window':
          await apiPost('/private/compensation-benefits/windows', {
            window_code: form.window_code, name: form.window_name, plan_year: form.plan_year,
            status: form.window_status, starts_at: form.starts_at, ends_at: form.ends_at,
            auto_enroll_defaults: form.auto_enroll_defaults === 'true', instructions: form.instructions,
            notes: form.window_notes,
          });
          break;
        case 'award':
          await apiPost('/private/compensation-benefits/awards', {
            employee_id: form.award_employee_id, employee_name: form.award_employee_name,
            plan_id: form.award_plan_id, amount: num(form.award_amount), currency: form.award_currency,
            reason: form.award_reason, status: form.award_status, award_date: form.award_date,
            notes: form.award_notes,
          });
          break;
        case 'allocate':
          const allocations = form.allocations?.split(',').map((s) => {
            const [eid, w] = s.split(':');
            return { employeeId: eid, weight: num(w) };
          }) || [];
          await apiPost(`/private/compensation-benefits/plans/${form.award_plan_id}/allocate`, { allocations });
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
    { label: 'Pay grades', value: payGrades.length, icon: Briefcase },
    { label: 'Active plans', value: plans.filter((p) => p.status === 'active').length, icon: Calculator },
    { label: 'Benefits', value: benefits.length, icon: Shield },
    { label: 'Total employer cost', value: money(costStats?.totalEmployerCost), icon: DollarSign },
    { label: 'Approved awards', value: meritStats?.approved_awards ?? '—', icon: CreditCard },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Compensation & Benefits</h1>
          <p className="text-sm text-muted-foreground">Pay grades, plans, benefits, enrollments, open enrollment & bonus awards.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => open('paygrade')}>
            <Plus className="h-4 w-4" /> New pay grade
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
        {(['overview', 'paygrades', 'plans', 'benefits', 'enrollments', 'windows', 'awards'] as Tab[]).map((item) => (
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
                <Button size="sm" onClick={() => open('plan')}>
                  <Plus className="h-4 w-4" /> New plan
                </Button>
                <Button size="sm" onClick={() => open('benefit')}>
                  <Plus className="h-4 w-4" /> New benefit
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {payGrades.slice(0, 6).map((pg) => (
                  <Card key={pg.id} className="p-4">
                    <div className="font-medium">{pg.title}</div>
                    <div className="text-sm text-muted-foreground">{pg.grade_code} · {pg.department || '—'}</div>
                    <div className="mt-2 flex gap-2">
                      <Badge variant={variant(pg.is_active ? 'active' : 'archived')}>
                        {pg.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                      <span>{money(pg.min_salary, pg.currency)} – {money(pg.max_salary, pg.currency)}</span>
                    </div>
                  </Card>
                ))}
                {payGrades.length === 0 && <p className="text-sm text-muted-foreground">No pay grades yet.</p>}
              </div>
            </div>
          )}

          {tab === 'paygrades' && (
            <div className="p-5">
              {payGrades.length === 0 ? <EmptyState title="No pay grades" description="Create a salary band / pay grade." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Title</th><th>Dept</th><th>Min</th><th>Mid</th><th>Max</th><th>Currency</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {payGrades.map((pg) => (
                      <tr key={pg.id} className="border-t">
                        <td className="py-2 font-medium">{pg.grade_code}</td>
                        <td>{pg.title}</td>
                        <td>{pg.department || '—'}</td>
                        <td>{money(pg.min_salary, pg.currency)}</td>
                        <td>{money(pg.mid_salary, pg.currency)}</td>
                        <td>{money(pg.max_salary, pg.currency)}</td>
                        <td>{pg.currency}</td>
                        <td><Badge variant={variant(pg.is_active ? 'active' : 'archived')}>{pg.is_active ? 'Active' : 'Inactive'}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'plans' && (
            <div className="p-5">
              {plans.length === 0 ? <EmptyState title="No plans" description="Create a compensation / bonus plan." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Type</th><th>Period</th><th>Pool</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {plans.map((plan) => (
                      <tr key={plan.id} className="border-t">
                        <td className="py-2 font-medium">{plan.plan_code}</td>
                        <td>{plan.name}</td>
                        <td>{plan.plan_type}</td>
                        <td>{plan.start_date} → {plan.end_date || '—'}</td>
                        <td>{money(plan.pool_amount, plan.pool_currency)}</td>
                        <td><Badge variant={variant(plan.status)}>{plan.status}</Badge></td>
                        <td className="text-right">
                          {plan.status === 'active' && <Button size="sm" variant="ghost" onClick={() => open('allocate', { award_plan_id: plan.id })}>Allocate</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'benefits' && (
            <div className="p-5">
              {benefits.length === 0 ? <EmptyState title="No benefits" description="Define a benefit offering." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Type</th><th>Contribution</th><th>Annual Cost</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {benefits.map((benefit) => (
                      <tr key={benefit.id} className="border-t">
                        <td className="py-2 font-medium">{benefit.benefit_code}</td>
                        <td>{benefit.name}</td>
                        <td>{benefit.benefit_type}</td>
                        <td>{benefit.contribution_model} (E:{benefit.employer_share_pct}% / EE:{benefit.employee_share_pct}%)</td>
                        <td>{money(benefit.annual_cost, benefit.currency)}</td>
                        <td><Badge variant={variant(benefit.is_active ? 'active' : 'archived')}>{benefit.is_active ? 'Active' : 'Inactive'}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'enrollments' && (
            <div className="p-5">
              {enrollments.length === 0 ? <EmptyState title="No enrollments" description="Enroll an employee in a benefit." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Benefit</th><th>Status</th><th>Effective</th><th>Employer Cost</th><th>Employee Cost</th></tr>
                  </thead>
                  <tbody>
                    {enrollments.map((enr) => (
                      <tr key={enr.id} className="border-t">
                        <td className="py-2 font-medium">{enr.enrollment_code}</td>
                        <td>{enr.employeeName}</td>
                        <td>{benefitName(enr.benefit_id)}</td>
                        <td><Badge variant={variant(enr.status)}>{enr.status}</Badge></td>
                        <td>{enr.effective_from} → {enr.effective_to || '—'}</td>
                        <td>{money(enr.employer_contribution, enr.currency)}</td>
                        <td>{money(enr.employee_contribution, enr.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'windows' && (
            <div className="p-5">
              {windows.length === 0 ? <EmptyState title="No windows" description="Open an annual enrollment window." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Name</th><th>Plan Year</th><th>Period</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {windows.map((w) => (
                      <tr key={w.id} className="border-t">
                        <td className="py-2 font-medium">{w.window_code}</td>
                        <td>{w.name}</td>
                        <td>{w.plan_year}</td>
                        <td>{w.starts_at} → {w.ends_at}</td>
                        <td><Badge variant={variant(w.status)}>{w.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'awards' && (
            <div className="p-5">
              {awards.length === 0 ? <EmptyState title="No awards" description="Create a bonus award." /> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-2">Code</th><th>Employee</th><th>Plan</th><th>Amount</th><th>Reason</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {awards.map((award) => (
                      <tr key={award.id} className="border-t">
                        <td className="py-2 font-medium">{award.award_code}</td>
                        <td>{award.employeeName}</td>
                        <td>{planName(award.plan_id)}</td>
                        <td>{money(award.amount, award.currency)}</td>
                        <td>{award.reason}</td>
                        <td><Badge variant={variant(award.status)}>{award.status}</Badge></td>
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
        action === 'paygrade' ? 'New pay grade' : action === 'plan' ? 'New compensation plan' : action === 'benefit' ? 'New benefit' :
        action === 'enrollment' ? 'Enroll employee' : action === 'window' ? 'Open enrollment window' : action === 'award' ? 'Create bonus award' : 'Allocate pool'
      }>
        <div className="space-y-3">
          {action === 'paygrade' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Grade code" value={form.grade_code} onChange={(e) => set('grade_code', e.target.value)} />
              <Input placeholder="Title" value={form.grade_title} onChange={(e) => set('grade_title', e.target.value)} />
              <Input placeholder="Department" value={form.department} onChange={(e) => set('department', e.target.value)} />
              <Input type="number" placeholder="Min salary" value={form.min_salary} onChange={(e) => set('min_salary', e.target.value)} />
              <Input type="number" placeholder="Mid salary" value={form.mid_salary} onChange={(e) => set('mid_salary', e.target.value)} />
              <Input type="number" placeholder="Max salary" value={form.max_salary} onChange={(e) => set('max_salary', e.target.value)} />
              <Input placeholder="Currency" value={form.currency} onChange={(e) => set('currency', e.target.value)} />
              <Input placeholder="Pay frequency" value={form.pay_frequency} onChange={(e) => set('pay_frequency', e.target.value)} />
              <Select value={form.is_active} onValueChange={(v) => set('is_active', v)}>
                <option value="true">Active</option><option value="false">Inactive</option>
              </Select>
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.grade_notes} onChange={(e) => set('grade_notes', e.target.value)} />
            </div>
          )}
          {action === 'plan' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Plan code" value={form.plan_code} onChange={(e) => set('plan_code', e.target.value)} />
              <Input placeholder="Plan name" value={form.plan_name} onChange={(e) => set('plan_name', e.target.value)} />
              <Select value={form.plan_type} onValueChange={(v) => set('plan_type', v)}>
                {PLAN_TYPES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.plan_status} onValueChange={(v) => set('plan_status', v)}>
                {PLAN_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input placeholder="Applies to" value={form.applies_to} onChange={(e) => set('applies_to', e.target.value)} />
              <Input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Input type="date" value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
              <Input type="number" placeholder="Pool amount" value={form.pool_amount} onChange={(e) => set('pool_amount', e.target.value)} />
              <Input placeholder="Pool currency" value={form.pool_currency} onChange={(e) => set('pool_currency', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Distribution rule" value={form.distribution_rule} onChange={(e) => set('distribution_rule', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.plan_notes} onChange={(e) => set('plan_notes', e.target.value)} />
            </div>
          )}
          {action === 'benefit' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Benefit code" value={form.benefit_code} onChange={(e) => set('benefit_code', e.target.value)} />
              <Input placeholder="Name" value={form.benefit_name} onChange={(e) => set('benefit_name', e.target.value)} />
              <Select value={form.benefit_type} onValueChange={(v) => set('benefit_type', v)}>
                {BENEFIT_TYPES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Select value={form.contribution_model} onValueChange={(v) => set('contribution_model', v)}>
                {CONTRIBUTION_MODELS.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="number" placeholder="Employer share %" value={form.employer_share_pct} onChange={(e) => set('employer_share_pct', e.target.value)} />
              <Input type="number" placeholder="Employee share %" value={form.employee_share_pct} onChange={(e) => set('employee_share_pct', e.target.value)} />
              <Input type="number" placeholder="Annual cost" value={form.annual_cost} onChange={(e) => set('annual_cost', e.target.value)} />
              <Input placeholder="Currency" value={form.benefit_currency} onChange={(e) => set('benefit_currency', e.target.value)} />
              <Select value={form.is_active} onValueChange={(v) => set('is_active', v)}>
                <option value="true">Active</option><option value="false">Inactive</option>
              </Select>
              <Textarea className="sm:col-span-2" placeholder="Eligibility rule" value={form.eligibility_rule} onChange={(e) => set('eligibility_rule', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.benefit_notes} onChange={(e) => set('benefit_notes', e.target.value)} />
            </div>
          )}
          {action === 'enrollment' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.enrollment_employee_id} onChange={(e) => set('enrollment_employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.enrollment_employee_name} onChange={(e) => set('enrollment_employee_name', e.target.value)} />
              <Select value={form.benefit_id} onValueChange={(v) => set('benefit_id', v)}>
                <option value="">Select benefit</option>
                {benefits.map((b) => <option key={b.id} value={b.id}>{b.benefit_code} — {b.name}</option>)}
              </Select>
              <Select value={form.enrollment_status} onValueChange={(v) => set('enrollment_status', v)}>
                {ENROLLMENT_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.enrolled_at} onChange={(e) => set('enrolled_at', e.target.value)} />
              <Input type="date" value={form.effective_from} onChange={(e) => set('effective_from', e.target.value)} />
              <Input type="date" value={form.effective_to} onChange={(e) => set('effective_to', e.target.value)} />
              <Input type="number" placeholder="Employer contribution" value={form.employer_contribution} onChange={(e) => set('employer_contribution', e.target.value)} />
              <Input type="number" placeholder="Employee contribution" value={form.employee_contribution} onChange={(e) => set('employee_contribution', e.target.value)} />
              <Input placeholder="Currency" value={form.enrollment_currency} onChange={(e) => set('enrollment_currency', e.target.value)} />
              <Input placeholder="Notes" value={form.enrollment_notes} onChange={(e) => set('enrollment_notes', e.target.value)} />
            </div>
          )}
          {action === 'window' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Window code" value={form.window_code} onChange={(e) => set('window_code', e.target.value)} />
              <Input placeholder="Name" value={form.window_name} onChange={(e) => set('window_name', e.target.value)} />
              <Input placeholder="Plan year" value={form.plan_year} onChange={(e) => set('plan_year', e.target.value)} />
              <Select value={form.window_status} onValueChange={(v) => set('window_status', v)}>
                {WINDOW_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
              <Input type="date" value={form.ends_at} onChange={(e) => set('ends_at', e.target.value)} />
              <Select value={form.auto_enroll_defaults} onValueChange={(v) => set('auto_enroll_defaults', v)}>
                <option value="false">No</option><option value="true">Yes</option>
              </Select>
              <Textarea className="sm:col-span-2" placeholder="Instructions" value={form.instructions} onChange={(e) => set('instructions', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.window_notes} onChange={(e) => set('window_notes', e.target.value)} />
            </div>
          )}
          {action === 'award' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Employee id" value={form.award_employee_id} onChange={(e) => set('award_employee_id', e.target.value)} />
              <Input placeholder="Employee name" value={form.award_employee_name} onChange={(e) => set('award_employee_name', e.target.value)} />
              <Select value={form.award_plan_id} onValueChange={(v) => set('award_plan_id', v)}>
                <option value="">Select plan</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_code} — {p.name}</option>)}
              </Select>
              <Input type="number" placeholder="Amount" value={form.award_amount} onChange={(e) => set('award_amount', e.target.value)} />
              <Input placeholder="Currency" value={form.award_currency} onChange={(e) => set('award_currency', e.target.value)} />
              <Input placeholder="Reason" value={form.award_reason} onChange={(e) => set('award_reason', e.target.value)} />
              <Select value={form.award_status} onValueChange={(v) => set('award_status', v)}>
                {AWARD_STATUSES.map((v) => <option key={v}>{v}</option>)}
              </Select>
              <Input type="date" value={form.award_date} onChange={(e) => set('award_date', e.target.value)} />
              <Textarea className="sm:col-span-2" placeholder="Notes" value={form.award_notes} onChange={(e) => set('award_notes', e.target.value)} />
            </div>
          )}
          {action === 'allocate' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.award_plan_id} onValueChange={(v) => set('award_plan_id', v)}>
                <option value="">Select plan</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_code} — {p.name}</option>)}
              </Select>
              <Input placeholder="Allocations (employeeId:weight,employeeId:weight)" value={form.allocations || ''} onChange={(e) => set('allocations', e.target.value)} />
              <p className="text-sm text-muted-foreground sm:col-span-2">Format: emp1:2,emp2:3. Pool will be split proportionally.</p>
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