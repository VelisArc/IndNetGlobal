/**
 * Pure SOX / ICFR internal-control arithmetic. Deterministic with no Nest or
 * database dependencies so control-effectiveness, sampling, deficiency
 * roll-up and segregation-of-duties rules can be tested exhaustively.
 */

export type RiskRating = 'high' | 'medium' | 'low';
export type TestConclusion = 'effective' | 'partially_effective' | 'ineffective' | 'not_tested';
export type DeficiencySeverity = 'deficiency' | 'significant_deficiency' | 'material_weakness';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function periodOf(date: string | Date): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 7) : '';
}

/**
 * Required attribute-sampling sample size for a test of controls. A simplified
 * AICPA-style table keyed on population band and confidence, with a finite
 * population correction so small populations are not over-sampled.
 */
export function requiredSampleSize(
  population: number,
  confidence: 'high' | 'moderate' = 'high',
): number {
  const pop = Math.max(0, Math.trunc(Number(population) || 0));
  if (pop === 0) return 0;
  // Base sample for 95% (high) / 90% (moderate) confidence, 5% tolerable rate.
  const base = confidence === 'high' ? 60 : 40;
  // Finite population correction keeps the sample within the population.
  const sample = Math.ceil((base * pop) / (base + pop - 1));
  return Math.max(1, Math.min(pop, sample));
}

export interface EffectivenessInput {
  sample_size: number;
  deviations: number;
  population?: number;
  confidence?: 'high' | 'moderate';
}

export interface EffectivenessResult {
  sample_size: number;
  deviations: number;
  deviation_rate: number;
  required_sample: number;
  sufficient_sample: boolean;
  conclusion: TestConclusion;
}

/**
 * Derive a test-of-controls conclusion. Zero deviations on a sufficient sample
 * is effective; isolated deviations are partially effective; a deviation rate
 * above the tolerable threshold (10%) or an insufficient sample is ineffective.
 */
export function evaluateEffectiveness(input: EffectivenessInput): EffectivenessResult {
  const sample = Math.max(0, Math.trunc(Number(input.sample_size) || 0));
  const deviations = Math.max(0, Math.trunc(Number(input.deviations) || 0));
  const population = Math.max(sample, Math.trunc(Number(input.population) || sample));
  const required = requiredSampleSize(population, input.confidence || 'high');
  const sufficient = sample >= required && sample > 0;
  const rate = sample > 0 ? round4(deviations / sample) : 0;
  let conclusion: TestConclusion;
  if (sample === 0) {
    conclusion = 'not_tested';
  } else if (!sufficient) {
    conclusion = 'ineffective';
  } else if (deviations === 0) {
    conclusion = 'effective';
  } else if (rate <= 0.1) {
    conclusion = 'partially_effective';
  } else {
    conclusion = 'ineffective';
  }
  return {
    sample_size: sample,
    deviations,
    deviation_rate: rate,
    required_sample: required,
    sufficient_sample: sufficient,
    conclusion,
  };
}

export interface SeverityInput {
  deviation_rate: number;
  materiality: number;
  is_fraud?: boolean;
  is_systemic?: boolean;
  magnitude?: number;
}

/**
 * Classify a deficiency. Fraud or a systemic control failure that could exceed
 * materiality is a material weakness; a significant deficiency is a less severe
 * but important deficiency; otherwise it is a control deficiency.
 */
export function classifySeverity(input: SeverityInput): DeficiencySeverity {
  const rate = Math.max(0, Number(input.deviation_rate) || 0);
  const materiality = Math.max(0, Number(input.materiality) || 0);
  const magnitude = Math.max(0, Number(input.magnitude) || 0);
  const fraud = input.is_fraud === true;
  const systemic = input.is_systemic === true;
  const exceedsMateriality = materiality > 0 && magnitude >= materiality;
  if (fraud || (systemic && exceedsMateriality) || rate >= 0.25) {
    return 'material_weakness';
  }
  if (systemic || rate > 0.1 || exceedsMateriality) {
    return 'significant_deficiency';
  }
  return 'deficiency';
}

export interface DeficiencyLike {
  severity: DeficiencySeverity;
  status: string;
}

export interface DeficiencyRollup {
  total: number;
  open: number;
  deficiencies: number;
  significant_deficiencies: number;
  material_weaknesses: number;
  overall_conclusion: 'effective' | 'needs_improvement' | 'material_weakness';
}

/**
 * Roll individual deficiencies up to an overall ICFR conclusion. Any open
 * material weakness drives a material-weakness conclusion; otherwise two or
 * more open significant deficiencies require improvement.
 */
export function rollupDeficiencies(items: DeficiencyLike[]): DeficiencyRollup {
  const list = items || [];
  const open = list.filter((item) => item.status === 'open' || item.status === 'in_remediation');
  const count = (severity: DeficiencySeverity) =>
    open.filter((item) => item.severity === severity).length;
  const material = count('material_weakness');
  const significant = count('significant_deficiency');
  const deficiency = count('deficiency');
  let overall: DeficiencyRollup['overall_conclusion'] = 'effective';
  if (material > 0) overall = 'material_weakness';
  else if (significant >= 2) overall = 'needs_improvement';
  return {
    total: list.length,
    open: open.length,
    deficiencies: deficiency,
    significant_deficiencies: significant,
    material_weaknesses: material,
    overall_conclusion: overall,
  };
}

export interface SodRuleLike {
  activity_a: string;
  activity_b: string;
  risk_level: RiskRating;
}

const RISK_WEIGHT: Record<RiskRating, number> = { high: 3, medium: 2, low: 1 };

export interface SodAssignment {
  user_id: string;
  role?: string;
  activities: string[];
}

export interface SodConflictResult {
  rule_code?: string;
  user_id: string;
  role?: string;
  activity_a: string;
  activity_b: string;
  risk_level: RiskRating;
  risk_score: number;
}

/**
 * Detect segregation-of-duties conflicts: a user (or role) that holds both
 * sides of a mutually exclusive rule. Each conflict carries a weighted risk
 * score so the highest-risk conflicts surface first.
 */
export function detectSodConflicts(
  rules: SodRuleLike[],
  assignments: SodAssignment[],
): SodConflictResult[] {
  const list = rules || [];
  const people = assignments || [];
  const conflicts: SodConflictResult[] = [];
  for (const person of people) {
    const held = new Set((person.activities || []).map((value) => String(value).trim()));
    if (held.size === 0) continue;
    for (const rule of list) {
      const a = String(rule.activity_a || '').trim();
      const b = String(rule.activity_b || '').trim();
      if (!a || !b || a === b) continue;
      if (held.has(a) && held.has(b)) {
        const riskLevel = rule.risk_level || 'high';
        conflicts.push({
          user_id: person.user_id,
          role: person.role || undefined,
          activity_a: a,
          activity_b: b,
          risk_level: riskLevel,
          risk_score: RISK_WEIGHT[riskLevel] ?? 1,
        });
      }
    }
  }
  return conflicts.sort((left, right) => right.risk_score - left.risk_score);
}

export interface ControlLike {
  category: string;
  status: string;
}

export interface CoverageResult {
  total: number;
  active: number;
  tested: number;
  coverage_pct: number;
  by_category: Record<string, number>;
}

/** Control coverage: share of active controls that have at least one test. */
export function controlCoverage(
  controls: ControlLike[],
  testedControlIds: string[],
): CoverageResult {
  const list = controls || [];
  const tested = new Set(testedControlIds || []);
  const active = list.filter((control) => control.status === 'active');
  const byCategory: Record<string, number> = {};
  let testedCount = 0;
  for (const control of active) {
    byCategory[control.category] = (byCategory[control.category] || 0) + 1;
  }
  for (const id of tested) {
    if (active.some((control) => (control as any).id === id)) testedCount += 1;
  }
  const coverage = active.length > 0 ? round2((testedCount / active.length) * 100) : 0;
  return {
    total: list.length,
    active: active.length,
    tested: testedCount,
    coverage_pct: coverage,
    by_category: byCategory,
  };
}

export interface RemediationInput {
  severity: DeficiencySeverity;
  due_date?: string | null;
  today?: string | Date;
}

/**
 * Remediation priority score (higher = more urgent). Material weaknesses rank
 * highest, and overdue items are escalated by the number of days late.
 */
export function remediationPriority(input: RemediationInput): number {
  const base: Record<DeficiencySeverity, number> = {
    material_weakness: 300,
    significant_deficiency: 200,
    deficiency: 100,
  };
  let score = base[input.severity] ?? 100;
  if (input.due_date) {
    const today = input.today ? new Date(input.today) : new Date();
    const due = new Date(input.due_date);
    if (Number.isFinite(due.getTime()) && Number.isFinite(today.getTime())) {
      const daysLate = Math.floor((today.getTime() - due.getTime()) / 86400000);
      if (daysLate > 0) score += Math.min(365, daysLate) * 2;
    }
  }
  return score;
}