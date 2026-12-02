'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CalendarClock,
  CircleDollarSign,
  FileSpreadsheet,
  Landmark,
  Plus,
  RefreshCw,
  Scissors,
  ShieldCheck,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'leases' | 'payments' | 'schedules' | 'events';
type Action = 'lease' | 'activate' | 'remeasure' | 'terminate' | 'pay' | 'waive' | 'post' | 'detail';

const FREQUENCIES = ['monthly', 'quarterly', 'annual'];
const today = () => new Date().toISOString().slice(0, 10);

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const tone = (status: string): any => {
  if (['active', 'paid', 'posted', 'remeasured'].includes(status)) return 'default';
  if (['draft', 'scheduled'].includes(status)) return 'secondary';
  if (['waived'].includes(status)) return 'outline';
  return 'destructive';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  lessor_name: '',
  asset_description: '',
  start_date: today(),
  end_date: '',
  payment_amount: '0',
  payment_frequency: 'monthly',
  annual_discount_rate_pct: '10',
  initial_direct_costs: '0',
  restoration_cost: '0',
  fair_value: '0',
  useful_life_months: '60',
  low_value: 'false',
  currency: 'INR',
  notes: '',
  payment_reference: '',
  payment_amount_remeasure: '0',
  rate_remeasure: '10',
  end_date_remeasure: '',
});

export default function LeasesPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [leases, setLeases] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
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
      const [d, l, e] = await Promise.all([
        apiGet<any>('/private/leases/dashboard'),
        apiGet<any>('/private/leases/leases'),
        apiGet<any[]>('/private/leases/events'),
      ]);
      setDashboard(d);
      setLeases(l?.items || []);
      setEvents(e || []);
      if (l?.items?.length) {
        const detail = await apiGet<any>(`/private/leases/leases/${l.items[0].id}`);
        setPayments(detail.payments || []);
        setSchedules(detail.schedules || []);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load lease data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = async (id: string) => {
    const detail = await apiGet<any>(`/private/leases/leases/${id}`);
    setSelected(detail);
    setPayments(detail.payments || []);
    setSchedules(detail.schedules || []);
  };

  const open = async (next: Action, id = '', leaseId = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSelected(null);
    setSaving(false);
    if (next === 'detail' || next === 'remeasure' || next === 'terminate') {
      try {
        await loadDetail(leaseId || id);
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load lease'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'lease': {
          const end = new Date(form.start_date);
          end.setMonth(end.getMonth() + 36);
          await apiPost('/private/leases/leases', {
            code: form.code,
            lessor_name: form.lessor_name,
            asset_description: form.asset_description,
            start_date: form.start_date,
            end_date: form.end_date || end.toISOString().slice(0, 10),
            payment_amount: Number(form.payment_amount),
            payment_frequency: form.payment_frequency,
            annual_discount_rate_pct: Number(form.annual_discount_rate_pct),
            initial_direct_costs: Number(form.initial_direct_costs),
            restoration_cost: Number(form.restoration_cost),
            fair_value: Number(form.fair_value),
            useful_life_months: Number(form.useful_life_months),
            low_value: form.low_value === 'true',
            currency: form.currency,
            notes: form.notes || undefined,
          });
          break;
        }
        case 'activate':
          await apiPost(`/private/leases/leases/${targetId}/activate`, {});
          break;
        case 'remeasure':
          await apiPost(`/private/leases/leases/${targetId}/remeasure`, {
            payment_amount: Number(form.payment_amount_remeasure),
            annual_discount_rate_pct: Number(form.rate_remeasure),
            end_date: form.end_date_remeasure || undefined,
          });
          break;
        case 'terminate':
          await apiPost(`/private/leases/leases/${targetId}/terminate`, {
            notes: form.notes || undefined,
          });
          break;
        case 'pay':
          await apiPost(`/private/leases/payments/${targetId}/pay`, {
            payment_reference: form.payment_reference || undefined,
          });
          break;
        case 'waive':
          await apiPost(`/private/leases/payments/${targetId}/waive`, {});
          break;
        case 'post':
          await apiPost(`/private/leases/schedule/${targetId}/post`, {});
          break;
        case 'detail':
          break;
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

  const leaseName = (id: string) =>
    leases.find((lease) => lease.id === id)?.code || id?.slice(0, 8) || '—';

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'lease':
        return (
          <>
            {field('code', 'Code')}
            {field('lessor_name', 'Lessor')}
            {field('asset_description', 'Asset description')}
            {field('start_date', 'Start date')}
            {field('end_date', 'End date (YYYY-MM-DD)')}
            {field('payment_amount', 'Payment amount', 'number')}
            {field('payment_frequency', 'Frequency', 'select', FREQUENCIES)}
            {field('annual_discount_rate_pct', 'Annual discount rate %', 'number')}
            {field('fair_value', 'Fair value', 'number')}
            {field('useful_life_months', 'Useful life (months)', 'number')}
            {field('initial_direct_costs', 'Initial direct costs', 'number')}
            {field('restoration_cost', 'Restoration cost', 'number')}
            {field('low_value', 'Low-value exemption', 'select', ['false', 'true'])}
            {field('currency', 'Currency')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'remeasure':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              {selected?.code} · {selected?.asset_description}
            </div>
            {field('payment_amount_remeasure', 'Revised payment', 'number')}
            {field('rate_remeasure', 'Revised discount rate %', 'number')}
            {field('end_date_remeasure', 'Revised end date (optional)')}
          </>
        );
      case 'terminate':
        return (
          <>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              Gain/loss on termination: {money(selected?.terminationGainLoss, selected?.currency)}
            </div>
            {field('notes', 'Termination notes', 'textarea')}
          </>
        );
      case 'pay':
        return field('payment_reference', 'Payment reference');
      case 'detail':
        return (
          <div className="md:col-span-2 space-y-2 text-sm">
            <p className="font-medium">
              {selected?.code} · {selected?.leaseType} · {selected?.status}
            </p>
            <p className="text-muted-foreground">
              Liability {money(selected?.initialLiability, selected?.currency)} · ROU{' '}
              {money(selected?.rouAsset, selected?.currency)}
            </p>
            <p className="text-muted-foreground">
              {(selected?.events || []).length} lifecycle events ·{' '}
              {(selected?.schedules || []).length} schedule rows
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    lease: 'New lease',
    activate: 'Activate lease',
    remeasure: 'Remeasure lease',
    terminate: 'Terminate lease',
    pay: 'Record payment',
    waive: 'Waive payment',
    post: 'Post schedule period',
    detail: 'Lease details',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'leases', label: 'Leases', icon: <Landmark className="h-4 w-4" /> },
    { id: 'payments', label: 'Payments', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'schedules', label: 'Schedules', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'events', label: 'Timeline', icon: <TrendingUp className="h-4 w-4" /> },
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
          <h1 className="text-2xl font-semibold">Lease Accounting</h1>
          <p className="text-sm text-muted-foreground">
            Right-of-use measurement, liability amortisation, payment tracking and termination gains/losses.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => void open('lease')}><Plus className="mr-2 h-4 w-4" /> New lease</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Active leases</p><p className="text-xl font-semibold">{dashboard?.leases?.active || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Liability outstanding</p><p className="text-xl font-semibold">{money(dashboard?.outstanding_liability)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">ROU asset, net</p><p className="text-xl font-semibold">{money(dashboard?.rou_net)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Finance leases</p><p className="text-xl font-semibold">{dashboard?.finance_leases || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Overdue payments</p><p className="text-xl font-semibold">{dashboard?.overdue_payments || 0}</p></Card>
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
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Next payments</p>
              {(dashboard?.next_payments || []).length === 0 ? (
                <p className="text-sm">No scheduled payments</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {dashboard.next_payments.map((payment: any) => (
                    <li key={payment.id}>
                      {leaseName(payment.lease_id)} · {payment.due_date} · {money(payment.amount)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-3">
              <p className="mb-2 text-xs text-muted-foreground">Portfolio composition</p>
              <ul className="space-y-1 text-sm">
                <li>Draft: {dashboard?.leases?.draft || 0}</li>
                <li>Active: {dashboard?.leases?.active || 0}</li>
                <li>Terminated: {dashboard?.leases?.terminated || 0}</li>
              </ul>
            </Card>
          </div>
        )}

        {tab === 'leases' && (
          <div className="space-y-4">
            {table(
              ['Code', 'Lessor', 'Asset', 'Term', 'Payment', 'Type', 'Liability', 'ROU', 'Status', 'Actions'],
              leases.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="lessor">{row.lessorName}</td>,
                <td className="p-2" key="asset">{row.assetDescription}</td>,
                <td className="p-2" key="term">{row.startDate} → {row.endDate}</td>,
                <td className="p-2" key="payment">{money(row.paymentAmount, row.currency)}</td>,
                <td className="p-2" key="type"><Badge variant="outline">{row.leaseType}</Badge></td>,
                <td className="p-2" key="liability">{money(row.initialLiability, row.currency)}</td>,
                <td className="p-2" key="rou">{money(row.rouAsset, row.currency)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => void open('detail', '', row.id)}>View</Button>
                    {row.status === 'draft' && (
                      <Button size="sm" variant="outline" onClick={() => void open('activate', row.id)}>Activate</Button>
                    )}
                    {['active', 'remeasured'].includes(row.status) && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('remeasure', row.id)}>Remeasure</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('terminate', row.id)}><Scissors className="h-3 w-3" /></Button>
                      </>
                    )}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="space-y-4">
            {table(
              ['Lease', 'Due date', 'Amount', 'Status', 'Paid at', 'Reference', 'Actions'],
              payments.map((row) => [
                <td className="p-2" key="lease">{leaseName(row.leaseId)}</td>,
                <td className="p-2" key="due">{row.dueDate}</td>,
                <td className="p-2" key="amount">{money(row.amount)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="paid">{row.paidAt ? new Date(row.paidAt).toLocaleDateString() : '—'}</td>,
                <td className="p-2" key="reference">{row.paymentReference || '—'}</td>,
                <td className="p-2" key="actions">
                  {row.status === 'scheduled' && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => void open('pay', row.id)}>Pay</Button>
                      <Button size="sm" variant="outline" onClick={() => void open('waive', row.id)}>Waive</Button>
                    </div>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'schedules' && (
          <div className="space-y-4">
            {table(
              ['Period', 'Opening', 'Interest', 'Principal', 'Closing', 'ROU open', 'Depreciation', 'ROU close', 'Posted', 'Actions'],
              schedules.map((row) => [
                <td className="p-2 font-mono" key="period">{row.period}</td>,
                <td className="p-2" key="opening">{money(row.openingLiability)}</td>,
                <td className="p-2" key="interest">{money(row.interest)}</td>,
                <td className="p-2" key="principal">{money(row.principal)}</td>,
                <td className="p-2" key="closing">{money(row.closingLiability)}</td>,
                <td className="p-2" key="rouopen">{money(row.rouOpening)}</td>,
                <td className="p-2" key="depreciation">{money(row.depreciation)}</td>,
                <td className="p-2" key="rouclose">{money(row.rouClosing)}</td>,
                <td className="p-2" key="posted"><Badge variant={tone(row.posted ? 'posted' : 'draft')}>{row.posted ? 'posted' : 'draft'}</Badge></td>,
                <td className="p-2" key="actions">
                  {!row.posted && (
                    <Button size="sm" variant="outline" onClick={() => void open('post', row.id)}>Post</Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'events' && (
          <div className="space-y-2">
            {events.length === 0 ? (
              <EmptyState title="No lifecycle events" description="Lease actions will appear here." />
            ) : events.map((event) => (
              <Card className="flex items-center justify-between p-3 text-sm" key={event.id}>
                <div>
                  <p className="font-medium">{event.action} · {leaseName(event.leaseId)}</p>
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
