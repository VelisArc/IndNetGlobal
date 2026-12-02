/**
 * Pure S&OP maths. No NestJS, TypeORM or database dependencies so the same
 * functions can be used by the service and exercised directly in unit tests.
 *
 * Conventions
 * -----------
 * - gap_quantity = supply - demand. Negative means shortage, positive means
 *   surplus. This is the value persisted in GapAnalysis.
 * - coverage_days = supply / (demand / daysInPeriod). With zero demand the
 *   period length is treated as fully covered.
 * - fill_rate = min(1, supply / demand), always in [0, 1].
 * - All numeric results are rounded to two decimals to avoid float drift.
 */

export function round2(n: unknown): number {
  const value = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nonNegative(n: unknown): number {
  const value = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export interface DemandRowInput {
  sku: string;
  forecast_quantity?: number;
  pipeline_quantity?: number;
  actual_quantity?: number;
}

export interface SupplyRowInput {
  sku: string;
  opening_stock?: number;
  planned_receipts?: number;
  planned_production?: number;
  capacity_quantity?: number;
  lead_time_days?: number;
}

export type SopSeverity = 'balanced' | 'watch' | 'at_risk' | 'critical';

export interface ReconciliationRow {
  sku: string;
  demand_quantity: number;
  supply_quantity: number;
  gap_quantity: number;
  coverage_days: number;
  fill_rate: number;
  severity: SopSeverity;
  recommendation: string;
}

/**
 * Severity bands (documented thresholds):
 * - critical: fill_rate < 0.65 OR coverage_days < 10
 * - at_risk:  fill_rate < 0.90 OR coverage_days < 20
 * - watch:    fill_rate < 1.00 OR coverage_days < daysInPeriod
 * - balanced: supply fully covers demand for the whole period
 */
export function severityFor(
  fillRate: number,
  coverageDays: number,
  daysInPeriod: number,
): SopSeverity {
  if (fillRate < 0.65 || coverageDays < 10) return 'critical';
  if (fillRate < 0.9 || coverageDays < 20) return 'at_risk';
  if (fillRate < 1 || coverageDays < daysInPeriod) return 'watch';
  return 'balanced';
}

function recommendationFor(
  severity: SopSeverity,
  gap: number,
  coverage: number,
): string {
  if (severity === 'critical') {
    return `Critical shortfall of ${round2(Math.abs(gap))} units (${coverage} days cover); expedite replenishment and reallocate capacity`;
  }
  if (severity === 'at_risk') {
    return `At-risk coverage of ${coverage} days; confirm supplier receipts before committing demand`;
  }
  if (severity === 'watch') {
    return gap < 0
      ? `Minor shortfall of ${round2(Math.abs(gap))} units; monitor pipeline conversion`
      : 'Demand is nearly covered; monitor actuals against forecast';
  }
  return gap > 0
    ? `Surplus of ${round2(gap)} units; consider reallocation or a demand-generation action`
    : 'Demand and supply balanced for the period; no action required';
}

export function reconcilePlans(
  demand: DemandRowInput[],
  supply: SupplyRowInput[],
  daysInPeriod: number = 30,
): ReconciliationRow[] {
  const days = Number.isFinite(daysInPeriod) && daysInPeriod > 0 ? daysInPeriod : 30;
  const supplyBySku = new Map<string, { total: number }>();
  for (const row of Array.isArray(supply) ? supply : []) {
    if (!row || !row.sku) continue;
    const current = supplyBySku.get(row.sku) || { total: 0 };
    current.total +=
      nonNegative(row.opening_stock) +
      nonNegative(row.planned_receipts) +
      nonNegative(row.planned_production);
    supplyBySku.set(row.sku, current);
  }

  const demandBySku = new Map<string, number>();
  for (const row of Array.isArray(demand) ? demand : []) {
    if (!row || !row.sku) continue;
    demandBySku.set(
      row.sku,
      (demandBySku.get(row.sku) || 0) +
        nonNegative(row.forecast_quantity) +
        nonNegative(row.pipeline_quantity),
    );
  }

  const skus = Array.from(
    new Set([...demandBySku.keys(), ...supplyBySku.keys()]),
  );
  return skus.map((sku) => {
    const demandQuantity = round2(demandBySku.get(sku) || 0);
    const supplyQuantity = round2(supplyBySku.get(sku)?.total || 0);
    const gap = round2(supplyQuantity - demandQuantity);
    const fillRate =
      demandQuantity > 0
        ? round2(Math.min(1, supplyQuantity / demandQuantity))
        : 1;
    const coverageDays =
      demandQuantity > 0 ? round2(supplyQuantity / (demandQuantity / days)) : days;
    const severity = severityFor(fillRate, coverageDays, days);
    return {
      sku,
      demand_quantity: demandQuantity,
      supply_quantity: supplyQuantity,
      gap_quantity: gap,
      coverage_days: coverageDays,
      fill_rate: fillRate,
      severity,
      recommendation: recommendationFor(severity, gap, coverageDays),
    };
  });
}

export interface CapacityFeasibility {
  feasible: boolean;
  reasons: string[];
  overload_quantity: number;
}

/**
 * Capacity and lead-time feasibility for one SKU. Overload is planned supply
 * above declared capacity. A long lead time only makes the plan infeasible
 * when there is a gap that replenishment would have to close inside the
 * 30-day planning horizon.
 */
export function capacityFeasibility(
  supplyPlan: SupplyRowInput,
  gap: number | Pick<ReconciliationRow, 'gap_quantity'>,
  daysInPeriod: number = 30,
): CapacityFeasibility {
  const planned = round2(
    nonNegative(supplyPlan?.opening_stock) +
      nonNegative(supplyPlan?.planned_receipts) +
      nonNegative(supplyPlan?.planned_production),
  );
  const capacity = round2(nonNegative(supplyPlan?.capacity_quantity));
  const overload = round2(Math.max(0, planned - capacity));
  const gapQuantity =
    typeof gap === 'number' ? round2(gap) : round2(gap?.gap_quantity);
  const leadTime = Number.isFinite(supplyPlan?.lead_time_days)
    ? Math.max(0, supplyPlan.lead_time_days)
    : 0;
  const reasons: string[] = [];
  if (overload > 0) {
    reasons.push(
      `Planned supply ${planned} exceeds capacity ${capacity} by ${overload} units`,
    );
  }
  if (gapQuantity < 0 && leadTime > daysInPeriod) {
    reasons.push(
      `Lead time ${leadTime} days exceeds the ${daysInPeriod}-day horizon for a ${round2(Math.abs(gapQuantity))} unit shortfall`,
    );
  }
  return { feasible: reasons.length === 0, reasons, overload_quantity: overload };
}

export interface ScenarioBasePlan {
  sku: string;
  demand_quantity?: number;
  supply_quantity?: number;
  /** Revenue per unit, default 1 when the caller has no price dimension. */
  unit_price?: number;
}

export interface ScenarioParams {
  demand_multiplier?: number;
  supply_multiplier?: number;
  lead_time_delta_days?: number;
  price_multiplier?: number;
}

export interface ScenarioResult {
  demand: number;
  supply: number;
  gap: number;
  coverage_days: number;
  revenue_impact: number;
  service_level: number;
  by_sku: Array<{
    sku: string;
    demand: number;
    supply: number;
    gap: number;
    coverage_days: number;
  }>;
}

function multiplier(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Deterministic scenario evaluation. The demand and supply multipliers scale
 * the base plan quantities; the price multiplier scales projected revenue;
 * lead-time delta is reported for downstream capacity review (it never
 * invents supply). No wall-clock values are involved.
 */
export function simulateScenario(
  basePlans: ScenarioBasePlan[],
  params: ScenarioParams = {},
  daysInPeriod: number = 30,
): ScenarioResult {
  const days = Number.isFinite(daysInPeriod) && daysInPeriod > 0 ? daysInPeriod : 30;
  const demandMultiplier = multiplier(params?.demand_multiplier, 1);
  const supplyMultiplier = multiplier(params?.supply_multiplier, 1);
  const priceMultiplier = multiplier(params?.price_multiplier, 1);

  let totalDemand = 0;
  let totalSupply = 0;
  let totalRevenue = 0;
  const bySku: ScenarioResult['by_sku'] = [];

  for (const plan of Array.isArray(basePlans) ? basePlans : []) {
    if (!plan || !plan.sku) continue;
    const demand = round2(nonNegative(plan.demand_quantity) * demandMultiplier);
    const supply = round2(nonNegative(plan.supply_quantity) * supplyMultiplier);
    const price = nonNegative(plan.unit_price ?? 1);
    const gap = round2(supply - demand);
    const coverage =
      demand > 0 ? round2(supply / (demand / days)) : days;
    totalDemand += demand;
    totalSupply += supply;
    totalRevenue += demand * price * priceMultiplier;
    bySku.push({ sku: plan.sku, demand, supply, gap, coverage_days: coverage });
  }

  const demand = round2(totalDemand);
  const supply = round2(totalSupply);
  return {
    demand,
    supply,
    gap: round2(supply - demand),
    coverage_days: demand > 0 ? round2(supply / (demand / days)) : days,
    revenue_impact: round2(totalRevenue),
    service_level: demand > 0 ? round2(Math.min(1, supply / demand)) : 1,
    by_sku: bySku,
  };
}

export interface VarianceWaterfall {
  forecast_vs_pipeline: number;
  pipeline_vs_actual: number;
  net_variance: number;
  supply_absorbs: number;
}

/**
 * Signed variance waterfall. Positive values mean the later stage added
 * demand relative to the earlier one. supply_absorbs is the portion of a
 * positive net variance that available supply can cover (never negative).
 */
export function varianceWaterfall(
  forecast: number,
  pipeline: number,
  actual: number,
  supply: number,
): VarianceWaterfall {
  const f = Number.isFinite(forecast) ? forecast : 0;
  const p = Number.isFinite(pipeline) ? pipeline : 0;
  const a = Number.isFinite(actual) ? actual : 0;
  const s = nonNegative(supply);
  const net = a - f;
  return {
    forecast_vs_pipeline: round2(p - f),
    pipeline_vs_actual: round2(a - p),
    net_variance: round2(net),
    supply_absorbs: round2(net > 0 ? Math.min(s, net) : 0),
  };
}

export interface KpiAggregate {
  total_skus: number;
  total_demand: number;
  total_supply: number;
  total_gap: number;
  at_risk_skus: number;
  average_fill_rate: number;
  average_coverage_days: number;
  scenario_count: number;
}

export function aggregateKpis(
  gaps: Array<Partial<ReconciliationRow> & { severity?: SopSeverity }>,
  scenarios: unknown[],
): KpiAggregate {
  const rows = Array.isArray(gaps) ? gaps : [];
  const count = rows.length;
  let demand = 0;
  let supply = 0;
  let gap = 0;
  let fillRate = 0;
  let coverage = 0;
  let atRisk = 0;
  for (const row of rows) {
    demand += Number(row?.demand_quantity) || 0;
    supply += Number(row?.supply_quantity) || 0;
    gap += Number(row?.gap_quantity) || 0;
    fillRate += Number(row?.fill_rate) || 0;
    coverage += Number(row?.coverage_days) || 0;
    if (row?.severity === 'at_risk' || row?.severity === 'critical') atRisk += 1;
  }
  return {
    total_skus: count,
    total_demand: round2(demand),
    total_supply: round2(supply),
    total_gap: round2(gap),
    at_risk_skus: atRisk,
    average_fill_rate: count ? round2(fillRate / count) : 1,
    average_coverage_days: count ? round2(coverage / count) : 0,
    scenario_count: Array.isArray(scenarios) ? scenarios.length : 0,
  };
}
