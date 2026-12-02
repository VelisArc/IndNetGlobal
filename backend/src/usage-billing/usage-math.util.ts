/** Pure usage-metering math: windows, aggregation, quota, rating, dedup. */

export function round2(value: number): number {
  const rounded = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  return value < 0 ? -rounded : rounded;
}

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export interface BillingWindow {
  start: Date;
  end: Date; // exclusive
  label: string;
}

/** UTC billing window containing `date`. */
export function billingWindow(
  date: Date | string,
  period: 'daily' | 'weekly' | 'monthly' = 'monthly',
): BillingWindow {
  const d = typeof date === 'string' ? new Date(date) : new Date(date.getTime());
  if (!Number.isFinite(d.getTime())) throw new Error('Invalid date');
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  if (period === 'daily') {
    const start = new Date(Date.UTC(year, month, day));
    return {
      start,
      end: new Date(Date.UTC(year, month, day + 1)),
      label: start.toISOString().slice(0, 10),
    };
  }
  if (period === 'weekly') {
    const weekday = (d.getUTCDay() + 6) % 7;
    const start = new Date(Date.UTC(year, month, day - weekday));
    return {
      start,
      end: new Date(start.getTime() + 7 * 86_400_000),
      label: `${start.toISOString().slice(0, 10)}..${end(start).slice(0, 10)}`,
    };
  }
  const start = new Date(Date.UTC(year, month, 1));
  return {
    start,
    end: new Date(Date.UTC(year, month + 1, 1)),
    label: `${year}-${String(month + 1).padStart(2, '0')}`,
  };
}

function end(start: Date): string {
  return new Date(start.getTime() + 7 * 86_400_000).toISOString();
}

export function aggregate(
  strategy: 'sum' | 'count' | 'max' | 'last' | 'unique_count',
  values: number[],
): number {
  if (values.length === 0) return 0;
  switch (strategy) {
    case 'sum':
      return round4(values.reduce((s, v) => s + v, 0));
    case 'count':
      return values.length;
    case 'max':
      return round4(Math.max(...values));
    case 'last':
      return round4(values[values.length - 1]);
    case 'unique_count':
      return new Set(values.map((v) => String(v))).size;
    default:
      return 0;
  }
}

export function overage(total: number, quota: number): number {
  return round4(Math.max(0, total - quota));
}

export function rate(quantity: number, unitPrice: number): number {
  return round2(round4(quantity) * unitPrice);
}

export function dedupeEvents<T extends { event_id: string }>(events: T[]): {
  unique: T[];
  duplicates: number;
} {
  const seen = new Set<string>();
  const unique: T[] = [];
  let duplicates = 0;
  for (const event of events) {
    if (seen.has(event.event_id)) {
      duplicates += 1;
      continue;
    }
    seen.add(event.event_id);
    unique.push(event);
  }
  return { unique, duplicates };
}

export interface UsageEventLike {
  occurred_at: Date;
  quantity: number;
  metadata?: Record<string, any> | null;
}

export function eventsInWindow<T extends UsageEventLike>(
  events: T[],
  start: Date,
  end: Date,
): T[] {
  return events.filter((e) => {
    const time = new Date(e.occurred_at).getTime();
    return time >= start.getTime() && time < end.getTime();
  });
}

export function eventValue(
  event: UsageEventLike,
  strategy: 'sum' | 'count' | 'max' | 'last' | 'unique_count',
  metadataField?: string,
): number {
  if (strategy === 'count') return 1;
  if (metadataField && event.metadata && event.metadata[metadataField] !== undefined) {
    const value = Number(event.metadata[metadataField]);
    if (Number.isFinite(value)) return value;
  }
  return Number(event.quantity);
}

export interface MeterSummary {
  meter_code: string;
  total: number;
  quota: number;
  remaining: number;
  overage: number;
  amount: number;
}

export function summarizeMeter(
  meter: { meter_code: string; quota_per_period: number; unit_price: number },
  total: number,
): MeterSummary {
  return {
    meter_code: meter.meter_code,
    total: round4(total),
    quota: round4(meter.quota_per_period),
    remaining: round4(Math.max(0, meter.quota_per_period - total)),
    overage: overage(total, meter.quota_per_period),
    amount: rate(overage(total, meter.quota_per_period), meter.unit_price),
  };
}
