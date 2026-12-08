// Minimal date-fns compatible surface used across the app (format, formatDistanceToNow).
// Implemented on Intl so no external dependency is required.

type DateLike = Date | number | string;

function toDate(d: DateLike): Date {
  if (d instanceof Date) return d;
  return new Date(d);
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0');
}

/**
 * Supports the common date-fns tokens used in this codebase:
 * yyyy, yy, MMMM, MMM, MM, M, dd, d, HH, H, hh, h, mm, m, ss, s, a, EEE, EEEE
 */
export function format(date: DateLike, fmt: string): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '';
  const hours24 = d.getHours();
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const ampm = hours24 < 12 ? 'AM' : 'PM';
  return fmt.replace(/yyyy|yy|MMMM|MMM|MM|M|dd|d|HH|H|hh|h|mm|m|ss|s|EEEE|EEE|a/g, (tok) => {
    switch (tok) {
      case 'yyyy': return String(d.getFullYear());
      case 'yy': return pad(d.getFullYear() % 100);
      case 'MMMM': return MONTHS_LONG[d.getMonth()];
      case 'MMM': return MONTHS_SHORT[d.getMonth()];
      case 'MM': return pad(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'dd': return pad(d.getDate());
      case 'd': return String(d.getDate());
      case 'HH': return pad(hours24);
      case 'H': return String(hours24);
      case 'hh': return pad(hours12);
      case 'h': return String(hours12);
      case 'mm': return pad(d.getMinutes());
      case 'm': return String(d.getMinutes());
      case 'ss': return pad(d.getSeconds());
      case 's': return String(d.getSeconds());
      case 'EEEE': return DAYS_SHORT[d.getDay()] + 'day';
      case 'EEE': return DAYS_SHORT[d.getDay()];
      case 'a': return ampm;
      default: return tok;
    }
  });
}

export function formatDistanceToNow(date: DateLike, options?: { addSuffix?: boolean }): string {
  const d = toDate(date);
  if (Number.isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const abs = Math.abs(diffMs);
  const suffix = options?.addSuffix ? (diffMs >= 0 ? ' ago' : ' from now') : '';
  if (abs < 45_000) return 'just now' + (options?.addSuffix ? (diffMs >= 0 ? ' ago' : ' from now') : '');
  const minutes = Math.round(abs / 60_000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}${suffix}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'}${suffix}`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'}${suffix}`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}${suffix}`;
  const years = Math.round(months / 12);
  return `${years} year${years === 1 ? '' : 's'}${suffix}`;
}

export function addDays(date: DateLike, amount: number): Date {
  const d = toDate(date);
  const next = new Date(d);
  next.setDate(next.getDate() + amount);
  return next;
}

export function subDays(date: DateLike, amount: number): Date {
  return addDays(date, -amount);
}

export function addMonths(date: DateLike, amount: number): Date {
  const d = toDate(date);
  const next = new Date(d);
  next.setMonth(next.getMonth() + amount);
  return next;
}

export function subMonths(date: DateLike, amount: number): Date {
  return addMonths(date, -amount);
}

export function differenceInDays(later: DateLike, earlier: DateLike): number {
  const a = toDate(later);
  const b = toDate(earlier);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.trunc((a.getTime() - b.getTime()) / MS_PER_DAY);
}

export function startOfDay(date: DateLike): Date {
  const d = toDate(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function endOfDay(date: DateLike): Date {
  const d = toDate(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function formatDistance(date: DateLike, base: DateLike, options?: { addSuffix?: boolean }): string {
  return formatDistanceToNow(date, options);
}

/** Parses an ISO-8601 date string into a Date. */
export function parseISO(value: string): Date {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date(NaN) : d;
}

/** Parses a date string using the same rules as the native Date constructor. */
export function parse(value: string, referenceDate?: DateLike): Date {
  const base = referenceDate ? toDate(referenceDate) : new Date();
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  // Fall back to the common `yyyy-MM-dd` shape interpreted in local time.
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), base.getHours(), base.getMinutes(), base.getSeconds(), base.getMilliseconds());
  }
  return new Date(NaN);
}

/** Returns true when the value represents a valid date. */
export function isValid(date: DateLike): boolean {
  return !Number.isNaN(toDate(date).getTime());
}

export default {
  format,
  formatDistanceToNow,
  formatDistance,
  parseISO,
  parse,
  isValid,
  addDays,
  subDays,
  addMonths,
  subMonths,
  differenceInDays,
  startOfDay,
  endOfDay,
};
