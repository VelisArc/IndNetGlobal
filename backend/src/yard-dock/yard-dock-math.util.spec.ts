import {
  appointmentSlotFit,
  averageDwell,
  detentionCharge,
  detentionExposure,
  doorUtilization,
  dwellBucket,
  dwellMinutes,
  elapsedMinutes,
  freeTimeRemaining,
  noShowRate,
  ratio,
  round2,
  yardOccupancy,
} from './yard-dock-math.util';

describe('yard-dock-math.util', () => {
  describe('round2', () => {
    it('rounds to two decimals and collapses non-finite input', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(2.34456)).toBe(2.34);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('ratio', () => {
    it('computes a percentage and guards a zero denominator', () => {
      expect(ratio(1, 4)).toBe(25);
      expect(ratio(3, 0)).toBe(0);
      expect(ratio(-5, 10)).toBe(0);
      expect(ratio(1, 3)).toBe(33.33);
    });
  });

  describe('elapsedMinutes', () => {
    it('measures whole minutes and clamps reversed instants', () => {
      const from = new Date('2026-12-18T08:00:00.000Z');
      const to = new Date('2026-12-18T09:45:00.000Z');
      expect(elapsedMinutes(from, to)).toBe(105);
      expect(elapsedMinutes(to, from)).toBe(0);
    });

    it('returns zero for unparsable instants', () => {
      expect(elapsedMinutes('not-a-date', new Date())).toBe(0);
    });
  });

  describe('dwellMinutes', () => {
    it('measures the closed window when the trailer departed', () => {
      const start = new Date('2026-12-18T06:00:00.000Z');
      const end = new Date('2026-12-18T08:30:00.000Z');
      expect(dwellMinutes(start, end)).toBe(150);
      expect(dwellMinutes('2026-12-18T06:00:00.000Z', end)).toBe(150);
    });

    it('measures against now while the trailer is still in the yard', () => {
      const asOf = new Date('2026-12-18T12:00:00.000Z');
      expect(dwellMinutes('2026-12-18T11:10:00.000Z', null, asOf)).toBe(50);
      expect(dwellMinutes('2026-12-18T11:10:00.000Z', undefined, asOf)).toBe(50);
    });

    it('never returns a negative dwell', () => {
      expect(dwellMinutes('2026-12-18T10:00:00.000Z', '2026-12-18T09:00:00.000Z')).toBe(0);
    });
  });

  describe('dwellBucket', () => {
    it('maps each boundary onto the standard ladder', () => {
      expect(dwellBucket(0)).toBe('under_30');
      expect(dwellBucket(29)).toBe('under_30');
      expect(dwellBucket(30)).toBe('30_to_60');
      expect(dwellBucket(59)).toBe('30_to_60');
      expect(dwellBucket(60)).toBe('60_to_120');
      expect(dwellBucket(119)).toBe('60_to_120');
      expect(dwellBucket(120)).toBe('120_to_240');
      expect(dwellBucket(239)).toBe('120_to_240');
      expect(dwellBucket(240)).toBe('over_240');
      expect(dwellBucket(1000)).toBe('over_240');
    });

    it('clamps negative and non-numeric input', () => {
      expect(dwellBucket(-15)).toBe('under_30');
      expect(dwellBucket(Number.NaN)).toBe('under_30');
    });
  });

  describe('freeTimeRemaining', () => {
    it('reports the remaining free time before the cutoff', () => {
      const result = freeTimeRemaining({
        free_time_hours: 4,
        arrived_at: '2026-12-18T08:00:00.000Z',
        as_of: '2026-12-18T10:00:00.000Z',
      });
      expect(result.elapsed_hours).toBe(2);
      expect(result.remaining_hours).toBe(2);
      expect(result.over_free_time).toBe(false);
    });

    it('flags the overrun once free time is exhausted', () => {
      const result = freeTimeRemaining({
        free_time_hours: 2,
        arrived_at: '2026-12-18T08:00:00.000Z',
        as_of: '2026-12-18T11:30:00.000Z',
      });
      expect(result.remaining_hours).toBe(-1.5);
      expect(result.over_free_time).toBe(true);
    });

    it('treats a missing free time as zero', () => {
      const result = freeTimeRemaining({
        free_time_hours: 0,
        arrived_at: '2026-12-18T08:00:00.000Z',
        as_of: '2026-12-18T08:05:00.000Z',
      });
      expect(result.remaining_hours).toBe(-0.08);
      expect(result.over_free_time).toBe(true);
    });
  });

  describe('detentionCharge', () => {
    it('charges actual billable time above the minimum', () => {
      expect(detentionCharge({ billable_hours: 10, rate: 50, minimum_hours: 4 })).toBe(500);
    });

    it('charges the contractual minimum when dwell is shorter', () => {
      expect(detentionCharge({ billable_hours: 1, rate: 50, minimum_hours: 4 })).toBe(200);
    });

    it('charges nothing without billable time', () => {
      expect(detentionCharge({ billable_hours: 0, rate: 50, minimum_hours: 4 })).toBe(0);
      expect(detentionCharge({ billable_hours: -3, rate: 50, minimum_hours: 4 })).toBe(0);
    });

    it('rounds fractional money to two decimals', () => {
      expect(detentionCharge({ billable_hours: 2.335, rate: 33.33, minimum_hours: 0 })).toBe(77.83);
    });
  });

  describe('appointmentSlotFit', () => {
    const existing = [
      { start: '2026-12-18T08:00:00.000Z', end: '2026-12-18T09:00:00.000Z' },
      { start: '2026-12-18T10:00:00.000Z', end: '2026-12-18T11:00:00.000Z' },
    ];

    it('accepts a window in the gap between bookings', () => {
      expect(
        appointmentSlotFit({
          existing,
          start: '2026-12-18T09:00:00.000Z',
          end: '2026-12-18T10:00:00.000Z',
        }),
      ).toBe(true);
    });

    it('rejects a window that overlaps an existing booking', () => {
      expect(
        appointmentSlotFit({
          existing,
          start: '2026-12-18T08:30:00.000Z',
          end: '2026-12-18T09:30:00.000Z',
        }),
      ).toBe(false);
    });

    it('rejects a window fully inside another booking', () => {
      expect(
        appointmentSlotFit({
          existing,
          start: '2026-12-18T10:15:00.000Z',
          end: '2026-12-18T10:45:00.000Z',
        }),
      ).toBe(false);
    });

    it('rejects a window that swallows an existing booking', () => {
      expect(
        appointmentSlotFit({
          existing,
          start: '2026-12-18T07:00:00.000Z',
          end: '2026-12-18T12:00:00.000Z',
        }),
      ).toBe(false);
    });

    it('rejects inverted or unparsable windows', () => {
      expect(
        appointmentSlotFit({
          existing,
          start: '2026-12-18T09:00:00.000Z',
          end: '2026-12-18T08:00:00.000Z',
        }),
      ).toBe(false);
      expect(appointmentSlotFit({ existing, start: 'x', end: 'y' })).toBe(false);
    });

    it('ignores zero-length bookings on the same door', () => {
      expect(
        appointmentSlotFit({
          existing: [{ start: '2026-12-18T08:00:00.000Z', end: '2026-12-18T08:00:00.000Z' }],
          start: '2026-12-18T08:00:00.000Z',
          end: '2026-12-18T09:00:00.000Z',
        }),
      ).toBe(true);
    });

    it('accepts any window when nothing is booked', () => {
      expect(
        appointmentSlotFit({
          existing: [],
          start: '2026-12-18T08:00:00.000Z',
          end: '2026-12-18T09:00:00.000Z',
        }),
      ).toBe(true);
    });
  });

  describe('doorUtilization', () => {
    it('reports the share of scheduled time that was occupied', () => {
      expect(doorUtilization(180, 360)).toBe(50);
      expect(doorUtilization(90, 60)).toBe(100);
      expect(doorUtilization(30, 0)).toBe(0);
    });
  });

  describe('yardOccupancy', () => {
    it('reports the share of spots that are occupied', () => {
      expect(yardOccupancy(7, 10)).toBe(70);
      expect(yardOccupancy(0, 0)).toBe(0);
      expect(yardOccupancy(11, 10)).toBe(100);
    });
  });

  describe('noShowRate', () => {
    it('reports the share of appointments that were no-shows', () => {
      expect(noShowRate(3, 12)).toBe(25);
      expect(noShowRate(0, 12)).toBe(0);
      expect(noShowRate(3, 0)).toBe(0);
    });
  });

  describe('averageDwell', () => {
    it('averages a set of stays', () => {
      expect(averageDwell([30, 45, 75])).toBe(50);
      expect(averageDwell([45])).toBe(45);
    });

    it('returns zero for an empty yard', () => {
      expect(averageDwell([])).toBe(0);
    });

    it('clamps negative stays before averaging', () => {
      expect(averageDwell([-30, 60])).toBe(30);
    });
  });

  describe('detentionExposure', () => {
    it('groups exposure by lifecycle status', () => {
      const summary = detentionExposure([
        { amount: 100, status: 'pending', billable_hours: 2 },
        { amount: 250, status: 'approved', billable_hours: 5 },
        { amount: 400, status: 'invoiced', billable_hours: 8 },
        { amount: 75, status: 'waived', billable_hours: 1 },
        { amount: 60, status: 'paid', billable_hours: 1.5 },
        { amount: 120, status: 'disputed', billable_hours: 3 },
      ]);
      expect(summary.event_count).toBe(6);
      expect(summary.billable_hours).toBe(20.5);
      expect(summary.total_exposure).toBe(1005);
      expect(summary.pending_exposure).toBe(100);
      expect(summary.approved_exposure).toBe(250);
      expect(summary.invoiced_exposure).toBe(400);
      expect(summary.disputed_exposure).toBe(120);
      expect(summary.waived_exposure).toBe(75);
      expect(summary.paid_exposure).toBe(60);
    });

    it('returns a zeroed summary for an empty ledger', () => {
      const summary = detentionExposure([]);
      expect(summary.event_count).toBe(0);
      expect(summary.total_exposure).toBe(0);
      expect(summary.billable_hours).toBe(0);
    });

    it('ignores unknown statuses in the grouped totals', () => {
      const summary = detentionExposure([{ amount: 10, status: 'mystery' }]);
      expect(summary.total_exposure).toBe(10);
      expect(summary.pending_exposure).toBe(0);
      expect(summary.paid_exposure).toBe(0);
    });
  });
});