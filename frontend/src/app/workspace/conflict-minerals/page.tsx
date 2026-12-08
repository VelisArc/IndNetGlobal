'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Diamond, AlertTriangle, Shield, FileText, ChevronLeft, ChevronRight } from '@/components/icons/lucide-fallback';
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

const BASE = '/private/conflict-minerals';

const MINERALS = ['tantalum', 'tin', 'tungsten', 'gold'] as const;

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'collecting', label: 'Collecting' },
  { value: 'analysis', label: 'Analysis' },
  { value: 'filed', label: 'Filed' },
  { value: 'archived', label: 'Archived' },
] as const;

const RISK_LEVELS = ['low', 'moderate', 'high', 'critical'] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  draft: 'outline',
  collecting: 'secondary',
  analysis: 'default',
  filed: 'success',
  archived: 'secondary',
};

const RISK_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  low: 'outline',
  moderate: 'secondary',
  high: 'default',
  critical: 'destructive',
};

const formatNumber = (n: number) => n?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? '0.00';

export default function ConflictMineralsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState<{ open: boolean; reportId?: string }>({ open: false });
  const [smelterOpen, setSmelterOpen] = useState<{ open: boolean; reportId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    report_year: new Date().getFullYear(),
    rtin: '',
    products_in_scope: 0,
    minerals_in_scope: { tantalum: true, tin: true, tungsten: true, gold: true },
    notes: '',
  });
  const [surveyForm, setSurveyForm] = useState({
    supplier_name: '',
    supplier_id: '',
    mineral: 'tin',
    responded: false,
    response_date: '',
    cmrt_version: '',
    risk_flag: false,
  });
  const [smelterForm, setSmelterForm] = useState({
    smelter_name: '',
    mineral: 'tin',
    country: '',
    conformant: false,
    rmap_audited: false,
    last_audit_date: '',
  });

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (yearFilter) params.set('report_year', yearFilter);
      const res = await apiGet(`${BASE}/reports?${params.toString()}`);
      setReports(res.data.reports || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load reports'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, yearFilter]);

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
    loadReports();
    loadSummary();
  }, [loadReports, loadSummary]);

  const handleCreate = async () => {
    if (!form.report_year) {
      toast.error('Report year required');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/reports`, {
        report_year: form.report_year,
        rtin: form.rtin,
        products_in_scope: form.products_in_scope,
        minerals_in_scope: form.minerals_in_scope,
        notes: form.notes,
      });
      toast.success('Conflict minerals report created');
      setCreateOpen(false);
      setForm({
        report_year: new Date().getFullYear(),
        rtin: '',
        products_in_scope: 0,
        minerals_in_scope: { tantalum: true, tin: true, tungsten: true, gold: true },
        notes: '',
      });
      loadReports();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create report'));
    } finally {
      setCreating(false);
    }
  };

  const handleAddSurvey = async () => {
    if (!surveyForm.supplier_name || !surveyForm.mineral || !surveyOpen.reportId) return;
    try {
      await apiPost(`${BASE}/reports/${surveyOpen.reportId}/surveys`, surveyForm);
      toast.success('Supplier survey added');
      setSurveyOpen({ open: false });
      setSurveyForm({ supplier_name: '', supplier_id: '', mineral: 'tin', responded: false, response_date: '', cmrt_version: '', risk_flag: false });
      loadReports();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add survey'));
    }
  };

  const handleAddSmelter = async () => {
    if (!smelterForm.smelter_name || !smelterForm.mineral || !smelterForm.country || !smelterOpen.reportId) return;
    try {
      await apiPost(`${BASE}/reports/${smelterOpen.reportId}/smelters`, smelterForm);
      toast.success('Smelter added');
      setSmelterOpen({ open: false });
      setSmelterForm({ smelter_name: '', mineral: 'tin', country: '', conformant: false, rmap_audited: false, last_audit_date: '' });
      loadReports();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add smelter'));
    }
  };

  const handleTransition = async (id: string, action: string) => {
    try {
      await apiPost(`${BASE}/reports/${id}/${action}`);
      toast.success(`Report moved to ${action}`);
      loadReports();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, `Failed to ${action}`));
    }
  };

  const handleExportCmrt = async (id: string, reportNumber: string) => {
    try {
      const res = await apiGet(`${BASE}/reports/${id}/export-cmrt`);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportNumber}-CMRT-6.4.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${reportNumber} CMRT 6.4 package`);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to export CMRT package'));
    }
  };

  const kpiData = summary ? [
    { title: 'Total Reports', value: String(summary.total_reports), icon: FileText, accent: 'blue' },
    { title: 'Avg Response Rate', value: `${summary.avg_response_rate?.toFixed(1)}%`, icon: Diamond, accent: 'emerald' },
    { title: 'Avg Conformance', value: `${summary.avg_conformance_rate?.toFixed(1)}%`, icon: Shield, accent: 'blue' },
    { title: 'High Risk Reports', value: String(summary.high_risk_reports), icon: AlertTriangle, accent: 'rose' },
    { title: 'Latest Year', value: String(summary.latest_year), icon: FileText, accent: 'violet' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Conflict Minerals (3TG)</h1>
          <p className="text-muted-foreground">CMRT reporting for Tantalum, Tin, Tungsten, Gold due diligence under Dodd-Frank Section 1502 / EU Regulation.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New Report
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

      <Tabs defaultValue="reports" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="by-status">By Status</TabsTrigger>
          <TabsTrigger value="by-risk">By Risk</TabsTrigger>
          <TabsTrigger value="surveys">Surveys & Smelters</TabsTrigger>
        </TabsList>

        <TabsContent value="reports" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={STATUSES} />
                <Input type="number" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} placeholder="Year (e.g., 2026)" min={2000} max={2100} />
                <div className="sm:col-span-2" />
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : reports.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Diamond className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No conflict minerals reports found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={STATUS_COLORS[r.status] as any}>{r.status}</Badge>
                          <Badge variant={RISK_COLORS[r.risk_level] as any}>{r.risk_level}</Badge>
                          <span className="text-xs text-slate-400">{r.report_number} · v{r.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">Year {r.report_year}</h3>
                        {r.rtin && <p className="mt-0.5 text-xs text-slate-500 font-mono">RTIN: {r.rtin}</p>}
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Products: <span className="font-semibold">{r.products_in_scope}</span></span>
                          <span>Surveys: <span className="font-semibold">{r.suppliers_responded}/{r.suppliers_surveyed}</span> ({(r.response_rate ?? 0).toFixed(1)}%)</span>
                          <span>Smelters: <span className="font-semibold">{r.smelters_conformant}/{r.smelters_identified}</span> ({(r.conformance_rate ?? 0).toFixed(1)}% conformant)</span>
                          <span>Risk Score: <span className="font-semibold">{r.risk_score?.toFixed(1) ?? '0'}</span></span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                          {Object.entries(r.minerals_in_scope || {}).map(([min, inScope]: [string, any]) => (
                            <Badge key={min} variant={inScope ? 'default' : 'outline'}>
                              {min.charAt(0).toUpperCase() + min.slice(1)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.status === 'draft' && <Button size="sm" variant="outline" onClick={() => handleTransition(r.id, 'analysis')}>To Analysis</Button>}
                        {r.status === 'collecting' && <Button size="sm" variant="outline" onClick={() => handleTransition(r.id, 'analysis')}>To Analysis</Button>}
                        {r.status === 'analysis' && <Button size="sm" variant="default" onClick={() => handleTransition(r.id, 'filed')}>File Report</Button>}
                        {r.status === 'filed' && <Button size="sm" variant="secondary" onClick={() => handleTransition(r.id, 'archived')}>Archive</Button>}
                        {r.status !== 'archived' && <Button size="sm" variant="outline" onClick={() => setSurveyOpen({ open: true, reportId: r.id })}>Add Survey</Button>}
                        {r.status !== 'archived' && <Button size="sm" variant="outline" onClick={() => setSmelterOpen({ open: true, reportId: r.id })}>Add Smelter</Button>}
                        <Button size="sm" variant="outline" onClick={() => handleExportCmrt(r.id, r.report_number)}>Export CMRT</Button>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {Object.entries(summary.by_status || {}).map(([status, count]: [string, any]) => (
                <Card key={status}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{status}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_reports || 1)) * 100).toFixed(1)}%</p>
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
              {Object.entries(summary.by_risk_level || {}).map(([risk, count]: [string, any]) => (
                <Card key={risk} className="border-l-4 border-l-destructive">
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{risk}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-rose-600">{String(count)}</p>
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_reports || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="surveys" className="space-y-4">
          {reports.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">No reports to show surveys/smelters.</div>
          ) : (
            <div className="space-y-6">
              {reports.map((r) => (
                <Card key={r.id}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Diamond className="h-5 w-5" />
                      {r.report_number} ({r.report_year}) - {r.status} - Risk: {r.risk_level}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <h4 className="font-semibold mb-2">Supplier Surveys ({r.supplier_surveys?.length || 0})</h4>
                        {r.supplier_surveys?.length === 0 ? (
                          <p className="text-sm text-slate-500">No surveys added.</p>
                        ) : (
                          <div className="space-y-1 max-h-48 overflow-y-auto">
                            {r.supplier_surveys.map((s: any, i: number) => (
                              <div key={i} className="p-2 bg-slate-50 rounded text-sm">
                                <div className="flex items-center justify-between">
                                  <span className="font-medium">{s.supplier_name}</span>
                                  <Badge variant="secondary">{s.mineral}</Badge>
                                </div>
                                <div className="flex gap-4 text-xs text-slate-500">
                                  <span>Responded: {s.responded ? 'Yes' : 'No'}</span>
                                  {s.response_date && <span>{s.response_date}</span>}
                                  {s.cmrt_version && <span>CMRT: {s.cmrt_version}</span>}
                                  {s.risk_flag && <span className="text-rose-600">⚠ Risk Flag</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <h4 className="font-semibold mb-2">Smelters ({r.smelters?.length || 0})</h4>
                        {r.smelters?.length === 0 ? (
                          <p className="text-sm text-slate-500">No smelters added.</p>
                        ) : (
                          <div className="space-y-1 max-h-48 overflow-y-auto">
                            {r.smelters.map((s: any, i: number) => (
                              <div key={i} className="p-2 bg-slate-50 rounded text-sm">
                                <div className="flex items-center justify-between">
                                  <span className="font-medium">{s.smelter_name}</span>
                                  <Badge variant={s.conformant ? 'success' : 'destructive'}>
                                    {s.conformant ? 'Conformant' : 'Non-Conformant'}
                                  </Badge>
                                </div>
                                <div className="flex gap-4 text-xs text-slate-500">
                                  <span>{s.mineral}</span>
                                  <span>{s.country}</span>
                                  {s.rmap_audited && <span className="text-emerald-600">RMAP Audited</span>}
                                  {s.last_audit_date && <span>Audit: {s.last_audit_date}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Conflict Minerals Report</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Report Year *</Label>
                <Input type="number" min={2000} max={2100} value={form.report_year} onChange={(e) => setForm({ ...form, report_year: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Products in Scope</Label>
                <Input type="number" min={0} value={form.products_in_scope} onChange={(e) => setForm({ ...form, products_in_scope: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">RTIN (Responsible Minerals Initiative ID)</Label>
                <Input value={form.rtin} onChange={(e) => setForm({ ...form, rtin: e.target.value })} placeholder="Optional RTIN" />
              </label>
              <div className="sm:col-span-2">
                <Label className="text-xs mb-1 block">Minerals in Scope</Label>
                <div className="flex flex-wrap gap-4">
                  {MINERALS.map((min) => (
                    <label key={min} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300"
                        checked={form.minerals_in_scope[min as keyof typeof form.minerals_in_scope]}
                        onChange={(e) => setForm({ ...form, minerals_in_scope: { ...form.minerals_in_scope, [min]: e.target.checked } })}
                      />
                      <span className="capitalize">{min}</span>
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Additional context..." />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreate}>Create Report</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Survey Dialog */}
      <Dialog open={surveyOpen.open} onOpenChange={() => setSurveyOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Supplier Survey</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Supplier Name *</Label>
              <Input value={surveyForm.supplier_name} onChange={(e) => setSurveyForm({ ...surveyForm, supplier_name: e.target.value })} placeholder="e.g. ABC Metals Ltd" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Supplier ID (optional)</Label>
              <Input value={surveyForm.supplier_id} onChange={(e) => setSurveyForm({ ...surveyForm, supplier_id: e.target.value })} placeholder="Internal supplier ID" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Mineral *</Label>
              <Select value={surveyForm.mineral} onValueChange={(v: string) => setSurveyForm({ ...surveyForm, mineral: v })} options={MINERALS.map(m => ({ value: m, label: m.charAt(0).toUpperCase() + m.slice(1) }))} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Response Date</Label>
              <Input type="date" value={surveyForm.response_date} onChange={(e) => setSurveyForm({ ...surveyForm, response_date: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">CMRT Version</Label>
              <Input value={surveyForm.cmrt_version} onChange={(e) => setSurveyForm({ ...surveyForm, cmrt_version: e.target.value })} placeholder="e.g. 6.22" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={surveyForm.responded} onChange={(e) => setSurveyForm({ ...surveyForm, responded: e.target.checked })} />
              Responded
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={surveyForm.risk_flag} onChange={(e) => setSurveyForm({ ...surveyForm, risk_flag: e.target.checked })} />
              Risk Flag
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSurveyOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddSurvey}>Add Survey</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Smelter Dialog */}
      <Dialog open={smelterOpen.open} onOpenChange={() => setSmelterOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Smelter/Refiner</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Smelter Name *</Label>
              <Input value={smelterForm.smelter_name} onChange={(e) => setSmelterForm({ ...smelterForm, smelter_name: e.target.value })} placeholder="e.g. ABC Smelting Co" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Mineral *</Label>
              <Select value={smelterForm.mineral} onValueChange={(v: string) => setSmelterForm({ ...smelterForm, mineral: v })} options={MINERALS.map(m => ({ value: m, label: m.charAt(0).toUpperCase() + m.slice(1) }))} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Country *</Label>
              <Input value={smelterForm.country} onChange={(e) => setSmelterForm({ ...smelterForm, country: e.target.value })} placeholder="e.g. China, USA, DRC" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Last Audit Date</Label>
              <Input type="date" value={smelterForm.last_audit_date} onChange={(e) => setSmelterForm({ ...smelterForm, last_audit_date: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={smelterForm.conformant} onChange={(e) => setSmelterForm({ ...smelterForm, conformant: e.target.checked })} />
              RMAP Conformant
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={smelterForm.rmap_audited} onChange={(e) => setSmelterForm({ ...smelterForm, rmap_audited: e.target.checked })} />
              RMAP Audited
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSmelterOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddSmelter}>Add Smelter</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        3TG: Tantalum, Tin, Tungsten, Gold. CMRT = Conflict Minerals Reporting Template.
        Risk score = (100 - Conformance Rate) × 0.6 + (100 - Response Rate) × 0.4.
        Conformance Rate = Conformant Smelters / Total Smelters. Response Rate = Responded Suppliers / Surveyed Suppliers.
      </p>
    </div>
  );
}
