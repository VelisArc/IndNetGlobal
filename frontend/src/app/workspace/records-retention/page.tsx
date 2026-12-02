'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArchiveRestore,
  ClipboardCheck,
  FileClock,
  Gavel,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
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

type Tab = 'overview' | 'policies' | 'records' | 'holds' | 'disposal' | 'events';
type Action =
  | 'policy'
  | 'activate_policy'
  | 'record'
  | 'hold'
  | 'add_to_hold'
  | 'release_hold'
  | 'preview'
  | 'execute';

const CATEGORIES = ['invoice', 'contract', 'customer', 'supplier', 'quality', 'hr', 'general'];
const ACTIONS = ['archive', 'delete', 'anonymize'];
const RECORD_STATUSES = ['active', 'held', 'archived', 'disposed'];

const tone = (status: string): any => {
  if (['active', 'completed'].includes(status)) return 'default';
  if (['draft', 'archived'].includes(status)) return 'secondary';
  if (['held', 'disposed', 'released'].includes(status)) return 'destructive';
  return 'outline';
};
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const today = () => new Date().toISOString().slice(0, 10);

interface Form { [key: string]: string }
const emptyForm = (): Form => ({
  code: '', name: '', category: 'general', retention_days: '2555',
  action: 'archive', legal_basis: '', title: '', created_on: today(),
  reference_id: '', owner_id: '', policy_id: '', matter: '', description: '',
  reason: '', as_of: today(), notes: '',
});

export default function RecordsRetentionPage() {
  const [summary, setSummary] = useState<any>(null);
  const [policies, setPolicies] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [holds, setHolds] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [preview, setPreview] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, r, h, d, e] = await Promise.all([
        apiGet<any>('/private/retention/summary'),
        apiGet<any[]>('/private/retention/policies'),
        apiGet<any[]>('/private/retention/records'),
        apiGet<any[]>('/private/retention/holds'),
        apiGet<any[]>('/private/retention/disposal/runs'),
        apiGet<any[]>('/private/retention/events'),
      ]);
      setSummary(s); setPolicies(p || []); setRecords(r || []);
      setHolds(h || []); setRuns(d || []); setEvents(e || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load retention data'));
    } finally {
      setLoading(false);
    }
  }, []);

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
        case 'policy':
          await apiPost('/private/retention/policies', {
            code: form.code, name: form.name, category: form.category,
            retention_days: Number(form.retention_days), action: form.action,
            legal_basis: form.legal_basis,
          });
          break;
        case 'activate_policy':
          await apiPost(`/private/retention/policies/${targetId}/activate`, {});
          break;
        case 'record':
          await apiPost('/private/retention/records', {
            title: form.title, category: form.category,
            created_on: form.created_on, reference_id: form.reference_id,
            policy_id: form.policy_id || undefined,
            retention_days: form.retention_days ? Number(form.retention_days) : undefined,
            notes: form.notes,
          });
          break;
        case 'hold':
          await apiPost('/private/retention/holds', {
            matter: form.matter, description: form.description,
            record_ids: form.reference_id
              .split(/[\n,]/).map((value) => value.trim()).filter(Boolean),
          });
          break;
        case 'add_to_hold':
          await apiPost(`/private/retention/holds/${targetId}/records/${form.reference_id.trim()}`, {});
          break;
        case 'release_hold':
          await apiPost(`/private/retention/holds/${targetId}/release`, { reason: form.reason });
          break;
        case 'preview': {
          const result = await apiPost<any>('/private/retention/disposal/preview', {
            as_of: form.as_of,
          });
          setPreview(result);
          break;
        }
        case 'execute':
          await apiPost('/private/retention/disposal/execute', {
            as_of: form.as_of,
            notes: form.notes,
          });
          break;
      }
      if (action !== 'preview') {
        toast.success('Action completed');
        setAction(null);
        await load();
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: string, label: string, type: 'text' | 'number' | 'date' | 'select' | 'textarea' = 'text', options: string[] = []) => (
    <label className="flex flex-col gap-1 text-sm" key={key}>
      <span className="text-muted-foreground">{label}</span>
      {type === 'select' ? (
        <Select value={form[key]} onValueChange={(value) => setForm({ ...form, [key]: value })}>
          <option value="">— select —</option>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      ) : type === 'textarea' ? (
        <Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ) : (
        <Input type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      )}
    </label>
  );

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'policy':
        return (
          <>
            {field('code', 'Code')}{field('name', 'Name')}
            {field('category', 'Category', 'select', CATEGORIES)}
            {field('retention_days', 'Retention days', 'number')}
            {field('action', 'End-of-life action', 'select', ACTIONS)}
            {field('legal_basis', 'Legal basis')}
          </>
        );
      case 'record':
        return (
          <>
            {field('title', 'Title')}
            {field('category', 'Category', 'select', CATEGORIES)}
            {field('created_on', 'Created on', 'date')}
            {field('policy_id', 'Policy ID (optional UUID)')}
            {field('retention_days', 'Retention days (without policy)', 'number')}
            {field('reference_id', 'Reference ID')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'hold':
        return (
          <>
            {field('matter', 'Matter / case reference')}
            {field('description', 'Description', 'textarea')}
            {field('reference_id', 'Record IDs (UUIDs, one per line)', 'textarea')}
          </>
        );
      case 'add_to_hold':
        return field('reference_id', 'Record ID (UUID)');
      case 'release_hold':
        return field('reason', 'Release reason', 'textarea');
      case 'preview':
      case 'execute':
        return (
          <>
            {field('as_of', 'As-of date', 'date')}
            {action === 'execute' && field('notes', 'Notes', 'textarea')}
          </>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    policy: 'New retention policy',
    activate_policy: 'Activate policy',
    record: 'Register record',
    hold: 'Place legal hold',
    add_to_hold: 'Add record to hold',
    release_hold: 'Release legal hold',
    preview: 'Preview disposal',
    execute: 'Execute disposal',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'policies', label: 'Policies', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'records', label: 'Records', icon: <FileClock className="h-4 w-4" /> },
    { id: 'holds', label: 'Legal holds', icon: <Gavel className="h-4 w-4" /> },
    { id: 'disposal', label: 'Disposal', icon: <ArchiveRestore className="h-4 w-4" /> },
    { id: 'events', label: 'Audit log', icon: <ClipboardCheck className="h-4 w-4" /> },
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
            <tr><td colSpan={headers.length}>
              <EmptyState title="No records yet" description="Create a record to get started." />
            </td></tr>
          ) : rows.map((row, index) => <tr className="border-b last:border-0" key={index}>{row}</tr>)}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Records Retention &amp; Legal Hold</h1>
          <p className="text-muted-foreground text-sm">
            Policy-driven retention, litigation holds that freeze disposal and auditable disposal batches.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
          <Button onClick={() => open('record')}><Plus className="mr-2 h-4 w-4" /> Register record</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4"><p className="text-muted-foreground text-xs">Governed records</p><p className="text-xl font-semibold">{num(summary?.record_count)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Active holds</p><p className="text-xl font-semibold">{num(summary?.active_holds)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Eligible for disposal</p><p className="text-xl font-semibold">{num(summary?.eligible_for_disposal)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Under hold</p><p className="text-xl font-semibold">{num(summary?.under_hold)}</p></Card>
        <Card className="p-4"><p className="text-muted-foreground text-xs">Compliance</p><p className="text-xl font-semibold">{num(summary?.compliance_pct)}%</p></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <Button key={entry.id} variant={tab === entry.id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(entry.id)}>
            {entry.icon}<span className="ml-2">{entry.label}</span>
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
      ) : (
        <Card className="p-4">
          {tab === 'overview' && (
            <div className="space-y-4">
              <h2 className="font-semibold">Record status</h2>
              {table(['Status', 'Records'], RECORD_STATUSES.map((status) => [
                <td className="p-2" key="status"><Badge variant={tone(status)}>{status}</Badge></td>,
                <td className="p-2" key="count">{num(summary?.record_statuses?.[status])}</td>,
              ]))}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => open('preview')}>Preview disposal</Button>
                <Button size="sm" variant="outline" onClick={() => open('hold')}>Place legal hold</Button>
              </div>
            </div>
          )}

          {tab === 'policies' && (
            <div className="space-y-4">
              <div className="flex justify-end"><Button size="sm" onClick={() => open('policy')}><Plus className="mr-2 h-4 w-4" /> New policy</Button></div>
              {table(['Code', 'Name', 'Category', 'Retention', 'Action', 'Status', 'Actions'], policies.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="category">{row.category}</td>,
                <td className="p-2" key="days">{row.retention_days}d</td>,
                <td className="p-2" key="action">{row.action}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {row.status !== 'active' && <Button size="sm" variant="outline" onClick={() => open('activate_policy', row.id)}>Activate</Button>}
                </td>,
              ]))}
            </div>
          )}

          {tab === 'records' && (
            <div className="space-y-4">
              <div className="flex justify-end"><Button size="sm" onClick={() => open('record')}><Plus className="mr-2 h-4 w-4" /> Register record</Button></div>
              {table(['Record', 'Title', 'Category', 'Due', 'Holds', 'Status'], records.map((row) => [
                <td className="p-2 font-mono" key="number">{row.record_number}</td>,
                <td className="p-2" key="title">{row.title}</td>,
                <td className="p-2" key="category">{row.category}</td>,
                <td className="p-2" key="due">{row.retention_due}</td>,
                <td className="p-2" key="holds">{row.hold_count}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
              ]))}
            </div>
          )}

          {tab === 'holds' && (
            <div className="space-y-4">
              <div className="flex justify-end"><Button size="sm" onClick={() => open('hold')}><Gavel className="mr-2 h-4 w-4" /> Place hold</Button></div>
              {table(['Hold', 'Matter', 'Issued', 'Status', 'Actions'], holds.map((row) => [
                <td className="p-2 font-mono" key="number">{row.hold_number}</td>,
                <td className="p-2" key="matter">{row.matter}</td>,
                <td className="p-2" key="issued">{row.issued_on}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {row.status === 'active' && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => open('add_to_hold', row.id)}>Add record</Button>
                      <Button size="sm" variant="outline" onClick={() => open('release_hold', row.id)}>Release</Button>
                    </div>
                  )}
                </td>,
              ]))}
            </div>
          )}

          {tab === 'disposal' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('preview')}>Preview</Button>
                  <Button size="sm" onClick={() => open('execute')}><Trash2 className="mr-2 h-4 w-4" /> Execute</Button>
                </div>
                <span className="text-sm text-muted-foreground">Compliance: {num(summary?.compliance_pct)}%</span>
              </div>
              {preview && (
                <div className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">As of {preview.as_of}: {preview.stats.eligible} eligible, {preview.stats.under_hold} held, {preview.stats.not_due} not yet due.</p>
                  <p className="text-muted-foreground">Disposal is a governed status transition; the audit record is retained.</p>
                </div>
              )}
              {table(['Run', 'Executed', 'Requested', 'Processed', 'Skipped', 'Status'], runs.map((row) => [
                <td className="p-2 font-mono" key="number">{row.run_number}</td>,
                <td className="p-2" key="date">{row.executed_on}</td>,
                <td className="p-2" key="requested">{row.requested_count}</td>,
                <td className="p-2" key="processed">{row.disposed_count}</td>,
                <td className="p-2" key="skipped">{row.skipped_count}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
              ]))}
            </div>
          )}

          {tab === 'events' &&
            table(['When', 'Type', 'Summary', 'Detail'], events.map((row) => [
              <td className="p-2" key="when">{new Date(row.created_at).toLocaleString()}</td>,
              <td className="p-2" key="type">{row.event_type}</td>,
              <td className="p-2" key="summary">{row.summary}</td>,
              <td className="p-2" key="detail">{row.detail}</td>,
            ]))
          }
        </Card>
      )}

      <Modal isOpen={action !== null} onClose={() => setAction(null)} title={action ? modalTitle[action] : ''}>
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">{modalFields()}</div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Submit'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
