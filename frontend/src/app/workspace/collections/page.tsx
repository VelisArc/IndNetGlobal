'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  ClipboardList,
  FileText,
  HandCoins,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
} from '@/components/icons/lucide-fallback';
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

type Tab = 'overview' | 'policies' | 'cases' | 'aging' | 'campaigns' | 'notices' | 'ptps';
type Action =
  | 'policy'
  | 'case'
  | 'activate_policy'
  | 'assign'
  | 'escalate'
  | 'close'
  | 'activity'
  | 'campaign'
  | 'execute'
  | 'notice_status'
  | 'ptp'
  | 'ptp_status'
  | 'snapshot';

const POLICY_STATUSES = ['draft', 'active', 'inactive'];
const CASE_STATUSES = ['open', 'in_dispute', 'promise', 'escalated', 'closed'];
const BUCKETS = ['current', '1_30', '31_60', '61_90', 'over_90'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const NOTICE_STATUSES = ['pending', 'sent', 'acknowledged', 'failed', 'cancelled'];
const PTP_STATUSES = ['active', 'fulfilled', 'breached', 'cancelled'];
const CHANNELS = ['email', 'sms', 'letter', 'manual'];

const tone = (status: string): any => {
  if (['active', 'fulfilled', 'sent', 'acknowledged', 'low'].includes(status)) return 'default';
  if (['promise', 'pending', 'medium', 'draft'].includes(status)) return 'secondary';
  if (['escalated', 'critical', 'breached', 'failed', 'in_dispute'].includes(status)) return 'destructive';
  return 'outline';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  name: '',
  currency: 'INR',
  channel: 'email',
  grace_days: '5',
  notice_interval_days: '7',
  max_notices: '3',
  escalate_after_days: '30',
  escalation_amount: '0',
  customer_id: '',
  customer_name: '',
  invoice_number: '',
  outstanding_amount: '',
  days_past_due: '0',
  customer_tier: 'standard',
  notes: '',
  assigned_to: '',
  assigned_name: '',
  reason: '',
  activity_type: 'call',
  summary: '',
  bucket_filter: '',
  min_amount: '0',
  notice_level: '1',
  include_disputed: 'false',
  status: '',
  promised_amount: '',
  promised_date: today(),
  promised_date_ptp: today(),
  fulfilled_amount: '',
  as_of: today(),
  policy_id: '',
});

export default function CollectionsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [policies, setPolicies] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [ptps, setPtps] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState<string>('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [caseFilter, setCaseFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, c, snap, camp, n, pt] = await Promise.all([
        apiGet<any>('/private/collections/summary'),
        apiGet<any[]>('/private/collections/policies'),
        apiGet<any[]>('/private/collections/cases'),
        apiGet<any[]>('/private/collections/aging/snapshots'),
        apiGet<any[]>('/private/collections/campaigns'),
        apiGet<any[]>('/private/collections/notices'),
        apiGet<any[]>('/private/collections/ptps'),
      ]);
      setSummary(s);
      setPolicies(p || []);
      setCases(c || []);
      setSnapshots(snap || []);
      setCampaigns(camp || []);
      setNotices(n || []);
      setPtps(pt || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load collections'));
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
          await apiPost('/private/collections/policies', {
            code: form.code,
            name: form.name,
            currency: form.currency,
            channel: form.channel,
            grace_days: Number(form.grace_days),
            notice_interval_days: Number(form.notice_interval_days),
            max_notices: Number(form.max_notices),
            escalate_after_days: Number(form.escalate_after_days),
            escalation_amount: Number(form.escalation_amount),
          });
          break;
        case 'case':
          await apiPost('/private/collections/cases', {
            customer_id: form.customer_id,
            customer_name: form.customer_name,
            invoice_number: form.invoice_number,
            outstanding_amount: Number(form.outstanding_amount),
            days_past_due: Number(form.days_past_due),
            customer_tier: form.customer_tier,
            notes: form.notes,
            policy_id: form.policy_id || undefined,
          });
          break;
        case 'activate_policy':
          await apiPost(`/private/collections/policies/${targetId}/activate`, {});
          break;
        case 'assign':
          await apiPost(`/private/collections/cases/${targetId}/assign`, {
            assigned_to: form.assigned_to,
            assigned_name: form.assigned_name,
          });
          break;
        case 'escalate':
          await apiPost(`/private/collections/cases/${targetId}/escalate`, {
            reason: form.reason,
            force: true,
          });
          break;
        case 'close':
          await apiPost(`/private/collections/cases/${targetId}/close`, {
            reason: form.reason,
          });
          break;
        case 'activity':
          await apiPost(`/private/collections/cases/${targetId}/activities`, {
            activity_type: form.activity_type,
            summary: form.summary,
            detail: form.notes,
          });
          break;
        case 'campaign':
          await apiPost('/private/collections/campaigns', {
            name: form.name,
            policy_id: form.policy_id,
            channel: form.channel,
            notice_level: Number(form.notice_level),
            bucket_filter: form.bucket_filter || undefined,
            min_amount: Number(form.min_amount),
            include_disputed: form.include_disputed === 'true',
          });
          break;
        case 'execute':
          await apiPost(`/private/collections/campaigns/${targetId}/execute`, {});
          break;
        case 'notice_status':
          await apiPost(`/private/collections/notices/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'ptp':
          await apiPost(`/private/collections/cases/${targetId}/ptps`, {
            promised_amount: Number(form.promised_amount),
            promised_date: form.promised_date_ptp,
            notes: form.notes,
          });
          break;
        case 'ptp_status':
          await apiPost(`/private/collections/ptps/${targetId}/status`, {
            status: form.status,
            fulfilled_amount: form.fulfilled_amount
              ? Number(form.fulfilled_amount)
              : undefined,
          });
          break;
        case 'snapshot':
          await apiPost('/private/collections/aging/snapshot', {
            as_of: form.as_of,
          });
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
    type: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'checkbox' = 'text',
    options: string[] = [],
  ) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ) : type === 'checkbox' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="false">false</option>
          <option value="true">true</option>
        </Select>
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
            {field('code', 'Code')}
            {field('name', 'Name')}
            {field('currency', 'Currency')}
            {field('channel', 'Channel', 'select', CHANNELS)}
            {field('grace_days', 'Grace days', 'number')}
            {field('notice_interval_days', 'Notice interval (days)', 'number')}
            {field('max_notices', 'Max notices', 'number')}
            {field('escalate_after_days', 'Escalate after (days)', 'number')}
            {field('escalation_amount', 'Escalation amount', 'number')}
          </>
        );
      case 'case':
        return (
          <>
            {field('customer_id', 'Customer ID (UUID)')}
            {field('customer_name', 'Customer name')}
            {field('invoice_number', 'Invoice number')}
            {field('outstanding_amount', 'Outstanding amount', 'number')}
            {field('days_past_due', 'Days past due', 'number')}
            {field('customer_tier', 'Customer tier', 'select', ['standard', 'premium', 'strategic'])}
            {field('policy_id', 'Policy ID (optional UUID)')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'assign':
        return (
          <>
            {field('assigned_to', 'Collector user ID (UUID)')}
            {field('assigned_name', 'Collector name')}
          </>
        );
      case 'escalate':
      case 'close':
        return field('reason', 'Reason', 'textarea');
      case 'activity':
        return (
          <>
            {field('activity_type', 'Type', 'select', ['note', 'call', 'email', 'escalation', 'promise', 'notice', 'status'])}
            {field('summary', 'Summary')}
            {field('notes', 'Detail', 'textarea')}
          </>
        );
      case 'campaign':
        return (
          <>
            {field('name', 'Campaign name')}
            {field('policy_id', 'Policy ID (UUID)')}
            {field('channel', 'Channel', 'select', CHANNELS)}
            {field('notice_level', 'Notice level', 'number')}
            {field('bucket_filter', 'Aging bucket', 'select', BUCKETS)}
            {field('min_amount', 'Minimum amount', 'number')}
            {field('include_disputed', 'Include disputed', 'checkbox')}
          </>
        );
      case 'notice_status':
        return field('status', 'New status', 'select', NOTICE_STATUSES);
      case 'ptp':
        return (
          <>
            {field('promised_amount', 'Promised amount', 'number')}
            {field('promised_date_ptp', 'Promised date', 'date')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'ptp_status':
        return (
          <>
            {field('status', 'New status', 'select', PTP_STATUSES)}
            {field('fulfilled_amount', 'Fulfilled amount', 'number')}
          </>
        );
      case 'snapshot':
        return field('as_of', 'As-of date', 'date');
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    policy: 'New collection policy',
    case: 'New collection case',
    activate_policy: 'Activate policy',
    assign: 'Assign case',
    escalate: 'Escalate case',
    close: 'Close case',
    activity: 'Log collector activity',
    campaign: 'New dunning campaign',
    execute: 'Execute campaign',
    notice_status: 'Update notice status',
    ptp: 'Record promise to pay',
    ptp_status: 'Update promise status',
    snapshot: 'Create aging snapshot',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'policies', label: 'Policies', icon: <ShieldAlert className="h-4 w-4" /> },
    { id: 'cases', label: 'Cases', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'aging', label: 'Aging', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'campaigns', label: 'Campaigns', icon: <Send className="h-4 w-4" /> },
    { id: 'notices', label: 'Notices', icon: <FileText className="h-4 w-4" /> },
    { id: 'ptps', label: 'Promises', icon: <HandCoins className="h-4 w-4" /> },
  ];

  const visibleCases = caseFilter
    ? cases.filter((row) => row.status === caseFilter)
    : cases;

  const table = (headers: string[], rows: React.ReactNode[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            {headers.map((header) => (
              <th className="p-2 text-left font-medium" key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>
                <EmptyState title="No records yet" description="Create a record to get started." />
              </td>
            </tr>
          ) : (
            rows.map((row, index) => <tr className="border-b last:border-0" key={index}>{row}</tr>)
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Collections &amp; Dunning</h1>
          <p className="text-muted-foreground text-sm">
            Aging exposure, risk-prioritised cases, escalating reminders and promises to pay.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => open('case')}>
            <Plus className="mr-2 h-4 w-4" /> New case
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Outstanding</p>
          <p className="text-xl font-semibold">{money(summary?.total_outstanding)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Overdue</p>
          <p className="text-xl font-semibold">{money(summary?.total_overdue)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Critical cases</p>
          <p className="text-xl font-semibold">{num(summary?.critical_cases)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Active promises</p>
          <p className="text-xl font-semibold">{num(summary?.active_ptps)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs">Collectable</p>
          <p className="text-xl font-semibold">{num(summary?.collectable_ratio)}%</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <Button
            key={entry.id}
            variant={tab === entry.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab(entry.id)}
          >
            {entry.icon}
            <span className="ml-2">{entry.label}</span>
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <Card className="p-4">
          {tab === 'overview' && (
            <div className="space-y-4">
              <h2 className="font-semibold">Aging distribution</h2>
              {table(
                ['Bucket', 'Cases', 'Amount'],
                (summary?.buckets || []).map((bucket: any) => [
                  <td className="p-2" key="b">{bucket.bucket}</td>,
                  <td className="p-2" key="c">{bucket.count}</td>,
                  <td className="p-2" key="a">{money(bucket.amount)}</td>,
                ]),
              )}
              <div className="flex gap-6 text-sm text-muted-foreground">
                <span>Notices sent: {num(summary?.notices_sent)}</span>
                <span>Breached promises: {num(summary?.breached_ptps)}</span>
                <span>Disputed cases: {num(summary?.disputed_cases)}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => open('snapshot')}>
                Snapshot aging
              </Button>
            </div>
          )}

          {tab === 'policies' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button size="sm" onClick={() => open('policy')}>
                  <Plus className="mr-2 h-4 w-4" /> New policy
                </Button>
              </div>
              {table(
                ['Code', 'Name', 'Channel', 'Interval', 'Status', 'Actions'],
                policies.map((row) => [
                  <td className="p-2 font-mono" key="code">{row.code}</td>,
                  <td className="p-2" key="name">{row.name}</td>,
                  <td className="p-2" key="channel">{row.channel}</td>,
                  <td className="p-2" key="interval">{row.notice_interval_days}d</td>,
                  <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                  <td className="p-2" key="actions">
                    {row.status !== 'active' && (
                      <Button size="sm" variant="outline" onClick={() => open('activate_policy', row.id)}>
                        Activate
                      </Button>
                    )}
                  </td>,
                ]),
              )}
            </div>
          )}

          {tab === 'cases' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Select value={caseFilter} onValueChange={(value) => setCaseFilter(value)}>
                  <option value="">All statuses</option>
                  {CASE_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </Select>
                <Button size="sm" onClick={() => open('case')}>
                  <Plus className="mr-2 h-4 w-4" /> New case
                </Button>
              </div>
              {table(
                ['Case', 'Customer', 'Outstanding', 'Age', 'Priority', 'Status', 'Actions'],
                visibleCases.map((row) => [
                  <td className="p-2 font-mono" key="number">{row.case_number}</td>,
                  <td className="p-2" key="customer">{row.customer_name || row.customer_id}</td>,
                  <td className="p-2" key="amount">{money(row.outstanding_amount, row.currency)}</td>,
                  <td className="p-2" key="age">{row.days_past_due}d</td>,
                  <td className="p-2" key="priority"><Badge variant={tone(row.priority)}>{row.priority}</Badge></td>,
                  <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                  <td className="p-2" key="actions">
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => open('assign', row.id)}>Assign</Button>
                      <Button size="sm" variant="outline" onClick={() => open('activity', row.id)}>Log</Button>
                      <Button size="sm" variant="outline" onClick={() => open('ptp', row.id)}>PTP</Button>
                      {!['closed', 'escalated'].includes(row.status) && (
                        <Button size="sm" variant="outline" onClick={() => open('escalate', row.id)}>
                          <AlertTriangle className="h-3 w-3" />
                        </Button>
                      )}
                      {row.status !== 'closed' && (
                        <Button size="sm" variant="outline" onClick={() => open('close', row.id)}>
                          <BadgeCheck className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </td>,
                ]),
              )}
            </div>
          )}

          {tab === 'aging' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => open('snapshot')}>
                  Snapshot aging
                </Button>
              </div>
              {table(
                ['As of', 'Snapshot', 'Bucket', 'Cases', 'Amount'],
                snapshots.map((row) => [
                  <td className="p-2" key="asof">{row.as_of}</td>,
                  <td className="p-2 font-mono" key="number">{row.snapshot_number}</td>,
                  <td className="p-2" key="bucket">{row.bucket}</td>,
                  <td className="p-2" key="count">{row.case_count}</td>,
                  <td className="p-2" key="amount">{money(row.amount, row.currency)}</td>,
                ]),
              )}
            </div>
          )}

          {tab === 'campaigns' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button size="sm" onClick={() => open('campaign')}>
                  <Plus className="mr-2 h-4 w-4" /> New campaign
                </Button>
              </div>
              {table(
                ['Campaign', 'Name', 'Policy', 'Level', 'Notices', 'Status', 'Actions'],
                campaigns.map((row) => [
                  <td className="p-2 font-mono" key="number">{row.campaign_number}</td>,
                  <td className="p-2" key="name">{row.name}</td>,
                  <td className="p-2" key="policy">{row.policy_id?.slice(0, 8)}</td>,
                  <td className="p-2" key="level">{row.notice_level}</td>,
                  <td className="p-2" key="notices">{row.notice_count}</td>,
                  <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                  <td className="p-2" key="actions">
                    {['draft', 'active'].includes(row.status) && (
                      <Button size="sm" variant="outline" onClick={() => open('execute', row.id)}>
                        Execute
                      </Button>
                    )}
                  </td>,
                ]),
              )}
            </div>
          )}

          {tab === 'notices' &&
            table(
              ['Notice', 'Customer', 'Level', 'Channel', 'Due', 'Status', 'Actions'],
              notices.map((row) => [
                <td className="p-2 font-mono" key="number">{row.notice_number}</td>,
                <td className="p-2" key="customer">{row.customer_name}</td>,
                <td className="p-2" key="level">{row.notice_level}</td>,
                <td className="p-2" key="channel">{row.channel}</td>,
                <td className="p-2" key="due">{row.due_date}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {['pending', 'sent', 'failed'].includes(row.status) && (
                    <Button size="sm" variant="outline" onClick={() => open('notice_status', row.id)}>
                      Update
                    </Button>
                  )}
                </td>,
              ]),
            )}

          {tab === 'ptps' &&
            table(
              ['Promise', 'Case', 'Amount', 'Promised date', 'Status', 'Actions'],
              ptps.map((row) => [
                <td className="p-2 font-mono" key="number">{row.ptp_number}</td>,
                <td className="p-2" key="case">{row.case_id?.slice(0, 8)}</td>,
                <td className="p-2" key="amount">{money(row.promised_amount)}</td>,
                <td className="p-2" key="date">{row.promised_date}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {row.status === 'active' && (
                    <Button size="sm" variant="outline" onClick={() => open('ptp_status', row.id)}>
                      Update
                    </Button>
                  )}
                </td>,
              ]),
            )}
        </Card>
      )}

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
