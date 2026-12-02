import {
  convertAmount,
  indexRates,
  normalizeCurrency,
  realizedGainLoss,
  resolveRate,
  roundMoney,
  validAccountingPeriod,
} from './fx-math.util';

const RATES = [
  { base_currency: 'USD', quote_currency: 'INR', rate: 83.25 },
  { base_currency: 'EUR', quote_currency: 'USD', rate: 1.1 },
  { base_currency: 'GBP', quote_currency: 'USD', rate: 1.25 },
];

describe('fx-math', () => {
  it('normalizes currency codes and rejects malformed ones', () => {
    expect(normalizeCurrency(' inr ')).toBe('INR');
    expect(() => normalizeCurrency('RUPEE')).toThrow(/3-letter/);
  });

  it('resolves a direct rate and its inverse', () => {
    expect(resolveRate(RATES, 'USD', 'INR')).toEqual({ rate: 83.25, source: 'direct' });
    const inverse = resolveRate(RATES, 'INR', 'USD');
    expect(inverse?.source).toBe('inverse');
    expect(inverse!.rate).toBeCloseTo(1 / 83.25, 8);
  });

  it('resolves a cross rate through USD without inventing a pair', () => {
    const cross = resolveRate(RATES, 'EUR', 'INR');
    expect(cross?.source).toBe('cross');
    expect(cross!.rate).toBeCloseTo(1.1 * 83.25, 8);
  });

  it('returns null for unsupported pairs and 1 for identical currencies', () => {
    expect(resolveRate(RATES, 'JPY', 'INR')).toBeNull();
    expect(resolveRate(RATES, 'USD', 'USD')).toEqual({ rate: 1, source: 'direct' });
  });

  it('uses the first stored rate for duplicate pairs and ignores non-positive rates', () => {
    const byPair = indexRates([
      { base_currency: 'USD', quote_currency: 'INR', rate: 83 },
      { base_currency: 'USD', quote_currency: 'INR', rate: 90 },
    ]);
    expect(byPair.get('USD/INR')).toBe(83);
    expect(() => indexRates([{ base_currency: 'USD', quote_currency: 'INR', rate: 0 }])).toThrow(/positive/);
  });

  it('converts amounts with bounded rounding', () => {
    expect(convertAmount(100, 83.25)).toBe(8325);
    expect(convertAmount(1, 1 / 3)).toBe(0.3333);
    expect(() => convertAmount(-1, 2)).toThrow(/positive/);
  });

  it('computes realized gain and loss in the settlement currency', () => {
    expect(realizedGainLoss(1000, 80, 83)).toBe(3000);
    expect(realizedGainLoss(1000, 83, 80)).toBe(-3000);
  });

  it('rounds money safely including non-finite values', () => {
    expect(roundMoney(1.005, 2)).toBe(1.01);
    expect(roundMoney(Number.NaN)).toBe(0);
  });

  it('validates accounting periods', () => {
    expect(validAccountingPeriod('2026-11')).toBe('2026-11');
    expect(() => validAccountingPeriod('2026-13')).toThrow(/YYYY-MM/);
  });
});
