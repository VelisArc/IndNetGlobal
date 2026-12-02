import {
  ceilingExceeded,
  controlEffectiveness,
  daysUntil,
  dosimetryDose,
  durationFromWindow,
  exposureIndex,
  fitTestExpiry,
  highestResult,
  planOverdue,
  riskBand,
  round2,
  sampleValidity,
  segGroupAverage,
  stelExceeded,
  timeWeightedAverage,
} from './industrial-hygiene-math.util';

const asOf = new Date('2026-12-18T00:00:00.000Z');

describe('industrial-hygiene-math.util', () => {
  describe('round2', () => {
    it('rounds to two decimals and guards non-finite input', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(12.3456)).toBe(12.35);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('exposureIndex', () => {
    it('expresses the result as a percentage of the TLV-TWA', () => {
      expect(exposureIndex(50, 100)).toBe(50);
      expect(exposureIndex(125, 100)).toBe(125);
      expect(exposureIndex(0, 100)).toBe(0);
    });

    it('returns zero when there is no usable limit or result', () => {
      expect(exposureIndex(40, 0)).toBe(0);
      expect(exposureIndex(40, -5)).toBe(0);
      expect(exposureIndex(40, Number.NaN)).toBe(0);
      expect(exposureIndex(-1, 100)).toBe(0);
    });
  });

  describe('timeWeightedAverage', () => {
    it('weights each concentration by its sampling duration', () => {
      const twa = timeWeightedAverage([
        { value: 100, duration_minutes: 120 },
        { value: 20, duration_minutes: 240 },
      ]);
      expect(twa).toBe(46.67);
    });

    it('ignores samples without a usable duration rather than averaging them in', () => {
      const twa = timeWeightedAverage([
        { value: 300, duration_minutes: 0 },
        { value: 60, duration_minutes: 60 },
      ]);
      expect(twa).toBe(60);
      expect(timeWeightedAverage([])).toBe(0);
    });
  });

  describe('highestResult', () => {
    it('returns the worst individual reading and zero on an empty set', () => {
      expect(highestResult([{ value: 12 }, { value: 480 }, { value: 30 }])).toBe(480);
      expect(highestResult([])).toBe(0);
      expect(highestResult([{ value: -5 }, { value: 0 }])).toBe(0);
    });
  });

  describe('stelExceeded / ceilingExceeded', () => {
    it('only flags breaches against a defined limit', () => {
      expect(stelExceeded(60, 50)).toBe(true);
      expect(stelExceeded(50, 50)).toBe(false);
      expect(stelExceeded(10, 0)).toBe(false);
      expect(ceilingExceeded(101, 100)).toBe(true);
      expect(ceilingExceeded(100, 100)).toBe(false);
      expect(ceilingExceeded(100, Number.NaN)).toBe(false);
    });
  });

  describe('riskBand', () => {
    it('maps every index boundary to its band', () => {
      expect(riskBand(0)).toBe('acceptable');
      expect(riskBand(49.99)).toBe('acceptable');
      expect(riskBand(50)).toBe('action_required');
      expect(riskBand(99)).toBe('action_required');
      expect(riskBand(100)).toBe('unacceptable');
      expect(riskBand(199.9)).toBe('unacceptable');
      expect(riskBand(200)).toBe('intolerable');
      expect(riskBand(1500)).toBe('intolerable');
    });

    it('treats a non-numeric index as acceptable', () => {
      expect(riskBand(Number.NaN)).toBe('acceptable');
    });
  });

  describe('controlEffectiveness', () => {
    it('reports the percentage of exposure removed', () => {
      expect(controlEffectiveness(100, 25)).toBe(75);
      expect(controlEffectiveness(200, 100)).toBe(50);
      expect(controlEffectiveness(80, 0)).toBe(100);
    });

    it('reports no gain when there is no baseline and negative when it worsens', () => {
      expect(controlEffectiveness(0, 40)).toBe(0);
      expect(controlEffectiveness(100, 140)).toBe(-40);
    });
  });

  describe('fitTestExpiry / planOverdue', () => {
    it('treats a past clearance as expired', () => {
      expect(fitTestExpiry('2026-12-17T00:00:00.000Z', asOf)).toBe(true);
      expect(fitTestExpiry('2026-12-18T00:00:00.000Z', asOf)).toBe(false);
      expect(fitTestExpiry(null, asOf)).toBe(false);
    });

    it('flags a plan whose due date has passed', () => {
      expect(planOverdue('2026-12-17', asOf)).toBe(true);
      expect(planOverdue('2026-12-18', asOf)).toBe(false);
      expect(planOverdue(undefined, asOf)).toBe(false);
    });
  });

  describe('durationFromWindow', () => {
    it('computes whole minutes between the sampling timestamps', () => {
      expect(
        durationFromWindow({
          sampling_start: '2026-12-18T08:00:00.000Z',
          sampling_end: '2026-12-18T10:30:00.000Z',
        }),
      ).toBe(150);
      expect(durationFromWindow({ sampling_start: null, sampling_end: null })).toBe(0);
      expect(
        durationFromWindow({
          sampling_start: '2026-12-18T10:00:00.000Z',
          sampling_end: '2026-12-18T09:00:00.000Z',
        }),
      ).toBe(0);
    });
  });

  describe('sampleValidity', () => {
    it('accepts a sample that matches the target volume window', () => {
      expect(sampleValidity(240, 0.2, 48)).toEqual({
        status: 'valid',
        valid: true,
        reason: '',
      });
    });

    it('reports a flow fault when the sample was cut short of the target volume', () => {
      const result = sampleValidity(200, 0.2, 48);
      expect(result.status).toBe('invalid_flow');
      expect(result.valid).toBe(false);
      expect(result.reason).toMatch(/target volume/);
    });

    it('reports a duration fault when the sampling window runs long', () => {
      const result = sampleValidity(400, 0.2, 48);
      expect(result.status).toBe('invalid_duration');
      expect(result.valid).toBe(false);
    });

    it('rejects a zero duration, a zero flow rate and accepts an unset volume', () => {
      expect(sampleValidity(0, 0.2, 48).status).toBe('invalid_duration');
      expect(sampleValidity(240, 0, 48).status).toBe('invalid_flow');
      expect(sampleValidity(240, 0.2, 0).valid).toBe(true);
    });
  });

  describe('dosimetryDose', () => {
    it('converts concentration and pumped volume into collected mass', () => {
      // 10 mg/m3 over 0.2 L/min for 480 min = 96 L = 0.096 m3 → 0.96 mg
      expect(dosimetryDose(10, 0.2, 480)).toBe(0.96);
      expect(dosimetryDose(10, 0.2, 0)).toBe(0);
      expect(dosimetryDose(Number.NaN, 0.2, 480)).toBe(0);
    });
  });

  describe('segGroupAverage', () => {
    it('averages the similar-exposure group and flags an over-limit SEG', () => {
      const result = segGroupAverage(
        [
          { value: 90, duration_minutes: 120 },
          { value: 110, duration_minutes: 120 },
        ],
        100,
      );
      expect(result.count).toBe(2);
      expect(result.mean).toBe(100);
      expect(result.exposure_index).toBe(100);
      expect(result.exceeded).toBe(true);
      expect(result.highest).toBe(110);
    });

    it('keeps the worst reading visible and counts unusable samples', () => {
      const result = segGroupAverage(
        [
          { value: 20, duration_minutes: 480 },
          { value: 900, duration_minutes: 0 },
          { value: Number.NaN, duration_minutes: 60 },
        ],
        100,
      );
      expect(result.count).toBe(1);
      expect(result.ignored).toBe(2);
      expect(result.highest).toBe(20);
      expect(result.exposure_index).toBe(20);
      expect(result.exceeded).toBe(false);
    });

    it('reports an empty group without dividing by zero', () => {
      const result = segGroupAverage([], 100);
      expect(result.count).toBe(0);
      expect(result.mean).toBe(0);
      expect(result.exposure_index).toBe(0);
    });
  });

  describe('daysUntil', () => {
    it('counts whole days forward and negative when already past', () => {
      expect(daysUntil('2026-12-28T00:00:00.000Z', asOf)).toBe(10);
      expect(daysUntil('2026-12-01T00:00:00.000Z', asOf)).toBe(-17);
      expect(daysUntil(null, asOf)).toBe(0);
    });
  });
});