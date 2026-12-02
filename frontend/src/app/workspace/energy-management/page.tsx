'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Leaf, RefreshCw, ShieldCheck, Gauge, TrendingUp, Activity, Factory, Cloud } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface MeterView {
  id: string;
  name: string;
  meter_type: string;
  unit: string;
  site?: string;
  status: string;
}

interface ConsumptionView {
  id: string;
  meter_name?: string;
  period_start: string;
  period_end: string;
  quantity: number;
  cost?: number;
}

interface EmissionView {
  id: string;
  scope: number;
  co2e_kg: number;
  fuel_type: string;
  period_start: string;
}

interface TargetView {
  id: string;
  name: string;
  target_type: string;
  target_value: number;
  unit: string;
  status: string;
  target_date?: string;
}

interface Analytics {
  total_meters: number;
  active_meters: number;
  total_consumption: number;
  total_cost: number;
  total_co2e_kg: number;
  co2e_by_scope: Record<number, number>;
  targets_total: number;
}

const STATUS_COLOR: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-500',
  maintenance: 'bg-amber-100 text-amber-700',
  decommissioned: 'bg-rose-100 text-rose-700',
};

export default function EnergyManagementPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [meters, setMeters] = useState<MeterView[]>([]);
  const [consumption, setConsumption] = useState<ConsumptionView[]>([]);
  const [emissions, setEmissions] = useState<EmissionView[]>([]);
  const [targets, setTargets] = useState<TargetView[]>([]);
  const [loading, setLoading] = useState(true);
  const [meterName, setMeterName] = useState('');
  const [meterType, setMeterType] = useState('electricity');
  const [meterUnit, setMeterUnit] = useState('kWh');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, m, c, e, t] = await Promise.allSettled([
        apiGet<Analytics>('/private/energy-management/analytics'),
        apiGet<MeterView[]>('/private/energy-management/meters?limit=50'),
        apiGet<ConsumptionView[]>('/private/energy-management/consumption?limit=50'),
        apiGet<EmissionView[]>('/private/energy-management/emissions?limit=50'),
        apiGet<TargetView[]>('/private/energy-management/targets?limit=50'),
      ]);
      if (a.status === 'fulfilled') setAnalytics(a.value);
      if (m.status === 'fulfilled') setMeters(m.value);
      if (c.status === 'fulfilled') setConsumption(c.value);
      if (e.status === 'fulfilled') setEmissions(e.value);
      if (t.status === 'fulfilled') setTargets(t.value);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createMeter = async () => {
    if (!meterName.trim()) {
      toast.error('Please enter a meter name');
      return;
    }
    try {
      await apiPost('/private/energy-management/meters', {
        organization_id: localStorage.getItem('organization_id'),
        name: meterName,
        meter_type: meterType,
        unit: meterUnit,
      });
      toast.success('Energy meter created');
      setMeterName('');
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to create meter'));
    }
  };

  const recordConsumption = async () => {
    const activeMeter = meters.find((m) => m.status === 'active');
    if (!activeMeter) {
      toast.error('No active meter to record consumption for');
      return;
    }
    try {
      await apiPost('/private/energy-management/consumption', {
        organization_id: localStorage.getItem('organization_id'),
        meter_id: activeMeter.id,
        period_start: new Date().toISOString(),
        period_end: new Date().toISOString(),
        quantity: 100,
        is_estimated: false,
      });
      toast.success('Consumption recorded');
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to record consumption'));
    }
  };

  const calculateEmissions = async () => {
    try {
      await apiPost('/private/energy-management/emissions/calculate', {
        organization_id: localStorage.getItem('organization_id'),
        period_start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        period_end: new Date().toISOString(),
      });
      toast.success('Emissions calculated');
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to calculate emissions'));
    }
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Energy & Carbon Management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Track energy consumption, calculate Scope 1/2/3 carbon-equivalent
            emissions and manage sustainability targets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {analytics && (
        <div className="grid gap-3 sm:grid-cols-5">
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Meters</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_meters}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.active_meters}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Consumption</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_consumption.toLocaleString()}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Cost</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_cost.toLocaleString()}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">CO₂e (kg)</CardTitle></CardHeader>
            <CardContent className="p-4"><p className="text-2xl font-semibold text-slate-900">{analytics.total_co2e_kg.toLocaleString()}</p></CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4">
        {/* Create meter */}
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Add Energy Meter</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-3">
              <Label className="text-[10px] text-slate-500">Meter name</Label>
              <Input value={meterName} onChange={(e) => setMeterName(e.target.value)} placeholder="e.g. Main office electricity" />
            </div>
            <div>
              <Label className="text-[10px] text-slate-500">Type</Label>
              <Input value={meterType} onChange={(e) => setMeterType(e.target.value)} placeholder="electricity" />
            </div>
            <div>
              <Label className="text-[10px] text-slate-500">Unit</Label>
              <Input value={meterUnit} onChange={(e) => setMeterUnit(e.target.value)} placeholder="kWh" />
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={createMeter} disabled={loading || !meterName.trim()}>Add Meter</Button>
              <Button size="sm" variant="outline" onClick={recordConsumption} disabled={loading}>Record Reading</Button>
              <Button size="sm" variant="outline" onClick={calculateEmissions} disabled={loading}>Calc Emissions</Button>
            </div>
          </div>
        </section>

        {/* CO2 by scope */}
        {analytics && (
          <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">CO₂e by Scope</h2>
            </div>
            <div className="space-y-3">
              {[1, 2, 3].map((scope) => (
                <div key={scope} className="flex justify-between items-center text-sm">
                  <span className="text-slate-600">Scope {scope}</span>
                  <span className="font-medium text-slate-900">{((analytics.co2e_by_scope[scope] || 0) / 1000).toFixed(2)} t</span>
                </div>
              ))}
              <div className="border-t border-slate-100 pt-2 mt-2 flex justify-between text-sm">
                <span className="font-medium text-slate-900">Total</span>
                <span className="font-semibold text-rose-700">{(analytics.total_co2e_kg / 1000).toFixed(2)} t</span>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Meters table */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Energy Meters</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-[10px] font-bold text-slate-400 uppercase border-b border-slate-100">
                <th className="p-3">Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Site</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meters.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium text-slate-900 truncate max-w-[150px]">{m.name}</td>
                  <td className="p-3 text-slate-500 truncate">{m.meter_type}</td>
                  <td className="p-3 text-slate-500">{m.unit}</td>
                  <td className="p-3 text-slate-500 truncate">{m.site || '—'}</td>
                  <td className="p-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold ${STATUS_COLOR[m.status] || 'bg-slate-100 text-slate-500'}`}>
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
              {meters.length === 0 && (
                <tr><td colSpan={5} className="p-4 text-center text-slate-400 text-xs">No meters. Add one above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Emissions & targets */}
      <div className="grid gap-4">
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Emissions</h2>
          </div>
          <div className="space-y-2">
            {emissions.map((em) => (
              <div key={em.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900 text-sm truncate max-w-[120px]">{em.fuel_type}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold bg-blue-100 text-blue-700`}>
                    Scope {em.scope}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">{((em.co2e_kg || 0) / 1000).toFixed(2)} t CO₂e</div>
              </div>
            ))}
            {emissions.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No emissions calculated yet</p>}
          </div>
        </section>
        <section className="border border-slate-200 rounded-lg bg-white p-5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Sustainability Targets</h2>
          </div>
          <div className="space-y-2">
            {targets.map((t) => (
              <div key={t.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between">
                  <div className="font-medium text-slate-900 text-sm truncate max-w-[140px]">{t.name}</div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold ${STATUS_COLOR[t.status] || 'bg-slate-100 text-slate-500'}`}>
                    {t.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">{t.target_value} {t.unit}{t.target_date ? ` by ${new Date(t.target_date).toLocaleDateString()}` : ` (${t.target_type})`}</div>
              </div>
            ))}
            {targets.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No targets set</p>}
          </div>
        </section>
      </div>

      <p className="text-[11px] text-slate-400">
        Emissions use GHG Protocol-aligned factors (Scope 1 = direct fuel,
        Scope 2 = purchased electricity/gas). Record consumption per meter,
        then calculate CO₂e for any period.
      </p>
    </div>
  );
}
