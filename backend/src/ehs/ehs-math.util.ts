import { INCIDENT_SEVERITIES, PERMIT_TYPES, RISK_LEVELS, InspectionChecklistItem, GasTestReading, IncidentSeverity, IncidentType, PermitType, RiskLevel } from './entities/ehs.entity';

/**
 * Pure EHS arithmetic. No database, clock or HTTP access, so every rule can be
 * unit tested deterministically. Callers pass `asOf` dates explicitly.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function todayIso(asOf: Date = new Date()): string {
  return asOf.toISOString().slice(0, 10);
}

export function dateOnly(value: Date | string): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime());
}

export function daysBetween(from: Date | string, to: Date | string): number {
  const start = new Date(`${dateOnly(from)}T00:00:00Z`).getTime();
  const end = new Date(`${dateOnly(to)}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

/** 5x5 risk matrix: likelihood x severity, clamped to 1..25. */
export function riskScore(likelihood: number, severity: number): number {
  return clamp(Math.trunc(Number(likelihood) || 1), 1, 5) * clamp(Math.trunc(Number(severity) || 1), 1, 5);
}

/**
 * Bands follow the common ALARP matrix: 1-4 low, 5-9 medium, 10-15 high and
 * 16-25 critical. A score of zero is treated as low rather than invalid.
 */
export function riskLevel(score: number): RiskLevel {
  const value = Number(score) || 0;
  if (value >= 16) return 'critical';
  if (value >= 10) return 'high';
  if (value >= 5) return 'medium';
  return 'low';
}

export function riskBand(score: number): {
  score: number;
  level: RiskLevel;
  colour: 'green' | 'yellow' | 'orange' | 'red';
} {
  const level = riskLevel(score);
  return {
    score,
    level,
    colour: level === 'critical' ? 'red' : level === 'high' ? 'orange' : level === 'medium' ? 'yellow' : 'green',
  };
}

export function assessRisk(input: {
  likelihood: number;
  severity: number;
  residualLikelihood?: number | null;
  residualSeverity?: number | null;
}): {
  risk_score: number;
  risk_level: RiskLevel;
  residual_score: number | null;
  residual_level: RiskLevel | null;
  reduction_percent: number | null;
} {
  const initial = riskScore(input.likelihood, input.severity);
  const hasResidual =
    input.residualLikelihood !== null &&
    input.residualLikelihood !== undefined &&
    input.residualSeverity !== null &&
    input.residualSeverity !== undefined;
  const residual = hasResidual
    ? riskScore(input.residualLikelihood as number, input.residualSeverity as number)
    : null;
  return {
    risk_score: initial,
    risk_level: riskLevel(initial),
    residual_score: residual,
    residual_level: residual === null ? null : riskLevel(residual),
    reduction_percent:
      residual === null || initial === 0 ? null : round2(((initial - residual) / initial) * 100),
  };
}

export function reviewState(
  nextReviewDate: string | null | undefined,
  asOf: string = todayIso(),
): { due: boolean; overdue: boolean; days_until: number | null } {
  if (!nextReviewDate || !isIsoDate(nextReviewDate)) {
    return { due: false, overdue: false, days_until: null };
  }
  const days = daysBetween(asOf, nextReviewDate);
  return { due: days <= 14, overdue: days < 0, days_until: days };
}

/**
 * Recordability for the incident register. A near miss is never recordable,
 * regardless of its potential severity; an injury becomes recordable through
 * medical treatment, lost time, restricted duty or a major/fatality outcome.
 */
export function isRecordable(input: {
  incident_type: IncidentType;
  severity: IncidentSeverity;
  medical_treatment?: boolean;
  lost_time_days?: number;
  restricted_days?: number;
}): boolean {
  if (input.incident_type === 'near_miss') return false;
  if (input.severity === 'fatality' || input.severity === 'critical') return true;
  if (input.medical_treatment === true) return true;
  if ((Number(input.lost_time_days) || 0) > 0) return true;
  if ((Number(input.restricted_days) || 0) > 0) return true;
  return false;
}

export function isLostTimeInjury(incident: {
  incident_type: IncidentType;
  lost_time_days?: number;
}): boolean {
  return incident.incident_type !== 'near_miss' && (Number(incident.lost_time_days) || 0) > 0;
}

export interface SafetyRateInput {
  hoursWorked: number;
  lostTimeIncidents: number;
  recordableIncidents: number;
  lostDays: number;
  dartCases?: number;
  /** Hours denominator base. 200,000 = 100 full-time workers at 40h x 50 weeks. */
  factor?: number;
}

/**
 * Standard occupational safety rates. Returns nulls instead of misleading
 * zeroes when no exposure hours have been supplied.
 */
export function safetyRates(input: SafetyRateInput): {
  ltifr: number | null;
  trir: number | null;
  dart_rate: number | null;
  severity_rate: number | null;
  hours_worked: number;
  factor: number;
} {
  const hours = Number(input.hoursWorked) || 0;
  const factor = Number(input.factor) || 200_000;
  if (hours <= 0) {
    return {
      ltifr: null,
      trir: null,
      dart_rate: null,
      severity_rate: null,
      hours_worked: 0,
      factor,
    };
  }
  return {
    ltifr: round2(((Number(input.lostTimeIncidents) || 0) * factor) / hours),
    trir: round2(((Number(input.recordableIncidents) || 0) * factor) / hours),
    dart_rate: round2(((Number(input.dartCases) || 0) * factor) / hours),
    severity_rate: round2(((Number(input.lostDays) || 0) * factor) / hours),
    hours_worked: hours,
    factor,
  };
}

/** Weighted inspection compliance score in the range 0..100. */
export function inspectionScore(items: InspectionChecklistItem[]): {
  score: number;
  max_score: number;
  findings_count: number;
  critical_findings: number;
  failed_labels: string[];
} {
  const safe = Array.isArray(items) ? items.filter((item) => item && typeof item.label === 'string') : [];
  let earned = 0;
  let total = 0;
  const failed: string[] = [];
  let critical = 0;
  for (const item of safe) {
    const weight = Number(item.weight) > 0 ? Number(item.weight) : 1;
    total += weight;
    if (item.compliant) earned += weight;
    else {
      failed.push(item.label);
      if (item.critical) critical += 1;
    }
  }
  return {
    score: total > 0 ? round2((earned / total) * 100) : 0,
    max_score: round2(total),
    findings_count: failed.length,
    critical_findings: critical,
    failed_labels: failed,
  };
}

export function normaliseChecklist(input: unknown): InspectionChecklistItem[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item) => item && typeof item === 'object')
    .slice(0, 200)
    .map((item: any) => ({
      label: String(item.label || '').trim().slice(0, 200),
      weight: clamp(Number(item.weight) || 1, 0.01, 100),
      compliant: item.compliant === true,
      critical: item.critical === true,
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 1000) : '',
    }))
    .filter((item) => item.label.length > 0);
}

export type PermitTimeState = 'not_started' | 'active' | 'expired';

export function permitTimeState(
  validFrom: Date | string,
  valid_to: Date | string,
  asOf: Date | string = new Date(),
): PermitTimeState {
  const now = new Date(asOf).getTime();
  const from = new Date(validFrom).getTime();
  const to = new Date(valid_to).getTime();
  if (!Number.isFinite(now) || !Number.isFinite(from) || !Number.isFinite(to)) return 'expired';
  if (now < from) return 'not_started';
  if (now > to) return 'expired';
  return 'active';
}

export function permitRemainingHours(
  validTo: Date | string,
  asOf: Date | string = new Date(),
): number {
  const to = new Date(validTo).getTime();
  const now = new Date(asOf).getTime();
  if (!Number.isFinite(to) || !Number.isFinite(now)) return 0;
  return round2(Math.max(0, (to - now) / 3_600_000));
}

export function minutesUntil(value: Date | string, asOf: Date | string = new Date()): number {
  const target = new Date(value).getTime();
  const now = new Date(asOf).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(now)) return 0;
  return Math.round((target - now) / 60_000);
}

/** Valid window for permit overlap checks; touching endpoints do not overlap. */
export function permitOverlaps(
  a: { valid_from: Date | string; valid_to: Date | string },
  b: { valid_from: Date | string; valid_to: Date | string },
): boolean {
  const aStart = new Date(a.valid_from).getTime();
  const aEnd = new Date(a.valid_to).getTime();
  const bStart = new Date(b.valid_from).getTime();
  const bEnd = new Date(b.valid_to).getTime();
  if ([aStart, aEnd, bStart, bEnd].some((value) => !Number.isFinite(value))) return false;
  return aStart < bEnd && bStart < aEnd;
}

export function sameLocation(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  return left.length > 0 && left === right;
}

const COORDINATION_PAIRS: Array<[PermitType, PermitType]> = [
  ['hot_work', 'chemical_handling'],
  ['hot_work', 'confined_space'],
  ['electrical', 'chemical_handling'],
  ['excavation', 'work_at_height'],
];

/**
 * Concurrent permits can be legitimate (hot work inside a confined space needs
 * both), but they need a documented coordination review. Returns null when the
 * pair is routine, otherwise a reason string.
 */
export function permitConflictReason(a: PermitType, b: PermitType): string | null {
  if (a === b) return 'Duplicate permit of the same type at this location';
  for (const [left, right] of COORDINATION_PAIRS) {
    if ((a === left && b === right) || (a === right && b === left)) {
      return `${a.replace(/_/g, ' ')} and ${b.replace(/_/g, ' ')} running together require a coordination review`;
    }
  }
  return null;
}

export function isPermitType(value: unknown): value is PermitType {
  return PERMIT_TYPES.includes(value as PermitType);
}

export function isSeverity(value: unknown): value is IncidentSeverity {
  return INCIDENT_SEVERITIES.includes(value as IncidentSeverity);
}

export function isRiskLevel(value: unknown): value is RiskLevel {
  return RISK_LEVELS.includes(value as RiskLevel);
}

export interface GasTestVerdict {
  passed: boolean;
  failures: string[];
  age_hours: number | null;
  valid: boolean;
}

/**
 * Industrial atmosphere limits: oxygen 19.5-23.5%, LEL < 10%, H2S < 10 ppm,
 * CO < 35 ppm. A test is valid for eight hours and must carry a timestamp.
 */
export function evaluateGasTest(
  reading: Partial<GasTestReading> | null | undefined,
  asOf: Date | string = new Date(),
  maxAgeHours = 8,
): GasTestVerdict {
  if (!reading || typeof reading !== 'object') {
    return { passed: false, failures: ['No gas test recorded'], age_hours: null, valid: false };
  }
  const failures: string[] = [];
  const oxygen = Number(reading.oxygen_percent);
  const lel = Number(reading.lel_percent);
  const h2s = Number(reading.h2s_ppm);
  const co = Number(reading.co_ppm);
  if (!Number.isFinite(oxygen) || oxygen < 19.5 || oxygen > 23.5) {
    failures.push('Oxygen must be between 19.5% and 23.5%');
  }
  if (!Number.isFinite(lel) || lel < 0 || lel >= 10) failures.push('LEL must be below 10%');
  if (!Number.isFinite(h2s) || h2s < 0 || h2s >= 10) failures.push('H2S must be below 10 ppm');
  if (!Number.isFinite(co) || co < 0 || co >= 35) failures.push('CO must be below 35 ppm');
  const testedAt = reading.tested_at ? new Date(reading.tested_at) : null;
  let ageHours: number | null = null;
  if (!testedAt || !Number.isFinite(testedAt.getTime())) {
    failures.push('Gas test timestamp is required');
  } else {
    ageHours = round2((new Date(asOf).getTime() - testedAt.getTime()) / 3_600_000);
    if (ageHours < 0) failures.push('Gas test timestamp is in the future');
    else if (ageHours > maxAgeHours) failures.push(`Gas test is older than ${maxAgeHours} hours`);
  }
  return {
    passed: failures.length === 0,
    failures,
    age_hours: ageHours,
    valid: failures.length === 0,
  };
}

export type ActionDueState = 'closed' | 'overdue' | 'due_soon' | 'scheduled';

export function actionDueState(
  status: string,
  due_date: string,
  asOf: string = todayIso(),
): { state: ActionDueState; days_overdue: number; days_until_due: number } {
  const days = daysBetween(asOf, due_date);
  if (['completed', 'verified', 'cancelled'].includes(status)) {
    return { state: 'closed', days_overdue: 0, days_until_due: days };
  }
  if (days < 0) return { state: 'overdue', days_overdue: Math.abs(days), days_until_due: days };
  if (days <= 7) return { state: 'due_soon', days_overdue: 0, days_until_due: days };
  return { state: 'scheduled', days_overdue: 0, days_until_due: days };
}

/** Adds whole months in UTC and returns a date-only string. */
export function addMonths(isoDate: string, months: number): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const date = new Date(`${isoDate}T00:00:00Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + Math.trunc(months));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

/** Adds whole days in UTC and returns a date-only string. */
export function addDays(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.trunc(days));
  return date.toISOString().slice(0, 10);
}

/** Inclusive list of YYYY-MM keys ending at the month containing `asOf`. */
export function lastMonthKeys(count: number, asOf: string = todayIso()): string[] {
  const safeCount = clamp(Math.trunc(count) || 1, 1, 36);
  const date = new Date(`${dateOnly(asOf)}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return [];
  date.setUTCDate(1);
  const keys: string[] = [];
  for (let index = safeCount - 1; index >= 0; index -= 1) {
    const cursor = new Date(date.getTime());
    cursor.setUTCMonth(cursor.getUTCMonth() - index);
    keys.push(cursor.toISOString().slice(0, 7));
  }
  return keys;
}

/** Days since the most recent matching event, or null when none exist. */
export function daysSinceLatest(dates: Array<Date | string>, asOf: string = todayIso()): number | null {
  const valid = dates
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));
  if (!valid.length) return null;
  const latest = new Date(Math.max(...valid));
  return Math.max(0, daysBetween(latest, asOf));
}

export function severityRank(severity: IncidentSeverity): number {
  const order: IncidentSeverity[] = ['minor', 'moderate', 'major', 'critical', 'fatality'];
  return order.indexOf(severity) + 1;
}

export function percentage(part: number, total: number): number {
  if (!total) return 0;
  return round2(clamp((part / total) * 100, 0, 100));
}

export function trendSeries(
  dates: Array<Date | string>,
  count = 12,
  asOf: string = todayIso(),
): Array<{ period: string; count: number }> {
  const keys = lastMonthKeys(count, asOf);
  const counts = new Map(keys.map((key) => [key, 0]));
  for (const value of dates) {
    const key = dateOnly(value).slice(0, 7);
    if (counts.has(key)) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return keys.map((period) => ({ period, count: counts.get(period) || 0 }));
}
