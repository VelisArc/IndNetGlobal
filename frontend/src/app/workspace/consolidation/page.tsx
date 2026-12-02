'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  Landmark,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'entities' | 'trial-balances' | 'intercompany' | 'fx' | 'runs';
type Action =
  | 'entity'
  | 'entity_status'
  | 'rate'
  | 'trial-balance'
  | 'lines'
  | 'tb_submit'
  | 'tb_approve'
  | 'tb_lock'
  | 'ic'
  | 'ic_match'
  | 'ic_status'
  | 'run'
  | 'run_post'
  | 'run_lock'
  | 'run_detail';

const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'];
const RATE_TYPES = ['closing', 'average', 'historical'];
const METHODS = ['full', 'proportionate', 'equity'];
const DOC_TYPES = ['invoice', 'loan', 'service', 'royalty', 'dividend', 'other'];
const TB_STATUSES = ['draft', 'submitted', 'approved', 'locked'];
const IC_STATUSES = ['open', 'matched', 'disputed', 'eliminated'];
const RUN_STATUSES = ['calculated', 'posted', 'locked'];

const today = () => new Date().toISOString().slice(0, 7);

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: unknown, currency = 'INR') =>
  `${currency} ${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const tone = (status: string): any => {
  if (['active', 'approved', 'locked', 'matched', 'posted'].includes(status)) return 'default';
  if (['draft', 'submitted', 'open', 'calculated'].includes(status)) return 'secondary';
  if (['disputed', 'inactive', 'equity'].includes(status)) return 'outline';
  return 'destructive';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  name: '',
  country: '',
  currency: 'INR',
  parent_id: '',
  ownership_pct: '100',
  method: 'full',
  notes: '',
  status: 'active',
  period: today(),
  from_currency: 'EUR',
  to_currency: 'INR',
  rate_type: 'closing',
  rate: '1',
  source: '',
  entity_id: '',
  entity_filter: '',
  tb_status: '',
  ic_status: '',
  from_entity_id: '',
  to_entity_id: '',
  doc_type: 'invoice',
  reference: '',
  amount: '0',
  description: '',
  tolerance: '0.01',
  base_currency: 'INR',
  eliminate_unmatched: 'false',
  manual_eliminations: '',
  account_code: '',
  account_name: '',
  account_type: 'asset',
  debit: '0',
  credit: '0',
});

export default function ConsolidationPage() {
  const [summary, setSummary] = useState<any>(null);
  const [entities, setEntities] = useState<any[]>([]);
  const [tree, setTree] = useState<any>(null);
  const [rates, setRates] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [ic, setIc] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, e, t, r, b, i, ru] = await Promise.all([
        apiGet<any>('/private/consolidation/summary'),
        apiGet<any[]>('/private/consolidation/entities'),
        apiGet<any>('/private/consolidation/entities/tree'),
        apiGet<any[]>('/private/consolidation/fx-rates'),
        apiGet<any>('/private/consolidation/trial-balances'),
        apiGet<any>('/private/consolidation/intercompany'),
        apiGet<any>('/private/consolidation/runs'),
      ]);
      setSummary(s);
      setEntities(e || []);
      setTree(t);
      setRates(r || []);
      setBalances(b?.items || []);
      setIc(i?.items || []);
      setRuns(ru?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load consolidation data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (next: Action, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setLines([]);
    setSaving(false);
    if (next === 'lines') {
      try {
        const detail = await apiGet<any>(`/private/consolidation/trial-balances/${id}`);
        setSelected(detail);
        setLines(
          (detail?.lines || []).map((line: any) => ({
            account_code: line.accountCode,
            account_name: line.accountName,
            account_type: line.accountType,
            debit: String(line.debit),
            credit: String(line.credit),
          })),
        );
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load trial balance'));
        setAction(null);
      }
    }
    if (next === 'run_detail') {
      try {
        setSelected(
          await apiGet<any>(`/private/consolidation/runs/${id}`),
        );
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Unable to load run'));
        setAction(null);
      }
    }
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'entity':
          await apiPost('/private/consolidation/entities', {
            code: form.code,
            name: form.name,
            country: form.country || undefined,
            functional_currency: form.currency,
            parent_id: form.parent_id || undefined,
            ownership_pct: Number(form.ownership_pct),
            consolidation_method: form.method,
            notes: form.notes || undefined,
          });
          break;
        case 'entity_status':
          await apiPatch(`/private/consolidation/entities/${targetId}/status`, {
            status: form.status,
          });
          break;
        case 'rate':
          await apiPost('/private/consolidation/fx-rates', {
            period: form.period,
            from_currency: form.from_currency,
            to_currency: form.to_currency,
            rate_type: form.rate_type,
            rate: Number(form.rate),
            source: form.source || undefined,
          });
          break;
        case 'trial-balance':
          await apiPost('/private/consolidation/trial-balances', {
            entity_id: form.entity_id,
            period: form.period,
            notes: form.notes || undefined,
          });
          break;
        case 'lines':
          await apiPut(`/private/consolidation/trial-balances/${targetId}/lines`, {
            lines: lines.map((line) => ({
              account_code: String(line.account_code || '').trim(),
              account_name: String(line.account_name || '').trim(),
              account_type: line.account_type,
              debit: Number(line.debit || 0),
              credit: Number(line.credit || 0),
            })),
          });
          break;
        case 'tb_submit':
          await apiPost(`/private/consolidation/trial-balances/${targetId}/submit`, {});
          break;
        case 'tb_approve':
          await apiPost(`/private/consolidation/trial-balances/${targetId}/approve`, {
            notes: form.notes || undefined,
          });
          break;
        case 'tb_lock':
          await apiPost(`/private/consolidation/trial-balances/${targetId}/lock`, {});
          break;
        case 'ic':
          await apiPost('/private/consolidation/intercompany', {
            period: form.period,
            from_entity_id: form.from_entity_id,
            to_entity_id: form.to_entity_id,
            doc_type: form.doc_type,
            reference: form.reference,
            amount: Number(form.amount),
            currency: form.currency,
            description: form.description || undefined,
          });
          break;
        case 'ic_match':
          await apiPost('/private/consolidation/intercompany/match', {
            period: form.period,
            tolerance: Number(form.tolerance),
          });
          break;
        case 'ic_status':
          await apiPatch(`/private/consolidation/intercompany/${targetId}/status`, {
            status: form.ic_status,
          });
          break;
        case 'run': {
          let manual: any[] = [];
          if (form.manual_eliminations.trim()) {
            manual = JSON.parse(form.manual_eliminations);
            if (!Array.isArray(manual)) throw new Error('Manual eliminations must be a JSON array');
          }
          await apiPost('/private/consolidation/runs', {
            period: form.period,
            base_currency: form.base_currency,
            tolerance: Number(form.tolerance),
            eliminate_unmatched: form.eliminate_unmatched === 'true',
            manual_eliminations: manual,
          });
          break;
        }
        case 'run_post':
          await apiPost(`/private/consolidation/runs/${targetId}/post`, {});
          break;
        case 'run_lock':
          await apiPost(`/private/consolidation/runs/${targetId}/lock`, {});
          break;
        case 'run_detail':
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
          {options.map((option) => (
            <option key={option} value={option}>{option}</option>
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

  const entityName = (id: string) =>
    entities.find((entity) => entity.id === id)?.name || id?.slice(0, 8) || '—';

  const modalFields = (): React.ReactNode => {
    switch (action) {
      case 'entity':
        return (
          <>
            {field('code', 'Code')}
            {field('name', 'Name')}
            {field('currency', 'Functional currency')}
            {field('country', 'Country')}
            {field('parent_id', 'Parent entity ID (optional UUID)')}
            {field('ownership_pct', 'Direct ownership %', 'number')}
            {field('method', 'Consolidation method', 'select', METHODS)}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'entity_status':
        return field('status', 'New status', 'select', ['active', 'inactive']);
      case 'rate':
        return (
          <>
            {field('period', 'Period (YYYY-MM)')}
            {field('from_currency', 'From currency')}
            {field('to_currency', 'To currency')}
            {field('rate_type', 'Rate type', 'select', RATE_TYPES)}
            {field('rate', 'Rate', 'number')}
            {field('source', 'Source')}
          </>
        );
      case 'trial-balance':
        return (
          <>
            {field('entity_id', 'Entity ID (UUID)')}
            {field('period', 'Period (YYYY-MM)')}
            {field('notes', 'Notes', 'textarea')}
          </>
        );
      case 'lines':
        return (
          <div className="md:col-span-2 space-y-3">
            <div className="grid grid-cols-5 gap-2 text-xs text-muted-foreground">
              <span>Account code</span><span>Name</span><span>Type</span><span>Debit</span><span>Credit</span>
            </div>
            {lines.map((line, index) => (
              <div className="grid grid-cols-5 gap-2" key={`line-${index}`}>
                <Input
                  value={line.account_code}
                  onChange={(event) =>
                    setLines(lines.map((row, i) => i === index ? { ...row, account_code: event.target.value } : row))
                  }
                />
                <Input
                  value={line.account_name}
                  onChange={(event) =>
                    setLines(lines.map((row, i) => i === index ? { ...row, account_name: event.target.value } : row))
                  }
                />
                <Select
                  value={line.account_type}
                  onValueChange={(value) =>
                    setLines(lines.map((row, i) => i === index ? { ...row, account_type: value } : row))
                  }
                >
                  {ACCOUNT_TYPES.map((type) => <option key={type}>{type}</option>)}
                </Select>
                <Input
                  type="number"
                  value={line.debit}
                  onChange={(event) =>
                    setLines(lines.map((row, i) => i === index ? { ...row, debit: event.target.value } : row))
                  }
                />
                <Input
                  type="number"
                  value={line.credit}
                  onChange={(event) =>
                    setLines(lines.map((row, i) => i === index ? { ...row, credit: event.target.value } : row))
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="col-span-5 justify-self-end"
                  onClick={() => setLines(lines.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3 w-3" /> Remove line
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setLines([
                  ...lines,
                  { account_code: '', account_name: '', account_type: 'asset', debit: '0', credit: '0' },
                ])
              }
            >
              <Plus className="mr-2 h-3 w-3" /> Add line
            </Button>
            <p className="text-xs text-muted-foreground">
              Debits must equal credits exactly. Only a draft balance can be edited.
            </p>
          </div>
        );
      case 'tb_approve':
        return field('notes', 'Review notes', 'textarea');
      case 'ic':
        return (
          <>
            {field('period', 'Period (YYYY-MM)')}
            {field('from_entity_id', 'From entity ID (UUID)')}
            {field('to_entity_id', 'To entity ID (UUID)')}
            {field('doc_type', 'Document type', 'select', DOC_TYPES)}
            {field('reference', 'Reference')}
            {field('amount', 'Amount', 'number')}
            {field('currency', 'Currency')}
            {field('description', 'Description', 'textarea')}
          </>
        );
      case 'ic_match':
        return (
          <>
            {field('period', 'Period (YYYY-MM, blank = all)')}
            {field('tolerance', 'Amount tolerance', 'number')}
          </>
        );
      case 'ic_status':
        return field('ic_status', 'New status', 'select', ['open', 'disputed']);
      case 'run':
        return (
          <>
            {field('period', 'Period (YYYY-MM)')}
            {field('base_currency', 'Reporting currency')}
            {field('tolerance', 'IC amount tolerance', 'number')}
            {field('eliminate_unmatched', 'Force-eliminate unmatched legs', 'select', ['false', 'true'])}
            {field('manual_eliminations', 'Manual eliminations (JSON array, optional)', 'textarea')}
          </>
        );
      case 'run_detail':
        return (
          <div className="md:col-span-2 space-y-2 text-sm">
            <p className="font-medium">{selected?.period} · {selected?.base_currency} · {selected?.status}</p>
            <p className="text-muted-foreground">
              {(selected?.warnings || []).length === 0
                ? 'No calculation warnings.'
                : (selected?.warnings || []).join(' · ')}
            </p>
            <p className="text-muted-foreground">
              {(selected?.eliminations || []).length} elimination entries · balance check {money(selected?.balance_check, selected?.base_currency)}
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  const modalTitle: Record<Action, string> = {
    entity: 'Register a legal entity',
    entity_status: 'Change entity status',
    rate: 'Upsert FX rate',
    'trial-balance': 'Open a trial balance',
    lines: 'Edit trial balance lines',
    tb_submit: 'Submit trial balance',
    tb_approve: 'Approve trial balance',
    tb_lock: 'Lock trial balance',
    ic: 'Record intercompany leg',
    ic_match: 'Match intercompany legs',
    ic_status: 'Update intercompany status',
    run: 'Calculate consolidation',
    run_post: 'Post consolidation run',
    run_lock: 'Lock consolidation run',
    run_detail: 'Run details',
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { id: 'entities', label: 'Entities', icon: <Building2 className="h-4 w-4" /> },
    { id: 'trial-balances', label: 'Trial balances', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'intercompany', label: 'Intercompany', icon: <ArrowRightLeft className="h-4 w-4" /> },
    { id: 'fx', label: 'FX rates', icon: <Scale className="h-4 w-4" /> },
    { id: 'runs', label: 'Runs', icon: <Calculator className="h-4 w-4" /> },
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
          <Skeleton className="h-4 w-24" /> <Skeleton className="h-4 w-64" />
        </div>
      </div>
    );
  }

  const latest = summary?.latest_run;

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Financial Consolidation</h1>
          <p className="text-sm text-muted-foreground">
            Multi-entity close: trial balances, intercompany elimination, FX translation and minority interest.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => void open('run')}>
            <Calculator className="mr-2 h-4 w-4" /> Run consolidation
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Active entities</p><p className="text-xl font-semibold">{summary?.entities?.active || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Trial balances</p><p className="text-xl font-semibold">{summary?.trial_balances?.total || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Open intercompany</p><p className="text-xl font-semibold">{summary?.intercompany?.open || 0}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Last net income</p><p className="text-xl font-semibold">{money(latest?.net_income, latest?.base_currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Balance check</p><p className="text-xl font-semibold">{money(latest?.balance_check, latest?.base_currency)}</p></Card>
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
          <div className="space-y-4">
            {latest ? (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Latest run · {latest.period} · {latest.base_currency}</p>
                    <p className="text-xs text-muted-foreground">Calculated {latest.calculated_at ? new Date(latest.calculated_at).toLocaleString() : '—'}</p>
                  </div>
                  <Badge variant={tone(latest.status)}>{latest.status}</Badge>
                </div>
                <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Assets</p><p className="font-semibold">{money(latest.total_assets, latest.base_currency)}</p></Card>
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Liabilities</p><p className="font-semibold">{money(latest.total_liabilities, latest.base_currency)}</p></Card>
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Total equity</p><p className="font-semibold">{money(latest.total_equity, latest.base_currency)}</p></Card>
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Minority interest</p><p className="font-semibold">{money(latest.minority_interest, latest.base_currency)}</p></Card>
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Revenue</p><p className="font-semibold">{money(latest.total_revenue, latest.base_currency)}</p></Card>
                  <Card className="p-3"><p className="text-xs text-muted-foreground">Net income</p><p className="font-semibold">{money(latest.net_income, latest.base_currency)}</p></Card>
                </div>
              </>
            ) : <EmptyState title="No consolidation run" description="Register entities, approve their trial balances, then run consolidation." />}
            <div className="grid gap-3 md:grid-cols-3">
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">Entity hierarchy roots</p>
                {(tree?.roots || []).length === 0 ? <p className="text-sm">No entities</p> : (
                  <ul className="space-y-1 text-sm">
                    {tree.roots.map((root: any) => (
                      <li key={root.id}>{root.code} · {root.name} · {num(root.effective_pct)}% effective</li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">Trial balance states</p>
                {Object.entries(summary?.trial_balances?.by_status || {}).length === 0 ? <p className="text-sm">None</p> : (
                  <ul className="space-y-1 text-sm">
                    {Object.entries(summary?.trial_balances?.by_status || {}).map(([status, count]) => (
                      <li key={status}>{status}: {String(count)}</li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">Intercompany states</p>
                <ul className="space-y-1 text-sm">
                  <li>Open: {summary?.intercompany?.open || 0}</li>
                  <li>Matched: {summary?.intercompany?.matched || 0}</li>
                  <li>Disputed: {summary?.intercompany?.disputed || 0}</li>
                </ul>
              </Card>
            </div>
          </div>
        )}

        {tab === 'entities' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('entity')}><Plus className="mr-2 h-3 w-3" /> New entity</Button>
            </div>
            {table(
              ['Code', 'Name', 'Currency', 'Parent', 'Direct %', 'Effective %', 'Method', 'Status', 'Actions'],
              entities.map((row) => [
                <td className="p-2 font-mono" key="code">{row.code}</td>,
                <td className="p-2" key="name">{row.name}</td>,
                <td className="p-2" key="currency">{row.functionalCurrency}</td>,
                <td className="p-2" key="parent">{row.parentId ? entityName(row.parentId) : '—'}</td>,
                <td className="p-2" key="direct">{num(row.ownershipPct)}</td>,
                <td className="p-2" key="effective">{num(tree?.roots?.find((r: any) => r.id === row.id)?.effective_pct)}</td>,
                <td className="p-2" key="method"><Badge variant="outline">{row.consolidationMethod}</Badge></td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <Button size="sm" variant="outline" onClick={() => void open('entity_status', row.id)}>
                    {row.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'trial-balances' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('trial-balance')}><Plus className="mr-2 h-3 w-3" /> Open period</Button>
            </div>
            {table(
              ['Period', 'Entity', 'Currency', 'Lines', 'Debit', 'Credit', 'Difference', 'Status', 'Actions'],
              balances.map((row) => [
                <td className="p-2 font-mono" key="period">{row.period}</td>,
                <td className="p-2" key="entity">{entityName(row.entityId)}</td>,
                <td className="p-2" key="currency">{row.currency}</td>,
                <td className="p-2" key="lines">{row.lineCount}</td>,
                <td className="p-2" key="debit">{money(row.totalDebit, row.currency)}</td>,
                <td className="p-2" key="credit">{money(row.totalCredit, row.currency)}</td>,
                <td className="p-2" key="diff">{money(row.difference, row.currency)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    {row.status === 'draft' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => void open('lines', row.id)}>Lines</Button>
                        <Button size="sm" variant="outline" onClick={() => void open('tb_submit', row.id)}>Submit</Button>
                      </>
                    )}
                    {row.status === 'submitted' && (
                      <Button size="sm" variant="outline" onClick={() => void open('tb_approve', row.id)}>Approve</Button>
                    )}
                    {row.status === 'approved' && (
                      <Button size="sm" variant="outline" onClick={() => void open('tb_lock', row.id)}>Lock</Button>
                    )}
                    {row.status === 'locked' && <Lock className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'intercompany' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => void open('ic_match')}>
                <ArrowRightLeft className="mr-2 h-3 w-3" /> Match legs
              </Button>
              <Button size="sm" onClick={() => void open('ic')}><Plus className="mr-2 h-3 w-3" /> New leg</Button>
            </div>
            {table(
              ['Period', 'From', 'To', 'Type', 'Reference', 'Amount', 'Status', 'Actions'],
              ic.map((row) => [
                <td className="p-2 font-mono" key="period">{row.period}</td>,
                <td className="p-2" key="from">{entityName(row.fromEntityId)}</td>,
                <td className="p-2" key="to">{entityName(row.toEntityId)}</td>,
                <td className="p-2" key="type">{row.docType}</td>,
                <td className="p-2 font-mono" key="ref">{row.reference}</td>,
                <td className="p-2" key="amount">{money(row.amount, row.currency)}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="actions">
                  {['open', 'matched'].includes(row.status) && (
                    <Button size="sm" variant="outline" onClick={() => void open('ic_status', row.id)}>
                      {row.status === 'matched' ? 'Reopen' : 'Dispute'}
                    </Button>
                  )}
                </td>,
              ]),
            )}
          </div>
        )}

        {tab === 'fx' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void open('rate')}><Plus className="mr-2 h-3 w-3" /> Upsert rate</Button>
            </div>
            {table(
              ['Period', 'Pair', 'Type', 'Rate', 'Source'],
              rates.map((row) => [
                <td className="p-2 font-mono" key="period">{row.period}</td>,
                <td className="p-2" key="pair">{row.fromCurrency} → {row.toCurrency}</td>,
                <td className="p-2" key="type"><Badge variant="outline">{row.rateType}</Badge></td>,
                <td className="p-2" key="rate">{num(row.rate, 0).toFixed(6)}</td>,
                <td className="p-2" key="source">{row.source || '—'}</td>,
              ]),
            )}
          </div>
        )}

        {tab === 'runs' && (
          <div className="space-y-4">
            {table(
              ['Period', 'Currency', 'Status', 'Entities', 'Eliminations', 'Assets', 'Equity', 'Balance check', 'Actions'],
              runs.map((row) => [
                <td className="p-2 font-mono" key="period">{row.period}</td>,
                <td className="p-2" key="currency">{row.baseCurrency}</td>,
                <td className="p-2" key="status"><Badge variant={tone(row.status)}>{row.status}</Badge></td>,
                <td className="p-2" key="entities">{row.entityCount}</td>,
                <td className="p-2" key="elims">{row.eliminationCount}</td>,
                <td className="p-2" key="assets">{money(row.totalAssets, row.baseCurrency)}</td>,
                <td className="p-2" key="equity">{money(row.totalEquity, row.baseCurrency)}</td>,
                <td className="p-2" key="check">
                  {Math.abs(num(row.balanceCheck)) <= 0.01
                    ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    : <AlertTriangle className="h-4 w-4 text-destructive" />}
                </td>,
                <td className="p-2" key="actions">
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => void open('run_detail', row.id)}>Details</Button>
                    {row.status === 'calculated' && (
                      <Button size="sm" variant="outline" onClick={() => void open('run_post', row.id)}>Post</Button>
                    )}
                    {row.status === 'posted' && (
                      <Button size="sm" variant="outline" onClick={() => void open('run_lock', row.id)}>Lock</Button>
                    )}
                  </div>
                </td>,
              ]),
            )}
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
            {action !== 'run_detail' && (
              <Button onClick={() => void submit()} disabled={saving}>
                {saving ? 'Saving…' : 'Submit'}
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
