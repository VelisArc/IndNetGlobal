import {
  addMonthsToPeriod,
  applyRounding,
  computeInvoice,
  computeTax,
  dueDateForPeriod,
  netFromGross,
  periodEnd,
  resolveRate,
  roundBankers,
  summarizeFiling,
  validateExemption,
  type RateLike,
} from './indirect-tax-math.util';

describe('indirect-tax-math', () => {
  it('rounds half to even', () => {
    expect(roundBankers(0.125)).toBe(0.12);
    expect(roundBankers(0.135)).toBe(0.14);
    expect(roundBankers(2.5)).toBe(2.5);
    expect(applyRounding(1.236, 'line')).toBe(1.24);
    expect(applyRounding(0.125, 'bankers')).toBe(0.12);
  });

  it('resolves the most specific effective rate', () => {
    const rates: RateLike[] = [
      { category: 'standard', ratePct: 20, effectiveFrom: '2020-01-01', supplyType: 'goods' },
      { category: 'standard', ratePct: 7, effectiveFrom: '2020-01-01', region: 'Karnataka', supplyType: 'goods' },
      { category: 'reduced', ratePct: 5, effectiveFrom: '2020-01-01', supplyType: 'goods' },
    ];
    const hit = resolveRate(rates, {
      date: '2024-06-01',
      category: 'standard',
      supplyType: 'goods',
      region: 'Karnataka',
    });
    expect(hit?.ratePct).toBe(7);
    const fallback = resolveRate(rates, {
      date: '2024-06-01',
      category: 'standard',
      supplyType: 'goods',
      region: 'Delhi',
    });
    expect(fallback?.ratePct).toBe(20);
  });

  it('returns null when no rate is effective', () => {
    const rates: RateLike[] = [
      { category: 'standard', ratePct: 20, effectiveFrom: '2020-01-01', effectiveTo: '2021-12-31' },
    ];
    expect(resolveRate(rates, { date: '2024-01-01' })).toBeNull();
  });

  it('computes tax and exempts zero/exempt categories', () => {
    expect(computeTax({ taxableBase: 1000, ratePct: 18 })).toEqual({
      taxableBase: 1000,
      ratePct: 18,
      taxAmount: 180,
      reverseCharge: false,
      exempt: false,
    });
    expect(computeTax({ taxableBase: 1000, ratePct: 18, category: 'exempt' }).taxAmount).toBe(0);
    expect(computeTax({ taxableBase: 1000, ratePct: 0, category: 'zero' }).taxAmount).toBe(0);
    expect(computeTax({ taxableBase: 1000, ratePct: 18, reverseCharge: true }).taxAmount).toBe(0);
  });

  it('aggregates an invoice with line vs invoice rounding', () => {
    // Three lines each carry 0.004 of tax: line rounding drops each sub-cent
    // (0.00 x 3 = 0.00) while invoice rounding sums the raw tax (0.012) then
    // rounds once (0.01).
    const lines = [
      { taxableBase: 0.05, ratePct: 8 },
      { taxableBase: 0.05, ratePct: 8 },
      { taxableBase: 0.05, ratePct: 8 },
    ];
    const lineRounded = computeInvoice(lines, 'line');
    expect(lineRounded.taxAmount).toBe(0);
    const invoiceRounded = computeInvoice(lines, 'invoice');
    expect(invoiceRounded.taxAmount).toBe(0.01);
    expect(invoiceRounded.taxableBase).toBe(0.15);
  });

  it('excludes reverse-charge and exempt lines from output tax', () => {
    const result = computeInvoice(
      [
        { taxableBase: 1000, ratePct: 18 },
        { taxableBase: 500, ratePct: 18, reverseCharge: true },
        { taxableBase: 200, ratePct: 18, category: 'exempt' },
      ],
      'line',
    );
    expect(result.taxableBase).toBe(1700);
    expect(result.taxAmount).toBe(180);
  });

  it('extracts net from a gross amount', () => {
    expect(netFromGross(118, 18)).toEqual({ net: 100, tax: 18 });
    expect(netFromGross(100, 0)).toEqual({ net: 100, tax: 0 });
  });

  it('validates exemption certificates against the supply date', () => {
    const cert = { status: 'active' as const, issuedOn: '2024-01-01', expiresOn: '2024-12-31' };
    expect(validateExemption(cert, '2024-06-01')).toEqual({ valid: true, reason: 'valid' });
    expect(validateExemption(cert, '2025-01-01').reason).toBe('expired');
    expect(validateExemption(cert, '2023-12-31').reason).toBe('not_yet_valid');
    expect(validateExemption(null, '2024-06-01').reason).toBe('no_certificate');
    expect(
      validateExemption({ status: 'revoked', issuedOn: '2024-01-01' }, '2024-06-01').reason,
    ).toBe('revoked');
  });

  it('computes period ends and due dates', () => {
    expect(periodEnd('2024-02')).toBe('2024-02-29');
    expect(periodEnd('2023-02')).toBe('2023-02-28');
    expect(addMonthsToPeriod('2024-11', 3)).toBe('2025-02');
    expect(addMonthsToPeriod('2024-01', -1)).toBe('2023-12');
    expect(dueDateForPeriod('2024-01')).toBe('2024-02-20');
    expect(dueDateForPeriod('2024-12')).toBe('2025-01-20');
  });

  it('summarizes a filing into a net payable', () => {
    const summary = summarizeFiling([
      { direction: 'sale', taxableBase: 10000, taxAmount: 1800 },
      { direction: 'purchase', taxableBase: 4000, taxAmount: 720 },
    ]);
    expect(summary.taxableSales).toBe(10000);
    expect(summary.outputTax).toBe(1800);
    expect(summary.inputTax).toBe(720);
    expect(summary.netPayable).toBe(1080);
  });
});