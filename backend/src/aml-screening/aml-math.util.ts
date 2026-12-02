/**
 * Pure financial-crime screening arithmetic. Deterministic and free of any Nest
 * or database dependency so name-matching, risk scoring and structuring rules
 * can be tested exhaustively.
 */

export type MatchStatus = 'clear' | 'potential' | 'confirmed';
export type RiskRating = 'low' | 'medium' | 'high' | 'prohibited';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

function clamp(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return low;
  return Math.min(high, Math.max(low, value));
}

/** Uppercase, strip punctuation/diacritics noise and collapse whitespace. */
export function normalizeName(name: string): string {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenSet(name: string): Set<string> {
  return new Set(normalizeName(name).split(' ').filter(Boolean));
}

/** Jaccard token overlap in the range 0..1. */
export function jaccard(a: string, b: string): number {
  const left = tokenSet(a);
  const right = tokenSet(b);
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** Classic Levenshtein edit distance over normalized strings. */
export function levenshtein(a: string, b: string): number {
  const source = normalizeName(a);
  const target = normalizeName(b);
  const rows = source.length;
  const cols = target.length;
  if (rows === 0) return cols;
  if (cols === 0) return rows;
  let previous = new Array(cols + 1);
  let current = new Array(cols + 1);
  for (let j = 0; j <= cols; j += 1) previous[j] = j;
  for (let i = 1; i <= rows; i += 1) {
    current[0] = i;
    for (let j = 1; j <= cols; j += 1) {
      const substitution = previous[j - 1] + (source[i - 1] === target[j - 1] ? 0 : 1);
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        substitution,
      );
    }
    const swap = previous;
    previous = current;
    current = swap;
  }
  return previous[cols];
}

/**
 * Combined similarity that takes the stronger of token overlap and normalized
 * edit similarity, so both reordered tokens and small typos are detected.
 */
export function nameSimilarity(a: string, b: string): number {
  const left = normalizeName(a);
  const right = normalizeName(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const edit = 1 - levenshtein(left, right) / Math.max(left.length, right.length);
  return round4(Math.max(jaccard(left, right), Math.max(0, edit)));
}

/** Map a similarity score to a disposition band given a confirmation threshold. */
export function matchStatus(score: number, threshold = 0.85): MatchStatus {
  const confirm = clamp(Number(threshold) || 0.85, 0.5, 1);
  const value = clamp(Number(score) || 0, 0, 1);
  if (value >= confirm) return 'confirmed';
  if (value >= confirm * 0.7) return 'potential';
  return 'clear';
}

export interface CustomerRiskInput {
  country_risk?: number;
  product_risk?: number;
  volume_risk?: number;
  pep?: boolean;
  adverse_media?: boolean;
  sanctions_hit?: boolean;
}

/**
 * Weighted 0..100 customer risk score. Jurisdiction, product and volume form the
 * quantitative base; PEP, adverse media and a sanctions hit add fixed uplifts.
 */
export function customerRiskScore(input: CustomerRiskInput): number {
  const country = clamp(Number(input.country_risk) || 0, 0, 100);
  const product = clamp(Number(input.product_risk) || 0, 0, 100);
  const volume = clamp(Number(input.volume_risk) || 0, 0, 100);
  let score = 0.35 * country + 0.25 * product + 0.2 * volume;
  if (input.pep) score += 15;
  if (input.adverse_media) score += 15;
  if (input.sanctions_hit) score = 100;
  return round2(clamp(score, 0, 100));
}

export function riskRatingFromScore(score: number): RiskRating {
  const value = clamp(Number(score) || 0, 0, 100);
  if (value >= 80) return 'prohibited';
  if (value >= 55) return 'high';
  if (value >= 30) return 'medium';
  return 'low';
}

/**
 * Detect potential structuring: three or more deposits that each sit just below
 * the reporting threshold (within 10% of it) but are not themselves reportable.
 */
export function structuringDetected(amounts: number[], threshold: number): boolean {
  const limit = Number(threshold) || 0;
  if (limit <= 0) return false;
  const near = (amounts || []).filter(
    (amount) => amount > 0 && amount < limit && amount >= limit * 0.9,
  );
  return near.length >= 3;
}

export interface ScreeningSummaryInput {
  score: number;
  threshold?: number;
}

export function screeningSummary(input: ScreeningSummaryInput) {
  const status = matchStatus(input.score, input.threshold);
  return {
    score: round4(clamp(Number(input.score) || 0, 0, 1)),
    status,
    requires_review: status !== 'clear',
  };
}