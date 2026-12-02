import {
  daysToExpiry,
  expiryAlertLevel,
  expiryBuckets,
  fefoAllocate,
  fefoOrder,
  recallScope,
  trace,
  verifyBalance,
} from './lot-math.util';

describe('lot-math.util', () => {
  it('daysToExpiry computes calendar days and handles invalid input', () => {
    expect(daysToExpiry('2026-12-10', '2026-12-01')).toBe(9);
    expect(daysToExpiry('2026-11-30', '2026-12-01')).toBe(-1);
    expect(daysToExpiry(null, '2026-12-01')).toBeNull();
    expect(daysToExpiry('bad', '2026-12-01')).toBeNull();
  });

  it('expiryAlertLevel bands', () => {
    expect(expiryAlertLevel(-1)).toBe('expired');
    expect(expiryAlertLevel(5)).toBe('critical');
    expect(expiryAlertLevel(20)).toBe('warning');
    expect(expiryAlertLevel(60)).toBe('none');
    expect(expiryAlertLevel(null)).toBe('none');
  });

  it('fefoOrder ranks available lots by expiry then received date', () => {
    const lots = [
      { id: 'c', expiry_date: '2027-01-01', received_date: '2026-01-01', quantity: 10, status: 'available' },
      { id: 'a', expiry_date: '2026-12-15', received_date: '2026-01-05', quantity: 10, status: 'available' },
      { id: 'b', expiry_date: '2026-12-15', received_date: '2026-01-01', quantity: 10, status: 'available' },
      { id: 'q', expiry_date: '2026-01-01', received_date: '2026-01-01', quantity: 10, status: 'quarantined' },
      { id: 'z', expiry_date: null, received_date: null, quantity: 10, status: 'available' },
    ];
    expect(fefoOrder(lots).map((l) => l.id)).toEqual(['b', 'a', 'c', 'z']);
  });

  it('fefoAllocate never overallocates and reports shortfall', () => {
    const lots = [
      { id: 'a', expiry_date: '2026-12-15', received_date: null, quantity: 5, status: 'available' },
      { id: 'b', expiry_date: '2027-01-01', received_date: null, quantity: 10, status: 'available' },
    ];
    const r = fefoAllocate(lots, 12);
    expect(r.allocations).toEqual([
      { lot_id: 'a', quantity: 5 },
      { lot_id: 'b', quantity: 7 },
    ]);
    expect(r.shortfall).toBe(0);
    expect(fefoAllocate(lots, 20).shortfall).toBe(5);
  });

  it('verifyBalance finds the first mismatching ledger row', () => {
    const movements = [
      { quantity_delta: 100, balance_after: 100 },
      { quantity_delta: -30, balance_after: 70 },
      { quantity_delta: -10, balance_after: 55 },
    ];
    expect(verifyBalance(movements)).toBe(2);
    expect(verifyBalance(movements.slice(0, 2))).toBe(-1);
  });

  it('trace walks forward and backward without cycles', () => {
    const links = [
      { parent_lot_id: 'L1', child_lot_id: 'L2', quantity: 5 },
      { parent_lot_id: 'L2', child_lot_id: 'L3', quantity: 2 },
      { parent_lot_id: 'L3', child_lot_id: 'L2', quantity: 1 },
      { parent_lot_id: 'X', child_lot_id: 'L2', quantity: 3 },
    ];
    expect(trace('L1', links, 'forward').lots.sort()).toEqual(['L1', 'L2', 'L3']);
    expect(trace('L3', links, 'backward').lots.sort()).toEqual(['L1', 'L2', 'L3', 'X']);
  });

  it('recallScope includes downstream lots and serials', () => {
    const links = [{ parent_lot_id: 'L1', child_lot_id: 'L2', quantity: 4 }];
    const serials = [{ lot_id: 'L1' }, { lot_id: 'L2' }, { lot_id: 'OTHER' }];
    const scope = recallScope(['L1'], links, serials, { L1: 10, L2: 4, OTHER: 8 });
    expect(scope.affectedLots.sort()).toEqual(['L1', 'L2']);
    expect(scope.affectedSerials).toBe(2);
    expect(scope.totalAffectedQuantity).toBe(14);
  });

  it('expiryBuckets counts each lot once', () => {
    const lots = [
      { expiry_date: '2026-11-30' },
      { expiry_date: '2026-12-03' },
      { expiry_date: '2026-12-15' },
      { expiry_date: '2027-05-01' },
      { expiry_date: null },
    ];
    expect(expiryBuckets(lots, '2026-12-01')).toEqual({
      expired: 1,
      critical: 1,
      warning: 1,
      healthy: 1,
      undated: 1,
    });
  });
});
