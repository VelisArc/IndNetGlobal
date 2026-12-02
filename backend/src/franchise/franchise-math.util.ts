/**
 * Pure franchise / dealership arithmetic. Deterministic, no Nest or database
 * dependencies, so royalty, territory and compliance rules can be tested
 * exhaustively.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Royalty owed on gross sales at a percentage rate. */
export function royaltyAmount(grossSales: number, royaltyRatePct: number): number {
  return round2(nonNegative(grossSales) * (Math.max(0, Number(royaltyRatePct) || 0) / 100));
}

/** Marketing / advertising fund contribution on gross sales. */
export function marketingContribution(grossSales: number, marketingPct: number): number {
  return round2(nonNegative(grossSales) * (Math.max(0, Number(marketingPct) || 0) / 100));
}

export interface FranchiseDueInput {
  gross_sales: number;
  royalty_rate_pct: number;
  marketing_pct?: number;
  other_fees?: number;
}

export interface FranchiseDueResult {
  royalty: number;
  marketing: number;
  other: number;
  total_due: number;
}

/** Total amount a franchisee owes for a period. */
export function totalFranchiseDue(input: FranchiseDueInput): FranchiseDueResult {
  const royalty = royaltyAmount(input.gross_sales, input.royalty_rate_pct);
  const marketing = marketingContribution(input.gross_sales, input.marketing_pct || 0);
  const other = round2(nonNegative(input.other_fees));
  return {
    royalty,
    marketing,
    other,
    total_due: round2(royalty + marketing + other),
  };
}

export interface TerritoryPerformance {
  attainment_pct: number;
  gap: number;
  surplus: number;
}

/** Territory attainment against a revenue target, capped at 0 for the gap. */
export function territoryPerformance(actualRevenue: number, targetRevenue: number): TerritoryPerformance {
  const actual = nonNegative(actualRevenue);
  const target = nonNegative(targetRevenue);
  const attainment = target > 0 ? round2((actual / target) * 100) : 0;
  return {
    attainment_pct: attainment,
    gap: round2(Math.max(0, target - actual)),
    surplus: round2(Math.max(0, actual - target)),
  };
}

export interface ComplianceCheck {
  area: string;
  score: number;
  weight?: number;
}

export interface ComplianceResult {
  score: number;
  status: 'compliant' | 'at_risk' | 'non_compliant';
  graded: { area: string; score: number; weight: number }[];
}

/**
 * Weighted compliance score across review areas. Each area score is clamped to
 * 0-100; the overall score is the weight-normalised average. Status bands:
 * >= 80 compliant, >= 60 at risk, otherwise non-compliant.
 */
export function complianceScore(checks: ComplianceCheck[]): ComplianceResult {
  const list = checks || [];
  const graded = list.map((check) => {
    const weight = Math.max(0, Number(check.weight) || 1);
    const score = Math.min(100, Math.max(0, Number(check.score) || 0));
    return { area: check.area, score, weight };
  });
  const totalWeight = graded.reduce((sum, item) => sum + item.weight, 0);
  const weighted = graded.reduce((sum, item) => sum + item.score * item.weight, 0);
  const score = totalWeight > 0 ? round2(weighted / totalWeight) : 0;
  const status: ComplianceResult['status'] =
    score >= 80 ? 'compliant' : score >= 60 ? 'at_risk' : 'non_compliant';
  return { score, status, graded };
}

/** Project royalty income over a number of months at constant monthly sales. */
export function royaltyProjection(
  monthlyGrossSales: number,
  royaltyRatePct: number,
  monthsAhead: number,
): number {
  const months = Math.max(0, Math.trunc(nonNegative(monthsAhead)));
  return round2(royaltyAmount(monthlyGrossSales, royaltyRatePct) * months);
}

/** Renewal decision score blending performance and compliance. */
export function renewalScore(attainmentPct: number, compliance: number): number {
  const performance = Math.min(150, Math.max(0, Number(attainmentPct) || 0));
  const comp = Math.min(100, Math.max(0, Number(compliance) || 0));
  return round2(performance * 0.6 + comp * 0.4);
}

export function franchiseSummary(rows: FranchiseDueResult[]) {
  const list = rows || [];
  return {
    periods: list.length,
    total_royalty: round2(list.reduce((sum, row) => sum + row.royalty, 0)),
    total_marketing: round2(list.reduce((sum, row) => sum + row.marketing, 0)),
    total_due: round2(list.reduce((sum, row) => sum + row.total_due, 0)),
  };
}