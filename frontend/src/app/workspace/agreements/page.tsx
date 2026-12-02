'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  FileSignature,
  CalendarClock,
  ClipboardList,
  GitPullRequestArrow,
  RefreshCw,
  Plus,
  CheckCircle2,
  XCircle,
  Archive,
  PenLine,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const AGREEMENT_TYPES = [
  'supply',
  'non_disclosure',
  'service',
  'distribution',
  'manufacturing',
  'framework',
  'lease',
  'other',
];

const AGREEMENT_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'active',
  'expired',
  'terminated',
];

const PARTIES = ['supplier', 'customer', 'partner', 'internal'];

const OBLIGATION_STATUSES = ['pending', 'in_progress', 'met', 'overdue', 'waived'];

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'> = {
  draft: 'default',
  in_review: 'info',
  approved: 'success',
  active: 'success',
  expired: 'danger',
  terminated: 'danger',
  pending: 'warning',
  in_progress: 'info',
  met: 'success',
  overdue: 'danger',
  waived: 'default',
};

const money = (value: number, currency = 'INR'): string =>
  `${currency === 'INR' ? '₹' : `${currency} `}${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

const dateLabel = (value?: string | null): string => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Next lifecycle steps available from a status. */
const NEXT_STATUS: Record<string, string[]> = {
  draft: ['in_review', 'terminated'],
  in_review: ['approved', 'draft', 'terminated'],
  approved: ['active', 'terminated'],
  active: ['expired', 'terminated'],
  expired: [],
  terminated: [],
};

export default function AgreementsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<any>(null);
  const [obligations, setObligations] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<'agreements' | 'obligations' | 'calendar' | 'templates'>('agreements');

  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    agreement_type: 'supply',
    counterparty_role: 'supplier',
    counterparty_name: '',
    counterparty_email: '',
    template_id: '',
    start_date: '',
    end_date: '',
    notice_period_days: '30',
    auto_renew: false,
    contract_value: '0',
    currency: 'INR',
    payment_terms_days: '30',
    governing_law: '',
    description: '',
  });

  const [obligationForm, setObligationForm] = useState({
    agreement_id: '',
    title: '',
    description: '',
    party: 'internal',
    due_date: '',
    recurrence: 'once',
    penalty_amount: '0',
  });
  const [obligationOpen, setObligationOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryData, agreementData, calendarData, obligationData, templateData] =
        await Promise.all([
          apiGet<any>('/private/clm/summary'),
          apiGet<any>('/private/clm/agreements', {
            limit: 100,
            ...(statusFilter ? { status: statusFilter } : {}),
          }),
          apiGet<any>('/private/clm/calendar', { days: 90 }),
          apiGet<any>('/private/clm/obligations', { limit: 100 }),
          apiGet<any>('/private/clm/templates', { limit: 100 }),
        ]);
      setSummary(summaryData);
      setAgreements(agreementData?.items || []);
      setCalendar(calendarData);
      setObligations(obligationData?.items || []);
      setTemplates(templateData?.items || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load contracts'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openDetail = async (agreement: any) => {
    setSelected(agreement);
    setDetail(null);
    try {
      const full = await apiGet<any>(`/private/clm/agreements/${agreement.id}`);
      setDetail(full);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not load the agreement'));
    }
  };

  const createAgreement = async () => {
    setBusy('create');
    try {
      await apiPost('/private/clm/agreements', {
        ...form,
        template_id: form.template_id || undefined,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
        notice_period_days: Number(form.notice_period_days) || 0,
        contract_value: Number(form.contract_value) || 0,
        payment_terms_days: Number(form.payment_terms_days) || 0,
      });
      toast.success('Agreement created');
      setCreateOpen(false);
      setForm({
        title: '',
        agreement_type: 'supply',
        counterparty_role: 'supplier',
        counterparty_name: '',
        counterparty_email: '',
        template_id: '',
        start_date: '',
        end_date: '',
        notice_period_days: '30',
        auto_renew: false,
        contract_value: '0',
        currency: 'INR',
        payment_terms_days: '30',
        governing_law: '',
        description: '',
      });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not create the agreement'));
    } finally {
      setBusy('');
    }
  };

  const transition = async (agreement: any, status: string, reason?: string) => {
    setBusy(`transition-${agreement.id}`);
    try {
      await apiPost(`/private/clm/agreements/${agreement.id}/status`, {
        status,
        ...(reason ? { reason } : {}),
      });
      toast.success(`Agreement moved to ${status.replace('_', ' ')}`);
      await loadAll();
      if (selected?.id === agreement.id) await openDetail(agreement);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not change the status'));
    } finally {
      setBusy('');
    }
  };

  const decideApproval = async (agreement: any, step: any, decision: 'approve' | 'reject') => {
    try {
      await apiPost(`/private/clm/agreements/${agreement.id}/approvals/${step.id}`, {
        decision,
      });
      toast.success(decision === 'approve' ? 'Step approved' : 'Step rejected');
      await loadAll();
      await openDetail(agreement);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not record the decision'));
    }
  };

  const updateObligation = async (obligation: any, status: string) => {
    try {
      await apiPatch(`/private/clm/obligations/${obligation.id}`, { status });
      toast.success(`Obligation marked ${status.replace('_', ' ')}`);
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not update the obligation'));
    }
  };

  const createObligation = async () => {
    setBusy('obligation');
    try {
      await apiPost('/private/clm/obligations', {
        ...obligationForm,
        penalty_amount: Number(obligationForm.penalty_amount) || 0,
      });
      toast.success('Obligation added');
      setObligationOpen(false);
      setObligationForm({
        agreement_id: '',
        title: '',
        description: '',
        party: 'internal',
        due_date: '',
        recurrence: 'once',
        penalty_amount: '0',
      });
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not add the obligation'));
    } finally {
      setBusy('');
    }
  };

  const createTemplate = async () => {
    const name = window.prompt('Template name');
    if (!name) return;
    setBusy('template');
    try {
      await apiPost('/private/clm/templates', { name });
      toast.success('Template created');
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not create the template'));
    } finally {
      setBusy('');
    }
  };

  const archiveTemplate = async (template: any) => {
    try {
      await apiPost(`/private/clm/templates/${template.id}/archive`);
      toast.success('Template archived');
      await loadAll();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not archive the template'));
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
          <h1 className="text-2xl font-bold text-text">Agreements</h1>
          <p className="text-sm text-text-muted">
            Contract lifecycle: templates, approvals, amendments, obligations and the renewal
            calendar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void loadAll()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
          <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New agreement
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Agreements</p>
          <p className="mt-2 text-2xl font-bold text-text">
            {summary?.agreements?.total ?? 0}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.agreements?.by_status?.active ?? 0} active ·{' '}
            {summary?.agreements?.by_status?.in_review ?? 0} in review
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Committed value</p>
          <p className="mt-2 text-2xl font-bold text-text">
            {money(summary?.committed_value ?? 0)}
          </p>
          <p className="mt-1 text-xs text-text-muted">Across active agreements</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Obligations</p>
          <p className="mt-2 text-2xl font-bold text-text">{summary?.obligations?.total ?? 0}</p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.obligations?.by_status?.overdue ?? 0} overdue ·{' '}
            {summary?.obligations?.by_status?.pending ?? 0} pending
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-text-muted">Approvals</p>
          <p className="mt-2 text-2xl font-bold text-text">{summary?.pending_approvals ?? 0}</p>
          <p className="mt-1 text-xs text-text-muted">
            {summary?.amendments ?? 0} amendment(s) recorded
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['agreements', 'obligations', 'calendar', 'templates'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === key
                ? 'bg-primary-500 text-white'
                : 'bg-surface-muted text-text-muted hover:text-text'
            }`}
          >
            {key === 'agreements'
              ? 'Agreements'
              : key === 'obligations'
                ? 'Obligations'
                : key === 'calendar'
                  ? 'Renewal calendar'
                  : 'Templates'}
          </button>
        ))}
      </div>

      {tab === 'agreements' && (
        <Card>
          <CardHeader>
            <CardTitle>Agreement register</CardTitle>
            <CardDescription>
              Move an agreement through its lifecycle: draft → review → approved → active.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 max-w-xs">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All statuses' },
                  ...AGREEMENT_STATUSES.map((status) => ({
                    value: status,
                    label: status.replace('_', ' '),
                  })),
                ]}
              />
            </div>
            {agreements.length === 0 ? (
              <EmptyState
                icon={<FileSignature className="h-8 w-8 text-text-light" />}
                title="No agreements yet"
                description="Raise an agreement from a template to start tracking the commercial terms."
                action={{ label: 'New agreement', onClick: () => setCreateOpen(true) }}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Agreement</th>
                      <th className="px-4 py-3">Counterparty</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Value</th>
                      <th className="px-4 py-3">Ends</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agreements.map((agreement) => (
                      <tr key={agreement.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-text">{agreement.title}</p>
                          <p className="text-xs text-text-muted">
                            {agreement.agreement_number} · {agreement.agreement_type}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {agreement.counterparty_name || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_TONE[agreement.status] || 'default'}>
                            {agreement.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {money(agreement.contract_value, agreement.currency)}
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {dateLabel(agreement.end_date)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void openDetail(agreement)}
                              leftIcon={<PenLine className="h-4 w-4" />}
                            >
                              Open
                            </Button>
                            {NEXT_STATUS[agreement.status]?.slice(0, 2).map((next) => (
                              <Button
                                key={next}
                                size="sm"
                                variant="ghost"
                                onClick={() => void transition(agreement, next)}
                                isLoading={busy === `transition-${agreement.id}`}
                              >
                                {next === 'in_review'
                                  ? 'Submit'
                                  : next === 'active'
                                    ? 'Activate'
                                    : next === 'approved'
                                      ? 'Approve'
                                      : next === 'draft'
                                        ? 'Send back'
                                        : 'Terminate'}
                              </Button>
                            ))}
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

      {tab === 'obligations' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4" /> Obligation register
              </span>
              <Button
                size="sm"
                onClick={() => setObligationOpen(true)}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add obligation
              </Button>
            </CardTitle>
            <CardDescription>
              What each side owes under an agreement, with due dates and evidence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {obligations.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="h-8 w-8 text-text-light" />}
                title="No obligations tracked"
                description="Add the delivery, payment or reporting commitments of an agreement."
                action={{ label: 'Add obligation', onClick: () => setObligationOpen(true) }}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                    <tr>
                      <th className="px-4 py-3">Obligation</th>
                      <th className="px-4 py-3">Party</th>
                      <th className="px-4 py-3">Due</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {obligations.map((obligation) => (
                      <tr key={obligation.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-text">{obligation.title}</p>
                          <p className="text-xs text-text-muted">
                            {obligation.recurrence} · {obligation.owner_name || 'Unassigned'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-text-muted capitalize">
                          {obligation.party}
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {dateLabel(obligation.due_date)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_TONE[obligation.status] || 'default'}>
                            {obligation.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Select
                            value={obligation.status}
                            onChange={(e) => void updateObligation(obligation, e.target.value)}
                            options={OBLIGATION_STATUSES.map((status) => ({
                              value: status,
                              label: status.replace('_', ' '),
                            }))}
                            className="min-w-[150px]"
                          />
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

      {tab === 'calendar' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4" /> Expiring soon
              </CardTitle>
              <CardDescription>
                Agreements reaching their end date inside the notice window.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(calendar?.expiring || []).length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-8 w-8 text-text-light" />}
                  title="Nothing expiring soon"
                  description="No agreement reaches its end date in the next 90 days."
                />
              ) : (
                <div className="space-y-3">
                  {calendar.expiring.map((agreement: any) => (
                    <div key={agreement.id} className="rounded-xl border border-border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-text">{agreement.title}</p>
                          <p className="text-xs text-text-muted">
                            {agreement.counterparty_name || 'Counterparty not set'} · ends{' '}
                            {dateLabel(agreement.end_date)}
                          </p>
                        </div>
                        <Badge
                          variant={
                            (agreement.days_remaining ?? 999) <= 30 ? 'danger' : 'warning'
                          }
                        >
                          {agreement.days_remaining ?? '—'} days
                        </Badge>
                      </div>
                      {agreement.auto_renew && (
                        <p className="mt-2 text-xs text-text-muted">
                          Auto-renews — give notice before {dateLabel(agreement.end_date)}.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4" /> Due obligations
              </CardTitle>
              <CardDescription>Obligations that are due or already overdue.</CardDescription>
            </CardHeader>
            <CardContent>
              {(calendar?.due_obligations || []).length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-8 w-8 text-text-light" />}
                  title="Nothing due"
                  description="No obligation is due or overdue right now."
                />
              ) : (
                <div className="space-y-3">
                  {calendar.due_obligations.map((obligation: any) => (
                    <div key={obligation.id} className="rounded-xl border border-border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-text">{obligation.title}</p>
                          <p className="text-xs text-text-muted">
                            {obligation.party} · due {dateLabel(obligation.due_date)}
                          </p>
                        </div>
                        <Badge variant={STATUS_TONE[obligation.status] || 'warning'}>
                          {obligation.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'templates' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileSignature className="h-4 w-4" /> Agreement templates
              </span>
              <Button
                size="sm"
                onClick={() => void createTemplate()}
                isLoading={busy === 'template'}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add template
              </Button>
            </CardTitle>
            <CardDescription>
              Reusable clause libraries and default commercial terms.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {templates.length === 0 ? (
              <EmptyState
                icon={<FileSignature className="h-8 w-8 text-text-light" />}
                title="No templates yet"
                description="Create a template to raise agreements consistently across the workspace."
                action={{ label: 'Add template', onClick: () => void createTemplate() }}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {templates.map((template) => (
                  <div key={template.id} className="rounded-xl border border-border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-text">{template.name}</p>
                        <p className="text-xs text-text-muted capitalize">
                          {template.agreement_type}
                        </p>
                      </div>
                      <Badge variant={template.is_active ? 'success' : 'default'}>
                        {template.is_active ? 'Active' : 'Archived'}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-text-muted">
                      {template.clauses?.length || 0} clause(s) · {template.default_term_days} day
                      term · {template.default_payment_terms_days} day payment terms
                    </p>
                    {template.is_active && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="mt-3"
                        onClick={() => void archiveTemplate(template)}
                        leftIcon={<Archive className="h-4 w-4" />}
                      >
                        Archive
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New agreement"
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void createAgreement();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Title *</label>
            <Input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Annual supply agreement — precision components"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Type</label>
              <Select
                value={form.agreement_type}
                onChange={(e) => setForm({ ...form, agreement_type: e.target.value })}
                options={AGREEMENT_TYPES.map((type) => ({ value: type, label: type }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Counterparty role</label>
              <Select
                value={form.counterparty_role}
                onChange={(e) => setForm({ ...form, counterparty_role: e.target.value })}
                options={PARTIES.map((party) => ({ value: party, label: party }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Counterparty name</label>
              <Input
                value={form.counterparty_name}
                onChange={(e) => setForm({ ...form, counterparty_name: e.target.value })}
                placeholder="Supplier legal name"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Counterparty email</label>
              <Input
                type="email"
                value={form.counterparty_email}
                onChange={(e) => setForm({ ...form, counterparty_email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Template</label>
              <Select
                value={form.template_id}
                onChange={(e) => setForm({ ...form, template_id: e.target.value })}
                options={[
                  { value: '', label: 'No template' },
                  ...templates
                    .filter((template) => template.is_active)
                    .map((template) => ({ value: template.id, label: template.name })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Governing law</label>
              <Input
                value={form.governing_law}
                onChange={(e) => setForm({ ...form, governing_law: e.target.value })}
                placeholder="India"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Start date</label>
              <Input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">End date</label>
              <Input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Contract value</label>
              <Input
                type="number"
                min={0}
                value={form.contract_value}
                onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Payment terms (days)</label>
              <Input
                type="number"
                min={0}
                value={form.payment_terms_days}
                onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Notice period (days)</label>
              <Input
                type="number"
                min={0}
                value={form.notice_period_days}
                onChange={(e) => setForm({ ...form, notice_period_days: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Description</label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Scope, commercial context and expectations"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'create'}>
              Create agreement
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={obligationOpen}
        onClose={() => setObligationOpen(false)}
        title="Add obligation"
        size="md"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void createObligation();
          }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Agreement *</label>
            <Select
              required
              value={obligationForm.agreement_id}
              onChange={(e) =>
                setObligationForm({ ...obligationForm, agreement_id: e.target.value })
              }
              options={agreements.map((agreement) => ({
                value: agreement.id,
                label: `${agreement.agreement_number} · ${agreement.title}`,
              }))}
              placeholder="Select an agreement"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Obligation *</label>
            <Input
              required
              value={obligationForm.title}
              onChange={(e) => setObligationForm({ ...obligationForm, title: e.target.value })}
              placeholder="Deliver 4 quarterly tooling kits"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Owned by</label>
              <Select
                value={obligationForm.party}
                onChange={(e) => setObligationForm({ ...obligationForm, party: e.target.value })}
                options={PARTIES.map((party) => ({ value: party, label: party }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Due date</label>
              <Input
                type="date"
                value={obligationForm.due_date}
                onChange={(e) => setObligationForm({ ...obligationForm, due_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Recurrence</label>
              <Select
                value={obligationForm.recurrence}
                onChange={(e) =>
                  setObligationForm({ ...obligationForm, recurrence: e.target.value })
                }
                options={[
                  { value: 'once', label: 'Once' },
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'quarterly', label: 'Quarterly' },
                  { value: 'yearly', label: 'Yearly' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Penalty amount</label>
              <Input
                type="number"
                min={0}
                value={obligationForm.penalty_amount}
                onChange={(e) =>
                  setObligationForm({ ...obligationForm, penalty_amount: e.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Description</label>
            <Textarea
              rows={2}
              value={obligationForm.description}
              onChange={(e) =>
                setObligationForm({ ...obligationForm, description: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setObligationOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy === 'obligation'}>
              Add obligation
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          setDetail(null);
        }}
        title={selected?.title || 'Agreement'}
        size="lg"
      >
        {detail ? (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-muted">Number</p>
                <p className="text-sm font-semibold text-text">{detail.agreement_number}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-muted">Counterparty</p>
                <p className="text-sm font-semibold text-text">
                  {detail.counterparty_name || '—'}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-muted">Value</p>
                <p className="text-sm font-semibold text-text">
                  {money(detail.contract_value, detail.currency)}
                </p>
              </div>
            </div>

            {Array.isArray(detail.approvals) && detail.approvals.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-text">
                  <GitPullRequestArrow className="h-4 w-4" /> Approval chain
                </p>
                <div className="space-y-2">
                  {detail.approvals.map((step: any) => (
                    <div
                      key={step.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-text">
                          {step.step_order}. {step.label}
                        </p>
                        <p className="text-xs text-text-muted">
                          {step.status}
                          {step.decided_by_name ? ` by ${step.decided_by_name}` : ''}
                        </p>
                      </div>
                      {step.status === 'pending' && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void decideApproval(detail, step, 'reject')}
                            leftIcon={<XCircle className="h-4 w-4" />}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => void decideApproval(detail, step, 'approve')}
                            leftIcon={<CheckCircle2 className="h-4 w-4" />}
                          >
                            Approve
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(detail.obligations) && detail.obligations.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-text">
                  <ClipboardList className="h-4 w-4" /> Obligations
                </p>
                <div className="space-y-2">
                  {detail.obligations.map((obligation: any) => (
                    <div
                      key={obligation.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-text">{obligation.title}</p>
                        <p className="text-xs text-text-muted">
                          {obligation.party} · due {dateLabel(obligation.due_date)}
                        </p>
                      </div>
                      <Badge variant={STATUS_TONE[obligation.status] || 'default'}>
                        {obligation.status.replace('_', ' ')}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(detail.amendments) && detail.amendments.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-text">Amendment history</p>
                <div className="space-y-2">
                  {detail.amendments.map((amendment: any) => (
                    <div key={amendment.id} className="rounded-lg border border-border p-3">
                      <p className="text-sm font-medium text-text">
                        #{amendment.amendment_number} · {amendment.summary}
                      </p>
                      <p className="text-xs text-text-muted">
                        {amendment.created_by_name || 'System'} ·{' '}
                        {new Date(amendment.created_at).toLocaleDateString('en-IN')} ·{' '}
                        {Object.keys(amendment.changes || {}).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <Skeleton className="h-48" />
        )}
      </Modal>
    </div>
  );
}
