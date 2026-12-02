/**
 * Pure FX arithmetic. No network lookups and no fabricated rates: a conversion
 * is only possible when the stored rate table contains the pair directly, its
 * inverse, or a two-leg cross rate through a pivot currency (USD by default).
 */

export interface RateLike {
  base_currency: string;
  quote_currency: string;
  rate: number;
}

export interface ResolvedRate {
  rate: number;
  source: 'direct' | 'inverse' | 'cross';
  legs?: [string, string];
}

export const FX_PIVOT = 'USD';

export function normalizeCurrency(value: unknown): string {
  const code = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new Error('Currency must be a 3-letter ISO code');
  }
  return code;
}

export function roundMoney(value: number, digits = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function positiveRate(value: unknown): number {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('Rate must be a positive finite number');
  }
  return rate;
}

/** Build a direct lookup map. Later entries for the same pair do not leak in. */
export function indexRates(rates: RateLike[]): Map<string, number> {
  const byPair = new Map<string, number>();
  for (const item of rates || []) {
    const base = normalizeCurrency(item.base_currency);
    const quote = normalizeCurrency(item.quote_currency);
    const key = `${base}/${quote}`;
    if (!byPair.has(key)) byPair.set(key, positiveRate(item.rate));
  }
  return byPair;
}

/**
 * Resolve from -> to from stored rates. Direct pair wins, then inverse, then a
 * cross rate through the pivot. Returns null when the table cannot support the
 * conversion, so callers never invent a market price.
 */
export function resolveRate(
  rates: RateLike[],
  from: string,
  to: string,
  pivot = FX_PIVOT,
): ResolvedRate | null {
  const source = normalizeCurrency(from);
  const target = normalizeCurrency(to);
  if (source === target) return { rate: 1, source: 'direct' };
  const byPair = indexRates(rates);
  const direct = byPair.get(`${source}/${target}`);
  if (direct !== undefined) return { rate: direct, source: 'direct' };
  const inverse = byPair.get(`${target}/${source}`);
  if (inverse !== undefined) return { rate: 1 / inverse, source: 'inverse' };

  const pivotCurrency = normalizeCurrency(pivot);
  if (pivotCurrency !== source && pivotCurrency !== target) {
    const sourceToPivot = byPair.get(`${source}/${pivotCurrency}`) ??
      (byPair.has(`${pivotCurrency}/${source}`) ? 1 / byPair.get(`${pivotCurrency}/${source}`)! : undefined);
    const pivotToTarget = byPair.get(`${pivotCurrency}/${target}`) ??
      (byPair.has(`${target}/${pivotCurrency}`) ? 1 / byPair.get(`${target}/${pivotCurrency}`)! : undefined);
    if (sourceToPivot && pivotToTarget) {
      return {
        rate: sourceToPivot * pivotToTarget,
        source: 'cross',
        legs: [sourceToPivot.toString(), pivotToTarget.toString()],
      };
    }
  }
  return null;
}

export function convertAmount(amount: unknown, rate: unknown, digits = 4): number {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Amount must be a positive finite number');
  }
  return roundMoney(value * positiveRate(rate), digits);
}

/**
 * Realized gain/loss when an exposure booked at `bookedRate` is settled at
 * `settlementRate` (both expressed as target units per source unit).
 * Positive means a gain in target currency.
 */
export function realizedGainLoss(
  sourceAmount: unknown,
  bookedRate: unknown,
  settlementRate: unknown,
  digits = 4,
): number {
  const amount = Number(sourceAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be a positive finite number');
  }
  return roundMoney(amount * (positiveRate(settlementRate) - positiveRate(bookedRate)), digits);
}

export function validAccountingPeriod(value: unknown): string {
  const period = String(value ?? '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    throw new Error('accounting_period must use YYYY-MM');
  }
  return period;
}
