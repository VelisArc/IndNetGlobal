'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Download, Filter, Loader2, Plus, RefreshCw, TrendingUp, Wave, AlertTriangle, Recycle } from '@/components/icons/lucide-fallback';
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

const BASE = '/private/water-stewardship';

const SOURCE_TYPES = [
  { value: 'municipal', label: 'Municipal' },
  { value: 'groundwater', label: 'Groundwater' },
  { value: 'surface_water', label: 'Surface Water' },
  { value: 'rainwater', label: 'Rainwater' },
  { value: 'recycled', label: 'Recycled' },
  { value: 'seawater', label: 'Seawater' },
  { value: 'third_party', label: 'Third Party' },
] as const;

const QUALITIES = [
  { value: 'potable', label: 'Potable' },
  { value: 'non_potable', label: 'Non-Potable' },
  { value: 'process', label: 'Process' },
] as const;

const PERIOD_REGEX = /^\d{4}-Q[1-4]$|^\d{4}-\d{2}$/;

export default function WaterStewardshipPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [sourceFilter, setSourceFilter] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [replenishOpen, setReplenishOpen] = useState<{ open: boolean; recordId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    facility_name: '',
    source_type: 'municipal',
    quality: 'non_potable',
    period: '',
    withdrawal_m3: '',
    discharge_m3: '',
    recycled_m3: '',
    water_stress_index: '',
    cost_per_m3: '',
    notes: '',
  });
  const [replenishForm, setReplenishForm] = useState({
    name: '',
    volume_m3: '',
    location: '',
    verified: false,
    completion_date: '',
  });

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '50',
      });
      if (sourceFilter) params.set('source_type', sourceFilter);
      if (facilityFilter) params.set('facility', facilityFilter);
      if (periodFilter) params.set('period', periodFilter);
      const res = await apiGet(`${BASE}/records?${params.toString()}`);
      setRecords(res.data.records || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load water records'));
    } finally {
      setLoading(false);
    }
  }, [page, sourceFilter, facilityFilter, periodFilter]);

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
    loadRecords();
    loadSummary();
  }, [loadRecords, loadSummary]);

  const handleCreate = async () => {
    if (!form.facility_name || !form.period || !form.withdrawal_m3) {
      toast.error('Please fill required fields');
      return;
    }
    if (!PERIOD_REGEX.test(form.period)) {
      toast.error('Period must be YYYY-QN or YYYY-MM');
      return;
    }
    setCreating(true);
    try {
      const res = await apiPost(`${BASE}/records`, {
        facility_name: form.facility_name,
        source_type: form.source_type,
        quality: form.quality,
        period: form.period,
        withdrawal_m3: Number(form.withdrawal_m3),
        discharge_m3: form.discharge_m3 ? Number(form.discharge_m3) : 0,
        recycled_m3: form.recycled_m3 ? Number(form.recycled_m3) : 0,
        water_stress_index: form.water_stress_index ? Number(form.water_stress_index) : 0,
        cost_per_m3: form.cost_per_m3 ? Number(form.cost_per_m3) : 0,
        notes: form.notes,
      });
      toast.success('Water withdrawal record created');
      setCreateOpen(false);
      setForm({
        facility_name: '',
        source_type: 'municipal',
        quality: 'non_potable',
        period: '',
        withdrawal_m3: '',
        discharge_m3: '',
        recycled_m3: '',
        water_stress_index: '',
        cost_per_m3: '',
        notes: '',
      });
      loadRecords();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create record'));
    } finally {
      setCreating(false);
    }
  };

  const handleAddReplenishment = async () => {
    if (!replenishForm.name || !replenishForm.volume_m3 || !replenishOpen.recordId) return;
    try {
      await apiPost(`${BASE}/records/${replenishOpen.recordId}/replenishment`, {
        name: replenishForm.name,
        volume_m3: Number(replenishForm.volume_m3),
        location: replenishForm.location,
        verified: replenishForm.verified,
        completion_date: replenishForm.completion_date || null,
      });
      toast.success('Replenishment project added');
      setReplenishOpen({ open: false });
      setReplenishForm({ name: '', volume_m3: '', location: '', verified: false, completion_date: '' });
      loadRecords();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add replenishment'));
    }
  };

  const handleArchive = async (id: string) => {
    if (!confirm('Archive this record?')) return;
    try {
      await apiPost(`${BASE}/records/${id}/archive`);
      toast.success('Record archived');
      loadRecords();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to archive'));
    }
  };

  const formatNumber = (n: number) => n?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? '0.00';

  const kpiData = summary ? [
    { title: 'Total Withdrawal', value: `${formatNumber(summary.total_withdrawal_m3)} m³`, icon: Wave, accent: 'blue' },
    { title: 'Total Consumption', value: `${formatNumber(summary.total_consumption_m3)} m³`, icon: AlertTriangle, accent: 'amber' },
    { title: 'Recycled', value: `${formatNumber(summary.total_recycled_m3)} m³ (${summary.recycling_rate_pct?.toFixed(1)}%)`, icon: Recycle, accent: 'emerald' },
    { title: 'Replenished (Verified)', value: `${formatNumber(summary.replenished_m3_verified)} m³ (${summary.replenishment_ratio_pct?.toFixed(1)}%)`, icon: TrendingUp, accent: 'sky' },
    { title: 'Scarcity-Weighted', value: `${formatNumber(summary.scarcity_weighted_m3)} m³`, icon: Building2, accent: 'violet' },
    { title: 'Total Cost', value: `$${formatNumber(summary.total_cost)}`, icon: Building2, accent: 'slate' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Water Stewardship</h1>
          <p className="text-muted-foreground">Track withdrawals, consumption, recycling, and replenishment across facilities.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          Record Withdrawal
        </Button>
      </div>

      {/* KPIs */}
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

      <Tabs defaultValue="records" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="records">Records</TabsTrigger>
          <TabsTrigger value="summary">Summary by Source</TabsTrigger>
          <TabsTrigger value="high-stress">High Stress</TabsTrigger>
        </TabsList>

        {/* Records Tab */}
        <TabsContent value="records" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select
                  value={sourceFilter}
                  onValueChange={setSourceFilter}
                  placeholder="All Sources"
                  options={SOURCE_TYPES}
                />
                <Input
                  value={facilityFilter}
                  onChange={(e) => setFacilityFilter(e.target.value)}
                  placeholder="Facility name..."
                />
                <Input
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value)}
                  placeholder="Period (YYYY-Q1 / YYYY-MM)"
                />
                <div className="flex items-end">
                  <Button variant="outline" className="w-full" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => { loadRecords(); loadSummary(); }}>
                    Apply
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : records.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Wave className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No water withdrawal records found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((record) => (
                <Card key={record.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{record.source_type}</Badge>
                          <Badge variant="secondary">{record.quality}</Badge>
                          <Badge>{record.period}</Badge>
                          <span className="text-xs text-slate-400">v{record.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{record.facility_name}</h3>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Withdrawal: <span className="font-semibold text-slate-700">{formatNumber(record.withdrawal_m3)} m³</span></span>
                          <span>Discharge: <span className="font-semibold">{formatNumber(record.discharge_m3)} m³</span></span>
                          <span>Recycled: <span className="font-semibold">{formatNumber(record.recycled_m3)} m³</span></span>
                          <span>Consumption: <span className="font-semibold">{formatNumber(record.consumption_m3)} m³</span></span>
                          <span>Recycle Rate: <span className="font-semibold">{record.recycling_rate_pct?.toFixed(1)}%</span></span>
                          <span>Stress: <span className="font-semibold">{record.water_stress_index?.toFixed(2)}</span></span>
                          <span>Scarcity-Weighted: <span className="font-semibold">{formatNumber(record.scarcity_weighted_m3)} m³</span></span>
                          <span>Cost: <span className="font-semibold">$${formatNumber(record.total_cost)}</span></span>
                        </div>
                        {(record.replenishment_projects?.length ?? 0) > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2 text-xs text-emerald-700">
                            <span>Replenishment: </span>
                            {record.replenishment_projects.map((p: any, i: number) => (
                              <Badge key={i} variant="outline">
                                {p.name} {p.verified ? '✓' : ''} ({formatNumber(p.volume_m3)} m³)
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Plus className="h-3.5 w-3.5" />}
                          onClick={() => setReplenishOpen({ open: true, recordId: record.id })}
                        >
                          Add Replenishment
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleArchive(record.id)}
                        >
                          Archive
                        </Button>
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

        {/* Summary by Source */}
        <TabsContent value="summary" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading summary...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(summary.withdrawal_by_source_m3 || {}).map(([source, volume]) => (
                <Card key={source}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{source.replace('_', ' ')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{formatNumber(Number(volume))} m³</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(volume) / (summary.total_withdrawal_m3 || 1)) * 100).toFixed(1)}% of total</p>
                  </CardContent>
                </Card>
              ))}
              {Object.entries(summary.withdrawal_by_facility_m3 || {}).slice(0, 10).map(([facility, volume]) => (
                <Card key={facility}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm truncate">{facility}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{formatNumber(Number(volume))} m³</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* High Stress Facilities */}
        <TabsContent value="high-stress" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : summary.high_stress_facilities?.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No high-stress facilities in current period.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {summary.high_stress_facilities.map((f: any) => (
                <Card key={`${f.facility}-${f.period}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-slate-900">{f.facility}</h3>
                        <p className="text-sm text-slate-500">{f.period}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-rose-600">Stress Index: {f.stress_index.toFixed(2)}</p>
                        <p className="text-xs text-slate-500">{formatNumber(f.withdrawal_m3)} m³ withdrawal</p>
                      </div>
                    </div>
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
            <DialogTitle>Record Water Withdrawal</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Facility Name</Label>
                <Input
                  value={form.facility_name}
                  onChange={(e) => setForm({ ...form, facility_name: e.target.value })}
                  placeholder="e.g. Manufacturing Plant A"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Period</Label>
                <Input
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: e.target.value })}
                  placeholder="2026-Q1 or 2026-03"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Source Type</Label>
                <Select
                  value={form.source_type}
                  onValueChange={(v: string) => setForm({ ...form, source_type: v })}
                  options={SOURCE_TYPES}
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Quality</Label>
                <Select
                  value={form.quality}
                  onValueChange={(v: string) => setForm({ ...form, quality: v })}
                  options={QUALITIES}
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Withdrawal (m³) *</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={form.withdrawal_m3}
                  onChange={(e) => setForm({ ...form, withdrawal_m3: e.target.value })}
                  placeholder="1000"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Discharge (m³)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={form.discharge_m3}
                  onChange={(e) => setForm({ ...form, discharge_m3: e.target.value })}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Recycled (m³)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={form.recycled_m3}
                  onChange={(e) => setForm({ ...form, recycled_m3: e.target.value })}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Water Stress Index (0-5)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.water_stress_index}
                  onChange={(e) => setForm({ ...form, water_stress_index: e.target.value })}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Cost per m³</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={form.cost_per_m3}
                  onChange={(e) => setForm({ ...form, cost_per_m3: e.target.value })}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Additional context..."
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreate}>
                Save Record
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Replenishment Dialog */}
      <Dialog open={replenishOpen.open} onOpenChange={() => setReplenishOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Replenishment Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Project Name</Label>
              <Input
                value={replenishForm.name}
                onChange={(e) => setReplenishForm({ ...replenishForm, name: e.target.value })}
                placeholder="e.g. Aquifer Recharge Project"
              />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Volume (m³)</Label>
              <Input
                type="number"
                step="0.001"
                value={replenishForm.volume_m3}
                onChange={(e) => setReplenishForm({ ...replenishForm, volume_m3: e.target.value })}
                placeholder="5000"
              />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Location</Label>
              <Input
                value={replenishForm.location}
                onChange={(e) => setReplenishForm({ ...replenishForm, location: e.target.value })}
                placeholder="e.g. Basin XYZ"
              />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Completion Date</Label>
              <Input
                type="date"
                value={replenishForm.completion_date}
                onChange={(e) => setReplenishForm({ ...replenishForm, completion_date: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300"
                checked={replenishForm.verified}
                onChange={(e) => setReplenishForm({ ...replenishForm, verified: e.target.checked })}
              />
              Verified
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReplenishOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddReplenishment}>Save</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Consumption = Withdrawal − Discharge. Recycling rate = Recycled / Withdrawal. Scarcity-weighted = Withdrawal × Stress Index.
        Verified replenishment projects contribute to the replenishment ratio.
      </p>
    </div>
  );
}
