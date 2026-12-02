import {
  computeLine,
  isReverseCharge,
  resolveRate,
  resolveSupplyType,
  round2,
  splitGst,
  summarize,
} from './tax-engine-math.util';

describe('tax engine math', () => {
  it('resolves the supply type from regions', () => {
    expect(resolveSupplyType('27', '27')).toBe('intrastate');
    expect(resolveSupplyType('27', '29')).toBe('interstate');
    expect(resolveSupplyType('', '29')).toBe('export');
    expect(resolveSupplyType('27', '')).toBe('export');
  });

  it('splits intra-state tax into equal central and state halves', () => {
    const split = splitGst(101, 'intrastate');
    expect(split.central).toBe(50.5);
    expect(split.state).toBe(50.5);
    expect(split.central + split.state).toBe(101);
  });

  it('assigns the odd paisa to the central component', () => {
    const split = splitGst(100.01, 'intrastate');
    expect(split.central).toBe(50.01);
    expect(split.state).toBe(50);
    expect(split.central + split.state).toBe(100.01);
  });

  it('routes inter-state and export tax to integrated', () => {
    expect(splitGst(200, 'interstate').integrated).toBe(200);
    expect(splitGst(200, 'export').integrated).toBe(200);
    expect(splitGst(200, 'interstate').central).toBe(0);
  });

  it('computes a forward-charge line', () => {
    const line = computeLine({
      taxable_amount: 1000,
      rate_pct: 18,
      supply_type: 'intrastate',
    });
    expect(line.tax_amount).toBe(180);
    expect(line.split.central).toBe(90);
    expect(line.split.state).toBe(90);
    expect(line.charge_basis).toBe('forward');
  });

  it('applies a full exemption before the rate', () => {
    const line = computeLine({
      taxable_amount: 1000,
      rate_pct: 18,
      supply_type: 'interstate',
      exempt: true,
    });
    expect(line.exempt_amount).toBe(1000);
    expect(line.effective_taxable).toBe(0);
    expect(line.tax_amount).toBe(0);
  });

  it('applies a partial exemption percentage', () => {
    const line = computeLine({
      taxable_amount: 1000,
      rate_pct: 10,
      supply_type: 'intrastate',
      exemption_pct: 25,
    });
    expect(line.exempt_amount).toBe(250);
    expect(line.effective_taxable).toBe(750);
    expect(line.tax_amount).toBe(75);
  });

  it('flags reverse-charge lines without changing the amount', () => {
    const line = computeLine({
      taxable_amount: 500,
      rate_pct: 18,
      supply_type: 'interstate',
      charge_basis: 'reverse',
    });
    expect(line.charge_basis).toBe('reverse');
    expect(line.tax_amount).toBe(90);
  });

  it('resolves the effective rate by date window', () => {
    const rates = [
      { rate_pct: 12, effective_from: '2026-01-01', effective_to: '2026-06-30' },
      { rate_pct: 18, effective_from: '2026-07-01', effective_to: null },
    ];
    expect(resolveRate(rates, '2026-03-15')).toBe(12);
    expect(resolveRate(rates, '2026-08-01')).toBe(18);
    expect(resolveRate(rates, '2025-12-31')).toBe(0);
  });

  it('breaks rate ties deterministically by the higher rate', () => {
    const rates = [
      { rate_pct: 9, effective_from: '2026-01-01', effective_to: null },
      { rate_pct: 18, effective_from: '2026-01-01', effective_to: null },
    ];
    expect(resolveRate(rates, '2026-02-01')).toBe(18);
  });

  it('summarises lines into reconcilable document totals', () => {
    const lines = [
      computeLine({ taxable_amount: 1000, rate_pct: 18, supply_type: 'intrastate' }),
      computeLine({ taxable_amount: 500, rate_pct: 18, supply_type: 'intrastate' }),
    ];
    const summary = summarize(lines);
    expect(summary.taxable).toBe(1500);
    expect(summary.central).toBe(135);
    expect(summary.state).toBe(135);
    expect(summary.tax).toBe(270);
    expect(summary.total).toBe(1770);
  });

  it('detects a reverse-charge document when any line is reverse', () => {
    const lines = [
      computeLine({ taxable_amount: 100, rate_pct: 18, supply_type: 'interstate' }),
      computeLine({
        taxable_amount: 100,
        rate_pct: 18,
        supply_type: 'interstate',
        charge_basis: 'reverse',
      }),
    ];
    expect(isReverseCharge(lines)).toBe(true);
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(Number.NaN)).toBe(0);
  });
});