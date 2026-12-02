/**
 * Pure arithmetic for freight & cargo claims recovery. No Nest or TypeORM
 * imports, so filing deadlines, liability splits, reserve adequacy, aging and
 * claim prioritisation are exhaustively testable without a database.
 */

const DAY_MS = 86_400_000;

/** Carmack (US) and CMR (international) both allow nine months to file. */
export const CLAIM_FILING_MONTHS = 9;

export const CLAIM_AGING_BUCKETS = [
  '0_30',
  '31_60',
  '61_90',
  'over_90',
] as const;
export type ClaimAgingBucket = (typeof CLAIM_AGING_BUCKETS)[number];

export const CLAIM_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type ClaimPriority = (typeof CLAIM_PRIORITIES)[number];

export const LATE_FILING_RISKS = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type LateFilingRisk = (typeof LATE_FILING_RISKS)[number];

/** Evidentiary weight of each document type when scoring a claim. */
export const EVIDENCE_TYPE_WEIGHTS: Record<string, number> = {
  osd_report: 3,
  inspection: 3,
  temperature_log: 2.5,
  pod: 2,
  invoice: 2,
  packing_list: 1.5,
  photo: 1,
  correspondence: 1,
};

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Clamp into the closed 0..100 percentage range. */
export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

/** Milliseconds for UTC midnight of a `YYYY-MM-DD` string or a Date. */
function toDayStart(value: string | Date): number {
  if (value instanceof Date) {
    return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  }
  const text = String(value ?? '').trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00Z`)
    : new Date(text);
  const time = parsed.getTime();
  return Number.isFinite(time) ? time : Number.NaN;
}

function toIsoDay(time: number): string {
  if (!Number.isFinite(time)) return '';
  return new Date(time).toISOString().slice(0, 10);
}

function addMonths(time: number, months: number): number {
  const base = new Date(time);
  const day = base.getUTCDate();
  const shifted = new Date(time);
  shifted.setUTCDate(1);
  shifted.setUTCMonth(shifted.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0),
  ).getUTCDate();
  shifted.setUTCDate(Math.min(day, lastDay));
  return shifted.getTime();
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Statutory filing deadline: nine calendar months after the incident date,
 * clamped to the last valid day of the target month.
 */
export function filingDeadline(
  incidentDate: string | Date,
  months: number = CLAIM_FILING_MONTHS,
): string {
  const start = toDayStart(incidentDate);
  if (!Number.isFinite(start)) return '';
  return toIsoDay(addMonths(start, Math.max(0, Math.trunc(months))));
}

/** Whole days from `asOf` until the filing deadline; negative once expired. */
export function daysToDeadline(
  incidentDate: string | Date,
  asOf: Date = new Date(),
  months: number = CLAIM_FILING_MONTHS,
): number {
  const deadline = toDayStart(filingDeadline(incidentDate, months));
  const now = toDayStart(asOf);
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 0;
  return Math.round((deadline - now) / DAY_MS);
}

/** Days elapsed past the filing deadline; 0 while still inside the window. */
export function daysPastFilingDeadline(
  incidentDate: string | Date,
  filedDate: string | Date,
  months: number = CLAIM_FILING_MONTHS,
): number {
  const deadline = toDayStart(filingDeadline(incidentDate, months));
  const filed = toDayStart(filedDate);
  if (!Number.isFinite(deadline) || !Number.isFinite(filed)) return 0;
  return Math.max(0, Math.round((filed - deadline) / DAY_MS));
}

/**
 * A claim is late when it is filed (or, when unfiled, when today passes) after
 * the statutory deadline.
 */
export function isLateFiling(
  incidentDate: string | Date,
  filedDate: string | Date | null = null,
  asOf: Date = new Date(),
  months: number = CLAIM_FILING_MONTHS,
): boolean {
  const deadline = toDayStart(filingDeadline(incidentDate, months));
  const effective = filedDate ? toDayStart(filedDate) : toDayStart(asOf);
  if (!Number.isFinite(deadline) || !Number.isFinite(effective)) return false;
  return effective > deadline;
}

/** Graduated late-filing urgency from the days left in the window. */
export function lateFilingRisk(daysRemaining: number): LateFilingRisk {
  const days = Number.isFinite(daysRemaining) ? Math.trunc(daysRemaining) : 0;
  if (days <= 0) return 'critical';
  if (days <= 7) return 'high';
  if (days <= 30) return 'medium';
  return 'low';
}

/** Share of the claimed value that is genuinely damaged / recoverable. */
export function damageRatio(
  claimedAmount: number,
  recoverableAmount: number,
): number {
  const claimed = nonNegative(Number(claimedAmount));
  const recoverable = nonNegative(Number(recoverableAmount));
  if (claimed <= 0) return recoverable > 0 ? 100 : 0;
  return clampPct(round2((recoverable / claimed) * 100));
}

export interface LiabilityInput {
  /** OSD notation recorded on the delivery receipt. */
  osd_notation?: boolean;
  /** Shipper packaging did not meet the carrier's tariff requirements. */
  packaging_defect?: boolean;
  /** Seal found intact on arrival. */
  seal_intact?: boolean;
  /** Documentation proving the carrier caused the loss. */
  carrier_fault_evidence?: boolean;
}

export interface LiabilityResult {
  carrier_pct: number;
  shipper_pct: number;
  /** Total evidentiary weight behind the assessment, 0..100. */
  score: number;
  factors: string[];
}

const LIABILITY_WEIGHTS = {
  osd_notation: 30,
  carrier_fault_evidence: 45,
  seal_intact: -20,
  packaging_defect: -35,
} as const;

/**
 * Split liability between carrier and shipper. An OSD notation and carrier
 * fault documentation push the loss onto the carrier; a packaging defect and
 * an intact seal point back at the shipper or a pre-loading shortage.
 */
export function liabilityScore(input: LiabilityInput = {}): LiabilityResult {
  const factors: string[] = [];
  let raw = 0;
  let weight = 0;
  const apply = (
    flag: boolean | undefined,
    name: keyof typeof LIABILITY_WEIGHTS,
  ) => {
    if (!flag) return;
    const value = LIABILITY_WEIGHTS[name];
    raw += value;
    weight += Math.abs(value);
    factors.push(name);
  };
  apply(input.osd_notation, 'osd_notation');
  apply(input.carrier_fault_evidence, 'carrier_fault_evidence');
  apply(input.packaging_defect, 'packaging_defect');
  apply(input.seal_intact, 'seal_intact');
  const carrierPct = clampPct(round2(raw));
  return {
    carrier_pct: carrierPct,
    shipper_pct: round2(100 - carrierPct),
    score: clampPct(round2(weight)),
    factors,
  };
}

/** Reserved exposure as a percentage of the claimed value. */
export function reserveAdequacy(
  reserveAmount: number,
  claimedAmount: number,
): number {
  const claimed = nonNegative(Number(claimedAmount));
  const reserve = nonNegative(Number(reserveAmount));
  if (claimed <= 0) return reserve > 0 ? 100 : 0;
  return Math.max(0, round2((reserve / claimed) * 100));
}

/** Cash recovered as a percentage of the amount the carrier actually paid. */
export function recoveryRate(
  recoveredAmount: number,
  settledAmount: number,
): number {
  const recovered = nonNegative(Number(recoveredAmount));
  const settled = nonNegative(Number(settledAmount));
  if (settled <= 0) return recovered > 0 ? 100 : 0;
  return Math.max(0, round2((recovered / settled) * 100));
}

/** Agreed settlement as a percentage of the claimed value. */
export function settlementRatio(
  settledAmount: number,
  claimedAmount: number,
): number {
  const settled = nonNegative(Number(settledAmount));
  const claimed = nonNegative(Number(claimedAmount));
  if (claimed <= 0) return settled > 0 ? 100 : 0;
  return clampPct(round2((settled / claimed) * 100));
}

/** Canonical aging bucket for a non-negative open-days count. */
export function claimAging(daysOpen: number): ClaimAgingBucket {
  const days = Number.isFinite(daysOpen) ? Math.max(0, Math.trunc(daysOpen)) : 0;
  if (days <= 30) return '0_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return 'over_90';
}

export interface ClaimAgingInput {
  claimed_amount: number;
  incident_date: string | Date;
  recovered_amount?: number;
}

export interface ClaimAgingTotal {
  bucket: ClaimAgingBucket;
  count: number;
  claimed_amount: number;
  unrecovered_amount: number;
}

export interface ClaimAgingSummary {
  buckets: ClaimAgingTotal[];
  total_claims: number;
  total_claimed: number;
  total_unrecovered: number;
}

/**
 * Roll open claims into the four standard aging buckets, measured from the
 * incident date. Every bucket is always present so a chart renders stably even
 * with no claims on file.
 */
export function claimAgingSummary(
  claims: ClaimAgingInput[],
  asOf: Date = new Date(),
): ClaimAgingSummary {
  const totals = new Map<ClaimAgingBucket, ClaimAgingTotal>(
    CLAIM_AGING_BUCKETS.map((bucket) => [
      bucket,
      { bucket, count: 0, claimed_amount: 0, unrecovered_amount: 0 },
    ]),
  );
  const now = toDayStart(asOf);
  let totalClaims = 0;
  let totalClaimed = 0;
  let totalUnrecovered = 0;

  for (const claim of claims) {
    const claimed = nonNegative(Number(claim.claimed_amount));
    if (claimed <= 0) continue;
    const incident = toDayStart(claim.incident_date);
    const days = Number.isFinite(incident)
      ? Math.max(0, Math.floor((now - incident) / DAY_MS))
      : 0;
    const unrecovered = Math.max(0, claimed - nonNegative(Number(claim.recovered_amount)));
    const row = totals.get(claimAging(days))!;
    row.count += 1;
    row.claimed_amount = round2(row.claimed_amount + claimed);
    row.unrecovered_amount = round2(row.unrecovered_amount + unrecovered);
    totalClaims += 1;
    totalClaimed = round2(totalClaimed + claimed);
    totalUnrecovered = round2(totalUnrecovered + unrecovered);
  }

  return {
    buckets: CLAIM_AGING_BUCKETS.map((bucket) => totals.get(bucket)!),
    total_claims: totalClaims,
    total_claimed: totalClaimed,
    total_unrecovered: totalUnrecovered,
  };
}

/**
 * Strength of the evidence file, 0..100. Unverified documents carry no weight
 * and missing reference types fall back to the heaviest non-zero weight so an
 * unknown document can never silently anchor the score.
 */
export function evidenceStrength(
  items: Array<{
    verified?: boolean;
    evidence_type?: string;
    weight?: number;
  }> = [],
): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  let available = 0;
  let earned = 0;
  for (const item of items) {
    const weight = nonNegative(
      Number(item?.weight ?? EVIDENCE_TYPE_WEIGHTS[item?.evidence_type ?? ''] ?? 0),
    );
    if (weight <= 0) continue;
    available += weight;
    if (item?.verified) earned += weight;
  }
  if (available <= 0) return 0;
  return clampPct(round2((earned / available) * 100));
}

export interface ClaimPriorityInput {
  claimed_amount: number;
  age_days: number;
  /** 0..100 evidence strength from `evidenceStrength`. */
  evidence_strength?: number;
  /** 0..100 carrier liability share from `liabilityScore`. */
  liability_pct?: number;
  late_filing?: boolean;
}

export interface ClaimPriorityResult {
  score: number;
  priority: ClaimPriority;
}

/**
 * Claim priority in 0..100. Value uses a log scale so a single huge claim
 * cannot dominate the queue, age grows linearly to six months, strong evidence
 * and high carrier liability raise recoverability, and a late filing is
 * discounted because recovery is materially harder.
 */
export function claimPriority(input: ClaimPriorityInput): ClaimPriorityResult {
  const amount = nonNegative(Number(input.claimed_amount));
  const age = Number.isFinite(input.age_days) ? Math.max(0, Math.trunc(input.age_days)) : 0;
  const valueScore = Math.min(40, (Math.log10(1 + amount) / 6) * 40);
  const ageScore = Math.min(25, (age / 180) * 25);
  const evidenceScore = (clampPct(Number(input.evidence_strength) || 0) / 100) * 20;
  const liability = (clampPct(Number(input.liability_pct) || 0) / 100) * 15;
  const latePenalty = input.late_filing ? -10 : 0;
  const score = round2(
    Math.max(
      0,
      Math.min(100, valueScore + ageScore + evidenceScore + liability + latePenalty),
    ),
  );
  const priority: ClaimPriority =
    score >= 75 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';
  return { score, priority };
}

/** Value still at risk after recoveries. */
export function netExposure(claimedAmount: number, recoveredAmount: number): number {
  return round2(
    Math.max(0, nonNegative(Number(claimedAmount)) - nonNegative(Number(recoveredAmount))),
  );
}

/** Days between two dates; 0 when either side is not a usable date. */
export function daysBetween(from: string | Date, to: string | Date): number {
  const start = toDayStart(from);
  const end = toDayStart(to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / DAY_MS);
}