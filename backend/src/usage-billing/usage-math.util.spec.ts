import {
  aggregate, billingWindow, dedupeEvents, eventValue, eventsInWindow,
  overage, rate, summarizeMeter,
} from './usage-math.util';

describe('usage-math.util', () => {
  it('billingWindow computes UTC month boundaries', () => {
    const w = billingWindow('2026-11-17T05:00:00Z', 'monthly');
    expect(w.label).toBe('2026-11');
    expect(w.start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('billingWindow computes daily and weekly (Monday) boundaries', () => {
    expect(billingWindow('2026-11-17T23:00:00Z', 'daily').label).toBe('2026-11-17');
    const weekly = billingWindow('2026-11-18T12:00:00Z', 'weekly');
    expect(weekly.start.toISOString()).toBe('2026-11-16T00:00:00.000Z');
    expect(weekly.end.toISOString()).toBe('2026-11-23T00:00:00.000Z');
    expect(() => billingWindow('bad')).toThrow('Invalid date');
  });

  it('aggregate supports every strategy', () => {
    expect(aggregate('sum', [1, 2, 3.5])).toBe(6.5);
    expect(aggregate('count', [1, 2, 3])).toBe(3);
    expect(aggregate('max', [1, 9, 3])).toBe(9);
    expect(aggregate('last', [1, 9, 3])).toBe(3);
    expect(aggregate('unique_count', [1, 1, 2, '2'])).toBe(2);
    expect(aggregate('sum', [])).toBe(0);
  });

  it('overage and rate handle quotas and rounding', () => {
    expect(overage(1200, 1000)).toBe(200);
    expect(overage(800, 1000)).toBe(0);
    expect(rate(200, 1.5)).toBe(300);
    expect(rate(1.005, 1)).toBe(1.01);
  });

  it('dedupeEvents keeps the first occurrence', () => {
    const r = dedupeEvents([
      { event_id: 'a', quantity: 1 },
      { event_id: 'a', quantity: 2 },
      { event_id: 'b', quantity: 3 },
    ]);
    expect(r.unique.map((e) => e.quantity)).toEqual([1, 3]);
    expect(r.duplicates).toBe(1);
  });

  it('eventsInWindow uses half-open interval', () => {
    const events = [
      { occurred_at: new Date('2026-10-31T23:59:59Z'), quantity: 1 },
      { occurred_at: new Date('2026-11-01T00:00:00Z'), quantity: 2 },
      { occurred_at: new Date('2026-11-30T10:00:00Z'), quantity: 3 },
      { occurred_at: new Date('2026-12-01T00:00:00Z'), quantity: 4 },
    ];
    const w = billingWindow('2026-11-15T00:00:00Z');
    expect(eventsInWindow(events, w.start, w.end).map((e) => e.quantity)).toEqual([2, 3]);
  });

  it('eventValue respects metadata overrides and count strategy', () => {
    const e = { occurred_at: new Date(), quantity: 5, metadata: { bytes: 12 } };
    expect(eventValue(e, 'sum')).toBe(5);
    expect(eventValue(e, 'sum', 'bytes')).toBe(12);
    expect(eventValue(e, 'count')).toBe(1);
  });

  it('summarizeMeter reports quota headroom and billable amount', () => {
    const s = summarizeMeter(
      { meter_code: 'API', quota_per_period: 1000, unit_price: 0.5 },
      1250,
    );
    expect(s.remaining).toBe(0);
    expect(s.overage).toBe(250);
    expect(s.amount).toBe(125);
  });
});
