'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Factory, Leaf, Target, FileText, Award, ChevronLeft, ChevronRight } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

const BASE = '/private/product-carbon-footprint';

const STANDARDS = [
  { value: 'ghg_protocol', label: 'GHG Protocol' },
  { value: 'iso_14067', label: 'ISO 14067' },
  { value: 'pef', label: 'PEF' },
  { value: 'pai', label: 'PAI' },
  { value: 'ecoinvent', label: 'Ecoinvent' },
  { value: 'custom', label: 'Custom' },
] as const;

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'calculating', label: 'Calculating' },
  { value: 'calculated', label: 'Calculated' },
  { value: 'verified', label: 'Verified' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
] as const;

const STAGES = [
  { value: 'raw_material', label: 'Raw Material' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'use_phase', label: 'Use Phase' },
  { value: 'end_of_life', label: 'End of Life' },
] as const;

const ALLOCATION_BASES = [
  { value: 'mass', label: 'Mass' },
  { value: 'energy', label: 'Energy' },
  { value: 'economic', label: 'Economic' },
  { value: 'physical', label: 'Physical' },
  { value: 'hybrid', label: 'Hybrid' },
] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  draft: 'outline',
  calculating: 'secondary',
  calculated: 'default',
  verified: 'success',
  published: 'default',
  archived: 'secondary',
};

const STAGE_COLORS: Record<string, string> = {
  raw_material: 'amber',
  manufacturing: 'blue',
  distribution: 'violet',
  use_phase: 'emerald',
  end_of_life: 'rose',
};

const formatNumber = (n: number) => n?.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 }) ?? '0.0000';

export default function ProductCarbonFootprintPage() {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [standardFilter, setStandardFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [stageOpen, setStageOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [allocOpen, setAllocOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [verifyOpen, setVerifyOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    product_code: '',
    product_name: '',
    product_description: '',
    standard: 'ghg_protocol',
    functional_unit_quantity: 1,
    functional_unit: 'unit',
    assessment_date: '',
    valid_until: '',
    notes: '',
  });
  const [stageForm, setStageForm] = useState({
    stage: 'raw_material',
    emissions_tco2e: '',
    methodology: '',
    data_quality: 3,
  });
  const [allocForm, setAllocForm] = useState({
    basis: 'mass',
    factor: '',
    description: '',
  });
  const [verifyForm, setVerifyForm] = useState({ verifier: '' });

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (standardFilter) params.set('standard', standardFilter);
      if (productFilter) params.set('product_code', productFilter);
      const res = await apiGet(`${BASE}/assessments?${params.toString()}`);
      setAssessments(res.data.assessments || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load assessments'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, standardFilter, productFilter]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await apiGet(`${BASE}/summary`);
      setSummary(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load summary'));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssessments();
    loadSummary();
  }, [loadAssessments, loadSummary]);

  const handleCreate = async () => {
    if (!form.product_code || !form.product_name) {
      toast.error('Please fill required fields');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/assessments`, {
        product_code: form.product_code,
        product_name: form.product_name,
        product_description: form.product_description,
        standard: form.standard,
        functional_unit_quantity: form.functional_unit_quantity,
        functional_unit: form.functional_unit,
        assessment_date: form.assessment_date || null,
        valid_until: form.valid_until || null,
        notes: form.notes,
      });
      toast.success('PCF assessment created');
      setCreateOpen(false);
      setForm({
        product_code: '', product_name: '', product_description: '',
        standard: 'ghg_protocol', functional_unit_quantity: 1, functional_unit: 'unit',
        assessment_date: '', valid_until: '', notes: '',
      });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create assessment'));
    } finally {
      setCreating(false);
    }
  };

  const handleAddStage = async () => {
    if (!stageForm.emissions_tco2e || !stageOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${stageOpen.assessmentId}/stages`, {
        stage: stageForm.stage,
        emissions_tco2e: Number(stageForm.emissions_tco2e),
        methodology: stageForm.methodology,
        data_quality: stageForm.data_quality,
      });
      toast.success('Life cycle stage added');
      setStageOpen({ open: false });
      setStageForm({ stage: 'raw_material', emissions_tco2e: '', methodology: '', data_quality: 3 });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add stage'));
    }
  };

  const handleAddAllocation = async () => {
    if (!allocForm.factor || !allocOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${allocOpen.assessmentId}/allocation`, {
        basis: allocForm.basis,
        factor: Number(allocForm.factor),
        description: allocForm.description,
      });
      toast.success('Allocation rule added');
      setAllocOpen({ open: false });
      setAllocForm({ basis: 'mass', factor: '', description: '' });
      loadAssessments();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add allocation'));
    }
  };

  const handleRecalculate = async (id: string) => {
    try {
      await apiPost(`${BASE}/assessments/${id}/recalculate`);
      toast.success('PCF recalculated');
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to recalculate'));
    }
  };

  const handleVerify = async () => {
    if (!verifyForm.verifier || !verifyOpen.assessmentId) {
      toast.error('Verifier name required');
      return;
    }
    try {
      await apiPost(`${BASE}/assessments/${verifyOpen.assessmentId}/verify`, { verifier: verifyForm.verifier });
      toast.success('Assessment verified');
      setVerifyOpen({ open: false });
      setVerifyForm({ verifier: '' });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to verify'));
    }
  };

  const handlePublish = async (id: string) => {
    if (!confirm('Publish this verified assessment?')) return;
    try {
      await apiPost(`${BASE}/assessments/${id}/publish`);
      toast.success('Assessment published');
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to publish'));
    }
  };

  const handleArchive = async (id: string) => {
    if (!confirm('Archive this assessment?')) return;
    try {
      await apiPost(`${BASE}/assessments/${id}/archive`);
      toast.success('Assessment archived');
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to archive'));
    }
  };

  const kpiData = summary ? [
    { title: 'Total Assessments', value: String(summary.total_assessments), icon: Factory, accent: 'blue' },
    { title: 'Published', value: String(summary.published_assessments), icon: Award, accent: 'emerald' },
    { title: 'Verified', value: String(summary.verified_assessments), icon: Target, accent: 'blue' },
    { title: 'Total Cradle-to-Gate', value: `${formatNumber(summary.total_cradle_to_gate_tco2e)} tCO₂e`, icon: Leaf, accent: 'amber' },
    { title: 'Total Cradle-to-Grave', value: `${formatNumber(summary.total_cradle_to_grave_tco2e)} tCO₂e`, icon: Leaf, accent: 'rose' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Product Carbon Footprint</h1>
          <p className="text-muted-foreground">ISO 14067 / GHG Protocol compliant PCF assessments with cradle-to-gate and cradle-to-grave boundaries.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New Assessment
        </Button>
      </div>

      {!summaryLoading && kpiData.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpiData.map((kpi, idx) => (
            <Card key={idx}>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <kpi.icon className={`h-4 w-4 text-${kpi.accent}-600`} />
                  {kpi.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <p className="text-2xl font-bold text-foreground">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Tabs defaultValue="assessments" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="assessments">Assessments</TabsTrigger>
          <TabsTrigger value="by-status">By Status</TabsTrigger>
          <TabsTrigger value="by-standard">By Standard</TabsTrigger>
          <TabsTrigger value="stages">Stage Breakdown</TabsTrigger>
        </TabsList>

        <TabsContent value="assessments" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={STATUSES} />
                <Select value={standardFilter} onValueChange={setStandardFilter} placeholder="All Standards" options={STANDARDS} />
                <Input value={productFilter} onChange={(e) => setProductFilter(e.target.value)} placeholder="Product code..." />
                <Button variant="outline" className="w-full" leftIcon={<Loader2 className="h-3.5 w-3.5" />} onClick={() => { loadAssessments(); loadSummary(); }}>Apply</Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : assessments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Factory className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No PCF assessments found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {assessments.map((a) => (
                <Card key={a.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{a.standard.replace('_', ' ').toUpperCase()}</Badge>
                          <Badge variant={STATUS_COLORS[a.status] as any}>{a.status}</Badge>
                          <span className="text-xs text-slate-400">{a.assessment_number} · v{a.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{a.product_name}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono">{a.product_code}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Gate: <span className="font-semibold">{formatNumber(a.total_cradle_to_gate_tco2e)} tCO₂e</span></span>
                          <span>Grave: <span className="font-semibold">{formatNumber(a.total_cradle_to_grave_tco2e)} tCO₂e</span></span>
                          <span>FU: <span className="font-semibold">{a.functional_unit_quantity} {a.functional_unit}</span></span>
                          <span>DQ Score: <span className="font-semibold">{a.data_quality_score?.toFixed(1) ?? '0'}/5</span></span>
                          {a.verifier && <span>Verifier: <span className="font-semibold">{a.verifier}</span></span>}
                        </div>
                        {a.life_cycle_stages && a.life_cycle_stages.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {a.life_cycle_stages.map((s: any) => (
                              <Badge key={s.stage} variant="outline" className={`bg-${STAGE_COLORS[s.stage]}-50 text-${STAGE_COLORS[s.stage]}-700 border-${STAGE_COLORS[s.stage]}-200`}>
                                {s.stage.replace('_', ' ')}: {formatNumber(s.emissions_tco2e)} tCO₂e
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {a.status === 'draft' || a.status === 'calculating' ? (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setStageOpen({ open: true, assessmentId: a.id })}>Add Stage</Button>
                            <Button size="sm" variant="outline" onClick={() => setAllocOpen({ open: true, assessmentId: a.id })}>Add Allocation</Button>
                          </>
                        ) : null}
                        {a.status === 'calculated' && <Button size="sm" variant="outline" onClick={() => setVerifyOpen({ open: true, assessmentId: a.id })}>Verify</Button>}
                        {a.status === 'verified' && <Button size="sm" variant="default" onClick={() => handlePublish(a.id)}>Publish</Button>}
                        {['calculated', 'verified'].includes(a.status) && <Button size="sm" variant="outline" onClick={() => handleRecalculate(a.id)}>Recalculate</Button>}
                        {!['archived'].includes(a.status) && <Button size="sm" variant="secondary" onClick={() => handleArchive(a.id)}>Archive</Button>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Page {page} of {totalPages} · {totalRecords} records</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-status" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {Object.entries(summary.by_status || {}).map(([status, count]: [string, any]) => (
                <Card key={status}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{status}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-standard" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(summary.by_standard || {}).map(([std, count]: [string, any]) => (
                <Card key={std}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm">{std.replace('_', ' ').toUpperCase()}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="stages" className="space-y-4">
          {assessments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">No assessments to show stage breakdown.</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STAGES.map((stage) => {
                const total = assessments.reduce((acc, a) => {
                  const s = a.life_cycle_stages?.find((ls: any) => ls.stage === stage.value);
                  return acc + (s?.emissions_tco2e ? Number(s.emissions_tco2e) : 0);
                }, 0);
                const count = assessments.filter((a) => a.life_cycle_stages?.some((ls: any) => ls.stage === stage.value)).length;
                return (
                  <Card key={stage.value} className="border-l-4" style={{ borderLeftColor: `hsl(var(--${STAGE_COLORS[stage.value]}-500))` }}>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-sm">{stage.label}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                      <p className="text-2xl font-bold text-slate-900">{formatNumber(total)} tCO₂e</p>
                      <p className="text-xs text-slate-500 mt-1">{count} assessments</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create PCF Assessment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Product Code *</Label>
                <Input value={form.product_code} onChange={(e) => setForm({ ...form, product_code: e.target.value })} placeholder="e.g. PROD-001" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Product Name *</Label>
                <Input value={form.product_name} onChange={(e) => setForm({ ...form, product_name: e.target.value })} placeholder="e.g. Steel Beam" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Description</Label>
                <Input value={form.product_description} onChange={(e) => setForm({ ...form, product_description: e.target.value })} placeholder="Product description" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Standard *</Label>
                <Select value={form.standard} onValueChange={(v: string) => setForm({ ...form, standard: v })} options={STANDARDS} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Functional Unit Qty</Label>
                <Input type="number" step="0.0001" min="0.0001" value={form.functional_unit_quantity} onChange={(e) => setForm({ ...form, functional_unit_quantity: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Functional Unit</Label>
                <Input value={form.functional_unit} onChange={(e) => setForm({ ...form, functional_unit: e.target.value })} placeholder="unit, kg, m, kWh" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Assessment Date</Label>
                <Input type="date" value={form.assessment_date} onChange={(e) => setForm({ ...form, assessment_date: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Valid Until</Label>
                <Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Additional context..." />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreate}>Create Assessment</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Stage Dialog */}
      <Dialog open={stageOpen.open} onOpenChange={() => setStageOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Life Cycle Stage</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Stage *</Label>
              <Select value={stageForm.stage} onValueChange={(v: string) => setStageForm({ ...stageForm, stage: v })} options={STAGES} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Emissions (tCO₂e) *</Label>
              <Input type="number" step="0.0001" min="0" value={stageForm.emissions_tco2e} onChange={(e) => setStageForm({ ...stageForm, emissions_tco2e: e.target.value })} placeholder="0.0000" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Methodology</Label>
              <Input value={stageForm.methodology} onChange={(e) => setStageForm({ ...stageForm, methodology: e.target.value })} placeholder="e.g. GHG Protocol, ISO 14067" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Data Quality (1-5)</Label>
              <Input type="number" min="1" max="5" value={stageForm.data_quality} onChange={(e) => setStageForm({ ...stageForm, data_quality: Number(e.target.value) })} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setStageOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddStage}>Add Stage</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Allocation Dialog */}
      <Dialog open={allocOpen.open} onOpenChange={() => setAllocOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Allocation Rule</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Basis *</Label>
              <Select value={allocForm.basis} onValueChange={(v: string) => setAllocForm({ ...allocForm, basis: v })} options={ALLOCATION_BASES} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Factor (0-1) *</Label>
              <Input type="number" step="0.001" min="0" max="1" value={allocForm.factor} onChange={(e) => setAllocForm({ ...allocForm, factor: e.target.value })} placeholder="0.5" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Description</Label>
              <Input value={allocForm.description} onChange={(e) => setAllocForm({ ...allocForm, description: e.target.value })} placeholder="Allocation rationale" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAllocOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddAllocation}>Add Allocation</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Verify Dialog */}
      <Dialog open={verifyOpen.open} onOpenChange={() => setVerifyOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify Assessment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Verifier Name *</Label>
              <Input value={verifyForm.verifier} onChange={(e) => setVerifyForm({ ...verifyForm, verifier: e.target.value })} placeholder="e.g. SGS, DNV, TÜV" />
            </label>
            <p className="text-xs text-slate-500">Only calculated assessments can be verified.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVerifyOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleVerify}>Verify</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Cradle-to-Gate = Raw Material + Manufacturing + Distribution. Cradle-to-Grave = All 5 stages.
        Data Quality Score = average of stage data quality (1-5). Allocation rules distribute shared process emissions.
      </p>
    </div>
  );
}
