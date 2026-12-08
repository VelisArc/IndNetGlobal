/**
 * Supplier Diversity Math Utilities
 * Core mathematical functions for diversity scoring, assessment, and forecasting
 */

import { DIVERSITY_CATEGORIES, type DiversityCategory } from './entities/supplier-diversity.entity';

/**
 * Calculate ownership score based on percentage and categories
 * Higher scores for higher ownership percentages and broader diversity categories
 */
export function ownershipScore(percentage: number, categories: string[]): number {
  if (percentage < 0 || percentage > 100) return 0;
  if (!categories || categories.length === 0) return 0;

  // Base score from ownership percentage
  const baseScore = (percentage / 100) * 40;

  // Bonus for multiple categories (encourage broad diversity)
  const categoryBonus = Math.min(categories.length * 8, 20);

  return Math.min(baseScore + categoryBonus, 60);
}

/**
 * Calculate certification score based on validity and types
 */
export function certificationScore(
  certifications: any[],
  currentDate: Date,
  warningDays: number = 90,
): number {
  if (!certifications || certifications.length === 0) return 0;

  let validScore = 0;
  let totalScore = 0;

  for (const cert of certifications) {
    if (!cert.expiry_date) {
      totalScore += 20;
      continue;
    }

    const expiry = new Date(cert.expiry_date);
    const daysUntilExpiry = Math.ceil((expiry.getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24));

    // Scoring based on expiry proximity
    if (daysUntilExpiry > warningDays) {
      validScore += 20; // Good standing
    } else if (daysUntilExpiry > 30) {
      validScore += 10; // Expiring soon
    }
    // Expired or near-expired = 0
  }

  // Weight by number of certifications
  totalScore = (validScore / Math.max(certifications.length, 1)) * 30;
  return Math.min(totalScore, 30);
}

/**
 * Calculate transparency score based on profile completeness
 */
export function transparencyScore(profile: any): number {
  let score = 0;

  // Supplier name present
  if (profile.supplier_name && profile.supplier_name.length > 0) score += 10;

  // Supplier code present
  if (profile.supplier_code && profile.supplier_code.length > 0) score += 10;

  // Country, state, region
  if (profile.country && profile.country.length > 0) score += 5;
  if (profile.state && profile.state.length > 0) score += 5;
  if (profile.region && profile.region.length > 0) score += 5;

  // Evidence reference
  if (profile.evidence_reference && profile.evidence_reference.length > 0) score += 10;

  // Notes field populated
  if (profile.notes && profile.notes.length > 0) score += 5;

  return Math.min(score, 50);
}

/**
 * Calculate concentration score (lower diversity = lower score)
 * Higher scores for organizations with more diverse suppliers
 */
export function concentrationScore(totalDiverseSuppliers: number): number {
  // Score increases with more diverse suppliers
  // Max 15 points for organizations with 100+ diverse suppliers
  return Math.min(totalDiverseSuppliers * 0.15, 15);
}

/**
 * Calculate overall assessment score
 */
export function assessmentScore(
  breakdown: { ownership: number; certification: number; transparency: number; concentration: number },
  weights: { ownership: number; certification: number; transparency: number; concentration: number },
): number {
  const totalWeight = weights.ownership + weights.certification + weights.transparency + weights.concentration;

  if (totalWeight === 0) return 0;

  const weightedScore =
    (breakdown.ownership * weights.ownership +
     breakdown.certification * weights.certification +
     breakdown.transparency * weights.transparency +
     breakdown.concentration * weights.concentration) /
    totalWeight;

  return Math.round(weightedScore * 100) / 100;
}

/**
 * Determine assessment band based on score
 */
export function bandForScore(score: number): string {
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'strong';
  if (score >= 40) return 'developing';
  return 'weak';
}

/**
 * Normalize categories array to standard format
 */
export function normaliseCategories(categories: unknown): DiversityCategory[] {
  if (!Array.isArray(categories)) return [];
  const validCategories: readonly string[] = DIVERSITY_CATEGORIES;

  return categories
    .map((c) => String(c ?? '').toLowerCase().trim())
    .filter((c): c is DiversityCategory => validCategories.includes(c))
    .filter((v, i, a) => a.indexOf(v) === i); // Dedupe
}

/**
 * Normalize weights to sum to 100
 */
export function normaliseWeights(
  weights?: Record<string, number>,
): { ownership: number; certification: number; transparency: number; concentration: number } {
  const defaults = { ownership: 40, certification: 30, transparency: 20, concentration: 10 };
  const source = weights && typeof weights === 'object' ? weights : defaults;
  const ownership = Number(source.ownership ?? 0) || 0;
  const certification = Number(source.certification ?? 0) || 0;
  const transparency = Number(source.transparency ?? 0) || 0;
  const concentration = Number(source.concentration ?? 0) || 0;
  const total = ownership + certification + transparency + concentration;

  if (total <= 0) return { ...defaults };

  return {
    ownership: (ownership / total) * 100,
    certification: (certification / total) * 100,
    transparency: (transparency / total) * 100,
    concentration: (concentration / total) * 100,
  };
}

/**
 * Calculate spend share (percentage)
 */
export function spendShare(diverseSpend: number, totalSpend: number): number {
  if (totalSpend === 0) return 0;
  return Math.round((diverseSpend / totalSpend) * 10000) / 100;
}

/**
 * Calculate goal attainment
 */
export function goalAttainment(
  targetPercentage: number,
  actualPercentage: number,
  alertThreshold: number,
): { status: string; percentage: number } {
  if (actualPercentage >= targetPercentage) {
    return { status: 'achieved', percentage: 100 };
  }

  if (actualPercentage >= alertThreshold) {
    return { status: 'at_risk', percentage: Math.round((actualPercentage / targetPercentage) * 100) };
  }

  return { status: 'at_risk', percentage: Math.round((actualPercentage / targetPercentage) * 100) };
}

/**
 * Calculate goal gap amount
 */
export function goalGapAmount(
  targetPercentage: number,
  actualPercentage: number,
  totalSpend: number,
): number {
  const gapPercent = Math.max(0, targetPercentage - actualPercentage) / 100;
  return Math.round(totalSpend * gapPercent * 100) / 100;
}

/**
 * Aggregate spend from records
 */
export type AggregateSpendInput =
  | SpendRecord
  | { total_spend: number; diverse_spend: number; diverse_percentage?: number };

function isSpendRecord(record: AggregateSpendInput): record is SpendRecord {
  return 'amount' in record;
}

export function aggregateSpend(records: AggregateSpendInput[]): {
  total_spend: number;
  diverse_spend: number;
  diverse_percentage: number;
} {
  let totalSpend = 0;
  let diverseSpend = 0;

  for (const r of records) {
    if (isSpendRecord(r)) {
      const amt = Number(r.amount || 0);
      totalSpend += amt;
      if (r.is_diverse) {
        diverseSpend += amt;
      }
    } else {
      totalSpend += Number(r.total_spend || 0);
      diverseSpend += Number(r.diverse_spend || 0);
    }
  }

  return {
    total_spend: round2(totalSpend),
    diverse_spend: round2(diverseSpend),
    diverse_percentage: spendShare(diverseSpend, totalSpend),
  };
}

/**
 * Calculate spend volatility (coefficient of variation)
 */
export function spendVolatility(records: { amount: number; is_diverse: boolean; period_key: string }[]): number {
  if (!records || records.length === 0) return 0;

  const amounts = records.map((r) => r.amount);
  const mean = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;

  if (mean === 0) return 0;

  const variance = amounts.reduce((sum, a) => sum + Math.pow(a - mean, 2), 0) / amounts.length;
  const stdDev = Math.sqrt(variance);

  return stdDev / mean;
}

/**
 * Forecast final attainment from observed run rate
 */
export function forecastAttainment(
  currentPercentage: number,
  elapsedFraction: number,
  targetPercentage: number,
  volatility: number,
): {
  forecasted: number;
  risk: 'on_track' | 'at_risk' | 'off_track' | 'insufficient_data';
  confidence: number;
} {
  if (elapsedFraction <= 0 || elapsedFraction >= 1) {
    return {
      forecasted: currentPercentage,
      risk: 'insufficient_data',
      confidence: 0,
    };
  }

  // Project to end of period
  const projected = currentPercentage / elapsedFraction;
  const forecasted = Math.min(100, projected);

  // Adjust for volatility
  const adjustment = 1 - Math.min(0.5, volatility * 2);
  const adjustedForecast = forecasted * adjustment;

  let risk: 'on_track' | 'at_risk' | 'off_track';

  if (adjustedForecast >= targetPercentage) {
    risk = 'on_track';
  } else if (adjustedForecast >= targetPercentage * 0.7) {
    risk = 'at_risk';
  } else {
    risk = 'off_track';
  }

  const confidence = Math.max(30, Math.min(90, (1 - Math.abs(elapsedFraction - 0.5)) * 100));

  return {
    forecasted: Math.round(adjustedForecast * 100) / 100,
    risk,
    confidence: Math.round(confidence),
  };
}

/**
 * Calculate tender participation metrics
 */
export function tenderParticipation(params: {
  invited: number;
  diverseInvited: number;
  awarded: number;
  diverseAwarded: number;
}): { participation_percentage: number; award_percentage: number } {
  const { invited, diverseInvited, awarded, diverseAwarded } = params;

  const participationPercentage = invited > 0 ? (diverseInvited / invited) * 100 : 0;
  const awardPercentage = awarded > 0 ? (diverseAwarded / awarded) * 100 : 0;

  return {
    participation_percentage: Math.round(participationPercentage * 100) / 100,
    award_percentage: Math.round(awardPercentage * 100) / 100,
  };
}

/**
 * Round to 2 decimal places
 */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calculate trend slope (least squares)
 */
export function trendSlope(data: number[]): number {
  if (data.length < 2) return 0;

  const n = data.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const x = i + 1;
    const y = data[i];
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  return slope;
}

/**
 * Clamp value between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface SpendRecord {
  supplier_id: string | null;
  amount: number;
  is_diverse: boolean;
  category: string;
  period_key: string;
}

/**
 * Evaluate certification validity relative to currentDate and warning window.
 */
export function certificationValidity(
  expiryDate: string | Date | null | undefined,
  currentDate: Date = new Date(),
  warningDays: number = 90,
): 'valid' | 'expiring' | 'expired' {
  if (!expiryDate) return 'valid';
  const expiry = new Date(expiryDate);
  if (!Number.isFinite(expiry.getTime())) return 'valid';
  const diffDays = Math.ceil((expiry.getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'expired';
  if (diffDays <= warningDays) return 'expiring';
  return 'valid';
}

/**
 * Derive a period key (YYYY, YYYY-Q[1-4], or YYYY-MM) from a Date and periodType.
 */
export function periodKeyFor(date: Date, periodType: 'annual' | 'quarterly' | 'monthly'): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  if (periodType === 'annual') return String(year);
  if (periodType === 'quarterly') {
    const q = Math.ceil(month / 3);
    return `${year}-Q${q}`;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Parse a periodKey (YYYY, YYYY-Q[1-4], YYYY-MM) into [start, end) Date bounds.
 */
export function periodWindow(periodKey: string): { start: Date; end: Date } {
  const annual = /^(\d{4})$/.exec(periodKey);
  if (annual) {
    const y = Number(annual[1]);
    return {
      start: new Date(Date.UTC(y, 0, 1)),
      end: new Date(Date.UTC(y + 1, 0, 1)),
    };
  }
  const quarterly = /^(\d{4})-Q([1-4])$/.exec(periodKey);
  if (quarterly) {
    const y = Number(quarterly[1]);
    const q = Number(quarterly[2]);
    const startMonth = (q - 1) * 3;
    return {
      start: new Date(Date.UTC(y, startMonth, 1)),
      end: new Date(Date.UTC(y, startMonth + 3, 1)),
    };
  }
  const monthly = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (monthly) {
    const y = Number(monthly[1]);
    const m = Number(monthly[2]) - 1;
    if (m >= 0 && m <= 11) {
      return {
        start: new Date(Date.UTC(y, m, 1)),
        end: new Date(Date.UTC(y, m + 1, 1)),
      };
    }
  }
  const fallbackYear = new Date().getUTCFullYear();
  return {
    start: new Date(Date.UTC(fallbackYear, 0, 1)),
    end: new Date(Date.UTC(fallbackYear + 1, 0, 1)),
  };
}
