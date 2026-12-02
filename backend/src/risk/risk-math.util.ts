/**
 * Supplier risk scoring primitives. Pure functions only — the service gathers
 * evidence, this module turns it into comparable component scores.
 *
 * Every component score is oriented so that 100 is best, and the composite is
 * the weighted mean of the components, so a single weak signal can never be
 * hidden by strong ones (and vice versa).
 */

import { DEFAULT_RISK_WEIGHTS, RiskWeights } from './entities/supplier-risk-config.entity';
import { RiskBand } from './entities/supplier-risk-snapshot.entity';

export interface RiskComponentInput {
  /** On-time share of completed deliveries (0-1), null when no data. */
  onTimeRate: number | null;
  /** Share of receipts that produced a critical NCR (0-1). */
  criticalNcrRate: number;
  /** Share of receipts that produced any NCR (0-1). */
  anyNcrRate: number;
  /** Share of spend covered by an active rate contract (0-1). */
  contractCoverage: number;
  /** Share of PO lines priced above the contracted rate (0-1), null when no contract. */
  contractBreachRate: number | null;
  /** Quote/RFx participation rate (0-1), null when never invited. */
  quoteResponseRate: number | null;
  /** Open dispute count. */
  openDisputes: number;
  /** Total order count, used to scale dispute pressure. */
  purchaseOrders: number;
  /** Verification level 0 (unverified) – 3 (fully verified). */
  verificationLevel: number;
  /** Supplier spend share of organization spend (0-1). */
  spendShare: number;
  blacklisted: boolean;
}

export interface RiskScores {
  delivery: number;
  quality: number;
  commercial: number;
  responsiveness: number;
  dispute: number;
  verification: number;
  concentration: number;
  composite: number;
  /** Normalised weights actually applied. */
  weights: RiskWeights;
}

const NEUTRAL = 50;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function toScore(ratio: number | null): number {
  if (ratio === null || !Number.isFinite(ratio)) return NEUTRAL;
  return Math.round(clamp01(ratio) * 100);
}

/** On-time delivery component; no evidence stays neutral rather than perfect. */
export function deliveryComponent(onTimeRate: number | null): number {
  return toScore(onTimeRate);
}

/** Quality component punishes critical NCRs far more than minor ones. */
export function qualityComponent(input: {
  criticalNcrRate: number;
  anyNcrRate: number;
}): number {
  // Penalty is already 0-100; a 10% critical rate = 60 point hit, 20% any = 5 points.
  const penalty =
    clamp01(input.criticalNcrRate) * 60 + clamp01(input.anyNcrRate) * 25;
  return Math.round(Math.max(0, 100 - penalty));
}

/** Commercial component rewards contract coverage and clean pricing. */
export function commercialComponent(input: {
  contractCoverage: number;
  contractBreachRate: number | null;
}): number {
  const coverage = clamp01(input.contractCoverage);
  const breachPenalty =
    input.contractBreachRate === null ? 0 : clamp01(input.contractBreachRate) * 40;
  // Neutral 50 without a contract, up to 100 when fully covered, minus any
  // observed pricing breaches.
  return Math.round(
    Math.max(0, Math.min(100, 50 + coverage * 50 - breachPenalty)),
  );
}

/** Responsiveness component from RFx/quote participation. */
export function responsivenessComponent(
  quoteResponseRate: number | null,
): number {
  return toScore(quoteResponseRate);
}

/** Dispute component: open disputes scaled by order volume. */
export function disputeComponent(
  openDisputes: number,
  purchaseOrders: number,
): number {
  if (openDisputes <= 0) return 100;
  if (purchaseOrders <= 0) return 0;
  const rate = openDisputes / Math.max(1, purchaseOrders);
  return Math.round(Math.max(0, 100 - rate * 500));
}

/** Verification component from the platform trust level. */
export function verificationComponent(level: number): number {
  const clamped = Math.min(3, Math.max(0, level));
  return Math.round((clamped / 3) * 100);
}

/**
 * Concentration component: 100 until the supplier's spend share crosses the
 * threshold, then degrades linearly to 0 at full concentration.
 */
export function concentrationComponent(
  spendShare: number,
  threshold: number,
): number {
  const share = clamp01(spendShare);
  const limit = clamp01(threshold);
  if (limit <= 0) return 100;
  if (share <= limit) return 100;
  const overshoot = (share - limit) / Math.max(1e-6, 1 - limit);
  return Math.round(Math.max(0, 100 - clamp01(overshoot) * 100));
}

/** Normalise weights so they always sum to 1 without dropping components. */
export function normaliseWeights(weights: Partial<RiskWeights>): RiskWeights {
  const merged: RiskWeights = { ...DEFAULT_RISK_WEIGHTS };
  let total = 0;
  for (const key of Object.keys(merged) as Array<keyof RiskWeights>) {
    const value = Number((weights as any)?.[key]);
    if (Number.isFinite(value) && value >= 0) {
      merged[key] = value;
    }
    total += merged[key];
  }
  if (total <= 0) return { ...DEFAULT_RISK_WEIGHTS };
  for (const key of Object.keys(merged) as Array<keyof RiskWeights>) {
    merged[key] = merged[key] / total;
  }
  return merged;
}

/** Weighted composite across the seven component scores. */
export function compositeScore(
  components: Omit<RiskScores, 'composite' | 'weights'>,
  weights: RiskWeights,
): number {
  const weighted =
    components.delivery * weights.delivery +
    components.quality * weights.quality +
    components.commercial * weights.commercial +
    components.responsiveness * weights.responsiveness +
    components.dispute * weights.dispute +
    components.verification * weights.verification +
    components.concentration * weights.concentration;
  return Math.round(Math.max(0, Math.min(100, weighted)));
}

/** Map a composite score to an operator-facing band. */
export function riskBand(
  score: number,
  thresholds: {
    low_band_min: number;
    moderate_band_min: number;
    elevated_band_min: number;
    high_band_min: number;
  },
): RiskBand {
  if (score >= thresholds.low_band_min) return 'low';
  if (score >= thresholds.moderate_band_min) return 'moderate';
  if (score >= thresholds.elevated_band_min) return 'elevated';
  if (score >= thresholds.high_band_min) return 'high';
  return 'critical';
}

const BAND_ORDER: RiskBand[] = ['low', 'moderate', 'elevated', 'high', 'critical'];

export function bandRank(band: RiskBand): number {
  return BAND_ORDER.indexOf(band);
}

export function buildRecommendations(
  band: RiskBand,
  components: Omit<RiskScores, 'composite' | 'weights'>,
  input: RiskComponentInput,
): string[] {
  const actions: string[] = [];
  if (input.blacklisted) {
    actions.push('Blacklisted: block new purchase orders until cleared.');
  }
  if (components.delivery < 60) {
    actions.push('Add delivery date tracking and escalate late deliveries in Operations.');
  }
  if (components.quality < 60) {
    actions.push('Require IQC inspection on the next receipt and open a CAPA for repeat defects.');
  }
  if (components.commercial < 60) {
    actions.push('Negotiate a rate contract to replace ad-hoc pricing.');
  }
  if (components.responsiveness < 60) {
    actions.push('Review quote responsiveness; consider sourcing RFx for the next cycle.');
  }
  if (components.dispute < 60) {
    actions.push('Resolve open disputes before releasing new orders.');
  }
  if (components.verification < 60) {
    actions.push('Request updated verification documents.');
  }
  if (components.concentration < 60) {
    actions.push('Qualify a second source to reduce single-supplier exposure.');
  }
  if (actions.length === 0 && band !== 'low') {
    actions.push('Monitor the next procurement cycle before changing sources.');
  }
  return actions;
}
