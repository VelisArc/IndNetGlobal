'use client';

import { useCallback, useEffect, useState } from 'react';
import { Leaf, Loader2, Plus, TreePine, AlertTriangle, Shield, Target, MapPin } from '@/components/icons/lucide-fallback';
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

const BASE = '/private/biodiversity-impact';

const BIOMES = [
  { value: 'tropical_forest', label: 'Tropical Forest' },
  { value: 'temperate_forest', label: 'Temperate Forest' },
  { value: 'grassland_savanna', label: 'Grassland/Savanna' },
  { value: 'wetland', label: 'Wetland' },
  { value: 'freshwater', label: 'Freshwater' },
  { value: 'marine_coastal', label: 'Marine/Coastal' },
  { value: 'urban', label: 'Urban' },
  { value: 'agricultural', label: 'Agricultural' },
  { value: 'mountain', label: 'Mountain' },
  { value: 'desert', label: 'Desert' },
  { value: 'other', label: 'Other' },
] as const;

const RISK_LEVELS = ['low', 'moderate', 'high', 'critical'] as const;
const STATUSES = ['screening', 'assessment', 'mitigation', 'monitoring', 'archived'] as const;

const MITIGATION_TYPES = ['avoidance', 'minimisation', 'rehabilitation', 'offset'] as const;
const MITIGATION_STATUSES = ['planned', 'in_progress', 'completed'] as const;

const IMPACT_FACTORS = [
  'habitat_loss',
  'fragmentation',
  'pollution',
  'invasive_species',
  'overexploitation',
  'climate_change',
  'hydrological_change',
  'disturbance',
] as const;

export default function BiodiversityImpactPage() {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [biomeFilter, setBiomeFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [factorOpen, setFactorOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [depOpen, setDepOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [mitOpen, setMitOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [advanceOpen, setAdvanceOpen] = useState<{ open: boolean; assessmentId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    site_name: '',
    country: '',
    biome: 'tropical_forest',
    latitude: '',
    longitude: '',
    protected_area_overlap: false,
    iucn_redlist_species_count: '',
    endemic_species_count: '',
    key_biodiversity_area_overlap_km2: '',
    assessment_date: '',
    next_review_date: '',
    notes: '',
  });
  const [factorForm, setFactorForm] = useState({
    factor: '',
    severity: 3,
    magnitude: 3,
    likelihood: 3,
    notes: '',
  });
  const [depForm, setDepForm] = useState({ dependency: '' });
  const [mitForm, setMitForm] = useState({
    measure: '',
    type: 'avoidance',
    owner: '',
    target_date: '',
    status: 'planned',
  });
  const [advanceTarget, setAdvanceTarget] = useState('assessment');

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (biomeFilter) params.set('biome', biomeFilter);
      if (riskFilter) params.set('risk_rating', riskFilter);
      const res = await apiGet(`${BASE}/assessments?${params.toString()}`);
      setAssessments(res.data.assessments || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load assessments'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, biomeFilter, riskFilter]);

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
    if (!form.site_name || !form.country || !form.biome) {
      toast.error('Please fill required fields');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/assessments`, {
        site_name: form.site_name,
        country: form.country,
        biome: form.biome,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        protected_area_overlap: form.protected_area_overlap,
        iucn_redlist_species_count: form.iucn_redlist_species_count ? Number(form.iucn_redlist_species_count) : 0,
        endemic_species_count: form.endemic_species_count ? Number(form.endemic_species_count) : 0,
        key_biodiversity_area_overlap_km2: form.key_biodiversity_area_overlap_km2 ? Number(form.key_biodiversity_area_overlap_km2) : 0,
        assessment_date: form.assessment_date || null,
        next_review_date: form.next_review_date || null,
        notes: form.notes,
      });
      toast.success('Biodiversity assessment created');
      setCreateOpen(false);
      setForm({
        site_name: '', country: '', biome: 'tropical_forest', latitude: '', longitude: '',
        protected_area_overlap: false, iucn_redlist_species_count: '', endemic_species_count: '',
        key_biodiversity_area_overlap_km2: '', assessment_date: '', next_review_date: '', notes: '',
      });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create assessment'));
    } finally {
      setCreating(false);
    }
  };

  const handleAddFactor = async () => {
    if (!factorForm.factor || !factorOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${factorOpen.assessmentId}/impact-factors`, {
        factor: factorForm.factor,
        severity: factorForm.severity,
        magnitude: factorForm.magnitude,
        likelihood: factorForm.likelihood,
        notes: factorForm.notes,
      });
      toast.success('Impact factor added');
      setFactorOpen({ open: false });
      setFactorForm({ factor: '', severity: 3, magnitude: 3, likelihood: 3, notes: '' });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add impact factor'));
    }
  };

  const handleAddDependency = async () => {
    if (!depForm.dependency || !depOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${depOpen.assessmentId}/dependencies`, {
        dependency: depForm.dependency,
      });
      toast.success('Dependency added');
      setDepOpen({ open: false });
      setDepForm({ dependency: '' });
      loadAssessments();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add dependency'));
    }
  };

  const handleAddMitigation = async () => {
    if (!mitForm.measure || !mitOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${mitOpen.assessmentId}/mitigations`, {
        measure: mitForm.measure,
        type: mitForm.type,
        owner: mitForm.owner,
        target_date: mitForm.target_date || null,
        status: mitForm.status,
      });
      toast.success('Mitigation measure added');
      setMitOpen({ open: false });
      setMitForm({ measure: '', type: 'avoidance', owner: '', target_date: '', status: 'planned' });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add mitigation'));
    }
  };

  const handleAdvance = async () => {
    if (!advanceOpen.assessmentId) return;
    try {
      await apiPost(`${BASE}/assessments/${advanceOpen.assessmentId}/advance`, {
        target: advanceTarget,
      });
      toast.success(`Assessment advanced to ${advanceTarget}`);
      setAdvanceOpen({ open: false });
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to advance'));
    }
  };

  const handleRecompute = async (id: string) => {
    try {
      await apiPost(`${BASE}/assessments/${id}/recompute`);
      toast.success('Impact score recomputed');
      loadAssessments();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to recompute'));
    }
  };

  const riskColor = (risk: string) => {
    switch (risk) {
      case 'critical': return 'destructive';
      case 'high': return 'default';
      case 'moderate': return 'secondary';
      default: return 'outline';
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'monitoring': return 'default';
      case 'mitigation': return 'secondary';
      case 'assessment': return 'outline';
      case 'screening': return 'outline';
      default: return 'secondary';
    }
  };

  const kpiData = summary ? [
    { title: 'Total Assessments', value: String(summary.total_assessments), icon: TreePine, accent: 'emerald' },
    { title: 'Avg Impact Score', value: summary.avg_impact_score?.toFixed(1) ?? '0', icon: Target, accent: 'amber' },
    { title: 'Protected Area Overlaps', value: String(summary.protected_area_overlaps), icon: Shield, accent: 'blue' },
    { title: 'Critical Sites', value: String(summary.critical_sites), icon: AlertTriangle, accent: 'rose' },
    { title: 'Mitigations Planned', value: String(summary.mitigations_planned), icon: Leaf, accent: 'sky' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Biodiversity Impact</h1>
          <p className="text-muted-foreground">Assess and manage nature-related dependencies, impacts, and mitigation measures.</p>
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
          <TabsTrigger value="by-biome">By Biome</TabsTrigger>
          <TabsTrigger value="by-risk">By Risk</TabsTrigger>
          <TabsTrigger value="by-status">By Status</TabsTrigger>
        </TabsList>

        <TabsContent value="assessments" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={STATUSES.map(s => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))} />
                <Select value={biomeFilter} onValueChange={setBiomeFilter} placeholder="All Biomes" options={BIOMES} />
                <Select value={riskFilter} onValueChange={setRiskFilter} placeholder="All Risk Levels" options={RISK_LEVELS.map(r => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))} />
                <Button variant="outline" className="w-full" leftIcon={<Loader2 className="h-3.5 w-3.5" />} onClick={() => { loadAssessments(); loadSummary(); }}>Apply</Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : assessments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <TreePine className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No biodiversity assessments found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {assessments.map((a) => (
                <Card key={a.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{a.biome.replace('_', ' ')}</Badge>
                          <Badge variant={riskColor(a.risk_rating)}>{a.risk_rating}</Badge>
                          <Badge variant={statusColor(a.status)}>{a.status}</Badge>
                          <span className="text-xs text-slate-400">v{a.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{a.site_name}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono">{a.country}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Impact: <span className="font-semibold">{a.impact_score?.toFixed(1) ?? '0'}</span></span>
                          <span>Dependencies: <span className="font-semibold">{a.dependencies?.length ?? 0}</span></span>
                          <span>Impacts: <span className="font-semibold">{a.impacts?.length ?? 0}</span></span>
                          <span>Mitigations: <span className="font-semibold">{a.mitigation_measures?.length ?? 0}</span></span>
                          {a.protected_area_overlap && <span className="text-emerald-600 font-semibold">Protected Area Overlap</span>}
                          {a.iucn_redlist_species_count > 0 && <span>IUCN Red List: <span className="font-semibold">{a.iucn_redlist_species_count}</span></span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setFactorOpen({ open: true, assessmentId: a.id })}>Add Factor</Button>
                        <Button size="sm" variant="outline" onClick={() => setDepOpen({ open: true, assessmentId: a.id })}>Add Dependency</Button>
                        <Button size="sm" variant="outline" onClick={() => setMitOpen({ open: true, assessmentId: a.id })}>Add Mitigation</Button>
                        <Button size="sm" variant="outline" onClick={() => setAdvanceOpen({ open: true, assessmentId: a.id })}>Advance</Button>
                        <Button size="sm" variant="outline" onClick={() => handleRecompute(a.id)}>Recompute</Button>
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
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="by-biome" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(summary.by_biome || {}).map(([biome, count]: [string, any]) => (
                <Card key={biome}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{biome.replace('_', ' ')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}% of total</p>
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
              {Object.entries(summary.by_risk_rating || {}).map(([risk, count]: [string, any]) => (
                <Card key={risk} className="border-l-4 border-l-destructive">
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{risk}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-rose-600">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}% of total</p>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {Object.entries(summary.by_status || {}).map(([status, count]: [string, any]) => (
                <Card key={status}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{status}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_assessments || 1)) * 100).toFixed(1)}% of total</p>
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
            <DialogTitle>Create Biodiversity Assessment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Site Name *</Label>
                <Input value={form.site_name} onChange={(e) => setForm({ ...form, site_name: e.target.value })} placeholder="e.g. Amazon Facility" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Country *</Label>
                <Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="Brazil" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Biome *</Label>
                <Select value={form.biome} onValueChange={(v: string) => setForm({ ...form, biome: v })} options={BIOMES} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Latitude</Label>
                <Input type="number" step="0.000001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="-3.4653" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Longitude</Label>
                <Input type="number" step="0.000001" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="-62.2159" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">IUCN Red List Species</Label>
                <Input type="number" value={form.iucn_redlist_species_count} onChange={(e) => setForm({ ...form, iucn_redlist_species_count: e.target.value })} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Endemic Species</Label>
                <Input type="number" value={form.endemic_species_count} onChange={(e) => setForm({ ...form, endemic_species_count: e.target.value })} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">KBA Overlap (km²)</Label>
                <Input type="number" step="0.01" value={form.key_biodiversity_area_overlap_km2} onChange={(e) => setForm({ ...form, key_biodiversity_area_overlap_km2: e.target.value })} placeholder="0" />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={form.protected_area_overlap} onChange={(e) => setForm({ ...form, protected_area_overlap: e.target.checked })} />
                Protected Area Overlap
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Assessment Date</Label>
                <Input type="date" value={form.assessment_date} onChange={(e) => setForm({ ...form, assessment_date: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Next Review Date</Label>
                <Input type="date" value={form.next_review_date} onChange={(e) => setForm({ ...form, next_review_date: e.target.value })} />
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

      {/* Impact Factor Dialog */}
      <Dialog open={factorOpen.open} onOpenChange={() => setFactorOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Impact Factor</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Factor *</Label>
              <Select value={factorForm.factor} onValueChange={(v: string) => setFactorForm({ ...factorForm, factor: v })} options={IMPACT_FACTORS.map(f => ({ value: f, label: f.replace('_', ' ') }))} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Severity (0-5) *</Label>
                <Input type="number" min={0} max={5} value={factorForm.severity} onChange={(e) => setFactorForm({ ...factorForm, severity: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Magnitude (0-5) *</Label>
                <Input type="number" min={0} max={5} value={factorForm.magnitude} onChange={(e) => setFactorForm({ ...factorForm, magnitude: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Likelihood (0-5) *</Label>
                <Input type="number" min={0} max={5} value={factorForm.likelihood} onChange={(e) => setFactorForm({ ...factorForm, likelihood: Number(e.target.value) })} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Notes</Label>
              <Input value={factorForm.notes} onChange={(e) => setFactorForm({ ...factorForm, notes: e.target.value })} placeholder="Details..." />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFactorOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddFactor}>Add Factor</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dependency Dialog */}
      <Dialog open={depOpen.open} onOpenChange={() => setDepOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Ecosystem Dependency</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Dependency *</Label>
              <Input value={depForm.dependency} onChange={(e) => setDepForm({ ...depForm, dependency: e.target.value })} placeholder="e.g. Water purification, pollination, flood regulation" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDepOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddDependency}>Add Dependency</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mitigation Dialog */}
      <Dialog open={mitOpen.open} onOpenChange={() => setMitOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Mitigation Measure</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Measure *</Label>
              <Input value={mitForm.measure} onChange={(e) => setMitForm({ ...mitForm, measure: e.target.value })} placeholder="e.g. Habitat restoration buffer zone" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Type *</Label>
              <Select value={mitForm.type} onValueChange={(v: string) => setMitForm({ ...mitForm, type: v })} options={MITIGATION_TYPES.map(t => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Owner</Label>
              <Input value={mitForm.owner} onChange={(e) => setMitForm({ ...mitForm, owner: e.target.value })} placeholder="Team or person responsible" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Target Date</Label>
              <Input type="date" value={mitForm.target_date} onChange={(e) => setMitForm({ ...mitForm, target_date: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Status</Label>
              <Select value={mitForm.status} onValueChange={(v: string) => setMitForm({ ...mitForm, status: v })} options={MITIGATION_STATUSES.map(s => ({ value: s, label: s.replace('_', ' ') }))} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMitOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddMitigation}>Add Mitigation</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Advance Dialog */}
      <Dialog open={advanceOpen.open} onOpenChange={() => setAdvanceOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Advance Assessment Stage</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Next Stage *</Label>
              <Select value={advanceTarget} onValueChange={(v: string) => setAdvanceTarget(v)} options={STATUSES.filter(s => s !== 'screening' && s !== 'archived').map(s => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))} />
            </label>
            <p className="text-xs text-slate-500">Follows LEAP workflow: screening → evaluate → assess → prepare → disclose</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAdvanceOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAdvance}>Advance</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Impact score = composite of factor severity &times; magnitude &times; likelihood (70%) + site modifiers (30%).
        Risk rating: critical &ge;70, high &ge;45, moderate &ge;20, low below 20.
      </p>
    </div>
  );
}
