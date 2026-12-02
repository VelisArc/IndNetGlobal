import {
  checkGeofence,
  classifyException,
  computeDeliveryPerformance,
  EpodExceptionType,
  generateDeliveryCode,
  haversineMeters,
  round2,
  summarizeDeliveries,
  validateCoordinate,
} from './epod-math.util';

describe('epod-math', () => {
  describe('validateCoordinate', () => {
    it('accepts valid coordinates', () => {
      expect(validateCoordinate(19.076, 'latitude')).toBeCloseTo(19.076);
      expect(validateCoordinate(72.8777, 'longitude')).toBeCloseTo(72.8777);
    });

    it('rejects invalid coordinates', () => {
      expect(() => validateCoordinate(91, 'latitude')).toThrow();
      expect(() => validateCoordinate(-91, 'latitude')).toThrow();
      expect(() => validateCoordinate(181, 'longitude')).toThrow();
      expect(() => validateCoordinate('abc', 'latitude')).toThrow();
    });
  });

  describe('haversineMeters', () => {
    it('returns ~0 for identical points', () => {
      expect(haversineMeters(19.076, 72.8777, 19.076, 72.8777)).toBeCloseTo(0, 0);
    });

    it('returns a sensible distance for Mumbai to Delhi', () => {
      const d = haversineMeters(19.076, 72.8777, 28.6139, 77.209);
      expect(d).toBeGreaterThan(1_000_000);
      expect(d).toBeLessThan(2_000_000);
    });
  });

  describe('checkGeofence', () => {
    it('marks inside when within tolerance', () => {
      const result = checkGeofence(19.076, 72.8777, 19.0761, 72.8778, 200);
      expect(result.inside).toBe(true);
      expect(result.distanceMeters).toBeGreaterThanOrEqual(0);
      expect(result.toleranceMeters).toBe(200);
    });

    it('marks outside when beyond tolerance', () => {
      const result = checkGeofence(19.076, 72.8777, 19.1, 72.9, 200);
      expect(result.inside).toBe(false);
      expect(result.distanceMeters).toBeGreaterThan(200);
    });
  });

  describe('classifyException', () => {
    it('classifies known exception keywords', () => {
      expect(classifyException('Package was damaged in transit')).toBe('damaged');
      expect(classifyException('Customer refused delivery')).toBe('refused');
      expect(classifyException('Address not found')).toBe('address_not_found');
      expect(classifyException('Heavy rain delayed')).toBe('weather');
      expect(classifyException('Something else happened')).toBe('other');
    });

    it('defaults to other for unknown reasons', () => {
      expect(classifyException('')).toBe('other');
    });
  });

  describe('computeDeliveryPerformance', () => {
    it('computes rates and averages', () => {
      const result = computeDeliveryPerformance([
        { status: 'delivered', scheduled_at: '2026-01-01T10:00:00Z', delivered_at: '2026-01-01T10:30:00Z' },
        { status: 'delivered', scheduled_at: '2026-01-01T11:00:00Z', delivered_at: '2026-01-01T11:45:00Z' },
        { status: 'failed' },
        { status: 'exception', exception_type: 'damaged' },
      ]);
      expect(result.totalDeliveries).toBe(4);
      expect(result.onTime).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.exceptions).toBe(1);
      expect(result.onTimeRate).toBe(50);
      expect(result.exceptionRate).toBe(25);
      expect(result.averageTransitMinutes).toBeCloseTo(37.5, 1);
    });

    it('returns zeroes for empty input', () => {
      const result = computeDeliveryPerformance([]);
      expect(result.totalDeliveries).toBe(0);
      expect(result.onTimeRate).toBe(0);
      expect(result.averageTransitMinutes).toBeNull();
    });
  });

  describe('summarizeDeliveries', () => {
    it('counts by status and exception type', () => {
      const result = summarizeDeliveries([
        { status: 'delivered' },
        { status: 'delivered', exception_type: 'damaged' },
        { status: 'failed', exception_type: 'refused' },
      ]);
      expect(result.total).toBe(3);
      expect(result.byStatus.delivered).toBe(2);
      expect(result.byStatus.failed).toBe(1);
      expect(result.byExceptionType.damaged).toBe(1);
      expect(result.byExceptionType.refused).toBe(1);
      expect(result.onTimeRate).toBeCloseTo(66.67, 1);
    });
  });

  describe('generateDeliveryCode / round2', () => {
    it('generates a POD code', () => {
      expect(generateDeliveryCode()).toMatch(/^POD-\d{8}-\d{5}$/);
    });

    it('rounds to 2 decimals', () => {
      expect(round2(1.235)).toBe(1.24);
      expect(round2(2)).toBe(2);
    });
  });
});
