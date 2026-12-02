import {
  DISPOSITION_RECOVERY,
  lineRecovery,
  computeRecovery,
  slaState,
  generateRmaNumber,
} from './returns-math.util';

describe('returns-math.util', () => {
  it('values each disposition at the right recovery fraction', () => {
    expect(DISPOSITION_RECOVERY.restock).toBe(1);
    expect(lineRecovery({ qty_accepted: 3, unit_cost: 100, disposition: 'restock' })).toBe(300);
    expect(
      lineRecovery({ qty_accepted: 3, unit_cost: 100, disposition: 'return_to_supplier' }),
    ).toBe(240);
    expect(lineRecovery({ qty_accepted: 3, unit_cost: 100, disposition: 'scrap' })).toBe(0);
  });

  it('aggregates gross and recovered value', () => {
    const s = computeRecovery([
      { qty_accepted: 2, unit_cost: 100, disposition: 'restock' },
      { qty_accepted: 2, unit_cost: 100, disposition: 'scrap' },
    ]);
    expect(s).toEqual({ gross_value: 400, recovered_value: 200, recovery_rate_pct: 50 });
    expect(computeRecovery([]).recovery_rate_pct).toBe(0);
  });

  it('tracks SLA state', () => {
    const now = new Date('2026-11-30T00:00:00Z');
    expect(slaState('2026-12-10T00:00:00Z', null, now)).toBe('on_track');
    expect(slaState('2026-12-01T00:00:00Z', null, now)).toBe('due_soon');
    expect(slaState('2026-11-29T00:00:00Z', null, now)).toBe('overdue');
    expect(slaState('2026-11-29T00:00:00Z', '2026-11-30T00:00:00Z', now)).toBe('received');
  });

  it('generates sequential RMA numbers', () => {
    expect(generateRmaNumber(new Date('2026-11-05T00:00:00Z'), 42)).toBe('RMA-2611-00042');
  });
});
