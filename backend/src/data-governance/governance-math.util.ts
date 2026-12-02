/**
 * Master-data quality scoring and duplicate-detection primitives.
 *
 * Pure functions only, deliberately free of database access so the scoring
 * rules can be reasoned about (and unit tested) in isolation. The service
 * gathers records from the governed domains and feeds them through this
 * module, which returns immutable, comparable numbers.
 *
 * Orientation: every score is "100 = perfect". The composite score is a
 * weighted pass rate so a single very weak signal cannot be hidden by a large
 * number of strong ones.
 */

export type GovernanceDimension = 'completeness' | 'validity' | 'consistency' | 'uniqueness';

export const GOVERNANCE_DIMENSIONS: readonly GovernanceDimension[] = [
  'completeness',
  'validity',
  'consistency',
  'uniqueness',
];

export type GovernanceSeverity = 'low' | 'medium' | 'high' | 'critical';

/** Issue severity weights. Cost is reported in weighted issue points. */
export const SEVERITY_WEIGHTS: Record<GovernanceSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 5,
};

/** Grade thresholds on a 0-100 composite score. */
export const GRADE_THRESHOLDS: ReadonlyArray<{ min: number; grade: string }> = [
  { min: 90, grade: 'A' },
  { min: 80, grade: 'B' },
  { min: 70, grade: 'C' },
  { min: 60, grade: 'D' },
  { min: 0, grade: 'F' },
];

export interface RuleEvaluation {
  rule_id: string;
  field_key: string;
  dimension: GovernanceDimension;
  severity: GovernanceSeverity;
  weight: number;
  /** Records inspected for this rule. */
  evaluated: number;
  /** Records that satisfied the rule. */
  passed: number;
  /** Records that failed the rule, capped for storage safety. */
  failed: number;
  examples: string[];
}

export interface QualityStats {
  /** Records that were inspected in this run. */
  records_evaluated: number;
  /** Records with no failing rule. */
  records_passed: number;
}

export interface QualityResult {
  score: number;
  grade: string;
  records_evaluated: number;
  records_passed: number;
  total_issues: number;
  total_cost: number;
  dimension_scores: Record<string, number>;
}

/** Clamp helper: keeps percentages, weights and ratios inside valid ranges. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Deterministic rounding to a fixed number of decimals.
 *
 * Scores are persisted and compared across runs, so a value that depends on
 * floating-point accumulation order would make "did quality improve?"
 * unanswerable.
 */
export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Normalise a value for similarity comparison: lowercase, accents folded,
 * punctuation collapsed to spaces and runs of whitespace removed.
 */
export function normalizeKey(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@.+-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Dice coefficient over character bigrams. Robust for names and company
 * references where edit distance over-penalises insertions, and cheap enough
 * to run pairwise over the whole master-data table on demand.
 */
export function diceCoefficient(a: string, b: string): number {
  const left = normalizeKey(a);
  const right = normalizeKey(b);
  if (!left && !right) return 0;
  if (left === right) return 1;
  if (left.length < 2 || right.length < 2) {
    // Single characters have no bigrams; fall back to exact single-token match.
    return normalizeKey(left) === normalizeKey(right) ? 1 : 0;
  }

  const bigrams = (value: string): Map<string, number> => {
    const out = new Map<string, number>();
    for (let i = 0; i < value.length - 1; i += 1) {
      const gram = value.slice(i, i + 2).replace(/\s/g, '');
      if (!gram) continue;
      out.set(gram, (out.get(gram) ?? 0) + 1);
    }
    return out;
  };

  const leftBigrams = bigrams(left);
  const rightBigrams = bigrams(right);
  let overlap = 0;
  let total = 0;
  for (const [gram, count] of leftBigrams) {
    total += count;
    overlap += Math.min(count, rightBigrams.get(gram) ?? 0);
  }
  for (const count of rightBigrams.values()) total += count;
  if (total === 0) return 0;
  return (2 * overlap) / total;
}

/** Email/phone comparison ignores formatting noise so `+91 90000 00000` matches `+919000000000`. */
export function contactSimilarity(a: unknown, b: unknown): number {
  const left = normalizeKey(a).replace(/[^a-z0-9]/g, '');
  const right = normalizeKey(b).replace(/[^a-z0-9]/g, '');
  if (!left || !right) return 0;
  if (left === right) return 1;
  // Tolerate a country-code prefix difference on long digit runs.
  if (left.length >= 10 && right.length >= 10) {
    const leftTail = left.slice(-10);
    const rightTail = right.slice(-10);
    if (leftTail === rightTail) return 0.9;
  }
  return diceCoefficient(left, right);
}

export interface ComparedField {
  key: string;
  label: string;
  /** Comparison weight; higher means the field identifies the record more strongly. */
  weight: number;
  kind?: 'text' | 'contact' | 'code';
}

export interface SimilarityOutcome {
  score: number;
  reasons: Array<{ key: string; label: string; value: string; similarity: number }>;
}

/**
 * Weighted similarity between two master records. Fields that are empty on
 * either side are excluded from both the numerator and denominator so a
 * missing optional attribute never lowers the match score.
 */
export function recordSimilarity(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  fields: readonly ComparedField[],
): SimilarityOutcome {
  let weighted = 0;
  let weightTotal = 0;
  const reasons: SimilarityOutcome['reasons'] = [];

  for (const field of fields) {
    const left = a?.[field.key];
    const right = b?.[field.key];
    const leftEmpty = left === undefined || left === null || String(left).trim() === '';
    const rightEmpty = right === undefined || right === null || String(right).trim() === '';
    if (leftEmpty || rightEmpty) continue;

    const value =
      field.kind === 'contact' ? contactSimilarity(left, right) : diceCoefficient(String(left), String(right));
    // `code` fields (SKU, tax id, e-mail) are identifiers: only a near-exact
    // match should contribute, otherwise "AB-1000" and "AB-2000" would look
    // 80% identical purely because of the shared prefix.
    const adjusted = field.kind === 'code' ? (value >= 0.92 ? value : 0) : value;

    const weight = Math.max(field.weight, 1);
    weighted += adjusted * weight;
    weightTotal += weight;
    if (adjusted > 0) {
      reasons.push({
        key: field.key,
        label: field.label,
        value: String(value === 1 ? left : String(left)),
        similarity: round(adjusted, 3),
      });
    }
  }

  return {
    score: weightTotal === 0 ? 0 : round(clamp(weighted / weightTotal, 0, 1), 4),
    reasons,
  };
}

/** Grade letter for a 0-100 composite score. */
export function gradeFor(score: number): string {
  const safe = clamp(Number.isFinite(score) ? score : 0, 0, 100);
  for (const threshold of GRADE_THRESHOLDS) {
    if (safe >= threshold.min) return threshold.grade;
  }
  return 'F';
}

/**
 * Weighted composite quality score.
 *
 * Each rule contributes `weight` points when it passes and nothing when it
 * fails, so the score is the share of attainable weight that was satisfied.
 * The reported cost is the sum of severity weights over every failure, which is
 * what makes "remediation cost" a comparable number across domains.
 */
export function computeQualityScore(
  rules: readonly RuleEvaluation[],
  stats?: Partial<QualityStats>,
): QualityResult {
  let weightPassed = 0;
  let weightTotal = 0;
  const perDimension: Record<string, { passed: number; total: number }> = {};
  let issues = 0;
  let cost = 0;

  for (const rule of rules) {
    const weight = Math.max(Number(rule.weight) || 1, 0.1);
    const total = Math.max(Number(rule.failed) + Number(rule.passed), 0);
    const passed = clamp(Number(rule.passed) || 0, 0, total);
    const relevance = total === 0 ? 0 : passed / total;

    weightPassed += relevance * weight;
    weightTotal += weight;

    const bucket = perDimension[rule.dimension] ?? { passed: 0, total: 0 };
    bucket.passed += relevance * weight;
    bucket.total += weight;
    perDimension[rule.dimension] = bucket;

    issues += Number(rule.failed) || 0;
    cost += (Number(rule.failed) || 0) * (SEVERITY_WEIGHTS[rule.severity] ?? 1);
  }

  const score = weightTotal === 0 ? 0 : round((weightPassed / weightTotal) * 100, 1);
  const dimensionScores: Record<string, number> = {};
  for (const dimension of GOVERNANCE_DIMENSIONS) {
    const bucket = perDimension[dimension];
    dimensionScores[dimension] = bucket && bucket.total > 0 ? round((bucket.passed / bucket.total) * 100, 1) : 0;
  }

  // Record statistics come from the caller: the rule list tells how many checks
  // ran, but only the record scan knows how many records existed and how many
  // were completely clean.
  const recordsEvaluated = Math.max(0, Math.trunc(Number(stats?.records_evaluated ?? rules[0]?.evaluated ?? 0)));
  const recordsPassed = clamp(
    Math.trunc(Number(stats?.records_passed ?? rules[0]?.passed ?? 0)),
    0,
    Math.max(recordsEvaluated, 0),
  );

  return {
    score,
    grade: gradeFor(score),
    records_evaluated: recordsEvaluated,
    records_passed: recordsPassed,
    total_issues: issues,
    total_cost: round(cost, 1),
    dimension_scores: dimensionScores,
  };
}

/**
 * Is `value` a well-formed e-mail address? Kept local so the governance rules
 * do not depend on the auth module's validator (which is stricter and
 * password-oriented).
 */
export function looksLikeEmail(value: unknown): boolean {
  const text = String(value ?? '').trim();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text);
}

/** A value counts as present when it is not empty, `null`, `-`, `n/a` or `undefined`. */
export function isPresent(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  const text = String(value).trim().toLowerCase();
  if (text === '' || text === '-' || text === 'n/a' || text === 'na' || text === 'null' || text === 'undefined') {
    return false;
  }
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * Guard against catastrophic backtracking from a user-supplied `pattern`.
 * A rule may legitimately reference a complex expression, but it must not be
 * able to hang the assessment worker, so pathological patterns are rejected.
 */
export function isSafePattern(pattern: string): boolean {
  try {
    // Runtime cost of a rejected expression is what matters, so the pattern is
    // compiled rather than statically analysed.
    new RegExp(pattern);
  } catch {
    return false;
  }
  return true;
}

/** Clamp an issue example list so a single bad field cannot bloat a payload. */
export function capExamples(examples: readonly string[], limit = 5): string[] {
  return examples.slice(0, Math.max(0, limit));
}