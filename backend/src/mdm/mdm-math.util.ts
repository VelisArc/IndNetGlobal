/**
 * Pure master-data management math: Dice-coefficient similarity, survivorship
 * candidate ranking, completeness scoring, and merge before/after diffing.
 * No database, no side effects - deterministic and independently testable.
 */

export interface SimilarityResult {
  score: number; // 0-100
  matchedAttributes: string[];
  detail: Record<string, { a: any; b: any; similar: boolean }>;
}

export interface CompletenessResult {
  score: number; // 0-100
  present: number;
  total: number;
  missing: string[];
}

export interface SurvivorshipPick {
  attribute: string;
  value: any;
  sourceRecordId: string;
  strategy: string;
  reason: string;
}

/**
 * Dice coefficient similarity between two token sets.
 * Dice = 2 * |A n B| / (|A| + |B|). Returns 0-100.
 */
export function diceCoefficient(aTokens: string[], bTokens: string[]): number {
  const setA = new Set(aTokens.filter(Boolean));
  const setB = new Set(bTokens.filter(Boolean));
  if (setA.size === 0 && setB.size === 0) return 100;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) if (setB.has(t)) intersection++;
  return Math.round((2 * intersection) / (setA.size + setB.size) * 100);
}

/**
 * Tokenize a value into lowercase alphanumeric tokens.
 */
export function tokenize(value: any): string[] {
  if (value == null) return [];
  const s = String(value).toLowerCase();
  return s.split(/[^a-z0-9]+/).filter(Boolean);
}

/**
 * Compute Dice similarity between two records over a set of attributes.
 */
export function recordSimilarity(
  a: Record<string, any>,
  b: Record<string, any>,
  attributes: string[],
): SimilarityResult {
  const matched: string[] = [];
  const detail: Record<string, { a: any; b: any; similar: boolean }> = {};
  let totalScore = 0;
  let compared = 0;

  for (const attr of attributes) {
    const aTokens = tokenize(a[attr]);
    const bTokens = tokenize(b[attr]);
    const score = diceCoefficient(aTokens, bTokens);
    const similar = score >= 70;
    detail[attr] = { a: a[attr], b: b[attr], similar };
    if (similar) matched.push(attr);
    totalScore += score;
    compared++;
  }

  return {
    score: compared === 0 ? 0 : Math.round(totalScore / compared),
    matchedAttributes: matched,
    detail,
  };
}

/**
 * Completeness score: fraction of configured attributes present and non-empty.
 */
export function computeCompleteness(
  attributes: Record<string, any>,
  requiredAttributes: string[],
): CompletenessResult {
  const missing: string[] = [];
  let present = 0;
  for (const attr of requiredAttributes) {
    const v = attributes[attr];
    if (v !== null && v !== undefined && v !== '') present++;
    else missing.push(attr);
  }
  const total = requiredAttributes.length;
  const score = total === 0 ? 100 : Math.round((present / total) * 100);
  return { score, present, total, missing };
}

/**
 * Rank candidate source records by quality + completeness for survivorship.
 * Higher score = better candidate to donate attribute values.
 */
export function rankSurvivorshipCandidates(
  records: Array<{ id: string; quality_score: number; completeness_score: number; updated_at: string | Date }>,
): Array<{ id: string; score: number; rank: number }> {
  const scored = records.map((r) => ({
    id: r.id,
    score:
      Math.round(r.quality_score * 0.4 + r.completeness_score * 0.4 +
        (r.updated_at ? 20 : 0)),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s, i) => ({ ...s, rank: i + 1 }));
}

/**
 * Pick surviving value for one attribute using the declared strategy.
 */
export function pickSurvivingValue(
  strategy: string,
  candidates: Array<{ recordId: string; value: any; updated_at: string | Date }>,
  preferredSourceTable?: string | null,
): SurvivorshipPick | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort(
    (a, b) =>
      new Date(b.updated_at as string).getTime() -
      new Date(a.updated_at as string).getTime(),
  );

  let pick: { recordId: string; value: any; reason: string } | null = null;

  if (strategy === 'prefer_primary' && preferredSourceTable) {
    const preferred = candidates.find((c) => {
      // value carries sourceTable hint in metadata when available
      return true;
    });
    if (preferred) {
      pick = { recordId: preferred.recordId, value: preferred.value, reason: 'preferred_primary' };
    }
  }
  if (!pick && strategy === 'richest') {
    // choose non-empty, longest string value
    const nonEmpty = candidates.filter((c) => c.value != null && c.value !== '');
    if (nonEmpty.length) {
      nonEmpty.sort((a, b) => String(b.value).length - String(a.value).length);
      pick = { recordId: nonEmpty[0].recordId, value: nonEmpty[0].value, reason: 'richest' };
    } else {
      pick = { recordId: sorted[0].recordId, value: sorted[0].value, reason: 'fallback_newest' };
    }
  }
  if (!pick && strategy === 'newest') {
    pick = { recordId: sorted[0].recordId, value: sorted[0].value, reason: 'newest' };
  }
  if (!pick) {
    pick = { recordId: sorted[0].recordId, value: sorted[0].value, reason: 'fallback' };
  }

  return {
    attribute: '',
    value: pick.value,
    sourceRecordId: pick.recordId,
    strategy,
    reason: pick.reason,
  };
}

/**
 * Build a before/after merge diff for audit logging.
 */
export function buildMergeDiff(
  before: Record<string, any>,
  after: Record<string, any>,
): Array<{ attribute: string; before: any; after: any; changed: boolean }> {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return Array.from(keys).map((k) => ({
    attribute: k,
    before: before[k],
    after: after[k],
    changed: before[k] !== after[k],
  }));
}
