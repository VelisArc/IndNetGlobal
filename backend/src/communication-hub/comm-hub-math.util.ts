/**
 * Pure helpers for the Communication Hub: business-hours SLA arithmetic,
 * priority ranking, handle normalisation and contact engagement scoring.
 *
 * Everything here is side-effect free so the behaviour is unit-testable
 * without a database or Nest context.
 */

export const COMM_PRIORITY_RANK: Record<string, number> = {
  low: 0,
  normal: 1,
  high: 2,
  urgent: 3,
};

export interface BusinessWindow {
  /** Hour of day the service window opens (0-23). */
  windowStartHour: number;
  /** Hour of day the service window closes (0-23, exclusive). */
  windowEndHour: number;
  /** ISO weekday bitmask: bit 1 = Monday .. bit 7 = Sunday. */
  windowDaysMask: number;
}

export const COMM_PRIORITY_ORDER = ['low', 'normal', 'high', 'urgent'] as const;

/**
 * Number of business minutes between two instants inside the given window.
 * Minutes outside the window or on non-working days do not count.
 */
export function businessMinutesBetween(
  from: Date,
  to: Date,
  window: BusinessWindow,
): number {
  if (!(to.getTime() > from.getTime())) return 0;

  const start = clampWindow(window);
  let cursor = alignToWindow(from, start);
  let total = 0;

  // Walk day by day; each iteration adds the opened minutes of that day.
  for (let guard = 0; guard < 4000 && cursor.getTime() < to.getTime(); guard++) {
    if (!isWorkingDay(cursor, start.windowDaysMask)) {
      cursor = nextDayStart(cursor, start.windowStartHour);
      continue;
    }

    const dayOpen = atHour(cursor, start.windowStartHour);
    const dayClose = atHour(cursor, start.windowEndHour);
    const effectiveOpen = dayOpen.getTime() > from.getTime() ? dayOpen : from;
    const effectiveClose = dayClose.getTime() < to.getTime() ? dayClose : to;

    if (effectiveClose.getTime() > effectiveOpen.getTime()) {
      total += (effectiveClose.getTime() - effectiveOpen.getTime()) / 60000;
    }

    if (dayClose.getTime() >= to.getTime()) break;
    cursor = nextDayStart(cursor, start.windowStartHour);
  }

  return Math.round(total);
}

/**
 * The instant a first response becomes overdue when `minutes` of business
 * time are allowed from `startedAt`.
 */
export function addBusinessMinutes(
  startedAt: Date,
  minutes: number,
  window: BusinessWindow,
): Date {
  const start = clampWindow(window);
  if (minutes <= 0) return new Date(startedAt.getTime());

  let remaining = minutes;
  let cursor = alignToWindow(startedAt, start);

  for (let guard = 0; guard < 4000 && remaining > 0; guard++) {
    if (!isWorkingDay(cursor, start.windowDaysMask)) {
      cursor = nextDayStart(cursor, start.windowStartHour);
      continue;
    }

    const dayOpen = atHour(cursor, start.windowStartHour);
    const dayClose = atHour(cursor, start.windowEndHour);
    const effectiveOpen = dayOpen.getTime() > cursor.getTime() ? dayOpen : cursor;

    if (effectiveOpen.getTime() >= dayClose.getTime()) {
      cursor = nextDayStart(cursor, start.windowStartHour);
      continue;
    }

    const available = (dayClose.getTime() - effectiveOpen.getTime()) / 60000;
    if (remaining <= available) {
      return new Date(effectiveOpen.getTime() + remaining * 60000);
    }

    remaining -= available;
    cursor = nextDayStart(cursor, start.windowStartHour);
  }

  // Fallback for absurd windows: calendar time.
  return new Date(startedAt.getTime() + minutes * 60000);
}

/** True when `now` sits after the SLA deadline. */
export function isSlaBreached(dueAt: Date | null | undefined, now: Date): boolean {
  if (!dueAt) return false;
  return now.getTime() > new Date(dueAt).getTime();
}

/**
 * Deterministic 0-100 relationship strength derived from observable facts.
 * Neutral contacts start at 50; volume and speed raise it, breaches lower it.
 */
export function computeEngagementScore(input: {
  conversationCount: number;
  openConversations: number;
  slaBreaches: number;
  avgFirstResponseMinutes: number | null;
  targetFirstResponseMinutes: number;
}): number {
  const volume = Math.min(30, input.conversationCount * 2);
  let score = 50 + volume;

  if (input.openConversations === 0 && input.conversationCount > 0) score += 5;
  if (input.avgFirstResponseMinutes !== null && input.avgFirstResponseMinutes >= 0) {
    if (input.avgFirstResponseMinutes <= input.targetFirstResponseMinutes * 0.5) {
      score += 15;
    } else if (input.avgFirstResponseMinutes <= input.targetFirstResponseMinutes) {
      score += 8;
    }
  }
  score -= Math.min(25, input.slaBreaches * 3);

  return Math.max(0, Math.min(100, Math.round(score)));
}

/** Normalise an inbound handle for identity resolution. */
export function normaliseHandle(
  channelType: string,
  handle: string,
): string {
  const raw = String(handle || '').trim().toLowerCase();
  if (!raw) return '';
  if (channelType === 'email') return raw;
  if (channelType === 'sms' || channelType === 'whatsapp' || channelType === 'voice') {
    const digits = raw.replace(/[^\d+]/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }
  return raw;
}

/** Stable human-readable conversation number: CN-<base36 date>-<sequence>. */
export function buildConversationNumber(sequence: number, now: Date): string {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const seq = String(Math.max(1, sequence)).padStart(4, '0');
  return `CN-${stamp}-${seq}`;
}

/** Priority rank helper used to sort backlogs. */
export function priorityRank(priority: string): number {
  return COMM_PRIORITY_RANK[priority] ?? COMM_PRIORITY_RANK.normal;
}

function clampWindow(window: BusinessWindow): BusinessWindow {
  const windowStartHour = clampHour(window.windowStartHour, 9);
  let windowEndHour = clampHour(window.windowEndHour, 17);
  if (windowEndHour <= windowStartHour) windowEndHour = windowStartHour + 1;
  return {
    windowStartHour,
    windowEndHour,
    windowDaysMask: window.windowDaysMask > 0 ? window.windowDaysMask : 31,
  };
}

function clampHour(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  const hour = Math.floor(value);
  if (hour < 0 || hour > 23) return fallback;
  return hour;
}

function alignToWindow(from: Date, window: BusinessWindow): Date {
  const open = atHour(from, window.windowStartHour);
  const close = atHour(from, window.windowEndHour);
  if (isWorkingDay(from, window.windowDaysMask) && from.getTime() < open.getTime()) {
    return open;
  }
  if (!isWorkingDay(from, window.windowDaysMask) || from.getTime() >= close.getTime()) {
    return nextDayStart(from, window.windowStartHour);
  }
  return new Date(from.getTime());
}

function isWorkingDay(date: Date, daysMask: number): boolean {
  const isoDay = date.getDay() === 0 ? 7 : date.getDay();
  const bit = 1 << (isoDay - 1);
  return (daysMask & bit) !== 0;
}

function nextDayStart(date: Date, windowStartHour: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + 1);
  return atHour(next, windowStartHour);
}

function atHour(date: Date, hour: number): Date {
  const copy = new Date(date.getTime());
  copy.setHours(hour, 0, 0, 0);
  return copy;
}