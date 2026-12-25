import { ScheduleFrequency } from './entities/operation-schedule.entity';

const DAY = 86400000;

function monthAt(base: Date, offset: number, anchorDay: number): Date {
  const month = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1,
    base.getUTCHours(), base.getUTCMinutes(), base.getUTCSeconds(), base.getUTCMilliseconds()));
  const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  month.setUTCDate(Math.min(anchorDay, last));
  return month;
}

/** Return the latest due occurrence and the first future occurrence, in UTC. */
export function dueScheduleWindow(next: Date, frequency: ScheduleFrequency, anchorDay: number, now: Date) {
  if (next.getTime() > now.getTime()) return null;
  if (frequency !== 'monthly') {
    const period = (frequency === 'weekly' ? 7 : 1) * DAY;
    const skipped = Math.floor((now.getTime() - next.getTime()) / period);
    const scheduled = new Date(next.getTime() + skipped * period);
    return { scheduled, next: new Date(scheduled.getTime() + period), skipped };
  }
  let skipped = (now.getUTCFullYear() - next.getUTCFullYear()) * 12 + now.getUTCMonth() - next.getUTCMonth();
  if (monthAt(next, skipped, anchorDay).getTime() > now.getTime()) skipped--;
  skipped = Math.max(0, skipped);
  return { scheduled: monthAt(next, skipped, anchorDay), next: monthAt(next, skipped + 1, anchorDay), skipped };
}
