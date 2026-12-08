/**
 * Pure mathematics for the calibration & measurement management module
 * (ISO/IEC 17025-style instrument control).
 *
 * Everything here is dependency-free and deterministic so it can be unit
 * tested without a database. The service layer persists the results.
 */

export const CAL_INSTRUMENT_CATEGORIES = [
  'dimensional',
  'pressure',
  'temperature',
  'electrical',
  'mass',
  'torque',
  'flow',
  'humidity',
  'force',
  'other',
] as const;
export type CalInstrumentCategory = (typeof CAL_INSTRUMENT_CATEGORIES)[number];

export const CAL_INSTRUMENT_STATUSES = [
  'active',
  'in_calibration',
  'quarantined',
  'retired',
] as const;
export type CalInstrumentStatus = (typeof CAL_INSTRUMENT_STATUSES)[number];

export const CAL_EVENT_TYPES = [
  'initial',
  'periodic',
  'after_repair',
  'after_adjustment',
  'verification',
] as const;
export type CalEventType = (typeof CAL_EVENT_TYPES)[number];

export const CAL_EVENT_RESULTS = ['pass', 'conditional', 'fail'] as const;
export type CalEventResult = (typeof CAL_EVENT_RESULTS)[number];

export const CAL_RISK_CLASSES = ['A', 'B', 'C'] as const;
export type CalRiskClass = (typeof CAL_RISK_CLASSES)[number];

export const CAL_OOT_STATUSES = ['open', 'in_review', 'closed'] as const;
export type CalOotStatus = (typeof CAL_OOT_STATUSES)[number];

/** Default warning window before the due date, in days. */
export const DUE_WARNING_DAYS = 30;

/** TUR (tolerance / uncertainty) at or above which a decision is unambiguous. */
export const MIN_ACCEPTABLE_TUR = 4;

export function round(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export interface CalPoint {
  /** Nominal / reference value of the calibration point. */
  reference: number;
  /** Reading before adjustment ("as found"). */
  as_found?: number | null;
  /** Reading after adjustment ("as left"). */
  as_left?: number | null;
  /** Point-specific tolerance, overrides the instrument tolerance. */
  tolerance?: number | null;
}

/**
 * Resolve the effective tolerance for a point. An explicit point tolerance
 * wins, then a percentage of the reference, then an absolute instrument
 * tolerance. Returns null when no tolerance can be computed (never NaN).
 */
export function toleranceForPoint(
  point: CalPoint,
  tolerancePct: number | null,
  toleranceAbs: number | null,
): number | null {
  if (point.tolerance != null && Number.isFinite(point.tolerance)) {
    return Math.abs(point.tolerance);
  }
  const candidates: number[] = [];
  if (tolerancePct != null && Number.isFinite(tolerancePct)) {
    candidates.push(Math.abs((tolerancePct / 100) * Math.abs(point.reference)));
  }
  if (toleranceAbs != null && Number.isFinite(toleranceAbs)) {
    candidates.push(Math.abs(toleranceAbs));
  }
  if (!candidates.length) return null;
  // The tighter of the two rules governs (worst case).
  return Math.min(...candidates);
}

/** Signed deviation of a reading from the reference. */
export function deviation(reference: number, reading: number | null | undefined): number | null {
  if (reading == null || !Number.isFinite(reading) || !Number.isFinite(reference)) return null;
  return round(reading - reference);
}

/** True when |deviation| exceeds the tolerance. Null tolerance => not OOT. */
export function isOutOfTolerance(dev: number | null, tolerance: number | null): boolean {
  if (dev == null || tolerance == null) return false;
  return Math.abs(dev) > tolerance;
}

/**
 * Tolerance Usage Ratio: tolerance / expanded uncertainty. >= 4 is the
 * classic "decision without guard band" threshold; 1..4 needs a guard band;
 * < 1 cannot support a reliable conformity decision.
 */
export function computeTur(tolerance: number | null, uncertainty: number | null): number | null {
  if (tolerance == null || uncertainty == null || uncertainty <= 0 || tolerance <= 0) return null;
  return round(tolerance / uncertainty);
}

export function turVerdict(tur: number | null): 'ok' | 'guard_band' | 'unreliable' | 'unknown' {
  if (tur == null) return 'unknown';
  if (tur >= MIN_ACCEPTABLE_TUR) return 'ok';
  if (tur >= 1) return 'guard_band';
  return 'unreliable';
}

/** Guard-banded acceptance limit: tolerance minus the expanded uncertainty. */
export function guardBandLimit(tolerance: number | null, uncertainty: number | null): number | null {
  if (tolerance == null || uncertainty == null) return null;
  return round(Math.max(0, tolerance - uncertainty));
}

/**
 * Evaluate a set of calibration points "as found". Returns the worst point,
 * the maximum absolute deviation and whether the instrument is OOT.
 */
export function evaluateAsFound(
  points: CalPoint[],
  tolerancePct: number | null,
  toleranceAbs: number | null,
): {
  oot: boolean;
  max_deviation: number | null;
  max_deviation_pct: number | null;
  worst_point: CalPoint | null;
  point_results: Array<{
    reference: number;
    as_found: number | null;
    deviation: number | null;
    tolerance: number | null;
    oot: boolean;
  }>;
} {
  const point_results = points.map((p) => {
    const tol = toleranceForPoint(p, tolerancePct, toleranceAbs);
    const dev = deviation(p.reference, p.as_found);
    return {
      reference: p.reference,
      as_found: p.as_found ?? null,
      deviation: dev,
      tolerance: tol,
      oot: isOutOfTolerance(dev, tol),
    };
  });
  let worst: (typeof point_results)[number] | null = null;
  for (const r of point_results) {
    if (r.deviation == null) continue;
    if (!worst) {
      worst = r;
      continue;
    }
    // An out-of-tolerance point always outranks a conforming point.
    if (r.oot !== worst.oot) {
      if (r.oot) worst = r;
      continue;
    }
    if (Math.abs(r.deviation) > Math.abs(worst.deviation ?? 0)) {
      worst = r;
    }
  }
  const maxDev = worst?.deviation ?? null;
  const maxPct =
    maxDev != null && worst && Math.abs(worst.reference) > 0
      ? round((Math.abs(maxDev) / Math.abs(worst.reference)) * 100)
      : null;
  return {
    oot: point_results.some((r) => r.oot),
    max_deviation: maxDev != null ? round(Math.abs(maxDev)) : null,
    max_deviation_pct: maxPct,
    worst_point: worst
      ? points.find((p) => p.reference === worst.reference) ?? null
      : null,
    point_results,
  };
}

/** Next due date = performed date + interval days (calendar days). */
export function computeNextDue(performedDate: Date, intervalDays: number): Date {
  const d = new Date(performedDate.getTime());
  d.setUTCDate(d.getUTCDate() + Math.max(1, Math.round(intervalDays)));
  return d;
}

export type DueStatus = 'overdue' | 'due_soon' | 'on_track' | 'not_scheduled';

export function dueStatus(
  nextDue: Date | null,
  today: Date,
  warnDays: number = DUE_WARNING_DAYS,
): DueStatus {
  if (!nextDue || !Number.isFinite(nextDue.getTime())) return 'not_scheduled';
  const due = new Date(nextDue.getTime());
  const now = new Date(today.getTime());
  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = Math.floor((due.getTime() - now.getTime()) / dayMs);
  if (diffDays < 0) return 'overdue';
  if (diffDays <= warnDays) return 'due_soon';
  return 'on_track';
}

/**
 * Linear drift trend across historical events: slope of the maximum
 * absolute deviation (in % of tolerance where computable) per day.
 * Positive slope = drifting out of tolerance. Returns null with < 2 points.
 */
export function driftTrend(
  events: Array<{ performed_date: Date | string; max_deviation_pct: number | null }>,
): { slope_per_day: number | null; points: number } {
  const pts = events
    .filter((e) => e.max_deviation_pct != null && Number.isFinite(e.max_deviation_pct))
    .map((e) => ({
      t: new Date(e.performed_date).getTime(),
      v: e.max_deviation_pct as number,
    }))
    .sort((a, b) => a.t - b.t);
  if (pts.length < 2) return { slope_per_day: null, points: pts.length };
  const n = pts.length;
  const meanT = pts.reduce((s, p) => s + p.t, 0) / n;
  const meanV = pts.reduce((s, p) => s + p.v, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of pts) {
    num += (p.t - meanT) * (p.v - meanV);
    den += (p.t - meanT) ** 2;
  }
  const dayMs = 24 * 60 * 60 * 1000;
  const slope = den === 0 ? null : (num / den) * dayMs;
  return { slope_per_day: slope == null ? null : round(slope, 8), points: n };
}

/**
 * Interval adjustment policy. Class A instruments are never lengthened past
 * their configured interval; any OOT or a strong positive drift shortens
 * the interval by 25% (floor 30 days); three consecutive clean passes allow
 * a 10% lengthening (cap at the configured interval). Returns the new
 * interval in days plus the reason.
 */
export function adjustInterval(
  configuredDays: number,
  riskClass: CalRiskClass,
  recentEvents: Array<{ result: CalEventResult; oot: boolean }>,
  driftSlope: number | null,
  maxIntervalDays?: number,
): { interval_days: number; reason: string } {
  const base = Math.max(30, Math.round(configuredDays));
  const ceiling =
    maxIntervalDays != null && Number.isFinite(maxIntervalDays)
      ? Math.max(30, Math.round(maxIntervalDays))
      : Math.max(base, Math.round(base * 1.5));
  const recent = recentEvents.slice(-5);
  if (recent.some((e) => e.oot || e.result === 'fail')) {
    const shortened = Math.max(30, Math.round(base * 0.75));
    return { interval_days: shortened, reason: 'shortened: out-of-tolerance finding' };
  }
  if (driftSlope != null && driftSlope > 0.05) {
    const shortened = Math.max(30, Math.round(base * 0.75));
    return { interval_days: shortened, reason: 'shortened: adverse drift trend' };
  }
  const cleanPasses = recent.filter((e) => !e.oot && e.result === 'pass').length;
  if (riskClass !== 'A' && recent.length >= 3 && cleanPasses === recent.length) {
    const lengthened = Math.min(ceiling, Math.round(base * 1.1));
    if (lengthened > base) {
      return { interval_days: lengthened, reason: 'lengthened: stable clean history' };
    }
  }
  return { interval_days: base, reason: 'unchanged' };
}

/** The recall window for an OOT instrument: last known-good calibration .. detection. */
export function recallWindow(
  lastGoodDate: Date | null,
  detectedDate: Date,
): { from: Date | null; to: Date; days: number | null } {
  const to = new Date(detectedDate.getTime());
  if (!lastGoodDate || !Number.isFinite(lastGoodDate.getTime())) {
    return { from: null, to, days: null };
  }
  const from = new Date(lastGoodDate.getTime());
  const dayMs = 24 * 60 * 60 * 1000;
  return { from, to, days: Math.max(0, Math.round((to.getTime() - from.getTime()) / dayMs)) };
}

export function summarizeInstruments(
  instruments: Array<{ status: string; next_due_date: Date | string | null }>,
  today: Date,
  warnDays: number = DUE_WARNING_DAYS,
): Record<string, number> {
  const summary: Record<string, number> = {
    total: instruments.length,
    active: 0,
    quarantined: 0,
    retired: 0,
    overdue: 0,
    due_soon: 0,
    on_track: 0,
    not_scheduled: 0,
  };
  for (const inst of instruments) {
    if (inst.status in summary) summary[inst.status] += 1;
    const due = inst.next_due_date ? new Date(inst.next_due_date) : null;
    summary[dueStatus(due, today, warnDays)] += 1;
  }
  return summary;
}

/** Validate a calibration point list coming from the API. */
export function parseCalPoints(raw: unknown): CalPoint[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new Error('points must be an array');
  }
  if (!raw.length) return [];
  if (raw.length > 50) {
    throw new Error('a calibration event supports at most 50 points');
  }
  return raw.map((p: any, i: number) => {
    if (typeof p !== 'object' || p === null) throw new Error(`points[${i}] must be an object`);
    const reference = Number(p.reference);
    if (!Number.isFinite(reference)) throw new Error(`points[${i}].reference must be a finite number`);
    const point: CalPoint = { reference };
    if (p.as_found !== undefined && p.as_found !== null && p.as_found !== '') {
      const v = Number(p.as_found);
      if (!Number.isFinite(v)) throw new Error(`points[${i}].as_found must be a finite number`);
      point.as_found = v;
    }
    if (p.as_left !== undefined && p.as_left !== null && p.as_left !== '') {
      const v = Number(p.as_left);
      if (!Number.isFinite(v)) throw new Error(`points[${i}].as_left must be a finite number`);
      point.as_left = v;
    }
    if (p.tolerance !== undefined && p.tolerance !== null && p.tolerance !== '') {
      const v = Number(p.tolerance);
      if (!Number.isFinite(v) || v <= 0) throw new Error(`points[${i}].tolerance must be a positive number`);
      point.tolerance = v;
    }
    return point;
  });
}
