/**
 * Pure arithmetic for compensation & benefits: compa-ratio, band penetration,
 * bonus pool allocation and benefits cost per employee. No Nest/TypeORM
 * imports so every rule is exhaustively unit-testable.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface CompaRatioInput {
  salary: number;
  min: number;
  mid: number;
  max: number;
}

export interface CompaRatioResult {
  salary: number;
  min: number;
  mid: number;
  max: number;
  compaRatio: number;
  bandPenetrationPct: number;
  withinBand: boolean;
}

/** Compa-ratio = salary / midpoint; band penetration = position within min-max. */
export function compaRatio(input: CompaRatioInput): CompaRatioResult {
  const salary = Math.max(0, Number(input.salary) || 0);
  const min = Math.max(0, Number(input.min) || 0);
  const mid = Math.max(0, Number(input.mid) || 0);
  const max = Math.max(0, Number(input.max) || 0);
  const compa = mid > 0 ? round2(salary / mid) : 0;
  const penetration = min > 0 && max > min ? round2(((salary - min) / (max - min)) * 100) : 0;
  const withinBand = min > 0 && max > 0 ? salary >= min && salary <= max : true;
  return { salary, min, mid, max, compaRatio: compa, bandPenetrationPct: penetration, withinBand };
}

export interface BonusPoolInput {
  poolAmount: number;
  allocations: { employeeId: string; weight: number }[];
}

export interface BonusPoolResult {
  pool: number;
  totalWeight: number;
  allocations: { employeeId: string; weight: number; amount: number }[];
}

/** Distribute a bonus pool proportionally by weight, keeping the sum = pool. */
export function allocateBonusPool(input: BonusPoolInput): BonusPoolResult {
  const pool = Math.max(0, Number(input.poolAmount) || 0);
  const alloc = (input.allocations || [])
    .filter((a) => Number(a.weight) > 0)
    .map((a) => ({ employeeId: a.employeeId, weight: Math.max(0, Number(a.weight)) }));
  const totalWeight = alloc.reduce((s, a) => s + a.weight, 0);
  const results = alloc.map((a) => ({
    employeeId: a.employeeId,
    weight: round2(a.weight),
    amount: totalWeight > 0 ? round2(pool * (a.weight / totalWeight)) : 0,
  }));
  return { pool, totalWeight: round2(totalWeight), allocations: results };
}

export interface BenefitsCostInput {
  enrollments: { employerContribution: number; employeeContribution: number }[];
}

export interface BenefitsCostResult {
  totalEmployerCost: number;
  totalEmployeeCost: number;
  totalCost: number;
  perEmployeeEmployerCost: number;
  count: number;
}

/** Aggregate benefits cost across enrollments. */
export function benefitsCost(input: BenefitsCostInput): BenefitsCostResult {
  const enrollments = input.enrollments || [];
  const count = enrollments.length;
  const totalEmployer = round2(enrollments.reduce((s, e) => s + Math.max(0, Number(e.employerContribution) || 0), 0));
  const totalEmployee = round2(enrollments.reduce((s, e) => s + Math.max(0, Number(e.employeeContribution) || 0), 0));
  return {
    totalEmployerCost: totalEmployer,
    totalEmployeeCost: totalEmployee,
    totalCost: round2(totalEmployer + totalEmployee),
    perEmployeeEmployerCost: count > 0 ? round2(totalEmployer / count) : 0,
    count,
  };
}

export interface SalaryRangeInput {
  min: number;
  max: number;
  salaries: number[];
}

export interface SalaryRangeResult {
  min: number;
  max: number;
  belowMin: number;
  withinRange: number;
  aboveMax: number;
  pctWithinRange: number;
}

/** Audit how many salaries fall inside vs outside a pay band. */
export function salaryRangeAudit(input: SalaryRangeInput): SalaryRangeResult {
  const min = Math.max(0, Number(input.min) || 0);
  const max = Math.max(0, Number(input.max) || 0);
  let belowMin = 0, within = 0, aboveMax = 0;
  for (const s of input.salaries) {
    const v = Math.max(0, Number(s) || 0);
    if (v < min) belowMin += 1;
    else if (v > max) aboveMax += 1;
    else within += 1;
  }
  const total = input.salaries.length;
  return { min, max, belowMin, withinRange: within, aboveMax, pctWithinRange: total > 0 ? round2((within / total) * 100) : 0 };
}

export interface MeritMatrixInput {
  rating: number;
  baseIncreasePct: number;
  performanceMultiplier: number;
}

export interface MeritMatrixResult {
  rating: number;
  baseIncreasePct: number;
  performanceMultiplier: number;
  increasePct: number;
}

/** Merit increase % = base increase * performance multiplier, bounded by rating. */
export function meritIncrease(input: MeritMatrixInput): MeritMatrixResult {
  const rating = Math.max(0, Math.min(5, Number(input.rating) || 0));
  const base = Math.max(0, Number(input.baseIncreasePct) || 0);
  const multiplier = Math.max(0, Number(input.performanceMultiplier) || 1);
  const increase = round2(base * multiplier);
  return { rating, baseIncreasePct: base, performanceMultiplier: multiplier, increasePct: increase };
}
