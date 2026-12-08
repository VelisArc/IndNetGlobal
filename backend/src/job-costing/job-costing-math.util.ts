/**
 * Pure job-costing / project-accounting arithmetic. Deterministic, with no Nest
 * or database dependencies, so cost roll-ups, WIP, earned value and margin
 * rules can be tested exhaustively.
 */

export type CostType = 'material' | 'labour' | 'overhead' | 'subcontract' | 'expense';
export type JobStatus = 'planned' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface CostEntry {
  type: CostType;
  amount: number;
}

export interface CostSummary {
  material: number;
  labour: number;
  overhead: number;
  subcontract: number;
  expense: number;
  total: number;
}

/** Roll a set of cost entries up by category and in total. */
export function summarizeCosts(entries: CostEntry[]): CostSummary {
  const summary: CostSummary = {
    material: 0,
    labour: 0,
    overhead: 0,
    subcontract: 0,
    expense: 0,
    total: 0,
  };
  for (const entry of entries || []) {
    const amount = Math.max(0, Number(entry.amount) || 0);
    if (
      entry.type === 'material' ||
      entry.type === 'labour' ||
      entry.type === 'overhead' ||
      entry.type === 'subcontract' ||
      entry.type === 'expense'
    ) {
      summary[entry.type] += amount;
    }
    summary.total += amount;
  }
  summary.material = round2(summary.material);
  summary.labour = round2(summary.labour);
  summary.overhead = round2(summary.overhead);
  summary.subcontract = round2(summary.subcontract);
  summary.expense = round2(summary.expense);
  summary.total = round2(summary.total);
  return summary;
}

export interface JobPosition {
  budget: number;
  actualCost: number;
  revenue: number;
}

export interface JobVariance {
  budget: number;
  actual: number;
  costVariance: number;
  costVariancePct: number;
  grossProfit: number;
  grossMarginPct: number;
  projectedCost: number;
  projectedProfit: number;
  percentComplete: number;
}

/**
 * Compute job cost variance and profitability. A positive costVariance is
 * favourable (under budget). Percentages are 0 when the denominator is zero so
 * the result is always finite.
 */
export function jobVariance(input: JobPosition): JobVariance {
  const budget = Math.max(0, Number(input.budget) || 0);
  const actual = Math.max(0, Number(input.actualCost) || 0);
  const revenue = Math.max(0, Number(input.revenue) || 0);
  const costVariance = round2(budget - actual);
  const costVariancePct = budget > 0 ? round4((costVariance / budget) * 100) : 0;
  const grossProfit = round2(revenue - actual);
  const grossMarginPct = revenue > 0 ? round4((grossProfit / revenue) * 100) : 0;
  // Estimate at completion: if the job is running over, project the overrun.
  const percentComplete = budget > 0 ? round4(Math.min(100, (actual / budget) * 100)) : 0;
  const projectedCost =
    percentComplete > 0 && percentComplete < 100
      ? round2(actual / (percentComplete / 100))
      : actual;
  const projectedProfit = round2(revenue - projectedCost);
  return {
    budget: round2(budget),
    actual: round2(actual),
    costVariance,
    costVariancePct,
    grossProfit,
    grossMarginPct,
    projectedCost,
    projectedProfit,
    percentComplete,
  };
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export interface EarnedValueInput {
  budgetAtCompletion: number;
  actualCost: number;
  plannedValue: number;
  earnedValue: number;
}

export interface EarnedValueResult {
  costPerformanceIndex: number;
  schedulePerformanceIndex: number;
  estimateAtCompletion: number;
  estimateToComplete: number;
  varianceAtCompletion: number;
}

/**
 * Earned-value management. CPI = EV / AC, SPI = EV / PV. When a denominator is
 * zero the index is reported as 0 (not Infinity) so callers can branch on it.
 */
export function earnedValue(input: EarnedValueInput): EarnedValueResult {
  const bac = Math.max(0, Number(input.budgetAtCompletion) || 0);
  const ac = Math.max(0, Number(input.actualCost) || 0);
  const pv = Math.max(0, Number(input.plannedValue) || 0);
  const ev = Math.max(0, Number(input.earnedValue) || 0);
  const cpi = ac > 0 ? round4(ev / ac) : 0;
  const spi = pv > 0 ? round4(ev / pv) : 0;
  const estimateAtCompletion = cpi > 0 ? round2(bac / cpi) : round2(ac);
  const estimateToComplete = round2(Math.max(0, estimateAtCompletion - ac));
  const varianceAtCompletion = round2(bac - estimateAtCompletion);
  return {
    costPerformanceIndex: cpi,
    schedulePerformanceIndex: spi,
    estimateAtCompletion,
    estimateToComplete,
    varianceAtCompletion,
  };
}

/**
 * Apply an overhead absorption rate to a base cost. ratePct is applied to the
 * base; the absorbed overhead and total are both returned.
 */
export function absorbOverhead(baseCost: number, ratePct: number): { overhead: number; total: number } {
  const base = Math.max(0, Number(baseCost) || 0);
  const rate = Math.max(0, Number(ratePct) || 0);
  const overhead = round2((base * rate) / 100);
  return { overhead, total: round2(base + overhead) };
}

export interface WipPosition {
  costsIncurred: number;
  percentComplete: number; // 0..100
  estimatedTotalCost: number;
}

/** Work-in-progress valuation: recognised cost vs the cost that should be there. */
export function wipValuation(input: WipPosition): {
  recognisedCost: number;
  expectedCost: number;
  overUnder: number;
} {
  const incurred = Math.max(0, Number(input.costsIncurred) || 0);
  const pct = Math.max(0, Math.min(100, Number(input.percentComplete) || 0));
  const estimate = Math.max(0, Number(input.estimatedTotalCost) || 0);
  const expectedCost = round2(estimate * (pct / 100));
  const overUnder = round2(incurred - expectedCost);
  return { recognisedCost: round2(incurred), expectedCost, overUnder };
}

export interface JobRollup {
  jobId: string;
  code: string;
  name: string;
  totalCost: number;
  budget: number;
  variance: number;
  marginPct: number;
  status: JobStatus;
}

/** Build a portfolio roll-up of jobs sorted by largest cost overrun first. */
export function rollupJobs(
  jobs: { jobId: string; code: string; name: string; costs: CostEntry[]; budget: number; revenue: number; status: JobStatus }[],
): { jobs: JobRollup[]; totals: { cost: number; budget: number; revenue: number; profit: number } } {
  const rollups = (jobs || []).map((job) => {
    const cost = summarizeCosts(job.costs).total;
    const variance = jobVariance({ budget: job.budget, actualCost: cost, revenue: job.revenue });
    return {
      jobId: job.jobId,
      code: job.code,
      name: job.name,
      totalCost: cost,
      budget: round2(Math.max(0, Number(job.budget) || 0)),
      variance: variance.costVariance,
      marginPct: variance.grossMarginPct,
      status: job.status,
    };
  });
  rollups.sort((a, b) => a.variance - b.variance);
  const totals = rollups.reduce(
    (acc, row) => {
      acc.cost += row.totalCost;
      acc.budget += row.budget;
      return acc;
    },
    { cost: 0, budget: 0, revenue: 0, profit: 0 },
  );
  totals.cost = round2(totals.cost);
  totals.budget = round2(totals.budget);
  totals.profit = round2(totals.revenue - totals.cost);
  return { jobs: rollups, totals };
}

/** Sum of posted cost amounts rounded to 2 decimal places. */
export function actualCost(amounts: number[]): number {
  return round2((amounts || []).reduce((sum, v) => sum + Math.max(0, Number(v) || 0), 0));
}

/** Sum of planned values for milestones marked achieved (or all planned milestones). */
export function plannedValue(
  milestones: Array<{ planned_value: number; achieved?: boolean }>,
): number {
  return round2(
    (milestones || []).reduce((sum, m) => sum + Math.max(0, Number(m.planned_value) || 0), 0),
  );
}

/** Cost-based percentage complete clamped to [0, 100]. */
export function costBasedPercentComplete(budgetAtCompletion: number, actual: number): number {
  const bac = Math.max(0, Number(budgetAtCompletion) || 0);
  if (bac <= 0) return 0;
  return round2(Math.min(100, (Math.max(0, Number(actual) || 0) / bac) * 100));
}

/** Earned-value summary computed from BAC, percent complete, AC and PV. */
export function evmSummary(input: {
  budgetAtCompletion: number;
  percentComplete: number;
  actualCost: number;
  plannedValue: number;
}) {
  const bac = Math.max(0, Number(input.budgetAtCompletion) || 0);
  const pct = Math.max(0, Math.min(100, Number(input.percentComplete) || 0));
  const ev = round2(bac * (pct / 100));
  const metrics = earnedValue({
    budgetAtCompletion: bac,
    actualCost: input.actualCost,
    plannedValue: input.plannedValue,
    earnedValue: ev,
  });
  return {
    budget_at_completion: round2(bac),
    earned_value: ev,
    actual_cost: round2(input.actualCost),
    planned_value: round2(input.plannedValue),
    ...metrics,
  };
}