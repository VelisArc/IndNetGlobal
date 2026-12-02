import {
  auditVariance,
  expectedFreight,
  findDuplicates,
  freightStats,
  paymentRunNumber,
  paymentRunSummary,
  round2,
} from './freight-audit-math.util';

describe('freight audit math', () => {
  const rate = {
    base_rate: 100,
    per_kg_rate: 2,
    min_charge: 150,
    fuel_surcharge_pct: 15,
  };

  it('derives expected freight from the rate card', () => {
    // linehaul = max(150, 100 + 2*100=300) = 300; fuel 15% = 45; total 345
    expect(expectedFreight(rate, 100, 0)).toBe(345);
  });

  it('applies the minimum charge floor', () => {
    // linehaul = max(150, 100 + 2*10=120) = 150; fuel 15% = 22.5; total 172.5
    expect(expectedFreight(rate, 10, 0)).toBe(172.5);
  });

  it('adds accessorials on top of fuel', () => {
    // base expected 345 + 50 accessorial
    expect(expectedFreight(rate, 100, 50)).toBe(395);
  });

  it('flags an overbilled invoice beyond tolerance', () => {
    const result = auditVariance({
      billed_amount: 500,
      expected_amount: 345,
      tolerance_pct: 5,
      tolerance_abs: 10,
    });
    expect(result.within_tolerance).toBe(false);
    expect(result.variance_amount).toBe(155);
    expect(result.severity).toBe('medium');
  });

  it('accepts a variance within tolerance', () => {
    const result = auditVariance({
      billed_amount: 350,
      expected_amount: 345,
      tolerance_pct: 5,
      tolerance_abs: 10,
    });
    expect(result.within_tolerance).toBe(true);
    expect(result.severity).toBe('info');
  });

  it('escalates a large variance to high severity', () => {
    const result = auditVariance({
      billed_amount: 1000,
      expected_amount: 345,
      tolerance_pct: 5,
      tolerance_abs: 10,
    });
    expect(result.severity).toBe('high');
  });

  it('detects duplicate carrier invoices', () => {
    const dupes = findDuplicates([
      { carrier: 'Acme', invoice_number: 'INV-1' },
      { carrier: 'acme', invoice_number: 'inv-1' },
      { carrier: 'Acme', invoice_number: 'INV-2' },
    ]);
    expect(dupes).toHaveLength(1);
    expect(dupes[0]).toHaveLength(2);
  });

  it('summarises a payment run', () => {
    const summary = paymentRunSummary([
      { status: 'approved', amount: 300 },
      { status: 'disputed', amount: 100 },
      { status: 'pending', amount: 50 },
    ]);
    expect(summary.invoice_count).toBe(3);
    expect(summary.total_amount).toBe(450);
    expect(summary.approved_amount).toBe(300);
    expect(summary.disputed_amount).toBe(100);
    expect(summary.average_amount).toBe(150);
  });

  it('builds deterministic payment run numbers', () => {
    expect(paymentRunNumber('FAP', 12, '2026-12-01')).toBe('FAP-20261201-00012');
  });

  it('summarises freight invoice statistics', () => {
    const stats = freightStats([
      { status: 'approved', billed_amount: 400, variance_amount: 55 },
      { status: 'pending', billed_amount: 200, variance_amount: null },
      { status: 'disputed', billed_amount: 150, variance_amount: -20 },
    ]);
    expect(stats.total).toBe(3);
    expect(stats.total_billed).toBe(750);
    expect(stats.overbilled_count).toBe(1);
    expect(stats.recoverable_amount).toBe(55);
  });

  it('rounds currency safely', () => {
    expect(round2(10.005)).toBe(10.01);
  });
});