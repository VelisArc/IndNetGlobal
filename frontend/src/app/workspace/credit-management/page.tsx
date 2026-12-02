'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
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

type Tab = 'overview' | 'policies' | 'accounts' | 'holds' | 'reviews';
type Action =
  | 'policy'
  | 'activate_policy'
  | 'account'
  | 'transition'
  | 'charge'
  | 'payment'
  | 'hold'
  | 'release'
  | 'review'
  | 'decide';

const ACCOUNT_STATUSES = ['draft', 'active', 'suspended', 'closed'];
const RISKS = ['low', 'medium', 'high', 'critical'];

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const tone = (status: string): any => {
  if (['active', 'approved', 'released', 'low'].includes(status)) return 'default';
  if (['draft', 'pending', 'medium'].includes(status)) return 'secondary';
  if (['suspended', 'auto_hold', 'manual_hold', 'high', 'critical', 'rejected'].includes(status))
    return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}
const emptyForm = (): Form => ({
  name: '',
  currency: 'INR',
  auto_hold_threshold_pct: '90',
  review_required_over_pct: '100',
  grace_days: '0',
  default_payment_terms_days: '30',
  customer_id: '',
  customer_name: '',
  credit_limit: '0',
  payment_terms_days: '30',
  status: 'active',
  reason: '',
  amount: '0',
  reference_type: '',
  reference_id: '',
  note: '',
  requested_limit: '0',
  decision_note: '',
  decision: 'approved',
});

export default function CreditManagementPage() {
  const [summary, setSummary] = useState<any>(null);
  const [policies, setPolicies] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [holds, setHolds] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, a, h, r] = await Promise.all([
        apiGet<any>('/private/credit/summary'),
        apiGet<any[]>('/private/credit/policies'),
        apiGet<any[]>('/private/credit/accounts'),
        apiGet<any[]>('/private/credit/holds'),
        apiGet<any[]>('/private/credit/reviews'),
      ]);
      setSummary(s);
      setPolicies(p || []);
      setAccounts(a || []);
      setHolds(h || []);
      setReviews(r || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load credit control data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
        case 'policy':
          await apiPost('/private/credit/policies', {
            name: form.name,
            currency: form.currency,
            auto_hold_threshold_pct: Number(form.auto_hold_threshold_pct),
            review_required_over_pct: Number(form.review_required_over_pct),
            grace_days: Number(form.grace_days),
            default_payment_terms_days: Number(form.default_payment_terms_days),
          });
          break;
        case 'activate_policy':
          await apiPost(`/private/credit/policies/${targetId}/activate`, {});
          break;
        case 'account':
          await apiPost('/private/credit/accounts', {
            customer_id: form.customer_id,
            customer_name: form.customer_name,
            credit_limit: Number(form.credit_limit),
            currency: form.currency,
            payment_terms_days: Number(form.payment_terms_days),
          });
          break;
        case 'transition':
          await apiPost(`/private/credit/accounts/${targetId}/transition`, {
            status: form.status,
            reason: form.reason,
          });
          break;
        case 'charge':
          await apiPost(`/private/credit/accounts/${targetId}/charge`, {
            amount: Number(form.amount),
            reference_type: form.reference_type,
            reference_id: form.reference_id || undefined,
            note: form.note,
          });
          break;
        case 'payment':
          await apiPost(`/private/credit/accounts/${targetId}/payment`, {
            amount: Number(form.amount),
            reference_type: form.reference_type || 'payment',
            reference_id: form.reference_id || undefined,
            note: form.note,
          });
          break;
        case 'hold':
          await apiPost(`/private/credit/accounts/${targetId}/holds`, {
            reason: form.reason,
          });
          break;
        case 'release':
          await apiPost(`/private/credit/holds/${targetId}/release`, {
            reason: form.reason,
          });
          break;
        case 'review':
          await apiPost(`/private/credit/accounts/${targetId}/reviews`, {
            requested_limit: Number(form.requested_limit),
            reason: form.reason,
          });
          break;
        case 'decide':
          await apiPost(`/private/credit/reviews/${targetId}/decide`, {
            status: form.decision,
            decision_note: form.decision_note,
          });
          break;
      }
      toast.success('Credit action completed');
      setAction(null);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Credit action failed'));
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
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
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

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'policy':
        return (
          <>
            {field('name', 'Policy name')}
            {field('currency', 'Currency')}
            {field('auto_hold_threshold_pct', 'Auto hold threshold %', 'number')}
            {field('review_required_over_pct', 'Review required over %', 'number')}
            {field('grace_days', 'Grace days', 'number')}
            {field('default_payment_terms_days', 'Default terms (days)', 'number')}
          </>
        );
      case 'account':
        return (
          <>
            {field('customer_id', 'Customer ID (UUID)')}
            {field('customer_name', 'Customer name')}
            {field('credit_limit', 'Credit limit', 'number')}
            {field('currency', 'Currency')}
            {field('payment_terms_days', 'Payment terms (days)', 'number')}
          </>
        );
      case 'transition':
        return (
          <>
            {field('status', 'New status', 'select', ACCOUNT_STATUSES)}
            {field('reason', 'Reason', 'textarea')}
          </>
        );
      case 'charge':
      case 'payment':
        return (
          <>
            {field('amount', 'Amount', 'number')}
            {field('reference_type', 'Reference type')}
            {field('reference_id', 'Reference ID (optional UUID)')}
            {field('note', 'Note', 'textarea')}
          </>
        );
      case 'hold':
      case 'release':
        return field('reason', 'Reason', 'textarea');
      case 'review':
        return (
          <>
            {field('requested_limit', 'Requested limit', 'number')}
            {field('reason', 'Reason', 'textarea')}
          </>
        );
      case 'decide':
        return (
          <>
            {field('decision', 'Decision', 'select', ['approved', 'rejected'])}
            {field('decision_note', 'Decision note', 'textarea')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    policy: 'New credit policy',
    activate_policy: 'Activate credit policy',
    account: 'Open credit account',
    transition: 'Change account status',
    charge: 'Post a charge',
    payment: 'Post a payment',
    hold: 'Place manual hold',
    release: 'Release hold',
    review: 'Request limit review',
    decide: 'Decide limit review',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'policies', label: 'Policies', icon: <ShieldAlert className="h-4 w-4" /> },
    { id: 'accounts', label: 'Accounts', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'holds', label: 'Holds', icon: <BadgeCheck className="h-4 w-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <ClipboardList className="h-4 w-4" /> },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Credit Control</h1>
          <p className="text-muted-foreground text-sm">
            Credit limits, live exposure, holds and governed limit reviews.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ['Accounts', summary?.account_count],
          ['Total limit', summary ? money(summary.total_limit, summary.policy?.currency) : '—'],
          ['Total exposure', summary ? money(summary.total_exposure, summary.policy?.currency) : '—'],
          ['Utilization', summary ? `${summary.utilization_pct}%` : '—'],
        ].map(([label, value]) => (
          <Card className="p-4" key={String(label)}>
            <div className="text-muted-foreground text-xs">{label}</div>
            {loading ? <Skeleton className="mt-2 h-6 w-24" /> : <div className="mt-1 text-lg font-semibold">{String(value)}</div>}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'default' : 'outline'}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span className="ml-2">{item.label}</span>
          </Button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-3">
              <Card className="p-4">
                <h3 className="font-medium">Status distribution</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(summary?.by_status ?? {}).map(([key, value]) => (
                    <Badge key={key} variant={tone(key)}>{key}: {String(value)}</Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Risk profile</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(summary?.by_risk ?? {}).map(([key, value]) => (
                    <Badge key={key} variant={tone(key)}>{key}: {String(value)}</Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="font-medium">Controls</h3>
                <p className="text-muted-foreground mt-2 text-sm">
                  {summary?.held_accounts ?? 0} accounts held · {summary?.pending_reviews ?? 0} pending reviews ·{' '}
                  {summary?.active_holds ?? 0} active holds
                </p>
                <p className="mt-2 text-sm">
                  Auto-hold at {summary?.policy?.auto_hold_threshold_pct ?? 90}% utilization
                </p>
              </Card>
            </div>
          )}

          {tab === 'policies' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Credit policies</h3>
                <Button size="sm" onClick={() => open('policy')}>
                  <Plus className="mr-2 h-4 w-4" /> New policy
                </Button>
              </div>
              {policies.length === 0 ? (
                <EmptyState title="No policies yet" description="Create a policy to enable credit controls." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Name</th><th>Status</th><th>Auto hold</th><th>Review over</th><th /></tr>
                    </thead>
                    <tbody>
                      {policies.map((p) => (
                        <tr key={p.id} className="border-t">
                          <td className="p-2">{p.name}</td>
                          <td><Badge variant={tone(p.status)}>{p.status}</Badge></td>
                          <td>{String(p.auto_hold_threshold_pct)}%</td>
                          <td>{String(p.review_required_over_pct)}%</td>
                          <td className="p-2 text-right">
                            {p.status !== 'active' && (
                              <Button size="sm" variant="outline" onClick={() => open('activate_policy', p.id)}>
                                Activate
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'accounts' && (
            <Card className="p-4">
              <div className="mb-4 flex justify-between">
                <h3 className="font-medium">Credit accounts</h3>
                <Button size="sm" onClick={() => open('account')}>
                  <Plus className="mr-2 h-4 w-4" /> Open account
                </Button>
              </div>
              {accounts.length === 0 ? (
                <EmptyState title="No credit accounts" description="Open an account for a customer." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Account</th><th>Customer</th><th>Limit</th><th>Exposure</th>
                        <th>Utilization</th><th>Hold</th><th>Status</th><th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accounts.map((a) => (
                        <tr key={a.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{a.account_number}</td>
                          <td>{a.customer_name || a.customer_id}</td>
                          <td>{money(a.credit_limit, a.currency)}</td>
                          <td>{money(a.current_exposure, a.currency)}</td>
                          <td>{String(a.utilization_pct)}%</td>
                          <td><Badge variant={tone(a.hold_state)}>{a.hold_state}</Badge></td>
                          <td><Badge variant={tone(a.status)}>{a.status}</Badge></td>
                          <td className="p-2">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" onClick={() => open('charge', a.id)}>Charge</Button>
                              <Button size="sm" variant="outline" onClick={() => open('payment', a.id)}>Payment</Button>
                              {a.hold_state === 'none' && (
                                <Button size="sm" variant="outline" onClick={() => open('hold', a.id)}>Hold</Button>
                              )}
                              <Button size="sm" variant="outline" onClick={() => open('review', a.id)}>
                                <FileText className="h-3 w-3" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => open('transition', a.id)}>Status</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'holds' && (
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Credit holds</h3>
              {holds.length === 0 ? (
                <EmptyState title="No holds" description="Auto holds appear here when limits are breached." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr><th className="p-2">Hold</th><th>Type</th><th>Reason</th><th>Status</th><th /></tr>
                    </thead>
                    <tbody>
                      {holds.map((h) => (
                        <tr key={h.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{h.hold_number}</td>
                          <td>{h.hold_type}</td>
                          <td className="max-w-md truncate">{h.reason}</td>
                          <td><Badge variant={tone(h.status)}>{h.status}</Badge></td>
                          <td className="p-2 text-right">
                            {h.status === 'active' && (
                              <Button size="sm" variant="outline" onClick={() => open('release', h.id)}>Release</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'reviews' && (
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Limit reviews</h3>
              {reviews.length === 0 ? (
                <EmptyState title="No reviews" description="Limit change requests appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground text-left">
                      <tr>
                        <th className="p-2">Review</th><th>Current</th><th>Requested</th>
                        <th>Reason</th><th>Status</th><th />
                      </tr>
                    </thead>
                    <tbody>
                      {reviews.map((r) => (
                        <tr key={r.id} className="border-t">
                          <td className="p-2 font-mono text-xs">{r.review_number}</td>
                          <td>{money(r.current_limit)}</td>
                          <td>{money(r.requested_limit)}</td>
                          <td className="max-w-xs truncate">{r.reason}</td>
                          <td><Badge variant={tone(r.status)}>{r.status}</Badge></td>
                          <td className="p-2 text-right">
                            {r.status === 'pending' && (
                              <Button size="sm" variant="outline" onClick={() => open('decide', r.id)}>Decide</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action ? modalTitle[action] : ''}
      >
        <div className="flex flex-col gap-4">
          {modalFields()}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Working…' : 'Submit'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
