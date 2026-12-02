'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Leaf,
  List,
  Plus,
  RefreshCw,
  Target,
  Watch,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';
import { SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

const SCOPE_OPTIONS = [
  { value: 'scope_1', label: 'Scope 1 — Direct' },
  { value: 'scope_2', label: 'Scope 2 — Indirect (Energy)' },
  { value: 'scope_3', label: 'Scope 3 — Value Chain' },
];

const CATEGORY_OPTIONS = [
  { value: 'stationary_combustion', label: 'Stationary Combustion' },
  { value: 'mobile_combustion', label: 'Mobile Combustion' },
  { value: 'fugitive_emissions', label: 'Fugitive Emissions' },
  { value: 'purchased_electricity', label: 'Purchased Electricity' },
  { value: 'purchased_goods', label: 'Purchased Goods & Services' },
  { value: 'fuel_energy', label: 'Fuel & Energy Related' },
  { value: 'waste', label: 'Waste' },
  { value: 'business_travel', label: 'Business Travel' },
  { value: 'employee_commuting', label: 'Employee Commuting' },
];

const TARGET_TYPE_OPTIONS = [
  { value: 'absolute', label: 'Absolute Reduction' },
  { value: 'intensity', label: 'Intensity Reduction' },
];

type Tab = 'emissions' | 'factors' | 'scope3' | 'targets' | 'offsets' | 'metrics';

interface EmissionRecord {
  id: string;
  scope: string;
  category: string;
  source?: string;
  activity_data?: number;
  activity_unit?: string;
  emission_value_tco2e?: number;
  period_start?: string;
  period_end?: string;
  created_at?: string;
}

interface Factor {
  id: string;
  name: string;
  category: string;
  factor_value: number;
  unit?: string;
  region?: string;
  year?: number;
  created_at?: string;
}

interface Scope3 {
  id: string;
  supplier_id?: string;
  supplier_name?: string;
  spend_amount?: number;
  category?: string;
  estimated_emission_tco2e?: number;
  period_start?: string;
  period_end?: string;
  created_at?: string;
}

interface Target {
  id: string;
  target_name: string;
  target_type: string;
  scope: string;
  base_year: number;
  target_year: number;
  base_year_emission_tco2e?: number;
  reduction_percent?: number;
  status?: string;
  created_at?: string;
}

interface Offset {
  id: string;
  project_name: string;
  registry?: string;
  vintage_year?: number;
  volume_tco2e?: number;
  status?: string;
  created_at?: string;
}

export default function CarbonScienceTargetsPage() {
  const [tab, setTab] = useState<Tab>('metrics');
  const [emissions, setEmissions] = useState<EmissionRecord[]>([]);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [scope3, setScope3] = useState<Scope3[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [offsets, setOffsets] = useState<Offset[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [newEmission, setNewEmission] = useState<{
    scope: string;
    category: string;
    source: string;
    activity_data: number;
    activity_unit: string;
    period_start: string;
    period_end: string;
  }>({ scope: 'scope_1', category: 'stationary_combustion', source: '', activity_data: 0, activity_unit: 'kWh', period_start: '', period_end: '' });
  const [newTarget, setNewTarget] = useState<{
    target_name: string;
    target_type: string;
    scope: string;
    base_year: number;
    target_year: number;
    base_year_emission_tco2e: number;
    reduction_percent: number;
  }>({ target_name: '', target_type: 'absolute', scope: 'scope_1', base_year: new Date().getFullYear(), target_year: new Date().getFullYear() + 5, base_year_emission_tco2e: 0, reduction_percent: 0 });

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any>('/private/carbon/metrics');
      setMetrics(data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load carbon metrics'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEmissions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: EmissionRecord[] } | EmissionRecord[]>('/private/carbon/emissions');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setEmissions(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load emissions'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFactors = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Factor[] } | Factor[]>('/private/carbon/factors');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setFactors(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load emission factors'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadScope3 = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Scope3[] } | Scope3[]>('/private/carbon/scope3');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setScope3(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load Scope 3 estimates'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTargets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Target[] } | Target[]>('/private/carbon/targets');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setTargets(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load targets'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOffsets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Offset[] } | Offset[]>('/private/carbon/offsets');
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setOffsets(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load offsets'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'metrics') loadMetrics();
    if (tab === 'emissions') loadEmissions();
    if (tab === 'factors') loadFactors();
    if (tab === 'scope3') loadScope3();
    if (tab === 'targets') loadTargets();
    if (tab === 'offsets') loadOffsets();
  }, [tab, loadMetrics, loadEmissions, loadFactors, loadScope3, loadTargets, loadOffsets]);

  const totalEmissions = useMemo(() =>
    emissions.reduce((sum, e) => sum + Number(e.emission_value_tco2e || 0), 0), [emissions]);

  const recordEmission = async () => {
    setLoading(true);
    try {
      await apiPost('/private/carbon/emissions', {
        scope: newEmission.scope,
        category: newEmission.category,
        source: newEmission.source,
        activity_data: newEmission.activity_data,
        activity_unit: newEmission.activity_unit,
        period_start: newEmission.period_start,
        period_end: newEmission.period_end,
      });
      setNewEmission({ scope: 'scope_1', category: 'stationary_combustion', source: '', activity_data: 0, activity_unit: 'kWh', period_start: '', period_end: '' });
      await loadEmissions();
      await loadMetrics();
      toast.success('Emission recorded');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to record emission'));
    } finally {
      setLoading(false);
    }
  };

  const createTarget = async () => {
    setLoading(true);
    try {
      await apiPost('/private/carbon/targets', newTarget);
      setNewTarget({ target_name: '', target_type: 'absolute', scope: 'scope_1', base_year: new Date().getFullYear(), target_year: new Date().getFullYear() + 5, base_year_emission_tco2e: 0, reduction_percent: 0 });
      await loadTargets();
      toast.success('Target created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create target'));
    } finally {
      setLoading(false);
    }
  };

  const recordOffset = async () => {
    // placeholder inline form values
    const name = window.prompt('Offset project name');
    if (!name) return;
    const volume = Number(window.prompt('Volume (tCO2e)'));
    if (!volume) return;
    setLoading(true);
    try {
      await apiPost('/private/carbon/offsets', { project_name: name, volume_tco2e: volume });
      await loadOffsets();
      toast.success('Offset recorded');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to record offset'));
    } finally {
      setLoading(false);
    }
  };

  const scopeEmissions = useMemo(() => {
    const s1 = emissions.filter(e => e.scope === 'scope_1').reduce((a, b) => a + Number(b.emission_value_tco2e || 0), 0);
    const s2 = emissions.filter(e => e.scope === 'scope_2').reduce((a, b) => a + Number(b.emission_value_tco2e || 0), 0);
    const s3 = emissions.filter(e => e.scope === 'scope_3').reduce((a, b) => a + Number(b.emission_value_tco2e || 0), 0);
    return { s1, s2, s3 };
  }, [emissions]);

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Carbon Science-Based Targets"
        description="Record emissions, manage emission factors, Scope 3 estimates, SBTi targets and carbon offsets"
        actions={
          <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>
            Metrics
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Emissions (tCO2e)</p>
              <h2 className="text-2xl font-bold text-slate-900">{totalEmissions.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
              <Leaf size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Scope 1</p>
              <h2 className="text-2xl font-bold text-slate-900">{scopeEmissions.s1.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Watch size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Scope 2</p>
              <h2 className="text-2xl font-bold text-slate-900">{scopeEmissions.s2.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <BarChart3 size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Scope 3</p>
              <h2 className="text-2xl font-bold text-slate-900">{scopeEmissions.s3.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Target size={20} />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 mb-4">
        {(['metrics', 'emissions', 'factors', 'scope3', 'targets', 'offsets'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? 'border-b-2 border-indigo-600 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'metrics' ? 'Metrics' : t === 'emissions' ? 'Emissions' : t === 'factors' ? 'Emission Factors' : t === 'scope3' ? 'Scope 3' : t === 'targets' ? 'SBTi Targets' : 'Offsets'}
          </button>
        ))}
      </div>

      {/* Metrics Tab */}
      {tab === 'metrics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Scope 1 Emissions</h3>
              <p className="text-2xl font-bold text-slate-900">{scopeEmissions.s1.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tCO2e</p>
              <p className="text-xs text-slate-500 mt-2">Direct emissions from owned sources</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Scope 2 Emissions</h3>
              <p className="text-2xl font-bold text-slate-900">{scopeEmissions.s2.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tCO2e</p>
              <p className="text-xs text-slate-500 mt-2">Indirect emissions from purchased energy</p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900">Scope 3 Emissions</h3>
              <p className="text-2xl font-bold text-slate-900">{scopeEmissions.s3.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tCO2e</p>
              <p className="text-xs text-slate-500 mt-2">Value chain emissions</p>
            </Card>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={loadMetrics} loading={loading} variant="outline" size="sm">Refresh Metrics</Button>
            <Button variant="outline" size="sm" onClick={() => setTab('emissions')}>View Emissions</Button>
          </div>
        </div>
      )}

      {/* Emissions Tab */}
      {tab === 'emissions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Select value={newEmission.scope} onValueChange={(v) => setNewEmission({ ...newEmission, scope: v as string })}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  {SCOPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={newEmission.category} onValueChange={(v) => setNewEmission({ ...newEmission, category: v as string })}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input placeholder="Source" value={newEmission.source} onChange={(e) => setNewEmission({ ...newEmission, source: e.target.value })} />
              <Input type="number" placeholder="Activity data" value={String(newEmission.activity_data)} onChange={(e) => setNewEmission({ ...newEmission, activity_data: Number(e.target.value) || 0 })} />
            </div>
            <Button onClick={recordEmission} loading={loading}>Record Emission</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Scope</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Category</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Source</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Value</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Period</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {emissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Leaf className="h-6 w-6" />} title="No emissions recorded" description="Record your first greenhouse gas emission entry to begin carbon accounting." />
                    </td>
                  </tr>
                ) : (
                  emissions.map((e) => (
                    <tr key={e.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{e.scope}</td>
                      <td className="p-3 text-xs text-slate-600">{e.category}</td>
                      <td className="p-3 text-xs text-slate-600">{e.source || '-'}</td>
                      <td className="p-3 text-xs font-mono text-slate-800">{Number(e.emission_value_tco2e || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-3 text-xs text-slate-600">{e.period_start || '-'} → {e.period_end || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{e.created_at ? new Date(e.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Factors Tab */}
      {tab === 'factors' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Emission Factors</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Category</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Factor Value</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Unit</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Region</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Year</th>
                </tr>
              </thead>
              <tbody>
                {factors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<List className="h-6 w-6" />} title="No emission factors" description="Add emission factors to calculate emissions from activity data." />
                    </td>
                  </tr>
                ) : (
                  factors.map((f) => (
                    <tr key={f.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{f.name}</td>
                      <td className="p-3 text-xs text-slate-600">{f.category}</td>
                      <td className="p-3 text-xs font-mono text-slate-800">{f.factor_value}</td>
                      <td className="p-3 text-xs text-slate-600">{f.unit || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{f.region || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{f.year || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scope 3 Tab */}
      {tab === 'scope3' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Scope 3 Estimates</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('metrics')}>Back to Metrics</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Supplier</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Category</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Spend Amount</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Est. Emissions (tCO2e)</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Period</th>
                </tr>
              </thead>
              <tbody>
                {scope3.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Watch className="h-6 w-6" />} title="No Scope 3 estimates" description="Estimate value chain emissions from supplier spend." />
                    </td>
                  </tr>
                ) : (
                  scope3.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{s.supplier_name || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{s.category || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{s.spend_amount != null ? s.spend_amount.toLocaleString() : '-'}</td>
                      <td className="p-3 text-xs font-mono text-slate-800">{Number(s.estimated_emission_tco2e || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="p-3 text-xs text-slate-600">{s.period_start || '-'} → {s.period_end || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Targets Tab */}
      {tab === 'targets' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input placeholder="Target name" value={newTarget.target_name} onChange={(e) => setNewTarget({ ...newTarget, target_name: e.target.value })} />
              <Select value={newTarget.target_type} onValueChange={(v) => setNewTarget({ ...newTarget, target_type: v as string })}>
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_TYPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" placeholder="Base year" value={String(newTarget.base_year)} onChange={(e) => setNewTarget({ ...newTarget, base_year: Number(e.target.value) || new Date().getFullYear() })} />
              <Input type="number" placeholder="Target year" value={String(newTarget.target_year)} onChange={(e) => setNewTarget({ ...newTarget, target_year: Number(e.target.value) || new Date().getFullYear() + 5 })} />
            </div>
            <Button onClick={createTarget} loading={loading}>Create Target</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Target Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Type</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Scope</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Base Year</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Target Year</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Reduction %</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody>
                {targets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Target className="h-6 w-6" />} title="No targets defined" description="Set SBTi-aligned science-based targets for your organization." />
                    </td>
                  </tr>
                ) : (
                  targets.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{t.target_name}</td>
                      <td className="p-3 text-xs text-slate-600">{t.target_type}</td>
                      <td className="p-3 text-xs text-slate-600">{t.scope}</td>
                      <td className="p-3 text-xs text-slate-600">{t.base_year}</td>
                      <td className="p-3 text-xs text-slate-600">{t.target_year}</td>
                      <td className="p-3 text-xs text-slate-600">{t.reduction_percent || '-'}%</td>
                      <td className="p-3 text-xs">
                        <Badge variant="secondary">{t.status || 'draft'}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Offsets Tab */}
      {tab === 'offsets' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Carbon Offsets</h3>
            <Button onClick={recordOffset} variant="outline" size="sm">Record Offset</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Project Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Registry</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Vintage Year</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Volume (tCO2e)</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {offsets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Leaf className="h-6 w-6" />} title="No offsets recorded" description="Record retired carbon offsets against your targets." />
                    </td>
                  </tr>
                ) : (
                  offsets.map((o) => (
                    <tr key={o.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{o.project_name}</td>
                      <td className="p-3 text-xs text-slate-600">{o.registry || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{o.vintage_year || '-'}</td>
                      <td className="p-3 text-xs text-slate-600">{o.volume_tco2e != null ? o.volume_tco2e.toLocaleString() : '-'}</td>
                      <td className="p-3 text-xs">
                        <Badge variant="secondary">{o.status || 'active'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{o.created_at ? new Date(o.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
