import {
  calculateRoyalty,
  daysBetween,
  ipDocketNumber,
  ipExpiryBand,
  maintenanceFeeStatus,
  nextMaintenanceFee,
  patentExpiryFromFiling,
  portfolioStats,
  trademarkRenewalFromRegistration,
} from './ip-math.util';

describe('ip portfolio math', () => {
  it('computes maintenance fee status from due date and payment', () => {
    const future = new Date(Date.now() + 30 * 86400000).toISOString();
    // Overdue by more than the 60-day grace window.
    const past = new Date(Date.now() - 90 * 86400000).toISOString();
    const grace = new Date(Date.now() - 10 * 86400000).toISOString();
    expect(maintenanceFeeStatus(future, 60)).toBe('due');
    expect(maintenanceFeeStatus(past, 60)).toBe('lapsed');
    expect(maintenanceFeeStatus(grace, 60)).toBe('grace');
    expect(maintenanceFeeStatus(past, 60, new Date())).toBe('paid');
  });

  it('classifies IP asset expiry bands', () => {
    const farFuture = new Date(Date.now() + 500 * 86400000).toISOString();
    const soon = new Date(Date.now() + 60 * 86400000).toISOString();
    const verySoon = new Date(Date.now() + 30 * 86400000).toISOString();
    const past = new Date(Date.now() - 10 * 86400000).toISOString();
    expect(ipExpiryBand(farFuture)).toBe('active');
    expect(ipExpiryBand(soon)).toBe('expiring_soon');
    expect(ipExpiryBand(verySoon)).toBe('expiring');
    expect(ipExpiryBand(past)).toBe('expired');
    expect(ipExpiryBand(null)).toBe('active');
  });

  it('finds next maintenance fee due', () => {
    const fees = [
      { due_date: '2020-01-01', status: 'paid', fee_number: 1 },
      { due_date: '2027-07-01', status: 'due', fee_number: 2 },
      { due_date: '2028-01-01', status: 'due', fee_number: 3 },
    ];
    const next = nextMaintenanceFee(fees);
    expect(next.fee_number).toBe(2);
    expect(next.status).toBe('due');
    expect(next.days_until).toBeGreaterThan(0);
  });

  it('aggregates portfolio statistics', () => {
    const soon = new Date(Date.now() + 60 * 86400000).toISOString();
    const later = new Date(Date.now() + 200 * 86400000).toISOString();
    const stats = portfolioStats([
      { type: 'patent', status: 'granted', expiry_date: '2030-01-01' },
      { type: 'patent', status: 'pending', expiry_date: null },
      { type: 'trademark', status: 'active', expiry_date: soon },
      { type: 'copyright', status: 'active', expiry_date: later },
    ]);
    expect(stats.total).toBe(4);
    expect(stats.by_type.patent).toBe(2);
    expect(stats.by_status.granted).toBe(1);
    expect(stats.expiring).toBe(2);
  });

  it('calculates royalty with minimum annual floor', () => {
    expect(calculateRoyalty(1_000_000, 5)).toEqual({ royalty: 50000, minimum_applied: false });
    expect(calculateRoyalty(100_000, 5, undefined, 10000)).toEqual({ royalty: 10000, minimum_applied: true });
  });

  it('generates deterministic docket numbers', () => {
    expect(ipDocketNumber('PAT', 42, '2026-01-15')).toBe('PAT-20260115-0042');
  });

  it('computes patent expiry from filing (20 years)', () => {
    expect(patentExpiryFromFiling('2010-03-15')).toBe('2030-03-15');
  });

  it('computes trademark renewal from registration (10 years)', () => {
    expect(trademarkRenewalFromRegistration('2020-05-20')).toBe('2030-05-20');
  });

  it('counts calendar days between dates', () => {
    expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10);
    expect(daysBetween('2026-01-11', '2026-01-01')).toBe(-10);
  });
});