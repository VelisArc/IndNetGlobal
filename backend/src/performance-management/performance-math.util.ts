/**
 * Pure arithmetic for performance management: weighted review scores, goal
 * attainment, 9-box grid placement and rating distributions. No Nest/TypeORM
 * imports so every rule is exhaustively unit-testable.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface WeightedScoreInput {
  goalScore: number;
  competencyScore: number;
  valuesScore: number;
  goalWeightPct?: number;
  competencyWeightPct?: number;
  valuesWeightPct?: number;
}

export interface WeightedScoreResult {
  goalWeight: number;
  competencyWeight: number;
  valuesWeight: number;
  weightedScore: number;
  normalizedScore: number;
}

/** Weighted overall performance score (0-5), normalized to the rating scale. */
export function weightedScore(input: WeightedScoreInput): WeightedScoreResult {
  const gw = Math.max(0, Number(input.goalWeightPct ?? 50)) / 100;
  const cw = Math.max(0, Number(input.competencyWeightPct ?? 30)) / 100;
  const vw = Math.max(0, Number(input.valuesWeightPct ?? 20)) / 100;
  const total = gw + cw + vw || 1;
  const goalWeight = round2((gw / total) * 100);
  const competencyWeight = round2((cw / total) * 100);
  const valuesWeight = round2((vw / total) * 100);
  const raw =
    (Math.max(0, Math.min(5, Number(input.goalScore) || 0)) * gw +
      Math.max(0, Math.min(5, Number(input.competencyScore) || 0)) * cw +
      Math.max(0, Math.min(5, Number(input.valuesScore) || 0)) * vw) /
    total;
  return {
    goalWeight,
    competencyWeight,
    valuesWeight,
    weightedScore: round2(raw * 100),
    normalizedScore: round2(raw),
  };
}

export interface GoalAttainmentInput {
  targetValue: number;
  currentValue: number;
  unit?: string;
}

export interface GoalAttainmentResult {
  target: number;
  current: number;
  attainmentPct: number;
  achieved: boolean;
}

/** Goal attainment percentage, capped at 100 for overachievement tracking. */
export function goalAttainment(input: GoalAttainmentInput): GoalAttainmentResult {
  const target = Math.max(0, Number(input.targetValue) || 0);
  const current = Math.max(0, Number(input.currentValue) || 0);
  const attainment = target > 0 ? round2(Math.min(100, (current / target) * 100)) : current > 0 ? 100 : 0;
  return { target, current, attainmentPct: attainment, achieved: attainment >= 100 };
}

export interface NineBoxInput {
  performanceScore: number; // 0-5
  potentialScore: number;   // 0-5
}

export interface NineBoxResult {
  performance: number;
  potential: number;
  box: string;
  quadrant: 'low_low' | 'low_high' | 'high_low' | 'high_high';
}

/** 9-box grid placement from performance and potential scores (0-5 each). */
export function nineBox(input: NineBoxInput): NineBoxResult {
  const perf = Math.max(0, Math.min(5, Number(input.performanceScore) || 0));
  const pot = Math.max(0, Math.min(5, Number(input.potentialScore) || 0));
  const perfHigh = perf >= 3;
  const potHigh = pot >= 3;
  let box: string;
  let quadrant: NineBoxResult['quadrant'];
  if (perfHigh && potHigh) { box = 'Star'; quadrant = 'high_high'; }
  else if (!perfHigh && potHigh) { box = 'High Potential'; quadrant = 'low_high'; }
  else if (perfHigh && !potHigh) { box = 'Core Performer'; quadrant = 'high_low'; }
  else { box = 'Watch List'; quadrant = 'low_low'; }
  return { performance: round2(perf), potential: round2(pot), box, quadrant };
}

export interface RatingDistributionInput {
  ratings: number[];
}

export interface RatingDistributionResult {
  count: number;
  average: number;
  distribution: Record<string, number>;
  buckets: { label: string; min: number; max: number; count: number }[];
}

/** Distribution of ratings across 0-5 scale into standard buckets. */
export function ratingDistribution(input: RatingDistributionInput): RatingDistributionResult {
  const ratings = (input.ratings || [])
    .map((r) => Number(r))
    .filter((r) => Number.isFinite(r));
  const count = ratings.length;
  const average = count > 0 ? round2(ratings.reduce((a, b) => a + b, 0) / count) : 0;
  const buckets = [
    { label: '1 - Unsatisfactory', min: 0, max: 1.99, count: 0 },
    { label: '2 - Needs Improvement', min: 2, max: 2.99, count: 0 },
    { label: '3 - Meets Expectations', min: 3, max: 3.99, count: 0 },
    { label: '4 - Exceeds Expectations', min: 4, max: 4.99, count: 0 },
    { label: '5 - Outstanding', min: 5, max: 5, count: 0 },
  ];
  for (const r of ratings) {
    for (const b of buckets) {
      if (r >= b.min && r <= b.max) { b.count += 1; break; }
    }
  }
  const distribution: Record<string, number> = {};
  for (const b of buckets) {
    distribution[b.label] = count > 0 ? round2((b.count / count) * 100) : 0;
  }
  return { count, average, distribution, buckets };
}

export interface CompetencyGapInput {
  requiredRating: number;
  currentRating: number;
}

export interface CompetencyGapResult {
  required: number;
  current: number;
  gap: number;
  needsDevelopment: boolean;
}

/** Competency development gap: required minus current rating. */
export function competencyGap(input: CompetencyGapInput): CompetencyGapResult {
  const required = Math.max(0, Math.min(5, Number(input.requiredRating) || 0));
  const current = Math.max(0, Math.min(5, Number(input.currentRating) || 0));
  const gap = round2(required - current);
  return { required, current, gap, needsDevelopment: gap > 0 };
}
