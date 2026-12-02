/**
 * Pure occupational-hygiene arithmetic: TLV/OEL exposure indexing, time
 * weighting, STEL/ceiling screening, control effectiveness, fit-test and
 * sampling-plan currency. No Nest or TypeORM imports, so every rule here is
 * exhaustively testable without a database.
 */

const DAY_MS = 86_400_000;

/** Risk band for an exposure index expressed as a percentage of the TLV-TWA. */
export type IhRiskBand =
  | 'acceptable'
  | 'action_required'
  | 'unacceptable'
  | 'intolerable';

export const IH_RISK_BANDS: IhRiskBand[] = [
  'acceptable',
  'action_required',
  'unacceptable',
  'intolerable',
];

/** A measured concentration with the sampling window it was collected over. */
export interface ExposureSampleLike {
  value: number;
  duration_minutes?: number;
}

export interface SampleWindow {
  sampling_start?: string | Date | null;
  sampling_end?: string | Date | null;
}

export interface SampleValidityResult {
  status: 'valid' | 'invalid_flow' | 'invalid_duration';
  valid: boolean;
  reason: string;
}

export interface SegGroupResult {
  count: number;
  ignored: number;
  mean: number;
  highest: number;
  exposure_index: number;
  exceeded: boolean;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Measured concentration as a percentage of the 8-hr TLV-TWA. */
export function exposureIndex(value: number, tlvTwa: number): number {
  const measured = Number(value);
  const limit = Number(tlvTwa);
  if (!Number.isFinite(measured) || measured < 0) return 0;
  if (!Number.isFinite(limit) || limit <= 0) return 0;
  return round2((measured / limit) * 100);
}

/**
 * Duration-weighted (time-weighted) average concentration. Samples without a
 * usable duration contribute nothing: an unweighted mean would over-weight a
 * 5-minute grab sample taken next to a 6-hour full-shift sample.
 */
export function timeWeightedAverage(
  samples: ExposureSampleLike[],
): number {
  let weighted = 0;
  let minutes = 0;
  for (const sample of samples ?? []) {
    const value = Number(sample?.value);
    const duration = Math.max(0, Number(sample?.duration_minutes) || 0);
    if (!Number.isFinite(value) || duration <= 0) continue;
    weighted += value * duration;
    minutes += duration;
  }
  if (minutes <= 0) return 0;
  return round2(weighted / minutes);
}

/** Highest individual reading in a set. */
export function highestResult(samples: ExposureSampleLike[]): number {
  let highest = 0;
  for (const sample of samples ?? []) {
    const value = Number(sample?.value);
    if (Number.isFinite(value) && value > highest) highest = value;
  }
  return highest;
}

/** True when the reading breaches a defined short-term exposure limit. */
export function stelExceeded(result: number, stel: number): boolean {
  const measured = Number(result);
  const limit = Number(stel);
  if (!Number.isFinite(measured) || !Number.isFinite(limit)) return false;
  if (limit <= 0) return false;
  return measured > limit;
}

/** True when the reading breaches a defined ceiling limit. */
export function ceilingExceeded(result: number, ceiling: number): boolean {
  const measured = Number(result);
  const limit = Number(ceiling);
  if (!Number.isFinite(measured) || !Number.isFinite(limit)) return false;
  if (limit <= 0) return false;
  return measured > limit;
}

/**
 * Risk band from an exposure index percentage:
 *   < 50 acceptable, 50-99 action required, 100-199 unacceptable, >= 200 intolerable.
 */
export function riskBand(index: number): IhRiskBand {
  const value = Number(index);
  if (!Number.isFinite(value)) return 'acceptable';
  if (value < 50) return 'acceptable';
  if (value < 100) return 'action_required';
  if (value < 200) return 'unacceptable';
  return 'intolerable';
}

/**
 * Percentage reduction achieved by a control. Negative results mean the
 * control made exposure worse and are reported as-is rather than clamped, so a
 * regressing control is visible instead of being reported as 0 % effective.
 */
export function controlEffectiveness(before: number, after: number): number {
  const initial = Number(before);
  const residual = Number(after);
  if (!Number.isFinite(initial) || !Number.isFinite(residual)) return 0;
  if (initial <= 0) return 0;
  return round2(((initial - residual) / initial) * 100);
}

/** A clearance (or fit test) has lapsed once its expiry is in the past. */
export function fitTestExpiry(
  clearanceExpiry: string | Date | null | undefined,
  asOf: Date = new Date(),
): boolean {
  const expiry = toTime(clearanceExpiry);
  if (expiry === null) return false;
  return expiry < asOf.getTime();
}

/** A plan is overdue once its next due date has passed. */
export function planOverdue(
  nextDue: string | Date | null | undefined,
  asOf: Date = new Date(),
): boolean {
  const due = toTime(nextDue);
  if (due === null) return false;
  return due < asOf.getTime();
}

/** Minutes between two sampling timestamps. */
export function durationFromWindow(window: SampleWindow): number {
  const start = toTime(window?.sampling_start);
  const end = toTime(window?.sampling_end);
  if (start === null || end === null) return 0;
  if (end <= start) return 0;
  return Math.round((end - start) / 60_000);
}

/**
 * Pump-flow / duration screening for a sample.
 *
 * `targetVolume` is the volume the pump should deliver given the configured
 * flow rate, so the implied minimum sampling duration is
 * `targetVolume / flowRate`. A sample collected in materially less time than
 * that means the pump under-delivered (flow fault); substantially more time
 * than needed is a duration/recording fault. Both invalidate the result but
 * they are reported separately because they need different corrective action.
 */
export function sampleValidity(
  durationMinutes: number,
  flowRate: number,
  targetVolume: number,
): SampleValidityResult {
  const duration = Number(durationMinutes);
  const flow = Number(flowRate);
  const volume = Number(targetVolume);
  if (!Number.isFinite(duration) || duration <= 0) {
    return {
      status: 'invalid_duration',
      valid: false,
      reason: 'Sampling duration must be greater than zero',
    };
  }
  if (!Number.isFinite(flow) || flow <= 0) {
    return {
      status: 'invalid_flow',
      valid: false,
      reason: 'Pump flow rate must be greater than zero',
    };
  }
  if (!Number.isFinite(volume) || volume <= 0) {
    return { status: 'valid', valid: true, reason: '' };
  }
  const expected = volume / flow;
  if (duration < expected * 0.9) {
    return {
      status: 'invalid_flow',
      valid: false,
      reason: `Collected for ${duration} min but the target volume needs at least ${round2(expected * 0.9)} min`,
    };
  }
  if (duration > expected * 1.1) {
    return {
      status: 'invalid_duration',
      valid: false,
      reason: `Collected for ${duration} min against a ${round2(expected)} min window`,
    };
  }
  return { status: 'valid', valid: true, reason: '' };
}

/** Mass (mg) collected for a given concentration (mg/m3) and sampled volume. */
export function dosimetryDose(
  concentration: number,
  flowRate: number,
  durationMinutes: number,
): number {
  const level = Number(concentration);
  const flow = Number(flowRate);
  const minutes = Number(durationMinutes);
  if (
    !Number.isFinite(level) ||
    !Number.isFinite(flow) ||
    !Number.isFinite(minutes)
  ) {
    return 0;
  }
  const volumeM3 = (flow * minutes) / 1000;
  return round2(Math.max(0, level * volumeM3));
}

/**
 * Similar-exposure-group (SEG) roll-up: the duration-weighted mean of the
 * group samples compared against the group's TLV-TWA, alongside the worst
 * individual reading so a single outlier cannot be averaged away.
 */
export function segGroupAverage(
  samples: ExposureSampleLike[],
  tlvTwa: number,
): SegGroupResult {
  // A reading without a usable sampling duration was never actually
  // integrated over time, so it is not a usable measurement: it must not
  // inflate `count`, and its value must not surface as `highest` when the
  // duration-weighted mean it is absent from says the group is compliant.
  const usable = (samples ?? []).filter((sample) => {
    const value = Number(sample?.value);
    const duration = Number(sample?.duration_minutes);
    return Number.isFinite(value) && value >= 0 && Number.isFinite(duration) && duration > 0;
  });
  const mean = timeWeightedAverage(usable);
  return {
    count: usable.length,
    ignored: (samples ?? []).length - usable.length,
    mean,
    highest: highestResult(usable),
    exposure_index: exposureIndex(mean, tlvTwa),
    exceeded: exposureIndex(mean, tlvTwa) >= 100,
  };
}

function toTime(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? time : null;
}

/** Whole days from `until` forward of `from`; negative when already past. */
export function daysUntil(
  until: string | Date | null | undefined,
  from: Date = new Date(),
): number {
  const target = toTime(until);
  if (target === null) return 0;
  return Math.ceil((target - from.getTime()) / DAY_MS);
}