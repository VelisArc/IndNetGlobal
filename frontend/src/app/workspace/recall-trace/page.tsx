'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Download,
  FileSearch,
  GitBranch,
  ListTodo,
  Plus,
  RefreshCw,
  ShieldAlert,
  Target,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

interface RecallCase {
  id: string;
  case_number: string;
  title: string;
  product_sku: string;
  product_name: string;
  reason: string;
  severity: string;
  status: string;
  affected_quantity: number;
  discovered_date: string | null;
  disposition: string | null;
  created_at: string;
}

interface Genealogy {
  id: string;
  lot_number: string;
  parent_lots: string[];
  child_lots: string[];
  source_type: string;
  source_reference: string;
  sku: string;
  quantity: number;
}

interface TraceResult {
  id: string;
  case_id: string;
  direction: string;
  seed_lots: string[];
  traced_lots: string[];
  affected_quantity: number;
  depth: number;
  cycles: string[];
  created_at: string;
}

interface RecallTask {
  id: string;
  case_id: string;
  task_number: string;
  action_type: string;
  title: string;
  status: string;
  assignee_user_id: string | null;
  due_date: string | null;
}

interface RecallNotification {
  id: string;
  case_id: string;
  channel: string;
  recipient: string;
  status: string;
  sent_at: string | null;
}

interface MockDrill {
  id: string;
  drill_number: string;
  product_sku: string;
  target_minutes: number;
  actual_minutes: number;
  lots_traced: number;
  score: number;
  grade: string;
  status: string;
}

interface CaseDetail {
  case: RecallCase;
  traces: TraceResult[];
  tasks: RecallTask[];
  notifications: RecallNotification[];
  risk: { score: number; band: string };
}

interface Summary {
  total_cases: number;
  open_cases: number;
  critical_cases: number;
  affected_quantity: number;
  open_tasks: number;
  overdue_tasks: number;
  traces_run: number;
  containment_rate_pct: number;
  drills_completed: number;
  average_drill_score: number;
  cases_by_status: Record<string, number>;
  cases_by_severity: Record<string, number>;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: ShieldAlert },
  { id: 'cases', label: 'Recall Cases', icon: AlertTriangle },
  { id: 'genealogy', label: 'Lot Genealogy', icon: GitBranch },
  { id: 'trace', label: 'Trace Runs', icon: FileSearch },
  { id: 'tasks', label: 'Actions', icon: ListTodo },
  { id: 'notifications', label: 'Notifications', icon: BellRing },
  { id: 'drills', label: 'Mock Drills', icon: Target },
];

const emptyCase = { title: '', product_sku: '', product_name: '', reason: 'defect', severity: 'high', affected_quantity: '0', discovered_date: '' };
const emptyGenealogy = { lot_number: '', parent_lots: '', child_lots: '', source_type: 'supplier_receipt', source_reference: '', sku: '', quantity: '0' };
const emptyTrace = { seed_lots: '', direction: 'backward', max_depth: '12' };
const emptyTask = { case_id: '', action_type: 'quarantine_stock', title: '', due_date: '' };
const emptyNotification = { case_id: '', channel: 'email', recipient: '', subject: '' };
const emptyDrill = { product_sku: '', target_minutes: '60' };

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['critical', 'failed', 'blocked', 'cancelled'].includes(status)) return 'destructive';
  if (['completed', 'done', 'sent', 'contained'].includes(status)) return 'default';
  if (['active', 'investigating', 'in_progress', 'pending'].includes(status)) return 'secondary';
  return 'outline';
}

export default function RecallTracePage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [cases, setCases] = useState<RecallCase[]>([]);
  const [genealogy, setGenealogy] = useState<Genealogy[]>([]);
  const [traces, setTraces] = useState<TraceResult[]>([]);
  const [tasks, setTasks] = useState<RecallTask[]>([]);
  const [notifications, setNotifications] = useState<RecallNotification[]>([]);
  const [drills, setDrills] = useState<MockDrill[]>([]);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [query, setQuery] = useState('');
  const [showCase, setShowCase] = useState(false);
  const [showGenealogy, setShowGenealogy] = useState(false);
  const [showTask, setShowTask] = useState(false);
  const [showNotification, setShowNotification] = useState(false);
  const [showDrill, setShowDrill] = useState(false);
  const [caseForm, setCaseForm] = useState(emptyCase);
  const [genealogyForm, setGenealogyForm] = useState(emptyGenealogy);
  const [traceForm, setTraceForm] = useState(emptyTrace);
  const [taskForm, setTaskForm] = useState(emptyTask);
  const [notificationForm, setNotificationForm] = useState(emptyNotification);
  const [drillForm, setDrillForm] = useState(emptyDrill);
  const [bulkGen, setBulkGen] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, c, g, t, k, n, d] = await Promise.all([
        apiGet<Summary>('/private/recall-trace/summary'),
        apiGet<RecallCase[]>('/private/recall-trace/cases'),
        apiGet<Genealogy[]>('/private/recall-trace/genealogy'),
        apiGet<TraceResult[]>('/private/recall-trace/traces'),
        apiGet<RecallTask[]>('/private/recall-trace/tasks'),
        apiGet<RecallNotification[]>('/private/recall-trace/notifications'),
        apiGet<MockDrill[]>('/private/recall-trace/drills'),
      ]);
      setSummary(s);
      setCases(c || []);
      setGenealogy(g || []);
      setTraces(t || []);
      setTasks(k || []);
      setNotifications(n || []);
      setDrills(d || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load recall traceability data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredCases = useMemo(
    () => cases.filter((row) => `${row.case_number} ${row.title} ${row.product_sku}`.toLowerCase().includes(query.toLowerCase())),
    [cases, query],
  );

  const openCase = async (id: string) => {
    try {
      setDetail(await apiGet<CaseDetail>(`/private/recall-trace/cases/${id}`));
      setTab('cases');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to open recall case'));
    }
  };

  const act = async (url: string, body: unknown, message: string) => {
    try {
      await apiPost(url, body);
      toast.success(message);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, message));
    }
  };

  const createCase = async () => {
    await act('/private/recall-trace/cases', { ...caseForm, affected_quantity: Number(caseForm.affected_quantity) }, 'Recall case created');
    setShowCase(false);
    setCaseForm(emptyCase);
  };

  const createGenealogy = async () => {
    await act('/private/recall-trace/genealogy', {
      ...genealogyForm,
      parent_lots: genealogyForm.parent_lots.split(',').map((x) => x.trim()).filter(Boolean),
      child_lots: genealogyForm.child_lots.split(',').map((x) => x.trim()).filter(Boolean),
      quantity: Number(genealogyForm.quantity),
    }, 'Genealogy record added');
    setShowGenealogy(false);
    setGenealogyForm(emptyGenealogy);
  };

  const importGenealogy = async () => {
    let rows: unknown;
    try {
      rows = JSON.parse(bulkGen);
    } catch {
      toast.error('Enter a valid JSON array of genealogy records');
      return;
    }
    try {
      const result = await apiPost<{ created: number }>('/private/recall-trace/genealogy/bulk', rows);
      toast.success(`${result.created} genealogy records imported`);
      setBulkGen('');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Import failed'));
    }
  };

  const runTrace = async () => {
    if (!detail) return;
    await act(`/private/recall-trace/cases/${detail.case.id}/trace`, {
      seed_lots: traceForm.seed_lots.split(',').map((x) => x.trim()).filter(Boolean),
      direction: traceForm.direction,
      max_depth: Number(traceForm.max_depth),
    }, 'Trace completed');
    setDetail(await apiGet<CaseDetail>(`/private/recall-trace/cases/${detail.case.id}`));
  };

  const createTask = async () => {
    await act('/private/recall-trace/tasks', taskForm, 'Action created');
    setShowTask(false);
    setTaskForm(emptyTask);
  };

  const createNotification = async () => {
    await act('/private/recall-trace/notifications', notificationForm, 'Notification recorded');
    setShowNotification(false);
    setNotificationForm(emptyNotification);
  };

  const createDrill = async () => {
    await act('/private/recall-trace/drills', { ...drillForm, target_minutes: Number(drillForm.target_minutes) }, 'Mock drill scheduled');
    setShowDrill(false);
    setDrillForm(emptyDrill);
  };

  const exportCases = async () => {
    try {
      const csv = await apiGet<string>('/private/recall-trace/cases/export');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'recall-cases.csv';
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Recall register exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to export cases'));
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Recall &amp; Lot Traceability</h1>
          <p className="text-sm text-muted-foreground">Digital-thread genealogy, forward/backward trace, recall actions and mock drills.</p>
        </div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button variant="outline" onClick={() => void exportCases()}><Download className="mr-2 h-4 w-4" />Export</Button><Button onClick={() => setShowCase(true)}><Plus className="mr-2 h-4 w-4" />New recall</Button></div>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Open recalls</p><p className="text-2xl font-semibold">{summary?.open_cases ?? 0}</p><p className="text-xs text-destructive">{summary?.critical_cases ?? 0} critical</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Affected quantity</p><p className="text-2xl font-semibold">{Number(summary?.affected_quantity ?? 0).toLocaleString('en-IN')}</p><p className="text-xs text-muted-foreground">across all cases</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Open actions</p><p className="text-2xl font-semibold">{summary?.open_tasks ?? 0}</p><p className="text-xs text-destructive">{summary?.overdue_tasks ?? 0} overdue</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Containment rate</p><p className="text-2xl font-semibold">{summary?.containment_rate_pct ?? 0}%</p><p className="text-xs text-muted-foreground">{summary?.traces_run ?? 0} traces run</p></Card>
          </div>
          <Card className="p-5">
            <h2 className="mb-4 font-semibold">Latest recall cases</h2>
            {cases.length === 0 ? <EmptyState title="No recall cases recorded." /> : (
              <div className="space-y-2">
                {cases.slice(0, 8).map((row) => (
                  <button key={row.id} className="flex w-full items-center justify-between rounded-lg border p-3 text-left hover:bg-muted/40" onClick={() => void openCase(row.id)}>
                    <div><p className="font-medium">{row.case_number} · {row.title}</p><p className="text-xs text-muted-foreground">{row.product_sku} · {row.reason}</p></div>
                    <div className="flex items-center gap-2"><Badge variant={statusVariant(row.severity)}>{row.severity}</Badge><Badge variant={statusVariant(row.status)}>{row.status}</Badge></div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'cases' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <Input className="max-w-sm" placeholder="Search case number, title or SKU" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Button size="sm" onClick={() => setShowCase(true)}><Plus className="mr-2 h-4 w-4" />New recall</Button>
          </div>
          {filteredCases.length === 0 ? <EmptyState title="No recall cases match this view." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Case</th><th>Product</th><th>Reason</th><th>Affected</th><th>Severity</th><th>Status</th><th /></tr></thead><tbody>
              {filteredCases.map((row) => (
                <tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.case_number}</td><td>{row.product_sku}</td><td>{row.reason}</td><td>{Number(row.affected_quantity).toLocaleString('en-IN')}</td><td><Badge variant={statusVariant(row.severity)}>{row.severity}</Badge></td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td><td><Button size="sm" variant="outline" onClick={() => void openCase(row.id)}>Open</Button></td></tr>
              ))}
            </tbody></table></div>
          )}
          {detail && (
            <div className="mt-6 space-y-4 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="font-semibold">{detail.case.case_number} · {detail.case.title}</h2><p className="text-xs text-muted-foreground">Risk {detail.risk.score}/100 ({detail.risk.band})</p></div>
                <div className="flex flex-wrap gap-2">
                  {detail.case.status === 'draft' && <Button size="sm" onClick={() => void act(`/private/recall-trace/cases/${detail.case.id}/transition`, { status: 'investigating' }, 'Investigation started')}>Investigate</Button>}
                  {detail.case.status === 'investigating' && <Button size="sm" onClick={() => void act(`/private/recall-trace/cases/${detail.case.id}/transition`, { status: 'active' }, 'Recall activated')}>Activate recall</Button>}
                  {['active', 'investigating'].includes(detail.case.status) && <Button size="sm" variant="outline" onClick={() => void act(`/private/recall-trace/cases/${detail.case.id}/transition`, { status: 'contained' }, 'Recall contained')}>Contain</Button>}
                  {detail.case.status === 'contained' && <Button size="sm" variant="outline" onClick={() => void act(`/private/recall-trace/cases/${detail.case.id}/transition`, { status: 'completed' }, 'Recall closed')}>Close</Button>}
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Card className="p-3"><p className="text-xs text-muted-foreground">Trace runs</p><p className="text-lg font-semibold">{detail.traces.length}</p></Card>
                <Card className="p-3"><p className="text-xs text-muted-foreground">Actions</p><p className="text-lg font-semibold">{detail.tasks.length}</p></Card>
                <Card className="p-3"><p className="text-xs text-muted-foreground">Notifications</p><p className="text-lg font-semibold">{detail.notifications.length}</p></Card>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2"><p className="text-sm font-semibold">Run a lot trace</p><Input placeholder="Lots, comma separated" value={traceForm.seed_lots} onChange={(event) => setTraceForm({ ...traceForm, seed_lots: event.target.value })} /><div className="flex gap-2"><Select value={traceForm.direction} onChange={(event) => setTraceForm({ ...traceForm, direction: event.target.value })}><option value="backward">Backward (upstream)</option><option value="forward">Forward (downstream)</option></Select><Button onClick={() => void runTrace()}>Trace</Button></div></div>
                <div className="space-y-2"><p className="text-sm font-semibold">Create response action</p><Input placeholder="Action title" value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value, case_id: detail.case.id })} /><Select value={taskForm.action_type} onChange={(event) => setTaskForm({ ...taskForm, action_type: event.target.value, case_id: detail.case.id })}><option value="quarantine_stock">Quarantine stock</option><option value="customer_notify">Notify customers</option><option value="supplier_notify">Notify supplier</option><option value="inspect_stock">Inspect stock</option><option value="rework">Rework</option><option value="destroy">Destroy</option></Select><Button onClick={() => void createTask()}>Add action</Button></div>
              </div>
              {detail.traces.length > 0 && <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Trace</th><th>Direction</th><th>Seeds</th><th>Lots found</th><th>Depth</th><th>Affected</th></tr></thead><tbody>{detail.traces.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{new Date(row.created_at).toLocaleString('en-IN')}</td><td>{row.direction}</td><td>{row.seed_lots.join(', ')}</td><td>{row.traced_lots.length}</td><td>{row.depth}</td><td>{Number(row.affected_quantity).toLocaleString('en-IN')}</td></tr>))}</tbody></table></div>}
            </div>
          )}
        </Card>
      )}

      {tab === 'genealogy' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Lot genealogy register</h2><Button size="sm" onClick={() => setShowGenealogy(true)}><Plus className="mr-2 h-4 w-4" />Add lot link</Button></div>
          <Textarea className="mb-2" rows={2} placeholder="Bulk import: JSON array of lot genealogy records" value={bulkGen} onChange={(event) => setBulkGen(event.target.value)} />
          <Button size="sm" variant="secondary" disabled={!bulkGen.trim()} onClick={() => void importGenealogy()}>Import JSON</Button>
          <div className="mt-4 overflow-x-auto">
            {genealogy.length === 0 ? <EmptyState title="No lot genealogy recorded yet." /> : (
              <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Lot</th><th>SKU</th><th>Parents</th><th>Children</th><th>Source</th><th>Qty</th></tr></thead><tbody>{genealogy.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.lot_number}</td><td>{row.sku}</td><td>{(row.parent_lots || []).join(', ') || '—'}</td><td>{(row.child_lots || []).join(', ') || '—'}</td><td>{row.source_type}</td><td>{Number(row.quantity).toLocaleString('en-IN')}</td></tr>))}</tbody></table>
            )}
          </div>
        </Card>
      )}

      {tab === 'trace' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Persisted trace results</h2>
          {traces.length === 0 ? <EmptyState title="Run a trace from a recall case to see results here." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Created</th><th>Case</th><th>Direction</th><th>Seeds</th><th>Lots</th><th>Depth</th><th>Cycles</th></tr></thead><tbody>{traces.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2">{new Date(row.created_at).toLocaleString('en-IN')}</td><td>{row.case_id.slice(0, 8)}</td><td>{row.direction}</td><td>{(row.seed_lots || []).join(', ')}</td><td>{(row.traced_lots || []).length}</td><td>{row.depth}</td><td>{(row.cycles || []).length}</td></tr>))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'tasks' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Response actions</h2><Button size="sm" onClick={() => setShowTask(true)}><Plus className="mr-2 h-4 w-4" />New action</Button></div>
          {tasks.length === 0 ? <EmptyState title="No recall response actions yet." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Task</th><th>Action</th><th>Title</th><th>Due</th><th>Status</th><th /></tr></thead><tbody>{tasks.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.task_number}</td><td>{row.action_type}</td><td>{row.title}</td><td>{row.due_date ? new Date(row.due_date).toLocaleDateString('en-IN') : '—'}</td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td><td>{['pending', 'in_progress', 'blocked'].includes(row.status) && <Button size="sm" variant="outline" onClick={() => void act(`/private/recall-trace/tasks/${row.id}/complete`, { status: 'done', result_notes: 'Completed from workspace' }, 'Action completed')}>Complete</Button>}</td></tr>))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'notifications' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Notification ledger</h2><Button size="sm" onClick={() => setShowNotification(true)}><Plus className="mr-2 h-4 w-4" />Record notice</Button></div>
          {notifications.length === 0 ? <EmptyState title="No recall notifications recorded." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Channel</th><th>Recipient</th><th>Subject</th><th>Status</th><th>Sent</th></tr></thead><tbody>{notifications.map((row: any) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.channel}</td><td>{row.recipient}</td><td>{row.subject || '—'}</td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td><td>{row.sent_at ? new Date(row.sent_at).toLocaleString('en-IN') : '—'}</td></tr>))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'drills' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Mock recall drills</h2><Button size="sm" onClick={() => setShowDrill(true)}><Plus className="mr-2 h-4 w-4" />Schedule drill</Button></div>
          {drills.length === 0 ? <EmptyState title="No mock drills scheduled." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Drill</th><th>Product</th><th>Target</th><th>Actual</th><th>Lots</th><th>Score</th><th>Status</th><th /></tr></thead><tbody>{drills.map((row) => (<tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.drill_number}</td><td>{row.product_sku}</td><td>{row.target_minutes}m</td><td>{row.actual_minutes}m</td><td>{row.lots_traced}</td><td>{row.score} ({row.grade})</td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td><td>{row.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => void act(`/private/recall-trace/drills/${row.id}/complete`, { actual_minutes: row.target_minutes, lots_traced: 10 }, 'Drill completed')}>Complete</Button>}</td></tr>))}</tbody></table></div>
          )}
        </Card>
      )}

      <Modal isOpen={showCase} onClose={() => setShowCase(false)} title="Open a recall case">
        <div className="space-y-3">
          <Input placeholder="Case title" value={caseForm.title} onChange={(event) => setCaseForm({ ...caseForm, title: event.target.value })} />
          <div className="grid grid-cols-2 gap-2"><Input placeholder="Product SKU" value={caseForm.product_sku} onChange={(event) => setCaseForm({ ...caseForm, product_sku: event.target.value })} /><Input placeholder="Product name" value={caseForm.product_name} onChange={(event) => setCaseForm({ ...caseForm, product_name: event.target.value })} /></div>
          <div className="grid grid-cols-3 gap-2"><Select value={caseForm.reason} onChange={(event) => setCaseForm({ ...caseForm, reason: event.target.value })}><option value="defect">Defect</option><option value="safety">Safety</option><option value="contamination">Contamination</option><option value="labeling">Labeling</option><option value="regulatory">Regulatory</option></Select><Select value={caseForm.severity} onChange={(event) => setCaseForm({ ...caseForm, severity: event.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></Select><Input placeholder="Affected qty" value={caseForm.affected_quantity} onChange={(event) => setCaseForm({ ...caseForm, affected_quantity: event.target.value })} /></div>
          <Button className="w-full" onClick={() => void createCase()}><CheckCircle2 className="mr-2 h-4 w-4" />Create case</Button>
        </div>
      </Modal>

      <Modal isOpen={showGenealogy} onClose={() => setShowGenealogy(false)} title="Add lot genealogy">
        <div className="space-y-3">
          <Input placeholder="Lot number" value={genealogyForm.lot_number} onChange={(event) => setGenealogyForm({ ...genealogyForm, lot_number: event.target.value })} />
          <Input placeholder="SKU" value={genealogyForm.sku} onChange={(event) => setGenealogyForm({ ...genealogyForm, sku: event.target.value })} />
          <div className="grid grid-cols-2 gap-2"><Input placeholder="Parent lots (comma separated)" value={genealogyForm.parent_lots} onChange={(event) => setGenealogyForm({ ...genealogyForm, parent_lots: event.target.value })} /><Input placeholder="Child lots (comma separated)" value={genealogyForm.child_lots} onChange={(event) => setGenealogyForm({ ...genealogyForm, child_lots: event.target.value })} /></div>
          <Input placeholder="Source reference" value={genealogyForm.source_reference} onChange={(event) => setGenealogyForm({ ...genealogyForm, source_reference: event.target.value })} />
          <Button className="w-full" onClick={() => void createGenealogy()}>Add record</Button>
        </div>
      </Modal>

      <Modal isOpen={showTask} onClose={() => setShowTask(false)} title="Create response action">
        <div className="space-y-3">
          <Select value={taskForm.case_id} onChange={(event) => setTaskForm({ ...taskForm, case_id: event.target.value })}><option value="">Select a recall case</option>{cases.map((row) => (<option key={row.id} value={row.id}>{row.case_number}</option>))}</Select>
          <Input placeholder="Action title" value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} />
          <Button className="w-full" onClick={() => void createTask()} disabled={!taskForm.case_id}>Create action</Button>
        </div>
      </Modal>

      <Modal isOpen={showNotification} onClose={() => setShowNotification(false)} title="Record a recall notice">
        <div className="space-y-3">
          <Select value={notificationForm.case_id} onChange={(event) => setNotificationForm({ ...notificationForm, case_id: event.target.value })}><option value="">Select a recall case</option>{cases.map((row) => (<option key={row.id} value={row.id}>{row.case_number}</option>))}</Select>
          <Input placeholder="Recipient" value={notificationForm.recipient} onChange={(event) => setNotificationForm({ ...notificationForm, recipient: event.target.value })} />
          <Input placeholder="Subject" value={notificationForm.subject} onChange={(event) => setNotificationForm({ ...notificationForm, subject: event.target.value })} />
          <Button className="w-full" onClick={() => void createNotification()} disabled={!notificationForm.case_id}>Record notice</Button>
        </div>
      </Modal>

      <Modal isOpen={showDrill} onClose={() => setShowDrill(false)} title="Schedule a mock recall drill">
        <div className="space-y-3">
          <Input placeholder="Product SKU" value={drillForm.product_sku} onChange={(event) => setDrillForm({ ...drillForm, product_sku: event.target.value })} />
          <Input placeholder="Target minutes" value={drillForm.target_minutes} onChange={(event) => setDrillForm({ ...drillForm, target_minutes: event.target.value })} />
          <Button className="w-full" onClick={() => void createDrill()}>Schedule drill</Button>
        </div>
      </Modal>
    </div>
  );
}
