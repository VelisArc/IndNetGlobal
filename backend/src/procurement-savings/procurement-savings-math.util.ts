/**
 * Pure (side-effect free) maths for the Procurement Savings & Cost Avoidance
 * module. Every function here is deterministic and unit-testable without a
 * database or NestJS context.
 */

export const SAVINGS_CATEGORIES = [
  'cost_reduction',
  'cost_avoidance',
  'price_reduction',
  'process_improvement',
  'demand_management',
  'specification_change',
  'supplier_consolidation',
  'should_cost',
  'negotiation',
  'other',
] as const;
export type SavingsCategory = (typeof SAVINGS_CATEGORIES)[number];

export const SAVINGS_STATUSES = [
  'identified',
  'validated',
  'approved',
  'in_progress',
  'realized',
  'verified',
  'on_hold',
  'cancelled',
] as const;
export type SavingsStatus = (typeof SAVINGS_STATUSES)[number];

export const SAVINGS_TYPES = ['hard', 'soft', 'cost_avoidance'] as const;
export type SavingsType = (typeof SAVINGS_TYPES)[number];

export const SAVINGS_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type SavingsPriority = (typeof SAVINGS_PRIORITIES)[number];

export const REALIZATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
export type RealizationStatus = (typeof REALIZATION_STATUSES)[number];

export const SHOULD_COST_STATUSES = ['draft', 'reviewed', 'approved', 'archived'] as const;
export type ShouldCostStatus = (typeof SHOULD_COST_STATUSES)[number];

export const SAVINGS_RECURRENCES = ['one_time', 'recurring', 'annual'] as const;
export type SavingsRecurrence = (typeof SAVINGS_RECURRENCES)[number];

export const REALIZATION_RECURRENCES = ['one_time', 'recurring'] as const;

export interface SavingsProgress {
  baseline: number;
  target: number;
  realized: number;
  verified: number;
  remainingToTarget: number;
  progressPct: number;
  verifiedPct: number;
  onTrack: boolean;
  overAchieved: boolean;
  shortfall: number;
}

export interface SavingsPipelineTotals {
  count: number;
  baseline: number;
  target: number;
  realized: number;
  verified: number;
  byStatus: Record<string, { count: number; target: number; realized: number }>;
  byCategory: Record<string, { count: number; target: number; realized: number }>;
  byType: Record<string, { count: number; target: number; realized: number }>;
}

export interface ShouldCostResult {
  shouldCost: number;
  actualCost: number;
  variance: number;
  variancePct: number;
  verdict: 'favorable' | 'on_target' | 'unfavorable' | 'unknown';
  componentsTotal: number;
  componentsVariance: number;
}

export interface SavingsRoiResult {
  savings: number;
  investment: number;
  roiPct: number;
  paybackMonths: number | null;
}

export function round(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

export function computeSavingsProgress(input: {
  baseline: number;
  target: number;
  realized: number;
  verified?: number;
}): SavingsProgress {
  const baseline = Number.isFinite(input.baseline) ? input.baseline : 0;
  const target = Number.isFinite(input.target) ? input.target : 0;
  const realized = Number.isFinite(input.realized) ? input.realized : 0;
  const verified = Number.isFinite(input.verified ?? 0) ? (input.verified ?? 0) : 0;

  const remainingToTarget = Math.max(0, target - realized);
  const progressPct = target > 0 ? round((realized / target) * 100, 2) : (realized > 0 ? 100 : 0);
  const verifiedPct = realized > 0 ? round((verified / realized) * 100, 2) : 0;
  const onTrack = target > 0 ? realized >= target * 0.5 : realized > 0;
  // over-achieved when realized exceeds target
  const overAchieved = target > 0 && realized > target;
  const shortfall = target > 0 && realized < target ? round(target - realized, 6) : 0;

  return {
    baseline: round(baseline, 6),
    target: round(target, 6),
    realized: round(realized, 6),
    verified: round(verified, 6),
    remainingToTarget: round(remainingToTarget, 6),
    progressPct,
    verifiedPct,
    onTrack,
    overAchieved,
    shortfall,
  };
}

export function computeAnnualizedSavings(amount: number, periodMonths: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(periodMonths) || periodMonths <= 0) {
    return 0;
  }
  const months = Math.min(Math.max(periodMonths, 1), 12);
  return round(amount * (12 / months), 6);
}

export function computeSavingsRate(savings: number, baseline: number): number {
  if (!Number.isFinite(savings) || !Number.isFinite(baseline) || baseline <= 0) return 0;
  return round((savings / baseline) * 100, 2);
}

export function computeShouldCost(input: {
  shouldCost: number;
  actualCost: number;
  components?: { name: string; cost: number }[];
}): ShouldCostResult {
  const shouldCost = Number.isFinite(input.shouldCost) ? input.shouldCost : 0;
  const actualCost = Number.isFinite(input.actualCost) ? input.actualCost : 0;
  const components = Array.isArray(input.components) ? input.components : [];
  const componentsTotal = round(
    components.reduce((sum, c) => sum + (Number.isFinite(c.cost) ? c.cost : 0), 0),
    6,
  );
  const variance = round(shouldCost - actualCost, 6);
  const variancePct = shouldCost > 0 ? round((variance / shouldCost) * 100, 2) : 0;
  const componentsVariance = round(componentsTotal - actualCost, 6);

  let verdict: ShouldCostResult['verdict'] = 'unknown';
  if (shouldCost <= 0 && actualCost <= 0) verdict = 'unknown';
  else if (Math.abs(variancePct) < 0.5) verdict = 'on_target';
  else if (variance > 0) verdict = 'favorable';
  else verdict = 'unfavorable';

  return {
    shouldCost: round(shouldCost, 6),
    actualCost: round(actualCost, 6),
    variance,
    variancePct,
    verdict,
    componentsTotal,
    componentsVariance,
  };
}

export function computeSavingsPipeline(initiatives: Array<{
  status: string;
  category?: string;
  savings_type?: string;
  target_amount?: number;
  realized_amount?: number;
  verified_amount?: number;
  baseline_amount?: number;
}>): SavingsPipelineTotals {
  const totals: SavingsPipelineTotals = {
    count: initiatives.length,
    baseline: 0,
    target: 0,
    realized: 0,
    verified: 0,
    byStatus: {},
    byCategory: {},
    byType: {},
  };

  for (const init of initiatives) {
    const baseline = Number.isFinite(init.baseline_amount) ? (init.baseline_amount as number) : 0;
    const target = Number.isFinite(init.target_amount) ? (init.target_amount as number) : 0;
    const realized = Number.isFinite(init.realized_amount) ? (init.realized_amount as number) : 0;
    const verified = Number.isFinite(init.verified_amount) ? (init.verified_amount as number) : 0;

    totals.baseline = round(totals.baseline + baseline, 6);
    totals.target = round(totals.target + target, 6);
    totals.realized = round(totals.realized + realized, 6);
    totals.verified = round(totals.verified + verified, 6);

    const status = init.status || 'identified';
    if (!totals.byStatus[status]) {
      totals.byStatus[status] = { count: 0, target: 0, realized: 0 };
    }
    totals.byStatus[status].count += 1;
    totals.byStatus[status].target = round(totals.byStatus[status].target + target, 6);
    totals.byStatus[status].realized = round(totals.byStatus[status].realized + realized, 6);

    const category = init.category || 'other';
    if (!totals.byCategory[category]) {
      totals.byCategory[category] = { count: 0, target: 0, realized: 0 };
    }
    totals.byCategory[category].count += 1;
    totals.byCategory[category].target = round(totals.byCategory[category].target + target, 6);
    totals.byCategory[category].realized = round(totals.byCategory[category].realized + realized, 6);

    const type = init.savings_type || 'hard';
    if (!totals.byType[type]) {
      totals.byType[type] = { count: 0, target: 0, realized: 0 };
    }
    totals.byType[type].count += 1;
    totals.byType[type].target = round(totals.byType[type].target + target, 6);
    totals.byType[type].realized = round(totals.byType[type].realized + realized, 6);
  }

  return totals;
}

export function computeVerificationRate(realized: number, verified: number): number {
  if (!Number.isFinite(realized) || realized <= 0) return 0;
  const v = Number.isFinite(verified) ? verified : 0;
  return round((v / realized) * 100, 2);
}

export function computeSavingsRoi(savings: number, investment: number): SavingsRoiResult {
  const s = Number.isFinite(savings) ? savings : 0;
  const inv = Number.isFinite(investment) ? investment : 0;
  const roiPct = inv > 0 ? round(((s - inv) / inv) * 100, 2) : (s > 0 ? 100 : 0);
  // payback in months assuming savings spread evenly over 12 months
  const monthly = s / 12;
  const paybackMonths = monthly > 0 && inv > 0 ? round(inv / monthly, 2) : null;
  return {
    savings: round(s, 6),
    investment: round(inv, 6),
    roiPct,
    paybackMonths,
  };
}

export function computeWeightedSavingsScore(initiatives: Array<{
  target_amount?: number;
  realized_amount?: number;
  status?: string;
}>): number {
  if (!initiatives.length) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  const statusWeight: Record<string, number> = {
    verified: 1.0,
    realized: 0.85,
    in_progress: 0.5,
    approved: 0.3,
    validated: 0.15,
    identified: 0.05,
    on_hold: 0.1,
    cancelled: 0,
  };
  for (const init of initiatives) {
    const target = Number.isFinite(init.target_amount) ? (init.target_amount as number) : 0;
    const realized = Number.isFinite(init.realized_amount) ? (init.realized_amount as number) : 0;
    const w = statusWeight[init.status || 'identified'] ?? 0.05;
    const achievement = target > 0 ? Math.min(1, realized / target) : (realized > 0 ? 1 : 0);
    weightedSum += w * achievement * target;
    totalWeight += w * target;
  }
  if (totalWeight <= 0) return 0;
  return round((weightedSum / totalWeight) * 100, 2);
}

export function validateInitiative(input: {
  title?: string;
  category?: string;
  savings_type?: string;
  priority?: string;
  status?: string;
  baseline_amount?: number;
  target_amount?: number;
  currency?: string;
}): string[] {
  const errors: string[] = [];
  if (!input.title || String(input.title).trim().length < 3) {
    errors.push('title must be at least 3 characters');
  }
  if (input.category && !(SAVINGS_CATEGORIES as readonly string[]).includes(input.category)) {
    errors.push(`category must be one of: ${SAVINGS_CATEGORIES.join(', ')}`);
  }
  if (input.savings_type && !(SAVINGS_TYPES as readonly string[]).includes(input.savings_type)) {
    errors.push(`savings_type must be one of: ${SAVINGS_TYPES.join(', ')}`);
  }
  if (input.priority && !(SAVINGS_PRIORITIES as readonly string[]).includes(input.priority)) {
    errors.push(`priority must be one of: ${SAVINGS_PRIORITIES.join(', ')}`);
  }
  if (input.status && !(SAVINGS_STATUSES as readonly string[]).includes(input.status)) {
    errors.push(`status must be one of: ${SAVINGS_STATUSES.join(', ')}`);
  }
  if (input.baseline_amount !== undefined && (!Number.isFinite(input.baseline_amount) || input.baseline_amount < 0)) {
    errors.push('baseline_amount must be a non-negative number');
  }
  if (input.target_amount !== undefined && (!Number.isFinite(input.target_amount) || input.target_amount < 0)) {
    errors.push('target_amount must be a non-negative number');
  }
  if (
    input.baseline_amount !== undefined &&
    input.target_amount !== undefined &&
    Number.isFinite(input.baseline_amount) &&
    Number.isFinite(input.target_amount) &&
    input.target_amount > input.baseline_amount &&
    input.baseline_amount > 0
  ) {
    // target can exceed baseline (stretch targets) — only warn if wildly off
    if (input.target_amount > input.baseline_amount * 5) {
      errors.push('target_amount exceeds 5x baseline; review the target');
    }
  }
  return errors;
}
