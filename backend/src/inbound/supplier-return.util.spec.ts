import {
  canTransitionReturn,
  netReceivedUnits,
  returnableUnits,
} from './supplier-return.util';

describe('supplier return arithmetic', () => {
  it('reserves only uncommitted accepted units', () => {
    expect(returnableUnits(40_000, 10_000)).toBe(30_000);
    expect(returnableUnits(40_000, 40_000)).toBe(0);
    expect(returnableUnits(40_000, 50_000)).toBe(0);
  });

  it('rejects invalid fixed-point input', () => {
    expect(() => returnableUnits(-1, 0)).toThrow();
    expect(() => returnableUnits(1.5, 0)).toThrow();
    expect(() => returnableUnits(1, Number.NaN)).toThrow();
  });

  it('nets completed returns from physical receipt evidence', () => {
    expect(netReceivedUnits(6, 4, 2)).toBe(8);
    expect(netReceivedUnits(0, 4, 2)).toBe(2);
    expect(netReceivedUnits(0, 0, 2)).toBe(-2);
    expect(netReceivedUnits(0, Number.NaN, 0)).toBe(0);
  });

  it('enforces the return lifecycle', () => {
    expect(canTransitionReturn('pending', 'approved')).toBe(true);
    expect(canTransitionReturn('pending', 'cancelled')).toBe(true);
    expect(canTransitionReturn('approved', 'completed')).toBe(true);
    expect(canTransitionReturn('approved', 'cancelled')).toBe(true);
    expect(canTransitionReturn('pending', 'completed')).toBe(false);
    expect(canTransitionReturn('completed', 'cancelled')).toBe(false);
    expect(canTransitionReturn('cancelled', 'approved')).toBe(false);
  });
});
