/**
 * Pure incoming-inspection sampling arithmetic (ISO 2859-1 style, general
 * inspection levels). Deterministic and free of Nest or database concerns so
 * lot sizing, sample-size code letters and accept/reject decisions can be
 * tested exhaustively.
 *
 * The acceptance number is derived from a Poisson model: the largest defect
 * count whose cumulative probability at the AQL mean is at least 95%. This is a
 * reproducible, statistically grounded plan rather than a guessed threshold.
 */

export type InspectionLevel = 'I' | 'II' | 'III';
export type Disposition = 'accepted' | 'rejected' | 'pending';
export type InspectionStatus = 'draft' | 'in_progress' | 'completed';

export function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function round(value: number, digits = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, digits);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

interface CodeBand {
  max: number;
  level1: string;
  level2: string;
  level3: string;
}

// Upper lot-size bounds (inclusive) and the sample-size code letter per level.
const CODE_BANDS: CodeBand[] = [
  { max: 8, level1: 'A', level2: 'A', level3: 'B' },
  { max: 15, level1: 'A', level2: 'B', level3: 'C' },
  { max: 25, level1: 'B', level2: 'C', level3: 'D' },
  { max: 50, level1: 'C', level2: 'D', level3: 'E' },
  { max: 90, level1: 'C', level2: 'E', level3: 'F' },
  { max: 150, level1: 'D', level2: 'F', level3: 'G' },
  { max: 280, level1: 'E', level2: 'G', level3: 'H' },
  { max: 500, level1: 'F', level2: 'H', level3: 'J' },
  { max: 1200, level1: 'G', level2: 'J', level3: 'K' },
  { max: 3200, level1: 'H', level2: 'K', level3: 'L' },
  { max: 10000, level1: 'J', level2: 'L', level3: 'M' },
  { max: 35000, level1: 'K', level2: 'M', level3: 'N' },
  { max: 150000, level1: 'L', level2: 'N', level3: 'P' },
  { max: 500000, level1: 'M', level2: 'P', level3: 'Q' },
  { max: Number.POSITIVE_INFINITY, level1: 'N', level2: 'Q', level3: 'R' },
];

const SAMPLE_SIZE: Record<string, number> = {
  A: 2,
  B: 3,
  C: 5,
  D: 8,
  E: 13,
  F: 20,
  G: 32,
  H: 50,
  J: 80,
  K: 125,
  L: 200,
  M: 315,
  N: 500,
  P: 800,
  Q: 1250,
  R: 2000,
};

/** Resolve the sample-size code letter for a lot size and inspection level. */
export function codeLetter(lotSize: number, level: InspectionLevel = 'II'): string {
  const size = Math.max(1, Math.trunc(num(lotSize, 1)));
  const band = CODE_BANDS.find((entry) => size <= entry.max) || CODE_BANDS[CODE_BANDS.length - 1];
  if (level === 'I') return band.level1;
  if (level === 'III') return band.level3;
  return band.level2;
}

/** Sample size for a code letter. */
export function sampleSizeForLetter(letter: string): number {
  return SAMPLE_SIZE[String(letter || '').toUpperCase()] || 2;
}

/** Poisson cumulative probability P(X <= k) for mean lambda. */
export function poissonCdf(k: number, lambda: number): number {
  const mean = Math.max(0, num(lambda));
  const count = Math.max(0, Math.trunc(num(k)));
  if (mean === 0) return 1;
  let term = Math.exp(-mean);
  let cumulative = term;
  for (let i = 1; i <= count; i += 1) {
    term *= mean / i;
    cumulative += term;
  }
  return Math.min(1, cumulative);
}

/**
 * Acceptance number: the largest defect count whose cumulative Poisson
 * probability at the AQL mean is at least the target confidence (default 95%).
 */
export function acceptanceNumber(
  sampleSize: number,
  aqlPct: number,
  confidence = 0.95,
): number {
  const n = Math.max(1, Math.trunc(num(sampleSize, 1)));
  const aql = Math.max(0, Math.min(100, num(aqlPct)));
  const lambda = n * (aql / 100);
  let accept = 0;
  for (let c = 0; c <= n; c += 1) {
    if (poissonCdf(c, lambda) >= confidence) accept = c;
    else break;
  }
  return accept;
}

export interface SamplingPlan {
  lot_size: number;
  level: InspectionLevel;
  aql_pct: number;
  code_letter: string;
  sample_size: number;
  accept_on: number;
  reject_on: number;
}

/** Build a single sampling plan for a lot. */
export function buildPlan(
  lotSize: number,
  aqlPct: number,
  level: InspectionLevel = 'II',
): SamplingPlan {
  const letter = codeLetter(lotSize, level);
  const n = sampleSizeForLetter(letter);
  const accept = acceptanceNumber(n, aqlPct);
  return {
    lot_size: Math.max(1, Math.trunc(num(lotSize, 1))),
    level,
    aql_pct: Math.max(0, Math.min(100, num(aqlPct))),
    code_letter: letter,
    sample_size: n,
    accept_on: accept,
    reject_on: accept + 1,
  };
}

/** Decide a disposition from defects found against a plan. */
export function decide(plan: SamplingPlan, defectsFound: number): Disposition {
  const defects = Math.max(0, Math.trunc(num(defectsFound)));
  if (defects > plan.sample_size) return 'pending';
  return defects <= plan.accept_on ? 'accepted' : 'rejected';
}

/** Observed defect rate as a percentage of the inspected sample. */
export function defectRatePct(defectsFound: number, sampleSize: number): number {
  const n = Math.max(1, Math.trunc(num(sampleSize, 1)));
  const defects = Math.max(0, Math.trunc(num(defectsFound)));
  return round((defects / n) * 100, 4);
}

export interface InspectionSummary {
  lots: number;
  accepted: number;
  rejected: number;
  pending: number;
  acceptance_rate_pct: number;
}

/** Roll up dispositions across inspected lots. */
export function summarize(dispositions: Disposition[]): InspectionSummary {
  const rows = dispositions || [];
  const accepted = rows.filter((row) => row === 'accepted').length;
  const rejected = rows.filter((row) => row === 'rejected').length;
  const pending = rows.filter((row) => row === 'pending').length;
  const decided = accepted + rejected;
  return {
    lots: rows.length,
    accepted,
    rejected,
    pending,
    acceptance_rate_pct: decided === 0 ? 0 : round((accepted / decided) * 100, 2),
  };
}