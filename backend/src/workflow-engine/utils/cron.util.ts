/**
 * Minimal, dependency free cron support for workflow schedules.
 *
 * Supports the standard five field syntax:
 *   minute hour day-of-month month day-of-week
 *
 * Each field accepts `*`, a value, a list (`1,2`), a range (`1-5`) and a
 * step (for example every 5 minutes written as `*` slash `5`). Day-of-week
 * accepts 0-7 with 0 and 7 meaning Sunday. Times are evaluated in UTC so the
 * calculation is deterministic and independent of the server timezone.
 */

export class CronExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CronExpressionError';
  }
}

const FIELDS: Array<{ name: string; min: number; max: number }> = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 7 },
];

function parseField(
  raw: string,
  field: { name: string; min: number; max: number },
): Set<number> {
  const values = new Set<number>();

  for (const part of raw.split(',')) {
    const token = part.trim();
    if (token === '') {
      throw new CronExpressionError(`Empty ${field.name} field`);
    }

    const [rangePart, stepPart] = token.split('/');
    const step = stepPart === undefined ? 1 : Number(stepPart);
    if (!Number.isInteger(step) || step <= 0) {
      throw new CronExpressionError(
        `Invalid step "${stepPart}" in ${field.name} field`,
      );
    }

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = field.min;
      end = field.max;
    } else if (rangePart.includes('-')) {
      const [from, to] = rangePart.split('-');
      start = Number(from);
      end = Number(to);
    } else {
      start = Number(rangePart);
      end = stepPart === undefined ? start : field.max;
    }

    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      throw new CronExpressionError(`Invalid ${field.name} field "${raw}"`);
    }
    if (start < field.min || end > field.max || start > end) {
      throw new CronExpressionError(
        `${field.name} field "${raw}" is out of range (${field.min}-${field.max})`,
      );
    }

    for (let value = start; value <= end; value += step) {
      values.add(field.name === 'day of week' && value === 7 ? 0 : value);
    }
  }

  if (values.size === 0) {
    throw new CronExpressionError(`${field.name} field "${raw}" matches nothing`);
  }
  return values;
}

export interface CronSchedule {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  /** True when both day fields were restricted (cron's OR semantics). */
  dayRestricted: boolean;
}

/** Parses a cron expression into its field sets. */
export function parseCronExpression(expression: string): CronSchedule {
  if (typeof expression !== 'string' || expression.trim() === '') {
    throw new CronExpressionError('cron expression is required');
  }

  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new CronExpressionError(
      'cron expression must have exactly 5 fields (minute hour day-of-month month day-of-week)',
    );
  }

  return {
    minutes: parseField(parts[0], FIELDS[0]),
    hours: parseField(parts[1], FIELDS[1]),
    daysOfMonth: parseField(parts[2], FIELDS[2]),
    months: parseField(parts[3], FIELDS[3]),
    daysOfWeek: parseField(parts[4], FIELDS[4]),
    dayRestricted: parts[2].trim() !== '*' && parts[4].trim() !== '*',
  };
}

/** Validates a cron expression, returning true when it can be parsed. */
export function isValidCronExpression(expression: string): boolean {
  try {
    parseCronExpression(expression);
    return true;
  } catch {
    return false;
  }
}

function matchesDate(schedule: CronSchedule, date: Date): boolean {
  if (!schedule.months.has(date.getUTCMonth() + 1)) return false;

  const dayOfMonth = date.getUTCDate();
  const dayOfWeek = date.getUTCDay();

  if (schedule.dayRestricted) {
    return (
      schedule.daysOfMonth.has(dayOfMonth) ||
      schedule.daysOfWeek.has(dayOfWeek)
    );
  }
  return schedule.daysOfMonth.has(dayOfMonth);
}

/**
 * Returns the next moment (minute precision, UTC) at which the expression
 * fires, strictly after `from`. Returns `null` when nothing matches within
 * the next five years (for example `0 0 30 2 *`).
 */
export function getNextCronRun(
  expression: string,
  from: Date = new Date(),
): Date | null {
  const schedule = parseCronExpression(expression);
  const cursor = new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      from.getUTCDate(),
      from.getUTCHours(),
      from.getUTCMinutes(),
      0,
      0,
    ),
  );
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  const limit = new Date(cursor.getTime());
  limit.setUTCFullYear(limit.getUTCFullYear() + 5);

  while (cursor.getTime() <= limit.getTime()) {
    if (
      schedule.hours.has(cursor.getUTCHours()) &&
      schedule.minutes.has(cursor.getUTCMinutes()) &&
      matchesDate(schedule, cursor)
    ) {
      return cursor;
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }

  return null;
}
