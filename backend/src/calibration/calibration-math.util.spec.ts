import {
  adjustInterval,
  computeNextDue,
  computeTur,
  deviation,
  driftTrend,
  dueStatus,
  evaluateAsFound,
  guardBandLimit,
  isOutOfTolerance,
  parseCalPoints,
  recallWindow,
  summarizeInstruments,
  toleranceForPoint,
  turVerdict,
} from './calibration-math.util';

describe('calibration-math.util', () => {
  describe('toleranceForPoint', () => {
    it('prefers an explicit point tolerance', () => {
      expect(toleranceForPoint({ reference: 100, tolerance: 0.5 }, 5, 1)).toBe(0.5);
    });
    it('takes the tighter of pct and absolute', () => {
      // 1% of 100 = 1, absolute 0.2 -> 0.2 governs
      expect(toleranceForPoint({ reference: 100 }, 1, 0.2)).toBe(0.2);
      // 1% of 10 = 0.1 < absolute 0.5
      expect(toleranceForPoint({ reference: 10 }, 1, 0.5)).toBeCloseTo(0.1);
    });
    it('returns null when nothing is configured', () => {
      expect(toleranceForPoint({ reference: 10 }, null, null)).toBeNull();
    });
  });

  describe('deviation / isOutOfTolerance', () => {
    it('computes signed deviation', () => {
      expect(deviation(10, 10.3)).toBeCloseTo(0.3);
      expect(deviation(10, null)).toBeNull();
    });
    it('flags OOT only beyond tolerance', () => {
      expect(isOutOfTolerance(0.3, 0.5)).toBe(false);
      expect(isOutOfTolerance(0.5, 0.5)).toBe(false); // exactly at limit is conforming
      expect(isOutOfTolerance(0.51, 0.5)).toBe(true);
      expect(isOutOfTolerance(null, 0.5)).toBe(false);
    });
  });

  describe('TUR / guard band', () => {
    it('computes TUR and verdicts', () => {
      expect(computeTur(2, 0.5)).toBe(4);
      expect(turVerdict(4)).toBe('ok');
      expect(turVerdict(2)).toBe('guard_band');
      expect(turVerdict(0.5)).toBe('unreliable');
      expect(turVerdict(null)).toBe('unknown');
      expect(computeTur(2, 0)).toBeNull();
    });
    it('guard band shrinks the acceptance limit, floored at zero', () => {
      expect(guardBandLimit(1, 0.2)).toBeCloseTo(0.8);
      expect(guardBandLimit(0.1, 0.5)).toBe(0);
    });
  });

  describe('evaluateAsFound', () => {
    it('detects the worst point and OOT flag', () => {
      const res = evaluateAsFound(
        [
          { reference: 10, as_found: 10.1 },
          { reference: 100, as_found: 100.9 },
        ],
        1,
        null,
      );
      // 1% of 10 = 0.1 tolerance vs deviation 0.1 (at limit, conforming);
      // 1% of 100 = 1 vs deviation 0.9 (conforming) -> not OOT.
      expect(res.oot).toBe(false);
      expect(res.max_deviation).toBeCloseTo(0.9);
    });
    it('computes max deviation pct correctly', () => {
      const res = evaluateAsFound(
        [
          { reference: 10, as_found: 10.2 }, // 2%
          { reference: 100, as_found: 100.5 }, // 0.5%
        ],
        1,
        null,
      );
      expect(res.oot).toBe(true);
      expect(res.max_deviation).toBeCloseTo(0.2);
      expect(res.max_deviation_pct).toBeCloseTo(2);
      expect(res.worst_point?.reference).toBe(10);
    });
    it('passes when all points conform', () => {
      const res = evaluateAsFound([{ reference: 50, as_found: 50.1 }], 1, null);
      expect(res.oot).toBe(false);
    });
  });

  describe('computeNextDue / dueStatus', () => {
    it('adds calendar days', () => {
      const d = computeNextDue(new Date('2026-01-31T00:00:00Z'), 30);
      expect(d.toISOString()).toBe('2026-03-02T00:00:00.000Z');
    });
    it('classifies due status', () => {
      const today = new Date('2026-06-15T00:00:00Z');
      expect(dueStatus(new Date('2026-06-10T00:00:00Z'), today)).toBe('overdue');
      expect(dueStatus(new Date('2026-06-20T00:00:00Z'), today)).toBe('due_soon');
      expect(dueStatus(new Date('2026-08-20T00:00:00Z'), today)).toBe('on_track');
      expect(dueStatus(null, today)).toBe('not_scheduled');
    });
  });

  describe('driftTrend', () => {
    it('returns null with fewer than 2 points', () => {
      expect(driftTrend([{ performed_date: new Date(), max_deviation_pct: 10 }]).slope_per_day).toBeNull();
    });
    it('computes a positive slope per day', () => {
      const day = 24 * 60 * 60 * 1000;
      const t0 = new Date('2026-01-01T00:00:00Z').getTime();
      const res = driftTrend([
        { performed_date: new Date(t0), max_deviation_pct: 10 },
        { performed_date: new Date(t0 + 100 * day), max_deviation_pct: 20 },
      ]);
      expect(res.slope_per_day).toBeCloseTo(0.1, 8);
      expect(res.points).toBe(2);
    });
  });

  describe('adjustInterval', () => {
    it('shortens on OOT', () => {
      const r = adjustInterval(365, 'A', [{ result: 'fail', oot: true }], null);
      expect(r.interval_days).toBe(Math.max(30, Math.round(365 * 0.75)));
      expect(r.reason).toMatch(/shortened/);
    });
    it('never lengthens a class A instrument', () => {
      const r = adjustInterval(365, 'A', [
        { result: 'pass', oot: false },
        { result: 'pass', oot: false },
        { result: 'pass', oot: false },
      ], null);
      expect(r.interval_days).toBe(365);
    });
    it('lengthens a stable class B/C instrument by 10% capped at configured', () => {
      const r = adjustInterval(100, 'C', [
        { result: 'pass', oot: false },
        { result: 'pass', oot: false },
        { result: 'pass', oot: false },
      ], null);
      expect(r.interval_days).toBe(110);
      const r2 = adjustInterval(100, 'C', Array.from({ length: 6 }, () => ({ result: 'pass' as const, oot: false })), null, 100);
      expect(r2.interval_days).toBe(100); // cap at configured
    });
    it('shortens on adverse drift even without OOT', () => {
      const r = adjustInterval(200, 'B', [{ result: 'pass', oot: false }], 0.2);
      expect(r.interval_days).toBe(Math.max(30, Math.round(200 * 0.75)));
    });
  });

  describe('recallWindow', () => {
    it('computes days between last good and detection', () => {
      const w = recallWindow(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-31T00:00:00Z'));
      expect(w.days).toBe(30);
      expect(w.from?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    });
    it('handles missing last-good', () => {
      expect(recallWindow(null, new Date()).days).toBeNull();
    });
  });

  describe('summarizeInstruments', () => {
    it('counts statuses and due buckets', () => {
      const today = new Date('2026-06-15T00:00:00Z');
      const s = summarizeInstruments(
        [
          { status: 'active', next_due_date: new Date('2026-06-01T00:00:00Z') },
          { status: 'active', next_due_date: new Date('2026-06-20T00:00:00Z') },
          { status: 'quarantined', next_due_date: null },
          { status: 'retired', next_due_date: new Date('2027-01-01T00:00:00Z') },
        ],
        today,
      );
      expect(s.total).toBe(4);
      expect(s.active).toBe(2);
      expect(s.quarantined).toBe(1);
      expect(s.retired).toBe(1);
      expect(s.overdue).toBe(1);
      expect(s.due_soon).toBe(1);
      expect(s.on_track).toBe(1);
      expect(s.not_scheduled).toBe(1);
    });
  });

  describe('parseCalPoints', () => {
    it('parses valid points', () => {
      const pts = parseCalPoints([{ reference: 10, as_found: '10.1', as_left: 10 }]);
      expect(pts).toHaveLength(1);
      expect(pts[0].as_found).toBeCloseTo(10.1);
    });
    it('rejects bad input', () => {
      expect(() => parseCalPoints('nope')).toThrow();
      expect(() => parseCalPoints([{ reference: 'x' }])).toThrow();
      expect(() => parseCalPoints(Array.from({ length: 51 }, (_, i) => ({ reference: i })))).toThrow();
    });
  });
});
