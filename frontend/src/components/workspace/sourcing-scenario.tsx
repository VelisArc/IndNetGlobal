'use client';

import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { calculateSourcingScenario, simulatedCommodityChange, sourcingPreferences } from '@/lib/sourcing-scenario';

export function SourcingScenario({ bomCost }: { bomCost: number }) {
  const [prefs, setPrefs] = useState(() => sourcingPreferences({}));
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [simulate, setSimulate] = useState(false);
  const [tick, setTick] = useState(0);
  const [inputs, setInputs] = useState({ materialExposure: 0, materialChange: 0, freight: 0, dieselChange: 0, gstScore: 50, esgScore: 50 });

  useEffect(() => {
    let active = true;
    apiGet<Record<string, unknown>>('/private/settings/preferences').then(value => {
      if (active) { setPrefs(sourcingPreferences(value || {})); setLoaded(true); }
    }).catch(() => { if (active) { setError(true); setLoaded(true); } });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!simulate || prefs.lmeRefresh === 'frozen') return;
    const ms = prefs.lmeRefresh === 'fast' ? 4000 : prefs.lmeRefresh === 'normal' ? 10000 : 30000;
    const timer = window.setInterval(() => setTick(t => t + 1), ms);
    return () => window.clearInterval(timer);
  }, [simulate, prefs.lmeRefresh]);

  const change = simulate ? simulatedCommodityChange(tick) : inputs.materialChange;
  const result = calculateSourcingScenario({ ...inputs, bomCost, materialChange: change }, prefs);
  const fields = [
    ['materialExposure', 'Material share of BOM (%)', 0, 100],
    ['materialChange', 'Material price change (%)', -100, 1000],
    ['freight', 'Base freight (INR)', 0, 1000000000],
    ['dieselChange', 'Diesel adjustment (%)', -100, 1000],
    ['gstScore', 'GST compliance score (0–100)', 0, 100],
    ['esgScore', 'ESG score (0–100)', 0, 100],
  ] as const;
  const money = (n: number) => n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  return <Card className="space-y-4">
    <div><h3 className="text-lg font-semibold text-text">Sourcing cost scenario</h3>
      <p className="text-sm text-text-muted">Estimate landed cost and compare compliance scores using workspace preferences. Inputs are illustrative and do not change the BOM.</p></div>
    {!loaded ? <p className="text-sm text-text-muted">Loading preferences…</p> : <>
      {error && <p role="alert" className="text-sm text-danger-600">Preferences could not be loaded. Default scoring and freight settings are in use.</p>}
      <label className="flex items-center gap-2 text-sm text-text"><input type="checkbox" checked={simulate} onChange={e => setSimulate(e.target.checked)} /> Simulate commodity price changes</label>
      {simulate && <p className="text-xs text-text-muted">Illustrative index change {change}%. Refresh setting {prefs.lmeRefresh}. No exchange feed is connected.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([key, label, min, max]) =>
        <label key={key} className="space-y-1 text-sm text-text"><span className="block">{label}</span>
          <input type="number" min={min} max={max} step="any" value={key === 'materialChange' && simulate ? change : inputs[key]}
            disabled={(key === 'materialChange' && simulate) || (key === 'dieselChange' && prefs.freightIndex === 'constant')}
            onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) setInputs(old => ({ ...old, [key]: n })); }}
            className="w-full rounded-md border border-border bg-white px-3 py-2 disabled:bg-surface-muted" />
        </label>)}
      </div>
      <div className="grid gap-2 border-t border-border pt-3 text-sm sm:grid-cols-2">
        <p>Material adjustment <strong>{money(result.materialAdjustment)}</strong></p>
        <p>Adjusted freight <strong>{money(result.freight)}</strong></p>
        <p>Estimated landed cost <strong>{money(result.total)}</strong></p>
        <p>Weighted compliance <strong>{result.complianceScore.toFixed(1)} / 100</strong> ({prefs.riskWeight})</p>
      </div>
    </>}
  </Card>;
}
