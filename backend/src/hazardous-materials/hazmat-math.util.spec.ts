import {
  buildDeclarationLines,
  checkCompatibility,
  checkQuantityLimits,
  HAZMAT_CLASSES,
  HAZMAT_LABELS,
  HAZMAT_PACKING_GROUPS,
  HAZMAT_TRANSPORT_MODES,
  HazMatClass,
  HazMatPackingGroup,
  HazMatTransportMode,
  maxQuantityPerPackage,
  roundQty,
  validateHazMatClass,
  validatePackingGroup,
  validateUnNumber,
} from './hazmat-math.util';

describe('hazmat-math', () => {
  describe('validateUnNumber', () => {
    it('accepts a valid 4-digit UN number', () => {
      expect(validateUnNumber('1234')).toBe('1234');
      expect(validateUnNumber(' 1005 ')).toBe('1005');
    });

    it('rejects invalid UN numbers', () => {
      expect(() => validateUnNumber('123')).toThrow();
      expect(() => validateUnNumber('12345')).toThrow();
      expect(() => validateUnNumber('ABCD')).toThrow();
      expect(() => validateUnNumber('')).toThrow();
      expect(() => validateUnNumber(null)).toThrow();
    });
  });

  describe('validatePackingGroup', () => {
    it('accepts valid packing groups', () => {
      expect(validatePackingGroup('I')).toBe('I');
      expect(validatePackingGroup('II')).toBe('II');
      expect(validatePackingGroup('III')).toBe('III');
    });

    it('rejects invalid packing groups', () => {
      expect(() => validatePackingGroup('IV')).toThrow();
      expect(() => validatePackingGroup('')).toThrow();
    });
  });

  describe('validateHazMatClass', () => {
    it('accepts valid classes', () => {
      expect(validateHazMatClass('3')).toBe('3');
      expect(validateHazMatClass('8')).toBe('8');
      expect(validateHazMatClass('6.1')).toBe('6.1');
    });

    it('rejects invalid classes', () => {
      expect(() => validateHazMatClass('10')).toThrow();
      expect(() => validateHazMatClass('')).toThrow();
    });
  });

  describe('HAZMAT_CLASSES / LABELS / modes', () => {
    it('exposes class, packing group and mode lists', () => {
      expect(Array.isArray(HAZMAT_CLASSES)).toBe(true);
      expect(HAZMAT_CLASSES.length).toBeGreaterThan(0);
      expect(HAZMAT_PACKING_GROUPS).toEqual(['I', 'II', 'III']);
      expect(HAZMAT_TRANSPORT_MODES).toEqual(['road', 'rail', 'sea', 'air']);
      expect(HAZMAT_LABELS['3']).toContain('Flammable liquid');
    });
  });

  describe('maxQuantityPerPackage', () => {
    it('returns per-mode, per-packing-group limits', () => {
      expect(maxQuantityPerPackage('I', 'air')).toBe(0);
      expect(maxQuantityPerPackage('III', 'air')).toBe(1);
      expect(maxQuantityPerPackage('III', 'road')).toBe(20);
      expect(maxQuantityPerPackage('I', 'sea')).toBe(1);
    });
  });

  describe('checkCompatibility', () => {
    it('treats the same class as compatible', () => {
      expect(checkCompatibility('3', '3').compatible).toBe(true);
      expect(checkCompatibility('8', '8', 'sea').compatible).toBe(true);
    });

    it('flags explosives as incompatible with other classes', () => {
      const result = checkCompatibility('1.1', '3', 'road');
      expect(result.compatible).toBe(false);
      expect(result.segregationRequired).toBe(true);
      expect(typeof result.minSegregationDistanceMeters).toBe('number');
    });

    it('flags known incompatible pairs', () => {
      const result = checkCompatibility('3', '8', 'road');
      expect(result.compatible).toBe(false);
      expect(result.segregationRequired).toBe(true);
      expect(result.minSegregationDistanceMeters).toBe(3);
    });

    it('returns compatible for pairs with no rule', () => {
      const result = checkCompatibility('9', '9', 'road');
      expect(result.compatible).toBe(true);
    });
  });

  describe('checkQuantityLimits', () => {
    it('passes when all packages are within limits', () => {
      const result = checkQuantityLimits(
        [{ packingGroup: 'III', quantity: 10, unit: 'kg' }],
        'road',
      );
      expect(result.compliant).toBe(true);
      expect(result.totalQuantity).toBe(10);
    });

    it('flags over-limit packages', () => {
      const result = checkQuantityLimits(
        [{ packingGroup: 'I', quantity: 5, unit: 'kg' }],
        'road',
      );
      expect(result.compliant).toBe(false);
      expect(result.violations[0].exceeded).toBe(true);
      expect(result.violations[0].limit).toBe(1);
    });

    it('aggregates quantity across packages', () => {
      const result = checkQuantityLimits(
        [
          { packingGroup: 'III', quantity: 10, unit: 'kg' },
          { packingGroup: 'III', quantity: 5, unit: 'kg' },
        ],
        'road',
      );
      expect(result.totalQuantity).toBe(15);
    });
  });

  describe('buildDeclarationLines', () => {
    it('builds labelled declaration lines with compliance flags', () => {
      const lines = buildDeclarationLines([
        {
          unNumber: '1090',
          properShippingName: 'Acetone',
          hazmatClass: '3' as HazMatClass,
          packingGroup: 'II' as HazMatPackingGroup,
          quantity: 5,
          unit: 'l',
          mode: 'road' as HazMatTransportMode,
        },
        {
          unNumber: '1830',
          properShippingName: 'Sulphuric acid',
          hazmatClass: '8' as HazMatClass,
          division: '8',
          packingGroup: 'II' as HazMatPackingGroup,
          quantity: 1,
          unit: 'l',
          mode: 'air' as HazMatTransportMode,
        },
      ]);

      expect(lines[0].compliant).toBe(true);
      expect(lines[0].label).toContain('Flammable liquid');
      expect(lines[1].compliant).toBe(false); // PG II air limit is 0.5, quantity is 1
      expect(lines[1].limit).toBe(0.5);
      expect(lines[1].division).toBe('8');
    });
  });

  describe('roundQty', () => {
    it('rounds to 3 decimals', () => {
      expect(roundQty(1.2345)).toBe(1.235);
      expect(roundQty(2)).toBe(2);
    });
  });
});
