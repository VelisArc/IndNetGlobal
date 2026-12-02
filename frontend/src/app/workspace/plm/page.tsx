'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  Layers,
  Plus,
  RefreshCw,
  GitCompare,
  Calculator,
  Download,
  Network,
  ShieldCheck,
  ClipboardList,
  Play,
  X,
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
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

type Tone = 'success' | 'warning' | 'danger' | 'default' | 'info';

const STATUS_TONE: Record<string, Tone> = {
  draft: 'default',
  approved: 'info',
  released: 'success',
  obsolete: 'danger',
  review: 'warning',
  in_progress: 'info',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'danger',
};

const REVISION_STATES = ['draft', 'approved', 'released', 'obsolete'];
const ECO_STATES = [
  'draft',
  'review',
  'approved',
  'in_progress',
  'completed',
  'rejected',
  'cancelled',
];
const ACTION_TYPES = [
  'add_line',
  'update_line',
  'remove_line',
  'replace_part',
  'set_cost',
  'set_scrap',
  'release_revision',
  'custom',
];

const emptyRevision = {
  product_name: '',
  sku: '',
  description: '',
  revision_number: '',
  change_summary: '',
  currency: 'INR',
};
const emptyLine = {
  component_name: '',
  child_sku: '',
  child_revision_id: '',
  quantity: '1',
  unit: 'pcs',
  scrap_pct: '0',
  make_or_buy: 'buy',
  unit_cost: '0',
  reference_designators: '',
  notes: '',
};
const emptyEco = { title: '', reason: '', impact: '', priority: 'medium', target_revision_id: '', assignee_name: '' };
const emptyAction = {
  action_type: 'add_line',
  target_line_id: '',
  target_revision_id: '',
  payload: '{}',
  owner_name: '',
  notes: '',
};

function label(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function money(value: any, currency = 'INR') {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function PlmPage() {
  const [tab, setTab] = useState<'revisions' | 'eco' | 'cost'>('revisions');
  const [summary, setSummary] = useState<any>(null);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [ecos, setEcos] = useState<any[]>([]);
  const [blueprints, setBlueprints] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<any>(null);
  const [explosion, setExplosion] = useState<any>(null);
  const [whereUsed, setWhereUsed] = useState<any[]>([]);
  const [compareTo, setCompareTo] = useState('');
  const [comparison, setComparison] = useState<any>(null);
  const [costHistory, setCostHistory] = useState<any[]>([]);
  const [ecoDetail, setEcoDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisionForm, setRevisionForm] = useState({ ...emptyRevision });
  const [lineOpen, setLineOpen] = useState(false);
  const [lineForm, setLineForm] = useState({ ...emptyLine });
  const [ecoOpen, setEcoOpen] = useState(false);
  const [ecoForm, setEcoForm] = useState({ ...emptyEco });
  const [actionOpen, setActionOpen] = useState(false);
  const [actionForm, setActionForm] = useState({ ...emptyAction });

  const refresh = useCallback(async () => {
    setLoading(true);
    const [sum, revs, ecoList, bps] = await Promise.allSettled([
      apiGet<any>('/private/plm/summary'),
      apiGet<any[]>('/private/plm/revisions', { limit: 200, ...(search ? { q: search } : {}) }),
      apiGet<any[]>('/private/plm/eco', { limit: 200 }),
      apiGet<any[]>('/private/procurement/blueprints', { limit: 100 }),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (revs.status === 'fulfilled') setRevisions(revs.value || []);
    if (ecoList.status === 'fulfilled') setEcos(ecoList.value || []);
    if (bps.status === 'fulfilled') setBlueprints(Array.isArray(bps.value) ? bps.value : (bps.value as any)?.blueprints || []);
    setLoading(false);
  }, [search]);

  useEffect(() => { void refresh(); }, [refresh]);

  const loadRevision = useCallback(async (id: string) => {
    if (!id) { setDetail(null); return; }
    setBusy(true);
    try {
      const [d, used, history] = await Promise.allSettled([
        apiGet<any>(`/private/plm/revisions/${id}`),
        apiGet<any>(`/private/plm/revisions/${id}/where-used`),
        apiGet<any[]>(`/private/plm/revisions/${id}/cost-history`),
      ]);
      if (d.status === 'fulfilled') setDetail(d.value);
      if (used.status === 'fulfilled') setWhereUsed(used.value?.parents || []);
      if (history.status === 'fulfilled') setCostHistory(history.value || []);
      setExplosion(null);
      setComparison(null);
    } finally { setBusy(false); }
  }, []);

  useEffect(() => {
    if (selectedId) void loadRevision(selectedId);
  }, [selectedId, loadRevision]);

  const selected = useMemo(
    () => revisions.find((r) => r.id === selectedId) || detail?.revision || null,
    [revisions, selectedId, detail],
  );
  const lines = detail?.lines || [];

  const run = async (fn: () => Promise<any>, message: string) => {
    setBusy(true);
    try {
      const result = await fn();
      toast.success(message);
      await refresh();
      if (selectedId) await loadRevision(selectedId);
      return result;
    } catch (err) {
      toast.error(apiErrorMessage(err, message));
      return null;
    } finally { setBusy(false); }
  };

  const createRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await run(
      () => apiPost<any>('/private/plm/revisions', revisionForm),
      'Revision created',
    );
    if (result?.id) {
      setRevisionOpen(false);
      setRevisionForm({ ...emptyRevision });
      setSelectedId(result.id);
    }
  };

  const importBlueprint = async (blueprintId: string) => {
    if (!blueprintId) return;
    const result = await run(
      () => apiPost<any>('/private/plm/revisions/import-blueprint', { blueprint_id: blueprintId }),
      'Blueprint imported into PLM',
    );
    if (result?.revision?.id) setSelectedId(result.revision.id);
  };

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    const payload = {
      ...lineForm,
      quantity: Number(lineForm.quantity),
      scrap_pct: Number(lineForm.scrap_pct),
      unit_cost: Number(lineForm.unit_cost),
      child_revision_id: lineForm.child_revision_id || null,
      child_sku: lineForm.child_sku || undefined,
    };
    const result = await run(() => apiPost<any>(`/private/plm/revisions/${selectedId}/lines`, payload), 'BOM line added');
    if (result) { setLineOpen(false); setLineForm({ ...emptyLine }); }
  };

  const transition = async (status: string) => {
    if (!selectedId) return;
    await run(
      () => apiPost(`/private/plm/revisions/${selectedId}/transition`, { status }),
      `Revision moved to ${label(status)}`,
    );
  };

  const explode = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const result = await apiPost<any>(`/private/plm/revisions/${selectedId}/explode`, { quantity: 1 });
      setExplosion(result);
      setTab('cost');
    } catch (err) { toast.error(apiErrorMessage(err, 'Explosion failed')); }
    finally { setBusy(false); }
  };

  const rollup = async () => {
    if (!selectedId) return;
    const result = await run(
      () => apiPost<any>(`/private/plm/revisions/${selectedId}/rollup-cost`, {}),
      'Cost rollup saved',
    );
    if (result) { setExplosion({ ...explosion, exploded: result.exploded, rollup: result.rollup }); await loadRevision(selectedId); }
  };

  const downloadCsv = async () => {
    if (!selectedId) return;
    try {
      const result = await apiGet<{ filename: string; content: string }>(
        `/private/plm/revisions/${selectedId}/csv`, { quantity: 1 },
      );
      const blob = new Blob([result.content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename || 'bom.csv';
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Exploded BOM exported');
    } catch (err) { toast.error(apiErrorMessage(err, 'Export failed')); }
  };

  const compare = async () => {
    if (!selectedId || !compareTo) return;
    setBusy(true);
    try {
      const result = await apiGet<any>(`/private/plm/revisions/${selectedId}/compare`, { to: compareTo });
      setComparison(result);
    } catch (err) { toast.error(apiErrorMessage(err, 'Comparison failed')); }
    finally { setBusy(false); }
  };

  const loadEco = async (id: string) => {
    if (!id) { setEcoDetail(null); return; }
    try { setEcoDetail(await apiGet<any>(`/private/plm/eco/${id}`)); }
    catch (err) { toast.error(apiErrorMessage(err, 'Could not load change order')); }
  };

  const createEco = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await run(() => apiPost<any>('/private/plm/eco', ecoForm), 'Change order created');
    if (result?.id) { setEcoOpen(false); setEcoForm({ ...emptyEco }); void loadEco(result.id); await refresh(); }
  };

  const addAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ecoDetail?.eco?.id) return;
    let payload: any = {};
    try { payload = JSON.parse(actionForm.payload || '{}'); }
    catch { toast.error('Payload must be valid JSON'); return; }
    const result = await run(
      () => apiPost<any>(`/private/plm/eco/${ecoDetail.eco.id}/actions`, {
        ...actionForm,
        target_line_id: actionForm.target_line_id || null,
        target_revision_id: actionForm.target_revision_id || null,
        payload,
      }),
      'Action added',
    );
    if (result) { setActionOpen(false); setActionForm({ ...emptyAction }); await loadEco(ecoDetail.eco.id); }
  };

  const transitionEco = async (status: string) => {
    if (!ecoDetail?.eco?.id) return;
    const result = await run(
      () => apiPost(`/private/plm/eco/${ecoDetail.eco.id}/transition`, { status }),
      `Change order moved to ${label(status)}`,
    );
    if (result) await loadEco(ecoDetail.eco.id);
  };

  const applyEco = async () => {
    if (!ecoDetail?.eco?.id) return;
    const result = await run(() => apiPost<any>(`/private/plm/eco/${ecoDetail.eco.id}/apply`, {}), 'Change order applied');
    if (result) {
      toast.message(`${result.applied} applied · ${result.blocked} blocked`);
      await loadEco(ecoDetail.eco.id);
      await refresh();
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 lg:p-6">
      <Toaster position="top-right" />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-slate-400">
            Product Engineering
          </p>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            Product Lifecycle &amp; BOM
          </h1>
          <p className="mt-1 max-w-3xl text-xs text-slate-500">
            Versioned multi-level bills of materials, supplier-aware cost rollups and auditable engineering change control.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()} leftIcon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
          <Button size="sm" onClick={() => setRevisionOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>New revision</Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {[
          ['Revisions', summary?.revisions],
          ['Active BOM lines', summary?.active_bom_lines],
          ['Priced lines', summary?.priced_bom_lines],
          ['Released', summary?.released_revisions],
          ['Open ECOs', summary?.open_change_orders],
          ['Cost snapshots', summary?.cost_snapshots],
          ['Change orders', summary?.engineering_change_orders],
        ].map(([name, value]) => (
          <Card key={String(name)} className="p-3">
            <p className="text-[0.6rem] font-bold uppercase tracking-wider text-slate-400">{name}</p>
            <p className="mt-1 text-lg font-black text-slate-900">{loading ? '—' : Number(value || 0)}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {([
          ['revisions', 'Revisions & BOM', Layers],
          ['eco', 'Engineering Changes', ClipboardList],
          ['cost', 'Cost & Insights', Calculator],
        ] as const).map(([key, name, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
              tab === key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-4 w-4" /> {name}
          </button>
        ))}
      </div>

      {tab === 'revisions' && (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-3">
            <Input
              placeholder="Search revisions…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Card className="divide-y divide-slate-100 p-0">
              {loading ? (
                <div className="space-y-2 p-3"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
              ) : revisions.length === 0 ? (
                <EmptyState title="No revisions yet" description="Create a revision or import a procurement blueprint." />
              ) : revisions.map((revision) => (
                <button
                  key={revision.id}
                  onClick={() => setSelectedId(revision.id)}
                  className={`w-full p-3 text-left transition-colors hover:bg-slate-50 ${selectedId === revision.id ? 'bg-slate-100' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">{revision.product_name}</span>
                    <Badge variant={STATUS_TONE[revision.status] || 'default'}>{revision.revision_number}</Badge>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{revision.sku || 'No SKU'} · {label(revision.status)}</p>
                </button>
              ))}
            </Card>
            {blueprints.length > 0 && (
              <Card className="space-y-2 p-3">
                <p className="text-[0.62rem] font-bold uppercase tracking-wider text-slate-400">Import procurement blueprint</p>
                <Select value="" onChange={(e) => void importBlueprint(e.target.value)}>
                  <option value="">Choose a blueprint…</option>
                  {blueprints.map((bp: any) => <option key={bp.id} value={bp.id}>{bp.name}</option>)}
                </Select>
              </Card>
            )}
          </div>

          <div className="space-y-3">
            {!detail ? (
              <Card className="p-8"><EmptyState title="Select a revision" description="Choose a revision from the list to inspect its bill of materials." /></Card>
            ) : (
              <>
                <Card className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-black text-slate-900">{detail.revision.product_name}</h2>
                        <Badge variant={STATUS_TONE[detail.revision.status] || 'default'}>{label(detail.revision.status)}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {detail.revision.revision_number} · {detail.revision.sku || 'No SKU'} · {money(detail.revision.total_cost, detail.revision.currency)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {REVISION_STATES.filter((s) => s !== detail.revision.status).map((status) => (
                        <Button key={status} variant="outline" size="sm" disabled={busy || detail.revision.status === 'obsolete'} onClick={() => void transition(status)}>
                          {label(status)}
                        </Button>
                      ))}
                      <Button size="sm" disabled={busy} onClick={() => { setLineForm({ ...emptyLine }); setLineOpen(true); }} leftIcon={<Plus className="h-4 w-4" />}>Add line</Button>
                    </div>
                  </div>
                  {detail.revision.description && <p className="text-xs text-slate-600">{detail.revision.description}</p>}
                  {(detail.revision.status === 'draft' || detail.revision.status === 'approved') && (
                    <p className="border-l-2 border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      Release locks this baseline. To change a released revision, create a new revision or apply an approved engineering change.
                    </p>
                  )}
                </Card>

                <Card className="p-0">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-xs font-bold text-slate-800">Bill of materials ({lines.length})</p>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => void explode()} leftIcon={<GitBranch className="h-4 w-4" />}>Explode</Button>
                      <Button variant="ghost" size="sm" onClick={() => void downloadCsv()} leftIcon={<Download className="h-4 w-4" />}>CSV</Button>
                    </div>
                  </div>
                  {lines.length === 0 ? (
                    <EmptyState title="Empty BOM" description="Add a purchased part or a sub-assembly to begin." />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[0.62rem] uppercase tracking-wider text-slate-500">
                          <tr><th className="px-3 py-2">Component</th><th className="px-3 py-2">Qty</th><th className="px-3 py-2">Scrap</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Unit cost</th><th className="px-3 py-2">Extended</th><th className="px-3 py-2">Source</th><th /></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {lines.map((line: any) => (
                            <tr key={line.id} className={line.status === 'inactive' ? 'opacity-40' : ''}>
                              <td className="px-3 py-2">
                                <p className="font-semibold text-slate-800">{line.component_name}</p>
                                <p className="text-[10px] text-slate-400">{line.child_sku || line.reference_designators || '—'}</p>
                              </td>
                              <td className="px-3 py-2">{String(line.quantity)} {line.unit}</td>
                              <td className="px-3 py-2">{String(line.scrap_pct)}%</td>
                              <td className="px-3 py-2">{label(line.make_or_buy)}</td>
                              <td className="px-3 py-2">{money(line.unit_cost, detail.revision.currency)}</td>
                              <td className="px-3 py-2 font-semibold">{money(line.extended_cost, detail.revision.currency)}</td>
                              <td className="px-3 py-2 text-[10px] text-slate-500">{label(line.cost_source)}</td>
                              <td className="px-3 py-2">
                                <Button variant="ghost" size="sm" disabled={busy || ['released', 'obsolete'].includes(detail.revision.status)} onClick={async () => { await run(() => apiDelete(`/private/plm/lines/${line.id}`), 'BOM line removed'); }} leftIcon={<X className="h-3 w-3" />}>Remove</Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                {whereUsed.length > 0 && (
                  <Card className="space-y-2 p-4">
                    <p className="flex items-center gap-2 text-xs font-bold text-slate-800"><Network className="h-4 w-4" /> Where used ({whereUsed.length})</p>
                    <div className="flex flex-wrap gap-2">
                      {whereUsed.map((node: any, index) => (
                        <Badge key={`${node.revision_id}-${index}`} variant="info">{node.product_name} · level {node.level} · {node.used_quantity}</Badge>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'eco' && (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-3">
            <Button size="sm" className="w-full" onClick={() => setEcoOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>New change order</Button>
            <Card className="divide-y divide-slate-100 p-0">
              {ecos.length === 0 ? <EmptyState title="No change orders" description="Engineering changes will appear here." /> : ecos.map((eco) => (
                <button key={eco.id} onClick={() => void loadEco(eco.id)} className={`w-full p-3 text-left hover:bg-slate-50 ${ecoDetail?.eco?.id === eco.id ? 'bg-slate-100' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">{eco.title}</span>
                    <Badge variant={STATUS_TONE[eco.status] || 'default'}>{label(eco.status)}</Badge>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{eco.eco_number} · {eco.actions_count} action(s) · {label(eco.priority)}</p>
                </button>
              ))}
            </Card>
          </div>
          <div>
            {!ecoDetail ? (
              <Card className="p-8"><EmptyState title="Select a change order" description="Choose an ECO to review and apply its actions." /></Card>
            ) : (
              <div className="space-y-3">
                <Card className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-black text-slate-900">{ecoDetail.eco.title}</h2>
                        <Badge variant={STATUS_TONE[ecoDetail.eco.status] || 'default'}>{label(ecoDetail.eco.status)}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{ecoDetail.eco.eco_number} · {ecoDetail.eco.reason || 'No reason recorded'}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ECO_STATES.filter((s) => s !== ecoDetail.eco.status).map((status) => (
                        <Button key={status} variant="outline" size="sm" disabled={busy} onClick={() => void transitionEco(status)}>{label(status)}</Button>
                      ))}
                      {['approved', 'in_progress'].includes(ecoDetail.eco.status) && (
                        <Button size="sm" onClick={() => void applyEco()} disabled={busy} leftIcon={<Play className="h-4 w-4" />}>Apply</Button>
                      )}
                    </div>
                  </div>
                  {ecoDetail.eco.impact && <p className="text-xs text-slate-600">{ecoDetail.eco.impact}</p>}
                </Card>
                <Card className="p-0">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-xs font-bold text-slate-800">Actions ({ecoDetail.actions.length})</p>
                    <Button variant="ghost" size="sm" onClick={() => { setActionForm({ ...emptyAction }); setActionOpen(true); }} leftIcon={<Plus className="h-4 w-4" />}>Add action</Button>
                  </div>
                  {ecoDetail.actions.length === 0 ? <EmptyState title="No actions" description="Add at least one action before approving." /> : (
                    <div className="divide-y divide-slate-100">
                      {ecoDetail.actions.map((action: any) => (
                        <div key={action.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                          <div>
                            <p className="text-xs font-bold text-slate-800">{label(action.action_type)}</p>
                            <p className="text-[10px] text-slate-500">{action.notes || JSON.stringify(action.payload)}</p>
                            {action.result && <p className="mt-1 text-[10px] text-slate-600">{action.result}</p>}
                          </div>
                          <Badge variant={STATUS_TONE[action.status] || 'default'}>{label(action.status)}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'cost' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="min-w-[260px]">
              <option value="">Select a revision…</option>
              {revisions.map((r) => <option key={r.id} value={r.id}>{r.product_name} · {r.revision_number}</option>)}
            </Select>
            <Button size="sm" disabled={!selectedId || busy} onClick={() => void explode()} leftIcon={<GitBranch className="h-4 w-4" />}>Explode BOM</Button>
            <Button size="sm" variant="outline" disabled={!selectedId || busy} onClick={() => void rollup()} leftIcon={<Calculator className="h-4 w-4" />}>Recalculate &amp; snapshot cost</Button>
            <Select value={compareTo} onChange={(e) => setCompareTo(e.target.value)}>
              <option value="">Compare with…</option>
              {revisions.filter((r) => r.id !== selectedId).map((r) => <option key={r.id} value={r.id}>{r.product_name} · {r.revision_number}</option>)}
            </Select>
            <Button size="sm" variant="outline" disabled={!compareTo || busy} onClick={() => void compare()} leftIcon={<GitCompare className="h-4 w-4" />}>Compare</Button>
          </div>

          {explosion?.rollup && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                ['Material', explosion.rollup.material_cost],
                ['Labour', explosion.rollup.labor_cost],
                ['Overhead', explosion.rollup.overhead_cost],
                ['Total', explosion.rollup.total_cost],
                ['Priced leaves', explosion.rollup.priced_lines],
              ].map(([name, value]) => (
                <Card key={String(name)} className="p-3">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-slate-400">{name}</p>
                  <p className="mt-1 text-lg font-black text-slate-900">
                    {name === 'Priced leaves' ? String(value) : money(value, detail?.revision?.currency || 'INR')}
                  </p>
                </Card>
              ))}
            </div>
          )}

          {explosion?.exploded?.length > 0 && (
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[0.62rem] uppercase tracking-wider text-slate-500">
                  <tr><th className="px-3 py-2">Level / path</th><th className="px-3 py-2">Component</th><th className="px-3 py-2">Effective qty</th><th className="px-3 py-2">Cumulative</th><th className="px-3 py-2">Unit cost</th><th className="px-3 py-2">Extended</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {explosion.exploded.map((line: any) => (
                    <tr key={line.line_id} className={line.is_leaf ? '' : 'bg-slate-50'}>
                      <td className="px-3 py-2 text-slate-500">{line.level} · {line.path}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{line.component_name}</td>
                      <td className="px-3 py-2">{line.effective_quantity} {line.unit}</td>
                      <td className="px-3 py-2">{line.cumulative_quantity}</td>
                      <td className="px-3 py-2">{money(line.unit_cost, detail?.revision?.currency || 'INR')}</td>
                      <td className="px-3 py-2">{money(line.extended_cost, detail?.revision?.currency || 'INR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {comparison && (
            <Card className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-xs font-bold text-slate-800"><GitCompare className="h-4 w-4" /> {comparison.from.revision_number} → {comparison.to.revision_number}</p>
                <Button size="sm" variant="outline" disabled={busy || comparison.differences.length === 0} onClick={async () => {
                  const result = await run(() => apiPost<any>(`/private/plm/revisions/${selectedId}/eco-from-compare`, {
                    to: compareTo,
                    target_revision_id: selectedId,
                  }), 'Change order generated from comparison');
                  if (result?.eco?.id) { setTab('eco'); await loadEco(result.eco.id); }
                }} leftIcon={<ClipboardList className="h-4 w-4" />}>Create ECO from differences</Button>
              </div>
              {comparison.differences.length === 0 ? <p className="text-xs text-slate-500">No line-level differences.</p> : (
                <div className="divide-y divide-slate-100">
                  {comparison.differences.map((diff: any, index: number) => (
                    <div key={`${diff.key}-${index}`} className="flex items-center justify-between py-2 text-xs">
                      <span className="font-semibold text-slate-800">{diff.component_name}</span>
                      <span className="flex items-center gap-2">
                        <Badge variant={diff.change === 'added' ? 'success' : diff.change === 'removed' ? 'danger' : 'warning'}>{label(diff.change)}</Badge>
                        <span className="text-slate-500">qty {diff.quantity_delta > 0 ? '+' : ''}{diff.quantity_delta} · cost {money(diff.cost_delta, comparison.to.currency)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card className="p-4">
            <p className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800"><ShieldCheck className="h-4 w-4" /> Cost history</p>
            {costHistory.length === 0 ? <p className="text-xs text-slate-500">No cost snapshots yet.</p> : (
              <div className="divide-y divide-slate-100">
                {costHistory.map((snapshot: any) => (
                  <div key={snapshot.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    <span className="text-slate-600">{new Date(snapshot.created_at).toLocaleString()} · {label(snapshot.source)} · {snapshot.component_count} leaves</span>
                    <span className="font-bold text-slate-900">{money(snapshot.total_cost, snapshot.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal isOpen={revisionOpen} onClose={() => setRevisionOpen(false)} title="Create product revision">
        <form className="space-y-3" onSubmit={createRevision}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Product name</span><Input required value={revisionForm.product_name} onChange={(e) => setRevisionForm({ ...revisionForm, product_name: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">SKU</span><Input value={revisionForm.sku} onChange={(e) => setRevisionForm({ ...revisionForm, sku: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Revision number (auto if blank)</span><Input value={revisionForm.revision_number} onChange={(e) => setRevisionForm({ ...revisionForm, revision_number: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Currency</span><Input value={revisionForm.currency} onChange={(e) => setRevisionForm({ ...revisionForm, currency: e.target.value })} /></label>
          </div>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Description</span><Textarea rows={3} value={revisionForm.description} onChange={(e) => setRevisionForm({ ...revisionForm, description: e.target.value })} /></label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Change summary</span><Textarea rows={2} value={revisionForm.change_summary} onChange={(e) => setRevisionForm({ ...revisionForm, change_summary: e.target.value })} /></label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setRevisionOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>Create</Button></div>
        </form>
      </Modal>

      <Modal isOpen={lineOpen} onClose={() => setLineOpen(false)} title="Add BOM line">
        <form className="space-y-3" onSubmit={addLine}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Component name</span><Input required value={lineForm.component_name} onChange={(e) => setLineForm({ ...lineForm, component_name: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Part SKU</span><Input value={lineForm.child_sku} onChange={(e) => setLineForm({ ...lineForm, child_sku: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Sub-assembly revision</span><Select value={lineForm.child_revision_id} onChange={(e) => setLineForm({ ...lineForm, child_revision_id: e.target.value })}><option value="">None (purchased part)</option>{revisions.filter((r) => r.id !== selectedId).map((r) => <option key={r.id} value={r.id}>{r.product_name} · {r.revision_number}</option>)}</Select></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Make / buy</span><Select value={lineForm.make_or_buy} onChange={(e) => setLineForm({ ...lineForm, make_or_buy: e.target.value })}><option value="buy">Buy</option><option value="make">Make</option></Select></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Quantity</span><Input type="number" min="0.0001" step="any" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Unit</span><Input value={lineForm.unit} onChange={(e) => setLineForm({ ...lineForm, unit: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Scrap %</span><Input type="number" min="0" max="100" step="any" value={lineForm.scrap_pct} onChange={(e) => setLineForm({ ...lineForm, scrap_pct: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Unit cost</span><Input type="number" min="0" step="any" value={lineForm.unit_cost} onChange={(e) => setLineForm({ ...lineForm, unit_cost: e.target.value })} /></label>
          </div>
          <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Reference designators</span><Input value={lineForm.reference_designators} onChange={(e) => setLineForm({ ...lineForm, reference_designators: e.target.value })} /></label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setLineOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>Add line</Button></div>
        </form>
      </Modal>

      <Modal isOpen={ecoOpen} onClose={() => setEcoOpen(false)} title="Create engineering change order">
        <form className="space-y-3" onSubmit={createEco}>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Title</span><Input required value={ecoForm.title} onChange={(e) => setEcoForm({ ...ecoForm, title: e.target.value })} /></label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Priority</span><Select value={ecoForm.priority} onChange={(e) => setEcoForm({ ...ecoForm, priority: e.target.value })}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Target revision</span><Select value={ecoForm.target_revision_id} onChange={(e) => setEcoForm({ ...ecoForm, target_revision_id: e.target.value })}><option value="">Select…</option>{revisions.map((r) => <option key={r.id} value={r.id}>{r.product_name} · {r.revision_number}</option>)}</Select></label>
          </div>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Reason</span><Textarea rows={3} value={ecoForm.reason} onChange={(e) => setEcoForm({ ...ecoForm, reason: e.target.value })} /></label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Impact</span><Textarea rows={2} value={ecoForm.impact} onChange={(e) => setEcoForm({ ...ecoForm, impact: e.target.value })} /></label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEcoOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>Create</Button></div>
        </form>
      </Modal>

      <Modal isOpen={actionOpen} onClose={() => setActionOpen(false)} title="Add ECO action">
        <form className="space-y-3" onSubmit={addAction}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Action type</span><Select value={actionForm.action_type} onChange={(e) => setActionForm({ ...actionForm, action_type: e.target.value })}>{ACTION_TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}</Select></label>
            <label className="space-y-1"><span className="text-xs font-semibold text-slate-700">Target BOM line</span><Select value={actionForm.target_line_id} onChange={(e) => setActionForm({ ...actionForm, target_line_id: e.target.value })}><option value="">None</option>{(detail?.lines || []).map((line: any) => <option key={line.id} value={line.id}>{line.component_name}</option>)}</Select></label>
          </div>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Payload (JSON)</span><Textarea rows={4} value={actionForm.payload} onChange={(e) => setActionForm({ ...actionForm, payload: e.target.value })} /><span className="text-[10px] text-slate-400">add_line: {"{ \"component_name\": \"Bolt\", \"quantity\": 4, \"unit_cost\": 12 }"}</span></label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-700">Notes</span><Textarea rows={2} value={actionForm.notes} onChange={(e) => setActionForm({ ...actionForm, notes: e.target.value })} /></label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setActionOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>Add action</Button></div>
        </form>
      </Modal>
    </div>
  );
}
