import {
  allocateLandedCostPerUnit,
  canAcknowledgeReturnRecovery,
  canCreateReplacementPlan,
  canReconcileReturnCredit,
  canTransitionReturn,
  computeMovingAverageCost,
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

  it('computes weighted moving-average cost and landed cost per unit', () => {
    expect(computeMovingAverageCost(10, 100, 10, 140)).toBe(120);
    expect(computeMovingAverageCost(0, null, 5, 80)).toBe(80);
    expect(allocateLandedCostPerUnit(250, 50)).toBe(5);
    expect(() => allocateLandedCostPerUnit(0, 10)).toThrow();
  });

  it('enforces recovery transitions for supplier acknowledgement, replacement, and credit', () => {
    expect(
      canAcknowledgeReturnRecovery('completed', 'credit', 'awaiting_supplier'),
    ).toBe(true);
    expect(
      canAcknowledgeReturnRecovery('completed', 'scrap', 'awaiting_supplier'),
    ).toBe(false);
    expect(
      canCreateReplacementPlan('completed', 'replacement', 'acknowledged', null),
    ).toBe(true);
    expect(
      canCreateReplacementPlan(
        'completed',
        'replacement',
        'acknowledged',
        'plan-1',
      ),
    ).toBe(false);
    expect(
      canReconcileReturnCredit('completed', 'credit', 'acknowledged', null),
    ).toBe(true);
    expect(
      canReconcileReturnCredit('completed', 'credit', 'credited', 'inv-1'),
    ).toBe(false);
  });
});
