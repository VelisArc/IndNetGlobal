'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Factory, Leaf, AlertTriangle, FileText, Download, ChevronLeft, ChevronRight } from '@/components/icons/lucide-fallback';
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

const BASE = '/private/cbam-compliance';

const GOODS_CATEGORIES = [
  { value: 'cement', label: 'Cement' },
  { value: 'iron_steel', label: 'Iron & Steel' },
  { value: 'aluminium', label: 'Aluminium' },
  { value: 'fertilizers', label: 'Fertilizers' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'hydrogen', label: 'Hydrogen' },
] as const;

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'verified', label: 'Verified' },
  { value: 'adjusted', label: 'Adjusted' },
  { value: 'archived', label: 'Archived' },
] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  draft: 'outline',
  submitted: 'secondary',
  verified: 'success',
  adjusted: 'default',
  archived: 'secondary',
};

const formatNumber = (n: number) => n?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? '0.00';

export default function CbamCompliancePage() {
  const [declarations, setDeclarations] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [quarterlyReport, setQuarterlyReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [quarterFilter, setQuarterFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    declaration_number: '',
    goods_category: 'cement',
    cn_code: '',
    product_description: '',
    origin_country: '',
    quantity_tonnes: '',
    quarter: '',
    embedded_emissions_direct: '',
    embedded_emissions_indirect: '',
    embedded_emissions_methodology: 'EU Implementing Regulation (EU) 2023/1773',
    embedded_emissions_source: 'default-values',
    embedded_emissions_verified: false,
    free_allocation_factor: 0.974,
    certificate_price_eur: 80,
    declarant_name: '',
    notes: '',
  });
  const [reportQuarter, setReportQuarter] = useState('');

  const loadDeclarations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('goods_category', categoryFilter);
      if (quarterFilter) params.set('quarter', quarterFilter);
      const res = await apiGet(`${BASE}/declarations?${params.toString()}`);
      setDeclarations(res.data.declarations || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load declarations'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter, quarterFilter]);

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

  const loadQuarterlyReport = useCallback(async (quarter: string) => {
    try {
      const res = await apiGet(`${BASE}/quarterly-report?quarter=${quarter}`);
      setQuarterlyReport(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load quarterly report'));
    }
  }, []);

  useEffect(() => {
    loadDeclarations();
    loadSummary();
  }, [loadDeclarations, loadSummary]);

  const handleCreate = async () => {
    if (!form.goods_category || !form.cn_code || !form.product_description || !form.origin_country || !form.quantity_tonnes || !form.quarter) {
      toast.error('Please fill required fields');
      return;
    }
    if (!/^\d{4}-Q[1-4]$/.test(form.quarter)) {
      toast.error('Quarter must be like 2026-Q1');
      return;
    }
    if (!/^[A-Za-z]{2}$/.test(form.origin_country)) {
      toast.error('Origin country must be 2-letter ISO code');
      return;
    }
    setCreating(true);
    try {
      await apiPost(`${BASE}/declarations`, {
        declaration_number: form.declaration_number,
        goods_category: form.goods_category,
        cn_code: form.cn_code,
        product_description: form.product_description,
        origin_country: form.origin_country.toUpperCase(),
        quantity_tonnes: Number(form.quantity_tonnes),
        quarter: form.quarter,
        embedded_emissions: {
          direct_tco2_per_tonne: form.embedded_emissions_direct ? Number(form.embedded_emissions_direct) : undefined,
          indirect_tco2_per_tonne: form.embedded_emissions_indirect ? Number(form.embedded_emissions_indirect) : undefined,
          methodology: form.embedded_emissions_methodology,
          source: form.embedded_emissions_source,
          verified: form.embedded_emissions_verified,
        },
        free_allocation_factor: Number(form.free_allocation_factor),
        certificate_price_eur: Number(form.certificate_price_eur),
        declarant_name: form.declarant_name,
        notes: form.notes,
      });
      toast.success('CBAM declaration created');
      setCreateOpen(false);
      setForm({
        declaration_number: '', goods_category: 'cement', cn_code: '', product_description: '',
        origin_country: '', quantity_tonnes: '', quarter: '',
        embedded_emissions_direct: '', embedded_emissions_indirect: '',
        embedded_emissions_methodology: 'EU Implementing Regulation (EU) 2023/1773',
        embedded_emissions_source: 'default-values', embedded_emissions_verified: false,
        free_allocation_factor: 0.974, certificate_price_eur: 80,
        declarant_name: '', notes: '',
      });
      loadDeclarations();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create declaration'));
    } finally {
      setCreating(false);
    }
  };

  const handleRecompute = async (id: string) => {
    try {
      await apiPost(`${BASE}/declarations/${id}/recompute`);
      toast.success('Declaration recomputed');
      loadDeclarations();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to recompute'));
    }
  };

  const handleTransition = async (id: string, action: string) => {
    try {
      await apiPost(`${BASE}/declarations/${id}/${action}`);
      toast.success(`Declaration ${action}d`);
      loadDeclarations();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, `Failed to ${action}`));
    }
  };

  const handleArchive = async (id: string) => {
    if (!confirm('Archive this declaration?')) return;
    try {
      await apiPost(`${BASE}/declarations/${id}/archive`);
      toast.success('Declaration archived');
      loadDeclarations();
      loadSummary();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to archive'));
    }
  };

  const handleGenerateReport = async () => {
    if (!reportQuarter || !/^\d{4}-Q[1-4]$/.test(reportQuarter)) {
      toast.error('Enter valid quarter (e.g., 2026-Q1)');
      return;
    }
    loadQuarterlyReport(reportQuarter);
    setReportOpen(false);
  };

  const kpiData = summary ? [
    { title: 'Total Declarations', value: String(summary.total_declarations), icon: FileText, accent: 'blue' },
    { title: 'Total Embedded Emissions', value: `${formatNumber(summary.total_embedded_emissions_tco2)} tCO₂`, icon: Leaf, accent: 'amber' },
    { title: 'Certificates Required', value: formatNumber(summary.total_certificates_required), icon: Factory, accent: 'violet' },
    { title: 'Estimated Cost', value: `€${formatNumber(summary.total_estimated_cost_eur)}`, icon: Factory, accent: 'emerald' },
    { title: 'Unverified', value: String(summary.unverified_count), icon: AlertTriangle, accent: 'rose' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">CBAM Compliance</h1>
          <p className="text-muted-foreground">Carbon Border Adjustment Mechanism quarterly declarations for EU imports.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Declaration
          </Button>
          <Button onClick={() => setReportOpen(true)} variant="outline" leftIcon={<Download className="h-4 w-4" />}>
            Quarterly Report
          </Button>
        </div>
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

      <Tabs defaultValue="declarations" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="declarations">Declarations</TabsTrigger>
          <TabsTrigger value="by-category">By Category</TabsTrigger>
          <TabsTrigger value="by-status">By Status</TabsTrigger>
          <TabsTrigger value="report">Quarterly Report</TabsTrigger>
        </TabsList>

        <TabsContent value="declarations" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-5">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={STATUSES} />
                <Select value={categoryFilter} onValueChange={setCategoryFilter} placeholder="All Categories" options={GOODS_CATEGORIES} />
                <Input value={quarterFilter} onChange={(e) => setQuarterFilter(e.target.value)} placeholder="Quarter (2026-Q1)" />
                <div className="sm:col-span-2" />
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : declarations.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No CBAM declarations found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {declarations.map((d) => (
                <Card key={d.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{d.goods_category.replace('_', ' ')}</Badge>
                          <Badge variant={STATUS_COLORS[d.status] as any}>{d.status}</Badge>
                          <Badge variant="secondary">CN: {d.cn_code}</Badge>
                          <span className="text-xs text-slate-400">{d.declaration_number} · v{d.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{d.product_description}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono">Origin: {d.origin_country} · {d.quarter}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Qty: <span className="font-semibold">{formatNumber(d.quantity_tonnes)} t</span></span>
                          <span>Embedded: <span className="font-semibold">{formatNumber(d.embedded_emissions?.total_tco2_per_tonne ?? 0)} tCO₂/t</span></span>
                          <span>Total Emb: <span className="font-semibold">{formatNumber(d.total_embedded_emissions)} tCO₂</span></span>
                          <span>Free Alloc: <span className="font-semibold">{(Number(d.free_allocation_factor) * 100).toFixed(1)}%</span></span>
                          <span>Certs: <span className="font-semibold">{formatNumber(d.certificates_required)}</span></span>
                          <span>Cost: <span className="font-semibold">€${formatNumber(d.estimated_cost_eur)}</span></span>
                          <span>Price: <span className="font-semibold">€${formatNumber(d.certificate_price_eur)}/cert</span></span>
                          {d.embedded_emissions?.verified && <span className="text-emerald-600 font-semibold">Verified</span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {d.status === 'draft' && <Button size="sm" variant="outline" onClick={() => handleRecompute(d.id)}>Recompute</Button>}
                        {d.status === 'draft' && <Button size="sm" variant="default" onClick={() => handleTransition(d.id, 'submit')}>Submit</Button>}
                        {d.status === 'submitted' && <Button size="sm" variant="outline" onClick={() => handleTransition(d.id, 'verify')}>Verify</Button>}
                        {d.status === 'verified' && <Button size="sm" variant="outline" onClick={() => handleTransition(d.id, 'adjust')}>Adjust</Button>}
                        {!['archived'].includes(d.status) && <Button size="sm" variant="secondary" onClick={() => handleArchive(d.id)}>Archive</Button>}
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

        <TabsContent value="by-category" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(summary.by_category || {}).map(([cat, data]: any) => (
                <Card key={cat}>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm capitalize">{cat.replace('_', ' ')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <p className="text-2xl font-bold text-slate-900">{data.count}</p>
                    <p className="text-xs text-slate-500 mt-1">{formatNumber(data.embedded)} tCO₂ · €${formatNumber(data.cost)}</p>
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
                    <p className="text-xs text-slate-500 mt-1">{((Number(count) / (summary.total_declarations || 1)) * 100).toFixed(1)}%</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="report" className="space-y-4">
          {!quarterlyReport ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>Enter a quarter and generate report.</p>
            </div>
          ) : (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    CBAM Quarterly Report - {quarterlyReport.quarter}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-slate-500 mb-4">Generated: {new Date(quarterlyReport.generated_at).toLocaleString()} · Framework: {quarterlyReport.reporting_framework}</p>
                  <div className="grid gap-4 sm:grid-cols-4 mb-6">
                    <div className="p-3 bg-slate-50 rounded-lg">
                      <p className="text-xs text-slate-500">Declarations</p>
                      <p className="text-2xl font-bold">{quarterlyReport.summary.total_declarations}</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg">
                      <p className="text-xs text-slate-500">Embedded Emissions</p>
                      <p className="text-2xl font-bold">{formatNumber(quarterlyReport.summary.total_embedded_emissions_tco2)} tCO₂</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg">
                      <p className="text-xs text-slate-500">Certificates</p>
                      <p className="text-2xl font-bold">{formatNumber(quarterlyReport.summary.total_certificates_required)}</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-lg">
                      <p className="text-xs text-slate-500">Est. Cost</p>
                      <p className="text-2xl font-bold">€${formatNumber(quarterlyReport.summary.total_estimated_cost_eur)}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h4 className="font-semibold">By Category</h4>
                    {Object.entries(quarterlyReport.summary.by_category || {}).map(([cat, data]: any) => (
                      <div key={cat} className="flex justify-between text-sm py-1 border-b">
                        <span className="capitalize">{cat.replace('_', ' ')}</span>
                        <span>{data.count} decl · {formatNumber(data.embedded)} tCO₂ · €${formatNumber(data.cost)}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Declarations Detail
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b">
                          <th className="pb-2">Number</th>
                          <th className="pb-2">Category</th>
                          <th className="pb-2">Product</th>
                          <th className="pb-2">Origin</th>
                          <th className="pb-2">Qty (t)</th>
                          <th className="pb-2">Embedded (tCO₂)</th>
                          <th className="pb-2">Certs</th>
                          <th className="pb-2">Cost (€)</th>
                          <th className="pb-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {quarterlyReport.declarations.map((d: any) => (
                          <tr key={d.id} className="border-b">
                            <td className="py-2 font-mono">{d.declaration_number}</td>
                            <td className="py-2 capitalize">{d.goods_category.replace('_', ' ')}</td>
                            <td className="py-2">{d.product_description}</td>
                            <td className="py-2">{d.origin_country}</td>
                            <td className="py-2">{formatNumber(d.quantity_tonnes)}</td>
                            <td className="py-2">{formatNumber(d.total_embedded_emissions)}</td>
                            <td className="py-2">{formatNumber(d.certificates_required)}</td>
                            <td className="py-2">{formatNumber(d.estimated_cost_eur)}</td>
                            <td className="py-2"><Badge variant={STATUS_COLORS[d.status] as any}>{d.status}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create CBAM Declaration</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Declaration Number (optional)</Label>
                <Input value={form.declaration_number} onChange={(e) => setForm({ ...form, declaration_number: e.target.value })} placeholder="Auto-generated if empty" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Goods Category *</Label>
                <Select value={form.goods_category} onValueChange={(v: string) => setForm({ ...form, goods_category: v })} options={GOODS_CATEGORIES} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">CN Code *</Label>
                <Input value={form.cn_code} onChange={(e) => setForm({ ...form, cn_code: e.target.value })} placeholder="e.g. 25232900" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Product Description *</Label>
                <Input value={form.product_description} onChange={(e) => setForm({ ...form, product_description: e.target.value })} placeholder="e.g. Portland cement clinker" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Origin Country *</Label>
                <Input value={form.origin_country} onChange={(e) => setForm({ ...form, origin_country: e.target.value.toUpperCase() })} placeholder="e.g. TR, CN, IN" maxLength={2} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Quantity (tonnes) *</Label>
                <Input type="number" step="0.001" min="0" value={form.quantity_tonnes} onChange={(e) => setForm({ ...form, quantity_tonnes: e.target.value })} placeholder="1000" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Quarter *</Label>
                <Input value={form.quarter} onChange={(e) => setForm({ ...form, quarter: e.target.value })} placeholder="2026-Q1" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Embedded Emissions - Direct (tCO₂/t)</Label>
                <Input type="number" step="0.001" min="0" value={form.embedded_emissions_direct} onChange={(e) => setForm({ ...form, embedded_emissions_direct: e.target.value })} placeholder="Auto-filled from defaults if empty" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Embedded Emissions - Indirect (tCO₂/t)</Label>
                <Input type="number" step="0.001" min="0" value={form.embedded_emissions_indirect} onChange={(e) => setForm({ ...form, embedded_emissions_indirect: e.target.value })} placeholder="0" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Methodology</Label>
                <Input value={form.embedded_emissions_methodology} onChange={(e) => setForm({ ...form, embedded_emissions_methodology: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Source</Label>
                <Select value={form.embedded_emissions_source} onValueChange={(v: string) => setForm({ ...form, embedded_emissions_source: v })} options={[{ value: 'supplier-actual', label: 'Supplier Actual' }, { value: 'default-values', label: 'Default Values' }]} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={form.embedded_emissions_verified} onChange={(e) => setForm({ ...form, embedded_emissions_verified: e.target.checked })} />
                Verified
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Free Allocation Factor (0-1)</Label>
                <Input type="number" step="0.001" min="0" max="1" value={form.free_allocation_factor} onChange={(e) => setForm({ ...form, free_allocation_factor: Number(e.target.value || 0) })} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Certificate Price (€)</Label>
                <Input type="number" step="0.01" min="0" value={form.certificate_price_eur} onChange={(e) => setForm({ ...form, certificate_price_eur: Number(e.target.value || 0) })} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Declarant Name</Label>
                <Input value={form.declarant_name} onChange={(e) => setForm({ ...form, declarant_name: e.target.value })} placeholder="Authorized declarant" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Additional context..." />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreate}>Create Declaration</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quarterly Report Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Quarterly Report</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Quarter *</Label>
              <Input value={reportQuarter} onChange={(e) => setReportQuarter(e.target.value)} placeholder="2026-Q1" />
            </label>
            <p className="text-xs text-slate-500">Report includes all declarations for the quarter with CBAM framework summary.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
              <Button onClick={handleGenerateReport}>Generate Report</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        CBAM (Regulation 2023/956): Importers declare embedded emissions for cement, iron/steel, aluminium, fertilizers, electricity, hydrogen.
        Certificates required = Embedded emissions × (1 - Free Allocation Factor). Default factors: Cement 0.86, Iron/Steel 1.85, Aluminium 8.6, Fertilizers 2.4, Electricity 0.45, Hydrogen 9.0 tCO₂/t.
      </p>
    </div>
  );
}
