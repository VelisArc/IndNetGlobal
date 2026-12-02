import {
  aggregateCertificates,
  certificateNumber,
  computeDeduction,
  financialYearOf,
  quarterOf,
  reconcileChallans,
  resolveRate,
  round2,
  roundRupee,
  thresholdRemaining,
  withholdingStats,
} from './withholding-tax-math.util';

describe('withholding tax math', () => {
  it('rounds currency and rupees', () => {
    expect(round2(10.005)).toBe(10.01);
    expect(roundRupee(10.5)).toBe(11);
    expect(roundRupee(10.4)).toBe(10);
  });

  it('resolves the higher non-PAN rate only when PAN is missing', () => {
    const section = { kind: 'tds' as const, rate_percent: 10, threshold_amount: 0, higher_rate_percent: 20 };
    expect(resolveRate(section, true)).toBe(10);
    expect(resolveRate(section, false)).toBe(20);
  });

  it('computes TDS on the amount above the remaining threshold, rounded to rupee', () => {
    const result = computeDeduction({
      gross_amount: 50000,
      rate_percent: 10,
      threshold_remaining: 30000,
      kind: 'tds',
    });
    expect(result.threshold_applied).toBe(30000);
    expect(result.taxable_amount).toBe(20000);
    expect(result.tax_amount).toBe(2000);
  });

  it('produces zero tax when the gross is fully within threshold', () => {
    const result = computeDeduction({
      gross_amount: 20000,
      rate_percent: 10,
      threshold_remaining: 30000,
      kind: 'tds',
    });
    expect(result.taxable_amount).toBe(0);
    expect(result.tax_amount).toBe(0);
  });

  it('keeps paise for TCS', () => {
    const result = computeDeduction({
      gross_amount: 1000.5,
      rate_percent: 5,
      threshold_remaining: 0,
      kind: 'tcs',
    });
    expect(result.tax_amount).toBe(50.03);
  });

  it('tracks remaining threshold after prior consumption', () => {
    expect(thresholdRemaining(50000, 20000)).toBe(30000);
    expect(thresholdRemaining(50000, 60000)).toBe(0);
  });

  it('derives the Indian financial year and quarter', () => {
    expect(financialYearOf('2026-05-15')).toBe('2026-27');
    expect(financialYearOf('2026-02-10')).toBe('2025-26');
    expect(quarterOf('2026-05-15')).toBe('Q1');
    expect(quarterOf('2026-08-15')).toBe('Q2');
    expect(quarterOf('2026-11-15')).toBe('Q3');
    expect(quarterOf('2026-02-15')).toBe('Q4');
  });

  it('builds deterministic certificate numbers', () => {
    expect(certificateNumber('TDS', 7, '2026-27')).toBe('TDS-202627-00007');
  });

  it('aggregates deductions into quarterly certificates', () => {
    const rows = aggregateCertificates([
      { deductee_id: 'a', section_id: 's1', financial_year: '2026-27', quarter: 'Q1', gross_amount: 100000, tax_amount: 10000 },
      { deductee_id: 'a', section_id: 's1', financial_year: '2026-27', quarter: 'Q1', gross_amount: 50000, tax_amount: 5000 },
      { deductee_id: 'b', section_id: 's1', financial_year: '2026-27', quarter: 'Q1', gross_amount: 20000, tax_amount: 2000 },
    ]);
    expect(rows).toHaveLength(2);
    const a = rows.find((r) => r.deductee_id === 'a')!;
    expect(a.gross_amount).toBe(150000);
    expect(a.total_deducted).toBe(15000);
    expect(a.entry_count).toBe(2);
  });

  it('reconciles deducted tax against challans', () => {
    const result = reconcileChallans(15000, [
      { challan_no: 'C1', amount: 10000 },
      { challan_no: 'C2', amount: 4990 },
    ]);
    expect(result.difference).toBe(10);
    expect(result.balanced).toBe(false);
  });

  it('summarises deduction statistics', () => {
    const stats = withholdingStats([
      { status: 'deposited', tax_amount: 5000 },
      { status: 'accrued', tax_amount: 3000 },
      { status: 'accrued', tax_amount: 2000 },
    ]);
    expect(stats.total_tax).toBe(10000);
    expect(stats.deposited_amount).toBe(5000);
    expect(stats.outstanding_amount).toBe(5000);
  });
});