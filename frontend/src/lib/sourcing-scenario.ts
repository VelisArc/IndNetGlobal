export type SourcingPreferences = {
  lmeRefresh: 'fast' | 'normal' | 'slow' | 'frozen';
  freightIndex: 'diesel' | 'constant';
  riskWeight: 'balanced' | 'environmental' | 'financial';
};

export function sourcingPreferences(value: Record<string, unknown>): SourcingPreferences {
  return {
    lmeRefresh: value.lmeRefresh === 'normal' || value.lmeRefresh === 'slow' || value.lmeRefresh === 'frozen' ? value.lmeRefresh : 'fast',
    freightIndex: value.freightIndex === 'constant' ? 'constant' : 'diesel',
    riskWeight: value.riskWeight === 'environmental' || value.riskWeight === 'financial' ? value.riskWeight : 'balanced',
  };
}

export function calculateSourcingScenario(input: {
  bomCost: number; materialExposure: number; materialChange: number;
  freight: number; dieselChange: number; gstScore: number; esgScore: number;
}, prefs: SourcingPreferences) {
  const bounded = (n: number, min: number, max: number) => Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  const materialAdjustment = Math.max(0, input.bomCost || 0) * bounded(input.materialExposure, 0, 100) / 100 * bounded(input.materialChange, -100, 1000) / 100;
  const freight = Math.max(0, input.freight || 0) * (prefs.freightIndex === 'diesel' ? 1 + bounded(input.dieselChange, -100, 1000) / 100 : 1);
  const esgWeight = prefs.riskWeight === 'environmental' ? 0.7 : prefs.riskWeight === 'financial' ? 0.3 : 0.5;
  const complianceScore = bounded(input.gstScore, 0, 100) * (1 - esgWeight) + bounded(input.esgScore, 0, 100) * esgWeight;
  return { materialAdjustment, freight, total: Math.max(0, (input.bomCost || 0) + materialAdjustment + freight), complianceScore };
}

// A deterministic, illustrative index. It does not represent an exchange quote.
export function simulatedCommodityChange(tick: number) {
  return Math.round(Math.sin(tick * 0.73) * 200) / 100;
}
