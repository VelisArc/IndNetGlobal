'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Plus,
  CheckCircle2,
  ClipboardCheck,
  Download,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const DISPOSITIONS = [
  { value: 'passed', label: 'Passed' },
  { value: 'conditional_accept', label: 'Conditional Accept' },
  { value: 'rejected', label: 'Rejected (Auto-opens NCR)' },
  { value: 'pending', label: 'Pending' },
];

const SEVERITIES = [
  { value: 'minor', label: 'Minor' },
  { value: 'major', label: 'Major' },
  { value: 'critical', label: 'Critical' },
];

const DEFECT_CATEGORIES = [
  { value: 'dimensional', label: 'Dimensional' },
  { value: 'material', label: 'Material' },
  { value: 'cosmetic', label: 'Cosmetic' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'packaging', label: 'Packaging' },
  { value: 'contamination', label: 'Contamination' },
  { value: 'performance', label: 'Performance' },
  { value: 'other', label: 'Other' },
];

const NEXT_STATUSES: Record<string, string[]> = {
  open: ['containment', 'root_cause', 'capa_verified', 'closed'],
  containment: ['root_cause', 'capa_verified', 'closed'],
  root_cause: ['capa_verified', 'closed', 'containment'],
  capa_verified: ['closed', 'root_cause'],
  closed: [],
};

export default function QualityPage() {
  const [summary, setSummary] = useState<any>(null);
  const [inspections, setInspections] = useState<any[]>([]);
  const [ncrs, setNcrs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'inspections' | 'ncrs' | 'suppliers'>('inspections');
  const [search, setSearch] = useState('');
  const [inspModal, setInspModal] = useState(false);
  const [ncrModal, setNcrModal] = useState(false);
  const [editNcr, setEditNcr] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [inspForm, setInspForm] = useState({
    sku: '',
    item_name: '',
    supplier_name: '',
    lot_number: '',
    sample_size: '10',
    defects_found: '0',
    disposition: 'passed',
    notes: '',
    cost_of_poor_quality: '0',
  });
  const [ncrForm, setNcrForm] = useState({
    title: '',
    sku: '',
    supplier_name: '',
    severity: 'major',
    defect_category: 'material',
    description: '',
    containment_action: '',
    cost_of_poor_quality: '0',
    due_date: '',
  });
  const [capaForm, setCapaForm] = useState({
    status: 'containment',
    containment_action: '',
    root_cause: '',
    corrective_action: '',
    preventive_action: '',
    cost_of_poor_quality: '',
  });

  const fetchAll = async () => {
    const [sumRes, inspRes, ncrRes] = await Promise.allSettled([
      apiGet<any>('/private/quality/summary'),
      apiGet<any[]>('/private/quality/inspections', search ? { q: search } : undefined),
      apiGet<any[]>('/private/quality/ncrs', search ? { q: search } : undefined),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (inspRes.status === 'fulfilled' && Array.isArray(inspRes.value)) setInspections(inspRes.value);
    if (ncrRes.status === 'fulfilled' && Array.isArray(ncrRes.value)) setNcrs(ncrRes.value);
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
  }, [search]);

  const recordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiPost<{ inspection: any; ncr: any | null }>(
        '/private/quality/inspections',
        {
          sku: inspForm.sku.trim(),
          item_name: inspForm.item_name.trim(),
          supplier_name: inspForm.supplier_name.trim() || undefined,
          lot_number: inspForm.lot_number.trim() || undefined,
          sample_size: Number(inspForm.sample_size),
          defects_found: Number(inspForm.defects_found || 0),
          disposition: inspForm.disposition,
          notes: inspForm.notes.trim() || undefined,
          cost_of_poor_quality: Number(inspForm.cost_of_poor_quality || 0),
        },
      );
      toast.success(
        res.ncr
          ? `Inspection ${res.inspection.inspection_number} rejected — NCR ${res.ncr.ncr_number} opened automatically`
          : `Inspection ${res.inspection.inspection_number} recorded`,
      );
      setInspModal(false);
      setInspForm({
        sku: '',
        item_name: '',
        supplier_name: '',
        lot_number: '',
        sample_size: '10',
        defects_found: '0',
        disposition: 'passed',
        notes: '',
        cost_of_poor_quality: '0',
      });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record inspection');
    } finally {
      setSaving(false);
    }
  };

  const createNcr = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiPost<any>('/private/quality/ncrs', {
        title: ncrForm.title.trim(),
        sku: ncrForm.sku.trim() || undefined,
        supplier_name: ncrForm.supplier_name.trim() || undefined,
        severity: ncrForm.severity,
        defect_category: ncrForm.defect_category,
        description: ncrForm.description.trim() || undefined,
        containment_action: ncrForm.containment_action.trim() || undefined,
        cost_of_poor_quality: Number(ncrForm.cost_of_poor_quality || 0),
        due_date: ncrForm.due_date || undefined,
      });
      toast.success(`NCR ${created.ncr_number} created`);
      setNcrModal(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create NCR');
    } finally {
      setSaving(false);
    }
  };

  const updateCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNcr) return;
    setSaving(true);
    try {
      await apiPatch(`/private/quality/ncrs/${editNcr.id}`, {
        status: capaForm.status,
        containment_action: capaForm.containment_action.trim() || undefined,
        root_cause: capaForm.root_cause.trim() || undefined,
        corrective_action: capaForm.corrective_action.trim() || undefined,
        preventive_action: capaForm.preventive_action.trim() || undefined,
        ...(capaForm.cost_of_poor_quality !== ''
          ? { cost_of_poor_quality: Number(capaForm.cost_of_poor_quality) }
          : {}),
      });
      toast.success(`Updated ${editNcr.ncr_number}`);
      setEditNcr(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update NCR');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Quality & NCR (CAPA)</h2>
          <p className="mt-1 text-sm text-text-muted">
            Incoming quality inspections, non-conformance reports, CAPA progression, and supplier COPQ tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportCsv('quality-ncrs.csv', [
                ['NCR #', 'Title', 'SKU', 'Supplier', 'Severity', 'Category', 'Status', 'COPQ', 'Due Date'],
                ...ncrs.map((n) => [
                  n.ncr_number,
                  n.title,
                  n.sku || '',
                  n.supplier_name || '',
                  n.severity,
                  n.defect_category,
                  n.status,
                  Number(n.cost_of_poor_quality || 0),
                  n.due_date || '',
                ]),
              ])
            }
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export NCRs
          </Button>
          <Button variant="outline" onClick={() => setNcrModal(true)} leftIcon={<AlertTriangle className="h-4 w-4" />}>
            Open NCR
          </Button>
          <Button onClick={() => setInspModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Record Inspection
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Inspection Pass Rate</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.inspections?.pass_rate_pct ?? 100}%</p>
            <p className="mt-1 text-xs text-text-muted">{summary.inspections?.total || 0} total inspections</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Sample Defect Rate</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.inspections?.defect_rate_pct ?? 0}%</p>
            <p className="mt-1 text-xs text-text-muted">{summary.inspections?.rejected || 0} rejected lots</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Open NCRs</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.ncrs?.open || 0}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.ncrs?.critical_open || 0} critical open</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Cost of Poor Quality</p>
            <p className="mt-1 text-2xl font-bold text-danger-600">
              INR {Number(summary.ncrs?.total_copq || 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-xs text-text-muted">{summary.ncrs?.closed || 0} closed CAPAs</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'inspections' as const, label: `Inspections (${inspections.length})`, icon: ClipboardCheck },
            { id: 'ncrs' as const, label: `NCRs & CAPA (${ncrs.length})`, icon: AlertTriangle },
            { id: 'suppliers' as const, label: 'Supplier Quality', icon: ShieldCheck },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
        <input
          className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
          placeholder="Search SKU, NCR #, supplier…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'inspections' ? (
        inspections.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-8 w-8 text-text-light" />}
            title="No quality inspections yet"
            description="Record incoming lot inspections; rejected inspections automatically open an NCR and Operations CAPA task."
            action={{
              label: 'Record Inspection',
              onClick: () => setInspModal(true),
            }}
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Inspection #</th>
                  <th className="px-4 py-3">SKU & Item</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Sample</th>
                  <th className="px-4 py-3 text-right">Defects</th>
                  <th className="px-4 py-3">Disposition</th>
                  <th className="px-4 py-3">Inspector</th>
                </tr>
              </thead>
              <tbody>
                {inspections.map((insp) => (
                  <tr key={insp.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-semibold">{insp.inspection_number}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{insp.sku} · {insp.item_name}</p>
                      {insp.lot_number && <p className="text-xs text-text-muted">Lot {insp.lot_number}</p>}
                    </td>
                    <td className="px-4 py-3 text-text-muted">{insp.supplier_name || '—'}</td>
                    <td className="px-4 py-3 text-right">{insp.sample_size}</td>
                    <td className="px-4 py-3 text-right font-semibold">{insp.defects_found}</td>
                    <td className="px-4 py-3">{getStatusBadge(insp.disposition)}</td>
                    <td className="px-4 py-3 text-text-muted">{insp.inspector_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'ncrs' ? (
        ncrs.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-8 w-8 text-text-light" />}
            title="No non-conformance reports"
            description="Open an NCR to track containment, root-cause analysis, CAPA verification, and Cost of Poor Quality."
          />
        ) : (
          <div className="space-y-3">
            {ncrs.map((ncr) => (
              <Card key={ncr.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-primary-700">{ncr.ncr_number}</span>
                      <Badge variant={ncr.severity === 'critical' ? 'danger' : ncr.severity === 'major' ? 'warning' : 'default'}>
                        {ncr.severity}
                      </Badge>
                      {getStatusBadge(ncr.status)}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize">{ncr.defect_category}</span>
                    </div>
                    <h3 className="mt-1 font-semibold text-text">{ncr.title}</h3>
                    <p className="text-xs text-text-muted">
                      {ncr.sku ? `SKU ${ncr.sku} · ` : ''}
                      {ncr.supplier_name || 'Internal'} · COPQ: {ncr.currency} {Number(ncr.cost_of_poor_quality || 0).toLocaleString()}
                      {ncr.due_date ? ` · Due ${ncr.due_date}` : ''}
                    </p>
                    {ncr.root_cause && <p className="mt-2 text-xs"><strong>Root cause:</strong> {ncr.root_cause}</p>}
                    {ncr.corrective_action && <p className="mt-1 text-xs"><strong>CAPA:</strong> {ncr.corrective_action}</p>}
                  </div>
                  {ncr.status !== 'closed' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const nextList = NEXT_STATUSES[ncr.status] || [];
                        setCapaForm({
                          status: nextList[0] || ncr.status,
                          containment_action: ncr.containment_action || '',
                          root_cause: ncr.root_cause || '',
                          corrective_action: ncr.corrective_action || '',
                          preventive_action: ncr.preventive_action || '',
                          cost_of_poor_quality: String(ncr.cost_of_poor_quality ?? 0),
                        });
                        setEditNcr(ncr);
                      }}
                    >
                      Update CAPA
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card padding={false} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Inspections</th>
                <th className="px-4 py-3 text-right">Rejected</th>
                <th className="px-4 py-3 text-right">Open NCRs</th>
                <th className="px-4 py-3 text-right">COPQ (INR)</th>
              </tr>
            </thead>
            <tbody>
              {(summary?.supplier_quality || []).map((row: any) => (
                <tr key={row.supplier_name} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{row.supplier_name}</td>
                  <td className="px-4 py-3 text-right">{row.inspections}</td>
                  <td className="px-4 py-3 text-right">{row.rejected}</td>
                  <td className="px-4 py-3 text-right">{row.open_ncrs}</td>
                  <td className="px-4 py-3 text-right font-semibold">{Number(row.copq || 0).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal isOpen={inspModal} onClose={() => setInspModal(false)} title="Record Quality Inspection" size="md">
        <form onSubmit={recordInspection} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="SKU" required value={inspForm.sku} onChange={(e) => setInspForm({ ...inspForm, sku: e.target.value })} />
            <Input label="Item name" required value={inspForm.item_name} onChange={(e) => setInspForm({ ...inspForm, item_name: e.target.value })} />
            <Input label="Supplier name" value={inspForm.supplier_name} onChange={(e) => setInspForm({ ...inspForm, supplier_name: e.target.value })} />
            <Input label="Lot number" value={inspForm.lot_number} onChange={(e) => setInspForm({ ...inspForm, lot_number: e.target.value })} />
            <Input label="Sample size" type="number" min={1} required value={inspForm.sample_size} onChange={(e) => setInspForm({ ...inspForm, sample_size: e.target.value })} />
            <Input label="Defects found" type="number" min={0} required value={inspForm.defects_found} onChange={(e) => setInspForm({ ...inspForm, defects_found: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Disposition" value={inspForm.disposition} options={DISPOSITIONS} onChange={(e) => setInspForm({ ...inspForm, disposition: e.target.value })} />
            <Input label="Est. COPQ if rejected" type="number" min={0} step="0.01" value={inspForm.cost_of_poor_quality} onChange={(e) => setInspForm({ ...inspForm, cost_of_poor_quality: e.target.value })} />
          </div>
          <Textarea label="Inspection notes" value={inspForm.notes} onChange={(e) => setInspForm({ ...inspForm, notes: e.target.value })} rows={3} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInspModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Record Inspection</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={ncrModal} onClose={() => setNcrModal(false)} title="Open Non-Conformance Report (NCR)" size="md">
        <form onSubmit={createNcr} className="space-y-4">
          <Input label="Title" required value={ncrForm.title} onChange={(e) => setNcrForm({ ...ncrForm, title: e.target.value })} placeholder="Thread tolerance failure on M12 batch" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="SKU" value={ncrForm.sku} onChange={(e) => setNcrForm({ ...ncrForm, sku: e.target.value })} />
            <Input label="Supplier name" value={ncrForm.supplier_name} onChange={(e) => setNcrForm({ ...ncrForm, supplier_name: e.target.value })} />
            <Select label="Severity" value={ncrForm.severity} options={SEVERITIES} onChange={(e) => setNcrForm({ ...ncrForm, severity: e.target.value })} />
            <Select label="Defect category" value={ncrForm.defect_category} options={DEFECT_CATEGORIES} onChange={(e) => setNcrForm({ ...ncrForm, defect_category: e.target.value })} />
            <Input label="Cost of Poor Quality" type="number" min={0} step="0.01" value={ncrForm.cost_of_poor_quality} onChange={(e) => setNcrForm({ ...ncrForm, cost_of_poor_quality: e.target.value })} />
            <Input label="CAPA due date" type="date" value={ncrForm.due_date} onChange={(e) => setNcrForm({ ...ncrForm, due_date: e.target.value })} />
          </div>
          <Textarea label="Description" value={ncrForm.description} onChange={(e) => setNcrForm({ ...ncrForm, description: e.target.value })} rows={2} />
          <Textarea label="Immediate containment action" value={ncrForm.containment_action} onChange={(e) => setNcrForm({ ...ncrForm, containment_action: e.target.value })} rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNcrModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Open NCR</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!editNcr} onClose={() => setEditNcr(null)} title={`Update CAPA · ${editNcr?.ncr_number || ''}`} size="md">
        {editNcr && (
          <form onSubmit={updateCapa} className="space-y-4">
            <Select
              label="Next lifecycle stage"
              value={capaForm.status}
              options={(NEXT_STATUSES[editNcr.status] || [editNcr.status]).map((s) => ({
                value: s,
                label: s.replace(/_/g, ' ').toUpperCase(),
              }))}
              onChange={(e) => setCapaForm({ ...capaForm, status: e.target.value })}
            />
            <Textarea label="Containment action" value={capaForm.containment_action} onChange={(e) => setCapaForm({ ...capaForm, containment_action: e.target.value })} rows={2} />
            <Textarea label="Root cause analysis" value={capaForm.root_cause} onChange={(e) => setCapaForm({ ...capaForm, root_cause: e.target.value })} rows={2} />
            <Textarea label="Corrective action" value={capaForm.corrective_action} onChange={(e) => setCapaForm({ ...capaForm, corrective_action: e.target.value })} rows={2} />
            <Textarea label="Preventive action" value={capaForm.preventive_action} onChange={(e) => setCapaForm({ ...capaForm, preventive_action: e.target.value })} rows={2} />
            <Input label="Updated COPQ" type="number" min={0} step="0.01" value={capaForm.cost_of_poor_quality} onChange={(e) => setCapaForm({ ...capaForm, cost_of_poor_quality: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditNcr(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Save CAPA</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
