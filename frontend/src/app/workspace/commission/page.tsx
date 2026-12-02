'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Target,
  Plus,
  Percent,
  Wallet,
  Users,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Play,
  Award,
  ArrowUpRight,
  RotateCcw,
} from '@/components/icons/lucide-fallback';
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiErrorMessage,
} from '@/lib/api';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'plans' | 'quotas' | 'statements' | 'payouts';

const BASIS_LABEL: Record<string, string> = {
  gross_revenue: 'Gross closed-won revenue',
  weighted_revenue: 'Probability-weighted revenue',
  pipeline_value: 'Open pipeline value',
};

const BASIS_OPTIONS = [
  { value: 'gross_revenue', label: 'Gross closed-won revenue' },
  { value: 'weighted_revenue', label: 'Probability-weighted revenue' },
  { value: 'pipeline_value', label: 'Open pipeline value' },
];

const PERIOD_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'yearly', label: 'Yearly' },
];

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'approved', label: 'Approved' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

const METHOD_OPTIONS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'payroll', label: 'Payroll' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'upi', label: 'UPI' },
  { value: 'other', label: 'Other' },
];

const CLAWBACK_RESOLUTIONS = [
  { value: 'recovered', label: 'Recovered' },
  { value: 'waived', label: 'Waived' },
  { value: 'written_off', label: 'Written off' },
];

const money = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return amount.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const percent = (value: unknown): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return `${amount.toFixed(1)}%`;
};

const STATUS_TONE = (status: string): 'success' | 'warning' | 'danger' | 'default' => {
  if (status === 'paid') return 'success';
  if (status === 'approved') return 'warning';
  if (status === 'cancelled') return 'danger';
  return 'default';
};

const ATTAIN_TONE = (value: number): 'success' | 'warning' | 'danger' | 'default' => {
  if (value >= 100) return 'success';
  if (value >= 70) return 'warning';
  return 'danger';
};

function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}`;
}

export default function CommissionPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [period, setPeriod] = useState(currentPeriod);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const [summary, setSummary] = useState<any>(null);
  const [attainment, setAttainment] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [quotas, setQuotas] = useState<any[]>([]);
  const [statements, setStatements] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [adjustments, setAdjustments] = useState<any[]>([]);

  const [planModal, setPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    basis: 'gross_revenue',
    quota_period: 'monthly',
    quota_amount: '',
    currency: 'INR',
    clawback_window_days: '90',
  });

  const [tierModal, setTierModal] = useState<{ plan: any } | null>(null);
  const [tierForm, setTierForm] = useState({
    lower_bound: '',
    upper_bound: '',
    label: '',
    rate_percent: '',
    accelerator_percent: '0',
  });

  const [quotaModal, setQuotaModal] = useState(false);
  const [quotaForm, setQuotaForm] = useState({
    user_id: '',
    user_name: '',
    quota_amount: '',
    notes: '',
  });

  const [adjustmentModal, setAdjustmentModal] = useState(false);
  const [adjustmentForm, setAdjustmentForm] = useState({
    user_id: '',
    title: '',
    kind: 'credit',
    amount: '',
    reason: '',
    period: currentPeriod(),
  });

  const [clawbackModal, setClawbackModal] = useState(false);
  const [clawbackForm, setClawbackForm] = useState({
    user_id: '',
    amount: '',
    reason: '',
    period: currentPeriod(),
  });

  const [payoutModal, setPayoutModal] = useState<{ statement: any } | null>(null);
  const [payoutForm, setPayoutForm] = useState({
    amount: '',
    method: 'bank_transfer',
    reference: '',
    notes: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryData, attainmentData, planData, quotaData] = await Promise.all([
        apiGet<any>(`/private/commission/summary?period=${period}`),
        apiGet<any>(`/private/commission/attainment?period=${period}`),
        apiGet<any[]>('/private/commission/plans'),
        apiGet<any[]>(`/private/commission/quotas?period=${period}`),
      ]);
      setSummary(summaryData);
      setAttainment(attainmentData?.rows || []);
      setPlans(planData || []);
      setQuotas(quotaData || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load commission data'));
    } finally {
      setLoading(false);
    }
  }, [period]);

  const loadTab = useCallback(async () => {
    try {
      if (tab === 'statements') {
        const data = await apiGet<any[]>(
          `/private/commission/statements?period=${period}&limit=200`,
        );
        setStatements(data || []);
      } else if (tab === 'payouts') {
        const [payoutData, adjustmentData] = await Promise.all([
          apiGet<any[]>(`/private/commission/payouts?period=${period}`),
          apiGet<any[]>(`/private/commission/adjustments?period=${period}`),
        ]);
        setPayouts(payoutData || []);
        setAdjustments(adjustmentData || []);
      }
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load this section'));
    }
  }, [period, tab]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const activePlans = useMemo(() => plans.filter((plan) => plan.is_active), [plans]);

  const createPlan = async () => {
    setBusy('plan');
    try {
      await apiPost('/private/commission/plans', {
        ...planForm,
        quota_amount: Number(planForm.quota_amount) || 0,
        clawback_window_days: Number(planForm.clawback_window_days) || 90,
      });
      toast.success('Commission plan created');
      setPlanModal(false);
      setPlanForm({
        name: '',
        description: '',
        basis: 'gross_revenue',
        quota_period: 'monthly',
        quota_amount: '',
        currency: 'INR',
        clawback_window_days: '90',
      });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not create the plan'));
    } finally {
      setBusy('');
    }
  };

  const markDefault = async (plan: any) => {
    setBusy(`default-${plan.id}`);
    try {
      await apiPost(`/private/commission/plans/${plan.id}/default`, { is_default: !plan.is_default });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not update the default plan'));
    } finally {
      setBusy('');
    }
  };

  const addTier = async () => {
    if (!tierModal) return;
    setBusy('tier');
    try {
      await apiPost(`/private/commission/plans/${tierModal.plan.id}/tiers`, {
        ...tierForm,
        lower_bound: Number(tierForm.lower_bound) || 0,
        upper_bound: tierForm.upper_bound.trim() === '' ? null : Number(tierForm.upper_bound),
        rate_percent: Number(tierForm.rate_percent) || 0,
        accelerator_percent: Number(tierForm.accelerator_percent) || 0,
      });
      toast.success('Commission tier added');
      setTierModal(null);
      setTierForm({ lower_bound: '', upper_bound: '', label: '', rate_percent: '', accelerator_percent: '0' });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not add the tier'));
    } finally {
      setBusy('');
    }
  };

  const removeTier = async (tierId: string) => {
    setBusy(`tier-${tierId}`);
    try {
      await apiDelete(`/private/commission/tiers/${tierId}`);
      toast.success('Tier removed');
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not remove the tier'));
    } finally {
      setBusy('');
    }
  };

  const saveQuota = async () => {
    setBusy('quota');
    try {
      await apiPost('/private/commission/quotas', {
        period,
        ...quotaForm,
        quota_amount: Number(quotaForm.quota_amount) || 0,
      });
      toast.success('Quota saved');
      setQuotaModal(false);
      setQuotaForm({ user_id: '', user_name: '', quota_amount: '', notes: '' });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not save the quota'));
    } finally {
      setBusy('');
    }
  };

  const generate = async () => {
    setBusy('generate');
    try {
      const result = await apiPost<any>('/private/commission/statements/generate', { period });
      toast.success(`${result.generated} statement(s) generated, ${result.skipped} skipped`);
      await Promise.all([loadAll(), loadTab()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not generate statements'));
    } finally {
      setBusy('');
    }
  };

  const transition = async (statement: any, status: string) => {
    setBusy(`${status}-${statement.id}`);
    try {
      await apiPost(`/private/commission/statements/${statement.id}/transition`, { status });
      toast.success(`Statement marked ${status}`);
      await Promise.all([loadAll(), loadTab()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not update the statement'));
    } finally {
      setBusy('');
    }
  };

  const openPayout = (statement: any) => {
    setPayoutForm({
      amount: String(Number(statement.net_amount) - Number(statement.paid_amount ?? 0) || statement.net_amount),
      method: 'bank_transfer',
      reference: '',
      notes: '',
    });
    setPayoutModal({ statement });
  };

  const submitPayout = async () => {
    if (!payoutModal) return;
    setBusy('payout');
    try {
      await apiPost(`/private/commission/statements/${payoutModal.statement.id}/payouts`, {
        ...payoutForm,
        amount: Number(payoutForm.amount) || 0,
      });
      toast.success('Payout recorded');
      setPayoutModal(null);
      await Promise.all([loadAll(), loadTab()]);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not record the payout'));
    } finally {
      setBusy('');
    }
  };

  const saveAdjustment = async () => {
    setBusy('adjustment');
    try {
      await apiPost('/private/commission/adjustments', {
        ...adjustmentForm,
        amount: Number(adjustmentForm.amount) || 0,
      });
      toast.success('Adjustment recorded');
      setAdjustmentModal(false);
      setAdjustmentForm({
        user_id: '',
        title: '',
        kind: 'credit',
        amount: '',
        reason: '',
        period: currentPeriod(),
      });
      await loadTab();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not record the adjustment'));
    } finally {
      setBusy('');
    }
  };

  const saveClawback = async () => {
    setBusy('clawback');
    try {
      await apiPost('/private/commission/clawbacks', {
        ...clawbackForm,
        amount: Number(clawbackForm.amount) || 0,
      });
      toast.success('Claw-back recorded');
      setClawbackModal(false);
      setClawbackForm({ user_id: '', amount: '', reason: '', period: currentPeriod() });
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not record the claw-back'));
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-text">
            <Target className="h-6 w-6" /> Sales Commission
          </h1>
          <p className="text-sm text-text-muted">
            Graduated commission ladders, per-seller quotas, period statements, claw-backs and
            payouts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="w-40"
            aria-label="Commission period"
          />
          <Button variant="outline" onClick={() => void loadAll()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Gross commission</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.gross_amount)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.statements ?? 0} statement(s) for {summary?.period ?? period}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Net payable</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.net_amount)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {money(summary?.outstanding_amount)} still outstanding
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Average attainment</p>
          <p className="mt-2 text-2xl font-bold text-text">{percent(summary?.average_attainment)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.sellers_on_quota ?? 0} of {summary?.sellers_total ?? 0} at quota
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Paid this period</p>
          <p className="mt-2 text-2xl font-bold text-text">{money(summary?.paid_amount)}</p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.approved_statements ?? 0} approved · {summary?.paid_statements ?? 0} paid
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          { key: 'overview', label: 'Attainment' },
          { key: 'plans', label: 'Plans & ladders' },
          { key: 'quotas', label: 'Quotas' },
          { key: 'statements', label: 'Statements' },
          { key: 'payouts', label: 'Payouts & adjustments' },
        ] as const).map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === entry.key
                ? 'bg-primary-500 text-white'
                : 'bg-surface-muted text-text-muted hover:text-text'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4" /> Attainment for {period}
            </CardTitle>
            <CardDescription>
              Sellers are discovered from their closed-won deals, so the view only lists people with
              business in the period.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {attainment.length === 0 ? (
              <EmptyState
                icon={<Users className="h-8 w-8 text-text-light" />}
                title="No sellers with closed business in this period"
                description="Close a deal in the CRM or choose an earlier period."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Qualifying revenue</th>
                      <th className="px-4 py-3">Quota</th>
                      <th className="px-4 py-3">Attainment</th>
                      <th className="px-4 py-3">Deals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attainment.map((row) => (
                      <tr key={row.user_id}>
                        <td className="px-4 py-3 font-medium text-text">
                          {row.user_name || row.user_id}
                        </td>
                        <td className="px-4 py-3 text-text-muted">{money(row.qualifying_amount)}</td>
                        <td className="px-4 py-3 text-text-muted">{money(row.quota_amount)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={ATTAIN_TONE(Number(row.attainment_percent))}>
                            {percent(row.attainment_percent)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-text-muted">{row.deals_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setPlanModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New plan
            </Button>
          </div>
          {plans.length === 0 ? (
            <EmptyState
              icon={<Percent className="h-8 w-8 text-text-light" />}
              title="No commission plans yet"
              description="Create a plan, then add graduated tiers such as 0-100% at 5% and 100%+ at 8%."
              action={{ label: 'New plan', onClick: () => setPlanModal(true) }}
            />
          ) : (
            plans.map((plan) => (
              <Card key={plan.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      {plan.name}
                      {plan.is_default && <Badge variant="success">Default</Badge>}
                      {!plan.is_active && <Badge variant="default">Inactive</Badge>}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTierForm({
                            lower_bound: plan.tiers?.length ? String(plan.tiers[plan.tiers.length - 1].upper_bound ?? 100) : '0',
                            upper_bound: '',
                            label: '',
                            rate_percent: '',
                            accelerator_percent: '0',
                          });
                          setTierModal({ plan: { ...plan, tiers: plan.tiers ?? [] } });
                        }}
                        disabled={busy === 'tier'}
                      >
                        Add tier
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={busy === `default-${plan.id}`}
                        onClick={() => void markDefault(plan)}
                      >
                        {plan.is_default ? 'Unset default' : 'Make default'}
                      </Button>
                    </div>
                  </CardTitle>
                  <CardDescription>
                    {BASIS_LABEL[plan.basis] ?? plan.basis} · quota {money(plan.quota_amount)} per{' '}
                    {PERIOD_OPTIONS.find((option) => option.value === plan.quota_period)?.label?.toLowerCase() ??
                      plan.quota_period}{' '}
                    · claw-back window {plan.clawback_window_days} day(s)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.description && <p className="text-sm text-text-muted">{plan.description}</p>}
                  {!plan.tiers || plan.tiers.length === 0 ? (
                    <EmptyState
                      icon={<Percent className="h-6 w-6 text-text-light" />}
                      title="No tiers yet"
                      description="Add at least one tier before generating statements."
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table className="min-w-full divide-y divide-border text-sm">
                        <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                          <tr>
                            <th className="px-4 py-3">Attainment band</th>
                            <th className="px-4 py-3">Label</th>
                            <th className="px-4 py-3">Rate</th>
                            <th className="px-4 py-3">Accelerator</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plan.tiers.map((tier: any) => (
                            <tr key={tier.id}>
                              <td className="px-4 py-3 text-text">
                                {percent(tier.lower_bound)} –{' '}
                                {tier.upper_bound === null || tier.upper_bound === undefined
                                  ? 'uncapped'
                                  : percent(tier.upper_bound)}
                              </td>
                              <td className="px-4 py-3 text-text-muted">{tier.label || '—'}</td>
                              <td className="px-4 py-3 text-text-muted">{percent(tier.rate_percent)}</td>
                              <td className="px-4 py-3 text-text-muted">
                                {percent(tier.accelerator_percent)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  isLoading={busy === `tier-${tier.id}`}
                                  onClick={() => void removeTier(tier.id)}
                                  leftIcon={<Trash2 className="h-4 w-4" />}
                                >
                                  Remove
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'quotas' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Quotas for {period}</span>
              <Button onClick={() => setQuotaModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Set quota
              </Button>
            </CardTitle>
            <CardDescription>
              A seller without an explicit quota row inherits the default plan&rsquo;s quota.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {quotas.length === 0 ? (
              <EmptyState
                icon={<Target className="h-8 w-8 text-text-light" />}
                title="No quota overrides"
                description="Every seller is currently measured against the default plan quota."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Quota</th>
                      <th className="px-4 py-3">Plan override</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotas.map((quota) => (
                      <tr key={quota.id}>
                        <td className="px-4 py-3 text-text">{quota.user_name || quota.user_id}</td>
                        <td className="px-4 py-3 text-text-muted">{money(quota.quota_amount)}</td>
                        <td className="px-4 py-3 text-text-muted">
                          {quota.plan_id ? 'Custom plan' : 'Default'}
                        </td>
                        <td className="px-4 py-3 text-text-muted">{quota.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'statements' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Statements for {period}</span>
              <Button
                onClick={() => void generate()}
                isLoading={busy === 'generate'}
                leftIcon={<Play className="h-4 w-4" />}
              >
                Generate statements
              </Button>
            </CardTitle>
            <CardDescription>
              Statements already approved, paid or cancelled are never recalculated by a re-run.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {statements.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-8 w-8 text-text-light" />}
                title="No statements yet"
                description="Generate statements for the selected period to create draft payouts."
                action={{ label: 'Generate statements', onClick: () => void generate() }}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Attainment</th>
                      <th className="px-4 py-3">Gross</th>
                      <th className="px-4 py-3">Adjust.</th>
                      <th className="px-4 py-3">Claw-back</th>
                      <th className="px-4 py-3">Net</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statements.map((statement) => (
                      <tr key={statement.id}>
                        <td className="px-4 py-3 font-medium text-text">
                          {statement.user_name || statement.user_id}
                        </td>
                        <td className="px-4 py-3 text-text-muted">{statement.plan_name}</td>
                        <td className="px-4 py-3">
                          <Badge variant={ATTAIN_TONE(Number(statement.attainment_percent))}>
                            {percent(statement.attainment_percent)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-text-muted">{money(statement.gross_amount)}</td>
                        <td className="px-4 py-3 text-text-muted">
                          {money(statement.adjustment_amount)}
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {money(statement.clawback_amount)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-text">{money(statement.net_amount)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_TONE(statement.status)}>{statement.status}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            {statement.status === 'draft' && (
                              <Button
                                size="sm"
                                variant="outline"
                                isLoading={busy === `approved-${statement.id}`}
                                onClick={() => void transition(statement, 'approved')}
                                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                              >
                                Approve
                              </Button>
                            )}
                            {statement.status === 'approved' && (
                              <Button size="sm" onClick={() => openPayout(statement)}>
                                Pay
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'payouts' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                <span>Adjustments & claw-backs</span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setAdjustmentModal(true)}
                    leftIcon={<Plus className="h-4 w-4" />}
                  >
                    Adjustment
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setClawbackModal(true)}
                    leftIcon={<RotateCcw className="h-4 w-4" />}
                  >
                    Claw-back
                  </Button>
                </div>
              </CardTitle>
              <CardDescription>
                Adjustments are credits or debits applied when the next statement for that period is
                generated.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {adjustments.length === 0 ? (
                <EmptyState
                  icon={<Award className="h-8 w-8 text-text-light" />}
                  title="No adjustments"
                  description="Record a sign-on bonus, spiff or correction to fine-tune a statement."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-3">Seller</th>
                        <th className="px-4 py-3">Kind</th>
                        <th className="px-4 py-3">Title</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adjustments.map((adjustment) => (
                        <tr key={adjustment.id}>
                          <td className="px-4 py-3 text-text">{adjustment.user_id}</td>
                          <td className="px-4 py-3">
                            <Badge variant={adjustment.kind === 'credit' ? 'success' : 'danger'}>
                              {adjustment.kind}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-text-muted">{adjustment.title}</td>
                          <td className="px-4 py-3 text-text-muted">{money(adjustment.amount)}</td>
                          <td className="px-4 py-3 text-text-muted">{adjustment.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payouts for {period}</CardTitle>
              <CardDescription>
                A statement can be paid in instalments; the outstanding amount is derived from its
                payouts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {payouts.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="h-8 w-8 text-text-light" />}
                  title="No payouts recorded"
                  description="Approve a statement and then record its payment."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-3">Seller</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3">Reference</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payouts.map((payout) => (
                        <tr key={payout.id}>
                          <td className="px-4 py-3 text-text">{payout.user_id}</td>
                          <td className="px-4 py-3 text-text-muted">{payout.method}</td>
                          <td className="px-4 py-3 text-text-muted">{payout.reference || '—'}</td>
                          <td className="px-4 py-3 text-text-muted">{money(payout.amount)}</td>
                          <td className="px-4 py-3 text-text-muted">
                            {payout.paid_at ? new Date(payout.paid_at).toLocaleDateString('en-IN') : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        isOpen={planModal}
        onClose={() => setPlanModal(false)}
        title="New commission plan"
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void createPlan();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Plan name *</label>
            <Input
              required
              value={planForm.name}
              onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })}
              placeholder="FY27 Enterprise Sales"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Revenue basis *</label>
            <Select
              value={planForm.basis}
              onChange={(event) => setPlanForm({ ...planForm, basis: event.target.value })}
              options={BASIS_OPTIONS}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Quota period</label>
              <Select
                value={planForm.quota_period}
                onChange={(event) => setPlanForm({ ...planForm, quota_period: event.target.value })}
                options={PERIOD_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Quota amount</label>
              <Input
                type="number"
                min={0}
                value={planForm.quota_amount}
                onChange={(event) => setPlanForm({ ...planForm, quota_amount: event.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Currency</label>
              <Input
                value={planForm.currency}
                maxLength={10}
                onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Claw-back window (days)</label>
              <Input
                type="number"
                min={0}
                max={730}
                value={planForm.clawback_window_days}
                onChange={(event) =>
                  setPlanForm({ ...planForm, clawback_window_days: event.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Description</label>
            <Textarea
              rows={3}
              value={planForm.description}
              onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setPlanModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'plan'}>
              Create plan
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={tierModal !== null}
        onClose={() => setTierModal(null)}
        title={`Add tier to ${tierModal?.plan?.name ?? ''}`}
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void addTier();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">From attainment % *</label>
              <Input
                required
                type="number"
                min={0}
                value={tierForm.lower_bound}
                onChange={(event) => setTierForm({ ...tierForm, lower_bound: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">To attainment %</label>
              <Input
                type="number"
                min={0}
                placeholder="Leave empty for uncapped"
                value={tierForm.upper_bound}
                onChange={(event) => setTierForm({ ...tierForm, upper_bound: event.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Rate % *</label>
              <Input
                required
                type="number"
                min={0}
                max={100}
                value={tierForm.rate_percent}
                onChange={(event) => setTierForm({ ...tierForm, rate_percent: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Accelerator %</label>
              <Input
                type="number"
                min={0}
                value={tierForm.accelerator_percent}
                onChange={(event) =>
                  setTierForm({ ...tierForm, accelerator_percent: event.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Label</label>
            <Input
              value={tierForm.label}
              placeholder="Stretch"
              onChange={(event) => setTierForm({ ...tierForm, label: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setTierModal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'tier'}>
              Add tier
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={quotaModal}
        onClose={() => setQuotaModal(false)}
        title={`Quota for ${period}`}
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void saveQuota();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Seller user id *</label>
            <Input
              required
              value={quotaForm.user_id}
              onChange={(event) => setQuotaForm({ ...quotaForm, user_id: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Seller name</label>
            <Input
              value={quotaForm.user_name}
              onChange={(event) => setQuotaForm({ ...quotaForm, user_name: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Quota amount *</label>
            <Input
              required
              type="number"
              min={0}
              value={quotaForm.quota_amount}
              onChange={(event) => setQuotaForm({ ...quotaForm, quota_amount: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={2}
              value={quotaForm.notes}
              onChange={(event) => setQuotaForm({ ...quotaForm, notes: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setQuotaModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'quota'}>
              Save quota
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={adjustmentModal}
        onClose={() => setAdjustmentModal(false)}
        title="New commission adjustment"
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void saveAdjustment();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Seller user id *</label>
            <Input
              required
              value={adjustmentForm.user_id}
              onChange={(event) => setAdjustmentForm({ ...adjustmentForm, user_id: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Title *</label>
            <Input
              required
              value={adjustmentForm.title}
              onChange={(event) => setAdjustmentForm({ ...adjustmentForm, title: event.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Kind</label>
              <Select
                value={adjustmentForm.kind}
                onChange={(event) => setAdjustmentForm({ ...adjustmentForm, kind: event.target.value })}
                options={[
                  { value: 'credit', label: 'Credit (increase)' },
                  { value: 'debit', label: 'Debit (decrease)' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Amount *</label>
              <Input
                required
                type="number"
                min={0}
                step="0.01"
                value={adjustmentForm.amount}
                onChange={(event) => setAdjustmentForm({ ...adjustmentForm, amount: event.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Period</label>
            <Input
              type="month"
              value={adjustmentForm.period}
              onChange={(event) => setAdjustmentForm({ ...adjustmentForm, period: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Reason</label>
            <Textarea
              rows={2}
              value={adjustmentForm.reason}
              onChange={(event) => setAdjustmentForm({ ...adjustmentForm, reason: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setAdjustmentModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'adjustment'}>
              Record adjustment
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={clawbackModal}
        onClose={() => setClawbackModal(false)}
        title="New claw-back"
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void saveClawback();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Seller user id *</label>
            <Input
              required
              value={clawbackForm.user_id}
              onChange={(event) => setClawbackForm({ ...clawbackForm, user_id: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Amount *</label>
            <Input
              required
              type="number"
              min={0}
              step="0.01"
              value={clawbackForm.amount}
              onChange={(event) => setClawbackForm({ ...clawbackForm, amount: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Period</label>
            <Input
              type="month"
              value={clawbackForm.period}
              onChange={(event) => setClawbackForm({ ...clawbackForm, period: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Reason *</label>
            <Textarea
              required
              rows={2}
              value={clawbackForm.reason}
              onChange={(event) => setClawbackForm({ ...clawbackForm, reason: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setClawbackModal(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'clawback'}>
              Record claw-back
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={payoutModal !== null}
        onClose={() => setPayoutModal(null)}
        title={`Payout for ${payoutModal?.statement?.user_name ?? ''}`}
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submitPayout();
          }}
        >
          <div className="rounded-xl border border-border bg-surface-muted p-3 text-sm text-text-muted">
            Outstanding net amount {money(payoutModal?.statement?.net_amount)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Amount *</label>
              <Input
                required
                type="number"
                min={0}
                step="0.01"
                value={payoutForm.amount}
                onChange={(event) => setPayoutForm({ ...payoutForm, amount: event.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Method</label>
              <Select
                value={payoutForm.method}
                onChange={(event) => setPayoutForm({ ...payoutForm, method: event.target.value })}
                options={METHOD_OPTIONS}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Reference</label>
            <Input
              value={payoutForm.reference}
              onChange={(event) => setPayoutForm({ ...payoutForm, reference: event.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={2}
              value={payoutForm.notes}
              onChange={(event) => setPayoutForm({ ...payoutForm, notes: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setPayoutModal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'payout'}>
              Record payout
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}