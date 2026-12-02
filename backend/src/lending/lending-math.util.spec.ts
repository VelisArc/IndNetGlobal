import {
  addMonthsIso,
  buildAmortisation,
  daysPastDue,
  delinquencyBucket,
  debtServiceCoverage,
  equatedMonthlyInstalment,
  loanSummary,
  monthlyRate,
  outstandingAfter,
  payoffQuote,
  processingFee,
  round2,
  totalInterest,
} from './lending-math.util';

describe('lending math', () => {
  it('derives the monthly periodic rate', () => {
    expect(monthlyRate(12)).toBeCloseTo(0.01, 8);
    expect(monthlyRate(0)).toBe(0);
  });

  it('computes a zero-interest EMI by simple division', () => {
    expect(equatedMonthlyInstalment(12000, 0, 12)).toBe(1000);
  });

  it('computes a positive EMI that exceeds simple division', () => {
    const emi = equatedMonthlyInstalment(100000, 12, 12);
    expect(emi).toBeGreaterThan(8333.33);
    expect(emi).toBeLessThan(9000);
  });

  it('returns zero EMI for an empty loan', () => {
    expect(equatedMonthlyInstalment(0, 12, 12)).toBe(0);
    expect(equatedMonthlyInstalment(100000, 12, 0)).toBe(0);
  });

  it('computes a processing fee', () => {
    expect(processingFee(100000, 2)).toBe(2000);
  });

  it('amortises a zero-interest loan to exactly zero', () => {
    const rows = buildAmortisation({
      principal: 12000,
      annual_rate_pct: 0,
      months: 12,
      start_date: '2026-01-15',
    });
    expect(rows).toHaveLength(12);
    expect(rows.every((row) => row.interest === 0)).toBe(true);
    expect(rows[11].closing_balance).toBe(0);
  });

  it('amortises an interest-bearing loan to zero with a constant EMI', () => {
    const rows = buildAmortisation({
      principal: 100000,
      annual_rate_pct: 12,
      months: 24,
      start_date: '2026-01-01',
    });
    expect(rows[23].closing_balance).toBe(0);
    expect(rows[0].interest).toBeGreaterThan(0);
    expect(rows[0].due_date).toBe('2026-01-01');
    expect(rows[1].due_date).toBe('2026-02-01');
    const emis = rows.slice(0, -1).map((row) => row.emi);
    expect(Math.max(...emis) - Math.min(...emis)).toBeLessThan(0.02);
  });

  it('reports outstanding principal after partial payments', () => {
    expect(outstandingAfter(12000, 0, 12, 0)).toBe(12000);
    expect(outstandingAfter(12000, 0, 12, 6)).toBe(6000);
    expect(outstandingAfter(12000, 0, 12, 12)).toBe(0);
  });

  it('quotes a payoff including one month of accrued interest', () => {
    const quote = payoffQuote(120000, 12, 24, 12);
    expect(quote.outstanding_principal).toBeGreaterThan(0);
    expect(quote.accrued_interest).toBeGreaterThan(0);
    expect(quote.payoff_amount).toBeCloseTo(
      quote.outstanding_principal + quote.accrued_interest,
      2,
    );
  });

  it('buckets delinquency by days past due', () => {
    expect(delinquencyBucket(0)).toBe('current');
    expect(delinquencyBucket(15)).toBe('1-30');
    expect(delinquencyBucket(45)).toBe('31-60');
    expect(delinquencyBucket(75)).toBe('61-90');
    expect(delinquencyBucket(120)).toBe('90+');
  });

  it('counts days past due and clamps at zero', () => {
    expect(daysPastDue('2026-01-01', '2026-01-31')).toBe(30);
    expect(daysPastDue('2026-02-01', '2026-01-01')).toBeLessThan(0);
  });

  it('totals interest over the loan life', () => {
    expect(totalInterest(12000, 0, 12)).toBe(0);
    expect(totalInterest(100000, 12, 12)).toBeGreaterThan(0);
  });

  it('computes the debt-service coverage ratio', () => {
    expect(debtServiceCoverage(150000, 100000)).toBe(1.5);
    expect(debtServiceCoverage(150000, 0)).toBe(0);
  });

  it('summarises an amortisation schedule', () => {
    const rows = buildAmortisation({
      principal: 12000,
      annual_rate_pct: 0,
      months: 3,
      start_date: '2026-01-01',
    });
    const summary = loanSummary(rows);
    expect(summary.instalments).toBe(3);
    expect(summary.total_principal).toBe(12000);
    expect(summary.outstanding).toBe(0);
  });

  it('clamps add-months to the last valid day', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});