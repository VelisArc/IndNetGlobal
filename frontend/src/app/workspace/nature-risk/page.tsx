'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Globe, Leaf, AlertTriangle, Target, Award, ChevronLeft, ChevronRight } from '@/components/icons/lucide-fallback';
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

const BASE = '/private/nature-risk';

const REALMS = [
  { value: 'land', label: 'Land' },
  { value: 'freshwater', label: 'Freshwater' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'atmosphere', label: 'Atmosphere' },
] as const;

const TNPD_STATUSES = [
  { value: 'locate', label: 'Locate' },
  { value: 'evaluate', label: 'Evaluate' },
  { value: 'assess', label: 'Assess' },
  { value: 'prepare', label: 'Prepare' },
  { value: 'disclose', label: 'Disclose' },
  { value: 'archived', label: 'Archived' },
] as const;

const RISK_LEVELS = [
  { value: 'low', label: 'Low' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
] as const;

const DEPENDENCY_LEVELS = ['none', 'low', 'medium', 'high', 'very_high'] as const;
const IMPACT_LEVELS = ['none', 'low', 'medium', 'high', 'very_high'] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  locate: 'outline',
  evaluate: 'secondary',
  assess: 'default',
  prepare: 'default',
  disclose: 'success',
  archived: 'secondary',
};

const RISK_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  low: 'outline',
  moderate: 'secondary',
  high: 'default',
  critical: 'destructive',
};

export default function NatureRiskPage() {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [realmFilter, setRealmFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [depOpen, setDepOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [impOpen, setImpOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [metricOpen, setMetricOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [advanceOpen, setAdvanceOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    primary_realm: 'land',
    realms_in_scope: ['land'],
    location: '',
    latitude: '',
    longitude: '',
    notes: '',
  });
  const [depForm, setDepForm] = useState({
    ecosystem_service: '',
    realm: 'land',
    dependency_level: 'medium',
    business_impact: '',
  });
  const [impForm, setImpForm] = useState({
    driver: '',
    realm: 'land',
    impact_level: 'medium',
    reversible: false,
  });
  const [metricForm, setMetricForm] = useState({
    metric_name: '',
    value: '',
    unit: '',
    baseline: '',
    target: '',
  });
  const [advanceTarget, setAdvanceTarget] = useState('evaluate');

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('tnpd_status', statusFilter);
      if (realmFilter) params.set('primary_realm', realmFilter);
      if (riskFilter) params.set('overall_risk', riskFilter);
      const res = await apiGet(`${BASE}/assessments?${params.toString()}`);
      setAssessments(res.data.assessments || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load assessments'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, realmFilter, riskFilter]);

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
    if (!form.name || !form.primary_realm) {
      toast.error('Please fill required fields');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/assessments`, {
        name: form.name,
        description: form.description,
        primary_realm: form.primary_realm,
        realms_in_scope: form.realms_in_scope,
        location: form.location,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        notes: form.notes,
      });
      toast.success('Nature risk assessment created');
      setCreateOpen(false);
      setForm({
        name: '', description: '', primary_realm: 'land', realms_in_scope: ['land'],
        location: '', latitude: '', longitude: '', notes: '',
      });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create assessment'));
    } finally {
      setCreating(false);
    }
  };

  const handleAddDependency = async () => {
    if (!depForm.ecosystem_service || !depOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${depOpen.assessmentId}/dependencies`, depForm);
      toast.success('Dependency added');
      setDepOpen({ open: false });
      setDepForm({ ecosystem_service: '', realm: 'land', dependency_level: 'medium', business_impact: '' });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add dependency'));
    }
  };

  const handleAddImpact = async () => {
    if (!impForm.driver || !impOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${impOpen.assessmentId}/impacts`, impForm);
      toast.success('Impact added');
      setImpOpen({ open: false });
      setImpForm({ driver: '', realm: 'land', impact_level: 'medium', reversible: false });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add impact'));
    }
  };

  const handleAddMetric = async () => {
    if (!metricForm.metric_name || !metricForm.value || !metricForm.unit || !metricOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${metricOpen.assessmentId}/metrics`, {
        metric_name: metricForm.metric_name,
        value: Number(metricForm.value),
        unit: metricForm.unit,
        baseline: metricForm.baseline ? Number(metricForm.baseline) : undefined,
        target: metricForm.target ? Number(metricForm.target) : undefined,
      });
      toast.success('Metric added');
      setMetricOpen({ open: false });
      setMetricForm({ metric_name: '', value: '', unit: '', baseline: '', target: '' });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add metric'));
    }
  };

  const handleAdvance = async () => {
    if (!advanceOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${advanceOpen.assessmentId}/advance`, { target: advanceTarget });
      toast.success(`Assessment advanced to ${advanceTarget}`);
      setAdvanceOpen({ open: false });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to advance'));
    }
  };

  const kpiData = summary ? [
    { title: 'Total Assessments', value: String(summary.total_assessments), icon: Globe, accent: 'blue' },
    { title: 'Avg Dependency Score', value: summary.avg_dependency_score?.toFixed(1) ?? '0', icon: Leaf, accent: 'emerald' },
    { title: 'Avg Impact Score', value: summary.avg_impact_score?.toFixed(1) ?? '0', icon: AlertTriangle, accent: 'amber' },
    { title: 'Avg Risk Score', value: summary.avg_risk_score?.toFixed(1) ?? '0', icon: Target, accent: 'rose' },
    { title: 'Critical Assessments', value: String(summary.critical_assessments), icon: AlertTriangle, accent: 'rose' },
    { title: 'Disclose Ready', value: String(summary.disclose_ready), icon: Award, accent: 'emerald' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nature Risk (TNFD)</h1>
          <p className="text-muted-foreground">LEAP framework: Locate → Evaluate → Assess → Prepare → Disclose nature-related risks and opportunities.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New Assessment
        </Button>
      </div>

      {!summaryLoading && kpiData.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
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
          <TabsTrigger value="by-realm">By Realm</TabsTrigger>
          <TabsTrigger value="by-risk">By Risk</TabsTrigger>
          <TabsTrigger value="by-status">By LEAP Stage</TabsTrigger>
        </TabsList>

        <TabsContent value="assessments" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All LEAP Stages" options={TNPD_STATUSES} />
                <Select value={realmFilter} onValueChange={setRealmFilter} placeholder="All Realms" options={REALMS} />
                <Select value={riskFilter} onValueChange={setRiskFilter} placeholder="All Risk Levels" options={RISK_LEVELS} />
                <Button variant="outline" className="w-full" leftIcon={<Loader2 className="h-3.5 w-3.5" />} onClick={() => { loadAssessments(); loadSummary(); }}>Apply</Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : assessments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Globe className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No nature risk assessments found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {assessments.map((a) => (
                <Card key={a.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{a.primary_realm}</Badge>
                          <Badge variant={RISK_COLORS[a.overall_risk] as any}>{a.overall_risk}</Badge>
                          <Badge variant={STATUS_COLORS[a.tnpd_status] as any}>{a.tnpd_status}</Badge>
                          <span className="text-xs text-slate-400">{a.assessment_number} · v{a.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{a.name}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{a.description || 'No description'}</p>
                        {a.location && <p className="mt-1 text-xs text-slate-500"><span className="font-medium">Location:</span> {a.location}</p>}
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Dep Score: <span className="font-semibold">{a.dependency_score?.toFixed(1) ?? '0'}</span></span>
                          <span>Imp Score: <span className="font-semibold">{a.impact_score?.toFixed(1) ?? '0'}</span></span>
                          <span>Risk Score: <span className="font-semibold">{a.risk_score?.toFixed(1) ?? '0'}</span></span>
                          <span>Dependencies: <span className="font-semibold">{a.dependencies?.length ?? 0}</span></span>
                          <span>Impacts: <span className="font-semibold">{a.impacts?.length ?? 0}</span></span>
                          <span>Metrics: <span className="font-semibold">{a.metrics?.length ?? 0}</span></span>
                          {a.key_biodiversity_areas > 0 && <span>KBAs: <span className="font-semibold">{a.key_biodiversity_areas}</span></span>}
                          {a.protected_areas > 0 && <span>Protected: <span className="font-semibold">{a.protected_areas}</span></span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setDepOpen({ open: true, assessmentId: a.id })}>Add Dependency</Button>
                        <Button size="sm" variant="outline" onClick={() => setImpOpen({ open: true, assessmentId: a.id })}>Add Impact</Button>
                        <Button size="sm" variant="outline" onClick={() => setMetricOpen({ open: true, assessmentId: a.id })}>Add Metric</Button>
                        <Button size="sm" variant="default" onClick={() => setAdvanceOpen({ open: true, assessmentId: a.id })}>Advance</Button>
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

        <TabsContent value="by-realm" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(summary.by_primary_realm || {}).map(([realm, count]: [string, any]) => (
                <Card key={realm}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{realm}</CardTitle>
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

        <TabsContent value="by-risk" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(summary.by_overall_risk || {}).map(([risk, count]: [string, any]) => (
                <Card key={risk} className="border-l-4 border-l-destructive">
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{risk}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-rose-600">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-status" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {Object.entries(summary.by_tnpd_status || {}).map(([status, count]: [string, any]) => (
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
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Nature Risk Assessment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Name *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Facility Water Risk" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Description</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Assessment scope and context" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Primary Realm *</Label>
                <Select value={form.primary_realm} onValueChange={(v: string) => setForm({ ...form, primary_realm: v })} options={REALMS} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Realms in Scope</Label>
                <Select value={form.realms_in_scope.join(',')} onValueChange={(v: string) => setForm({ ...form, realms_in_scope: v.split(',').map(s => s.trim()) })} options={REALMS} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Location</Label>
                <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Amazon Basin, Brazil" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Latitude</Label>
                <Input type="number" step="0.000001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="-3.4653" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Longitude</Label>
                <Input type="number" step="0.000001" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="-62.2159" />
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

      {/* Add Dependency Dialog */}
      <Dialog open={depOpen.open} onOpenChange={() => setDepOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Ecosystem Dependency</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Ecosystem Service *</Label>
              <Input value={depForm.ecosystem_service} onChange={(e) => setDepForm({ ...depForm, ecosystem_service: e.target.value })} placeholder="e.g. Water purification, pollination, flood regulation, carbon sequestration" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Realm *</Label>
              <Select value={depForm.realm} onValueChange={(v: string) => setDepForm({ ...depForm, realm: v })} options={REALMS} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Dependency Level *</Label>
              <Select value={depForm.dependency_level} onValueChange={(v: string) => setDepForm({ ...depForm, dependency_level: v })} options={DEPENDENCY_LEVELS.map(l => ({ value: l, label: l.replace('_', ' ') }))} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Business Impact</Label>
              <Input value={depForm.business_impact} onChange={(e) => setDepForm({ ...depForm, business_impact: e.target.value })} placeholder="How this dependency affects operations" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDepOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddDependency}>Add Dependency</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Impact Dialog */}
      <Dialog open={impOpen.open} onOpenChange={() => setImpOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Nature Impact</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Driver *</Label>
              <Input value={impForm.driver} onChange={(e) => setImpForm({ ...impForm, driver: e.target.value })} placeholder="e.g. Land use change, pollution, water extraction, GHG emissions" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Realm *</Label>
              <Select value={impForm.realm} onValueChange={(v: string) => setImpForm({ ...impForm, realm: v })} options={REALMS} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Impact Level *</Label>
              <Select value={impForm.impact_level} onValueChange={(v: string) => setImpForm({ ...impForm, impact_level: v })} options={IMPACT_LEVELS.map(l => ({ value: l, label: l.replace('_', ' ') }))} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={impForm.reversible} onChange={(e) => setImpForm({ ...impForm, reversible: e.target.checked })} />
              Reversible
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setImpOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddImpact}>Add Impact</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Metric Dialog */}
      <Dialog open={metricOpen.open} onOpenChange={() => setMetricOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Nature Metric</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Metric Name *</Label>
              <Input value={metricForm.metric_name} onChange={(e) => setMetricForm({ ...metricForm, metric_name: e.target.value })} placeholder="e.g. Water withdrawal intensity, habitat hectares restored" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Value *</Label>
              <Input type="number" step="0.01" value={metricForm.value} onChange={(e) => setMetricForm({ ...metricForm, value: e.target.value })} placeholder="0" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Unit *</Label>
              <Input value={metricForm.unit} onChange={(e) => setMetricForm({ ...metricForm, unit: e.target.value })} placeholder="m³, ha, tCO₂e, species count" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Baseline (optional)</Label>
              <Input type="number" step="0.01" value={metricForm.baseline} onChange={(e) => setMetricForm({ ...metricForm, baseline: e.target.value })} placeholder="Baseline value" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Target (optional)</Label>
              <Input type="number" step="0.01" value={metricForm.target} onChange={(e) => setMetricForm({ ...metricForm, target: e.target.value })} placeholder="Target value" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMetricOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddMetric}>Add Metric</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Advance Dialog */}
      <Dialog open={advanceOpen.open} onOpenChange={() => setAdvanceOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Advance LEAP Stage</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Next Stage *</Label>
              <Select value={advanceTarget} onValueChange={(v: string) => setAdvanceTarget(v)} options={TNPD_STATUSES.filter(s => s.value !== 'locate' && s.value !== 'archived')} />
            </label>
            <p className="text-xs text-slate-500">LEAP: Locate → Evaluate → Assess → Prepare → Disclose</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAdvanceOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAdvance}>Advance</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Risk Score = Dependency &times; 0.6 + Impact &times; 0.4 (normalized 0-100).
        Risk rating: critical &ge;60, high &ge;40, moderate &ge;20, low below 20.
        Dependencies & impacts scored: none=0, low=10, medium=30, high=60, very_high=90.
      </p>
    </div>
  );
}
