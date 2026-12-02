/**
 * Pure arithmetic for yard & dock scheduling. No Nest or TypeORM imports, so
 * dwell, slot fit, utilisation, occupancy and detention rules are testable
 * without a database.
 */

export type DwellBucket = 'under_30' | '30_to_60' | '60_to_120' | '120_to_240' | 'over_240';

export const DWELL_BUCKETS: DwellBucket[] = [
  'under_30',
  '30_to_60',
  '60_to_120',
  '120_to_240',
  'over_240',
];

export interface DetentionChargeInput {
  billable_hours: number;
  rate: number;
  minimum_hours: number;
}

export interface FreeTimeInput {
  free_time_hours: number;
  arrived_at: string | Date;
  as_of?: string | Date;
}

export interface SlotFitInput {
  /** Appointments already booked, with their own window bounds. */
  existing: Array<{ start: string | Date; end: string | Date }>;
  start: string | Date;
  end: string | Date;
}

const MINUTE_MS = 60_000;

/** Money rounded to two decimals; non-finite input collapses to 0. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Percentage rounded to two decimals; a zero/negative denominator is 0%. */
export function ratio(part: number, whole: number): number {
  const numerator = Math.max(0, Number(part) || 0);
  const denominator = Number(whole) || 0;
  if (denominator <= 0) return 0;
  return Math.min(100, round2((numerator / denominator) * 100));
}

/** Minutes elapsed between two instants; clamps negatives to zero. */
export function elapsedMinutes(from: string | Date, to: string | Date): number {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / MINUTE_MS));
}

/**
 * Dwell for one check-in. With no departure yet the elapsed time is measured
 * against `asOf` so a live trailer still reports a meaningful dwell.
 */
export function dwellMinutes(
  checkInAt: string | Date,
  checkOutAt?: string | Date | null,
  asOf: string | Date = new Date(),
): number {
  const started = new Date(checkInAt).getTime();
  if (!Number.isFinite(started)) return 0;
  const ended = checkOutAt ? new Date(checkOutAt).getTime() : new Date(asOf).getTime();
  if (!Number.isFinite(ended)) return 0;
  return Math.max(0, Math.round((ended - started) / MINUTE_MS));
}

/** Canonical dwell bucket for the standard 30/60/120/240 minute ladder. */
export function dwellBucket(minutes: number): DwellBucket {
  const value = Math.max(0, Number(minutes) || 0);
  if (value < 30) return 'under_30';
  if (value < 60) return '30_to_60';
  if (value < 120) return '60_to_120';
  if (value < 240) return '120_to_240';
  return 'over_240';
}

export interface FreeTimeResult {
  elapsed_hours: number;
  free_time_hours: number;
  remaining_hours: number;
  over_free_time: boolean;
}

/** Free time left on one trailer before detention starts accruing. */
export function freeTimeRemaining(input: FreeTimeInput): FreeTimeResult {
  const free = Math.max(0, Number(input.free_time_hours) || 0);
  const asOf = input.as_of ? new Date(input.as_of) : new Date();
  const minutes = elapsedMinutes(input.arrived_at, asOf);
  const elapsed = round2(minutes / 60);
  return {
    elapsed_hours: elapsed,
    free_time_hours: free,
    remaining_hours: round2(free - elapsed),
    over_free_time: elapsed > free,
  };
}

/**
 * Charge after applying the contractual minimum. Billable time below the
 * minimum still bills the minimum, and non-positive billable time bills zero.
 */
export function detentionCharge(input: DetentionChargeInput): number {
  const billable = Math.max(0, Number(input.billable_hours) || 0);
  const rate = Math.max(0, Number(input.rate) || 0);
  const minimum = Math.max(0, Number(input.minimum_hours) || 0);
  if (billable <= 0) return 0;
  const chargedHours = Math.max(billable, minimum);
  return round2(chargedHours * rate);
}

/**
 * Whether a requested window is free of overlap. Two windows conflict only
 * when they strictly overlap; a zero-length existing window never conflicts.
 */
export function appointmentSlotFit(input: SlotFitInput): boolean {
  const start = new Date(input.start).getTime();
  const end = new Date(input.end).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  for (const item of input.existing ?? []) {
    const existingStart = new Date(item.start).getTime();
    const existingEnd = new Date(item.end).getTime();
    if (!Number.isFinite(existingStart) || !Number.isFinite(existingEnd)) continue;
    if (existingEnd <= existingStart) continue;
    if (start < existingEnd && end > existingStart) return false;
  }
  return true;
}

/** Percentage of scheduled door time actually occupied. */
export function doorUtilization(
  occupiedMinutes: number,
  scheduledMinutes: number,
): number {
  return ratio(occupiedMinutes, scheduledMinutes);
}

/** Percentage of yard spots currently occupied. */
export function yardOccupancy(occupiedSpots: number, totalSpots: number): number {
  return ratio(occupiedSpots, totalSpots);
}

/** Percentage of appointments that ended in a no-show. */
export function noShowRate(noShowCount: number, totalAppointments: number): number {
  return ratio(noShowCount, totalAppointments);
}

/** Mean dwell of a set of stays; an empty set averages zero. */
export function averageDwell(dwells: number[]): number {
  if (!Array.isArray(dwells) || dwells.length === 0) return 0;
  const total = dwells.reduce(
    (sum, value) => sum + Math.max(0, Number(value) || 0),
    0,
  );
  return round2(total / dwells.length);
}

export interface DetentionEventLike {
  amount: number;
  status: string;
  billable_hours?: number;
}

export interface DetentionExposure {
  event_count: number;
  billable_hours: number;
  total_exposure: number;
  pending_exposure: number;
  approved_exposure: number;
  invoiced_exposure: number;
  disputed_exposure: number;
  waived_exposure: number;
  paid_exposure: number;
}

/**
 * Roll detention events into an exposure summary. Exposures are grouped by
 * lifecycle status so finance can separate accrued-but-unbilled money from
 * waived or already settled amounts.
 */
export function detentionExposure(
  events: DetentionEventLike[],
): DetentionExposure {
  const summary: DetentionExposure = {
    event_count: 0,
    billable_hours: 0,
    total_exposure: 0,
    pending_exposure: 0,
    approved_exposure: 0,
    invoiced_exposure: 0,
    disputed_exposure: 0,
    waived_exposure: 0,
    paid_exposure: 0,
  };
  for (const event of events ?? []) {
    const amount = Math.max(0, Number(event.amount) || 0);
    const hours = Math.max(0, Number(event.billable_hours) || 0);
    summary.event_count += 1;
    summary.billable_hours = round2(summary.billable_hours + hours);
    summary.total_exposure = round2(summary.total_exposure + amount);
    if (event.status === 'pending') {
      summary.pending_exposure = round2(summary.pending_exposure + amount);
    } else if (event.status === 'approved') {
      summary.approved_exposure = round2(summary.approved_exposure + amount);
    } else if (event.status === 'invoiced') {
      summary.invoiced_exposure = round2(summary.invoiced_exposure + amount);
    } else if (event.status === 'disputed') {
      summary.disputed_exposure = round2(summary.disputed_exposure + amount);
    } else if (event.status === 'waived') {
      summary.waived_exposure = round2(summary.waived_exposure + amount);
    } else if (event.status === 'paid') {
      summary.paid_exposure = round2(summary.paid_exposure + amount);
    }
  }
  return summary;
}