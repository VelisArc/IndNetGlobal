/**
 * Pure multi-jurisdiction indirect-tax arithmetic (VAT / GST / sales tax / HST).
 * Deterministic and free of Nest or database dependencies so the determination,
 * rounding, exemption and filing rules can be tested exhaustively.
 */

export type RateCategory = 'standard' | 'reduced' | 'super_reduced' | 'zero' | 'exempt';
export type SupplyType = 'goods' | 'services';
export type RoundingMethod = 'line' | 'invoice' | 'bankers';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Round half to even (banker's rounding) to two decimals. */
export function roundBankers(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const scaled = value * 100;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  if (Math.abs(diff - 0.5) < 1e-9) {
    return (floor % 2 === 0 ? floor : floor + 1) / 100;
  }
  return Math.round(scaled) / 100;
}

export function applyRounding(value: number, method: RoundingMethod): number {
  if (method === 'bankers') return roundBankers(value);
  return round2(value);
}

export interface RateLike {
  category: RateCategory;
  supplyType?: SupplyType;
  region?: string | null;
  ratePct: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

function inRange(date: string, from: string, to?: string | null): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

/**
 * Resolve the applicable rate for a jurisdiction on a given date. Specificity
 * wins: an exact region match beats a nationwide rate, and a supply-type match
 * beats a generic one. Returns null when no rate is effective so the caller can
 * refuse to guess rather than defaulting to a wrong percentage.
 */
export function resolveRate(
  rates: RateLike[],
  input: { date: string; category?: RateCategory; supplyType?: SupplyType; region?: string | null },
): RateLike | null {
  const date = input.date;
  const category = input.category || 'standard';
  const supplyType = input.supplyType;
  const region = input.region || null;
  const candidates = (rates || []).filter(
    (rate) =>
      rate.category === category &&
      inRange(date, rate.effectiveFrom, rate.effectiveTo) &&
      (!rate.region || rate.region === region) &&
      (!supplyType || !rate.supplyType || rate.supplyType === supplyType),
  );
  if (candidates.length === 0) return null;
  const score = (rate: RateLike): number => {
    let value = 0;
    if (rate.region && rate.region === region) value += 4;
    if (supplyType && rate.supplyType === supplyType) value += 2;
    return value;
  };
  candidates.sort((a, b) => score(b) - score(a) || b.effectiveFrom.localeCompare(a.effectiveFrom));
  return candidates[0];
}

export interface DeterminationInput {
  taxableBase: number;
  ratePct: number;
  category?: RateCategory;
  reverseCharge?: boolean;
  roundingMethod?: RoundingMethod;
}

export interface DeterminationResult {
  taxableBase: number;
  ratePct: number;
  taxAmount: number;
  reverseCharge: boolean;
  exempt: boolean;
}

/**
 * Compute the tax on a single supply. Exempt and zero categories produce no tax.
 * Reverse-charge supplies carry the rate for reporting but no cash tax is
 * collected from the counterparty.
 */
export function computeTax(input: DeterminationInput): DeterminationResult {
  const base = round2(Math.max(0, Number(input.taxableBase) || 0));
  const rate = Math.max(0, Number(input.ratePct) || 0);
  const category = input.category || 'standard';
  const reverseCharge = Boolean(input.reverseCharge);
  const method = input.roundingMethod || 'line';
  const exempt = category === 'exempt';
  if (exempt || category === 'zero' || base === 0) {
    return { taxableBase: base, ratePct: rate, taxAmount: 0, reverseCharge, exempt };
  }
  const raw = (base * rate) / 100;
  const taxAmount = reverseCharge ? 0 : applyRounding(raw, method);
  return { taxableBase: base, ratePct: rate, taxAmount, reverseCharge, exempt };
}

export interface TaxLine {
  taxableBase: number;
  ratePct: number;
  category?: RateCategory;
  reverseCharge?: boolean;
}

/**
 * Aggregate a multi-line invoice. The 'line' method rounds each line
 * independently then sums; 'invoice' sums raw tax then rounds once; 'bankers'
 * rounds each line half-to-even. Reverse-charge lines contribute base but no
 * output tax.
 */
export function computeInvoice(
  lines: TaxLine[],
  method: RoundingMethod = 'line',
): { taxableBase: number; taxAmount: number } {
  const rows = lines || [];
  let base = 0;
  if (method === 'invoice') {
    let rawTax = 0;
    for (const line of rows) {
      const result = computeTax({ ...line, roundingMethod: 'line' });
      base += result.taxableBase;
      const lineBase = round2(Math.max(0, Number(line.taxableBase) || 0));
      const lineRate = Math.max(0, Number(line.ratePct) || 0);
      const exempt = (line.category || 'standard') === 'exempt' || line.category === 'zero';
      if (!exempt && !line.reverseCharge && lineBase > 0) {
        rawTax += (lineBase * lineRate) / 100;
      }
    }
    base = round2(base);
    return { taxableBase: base, taxAmount: applyRounding(rawTax, 'invoice') };
  }
  let tax = 0;
  for (const line of rows) {
    const result = computeTax({ ...line, roundingMethod: method });
    base += result.taxableBase;
    tax += result.taxAmount;
  }
  return { taxableBase: round2(base), taxAmount: applyRounding(tax, method === 'bankers' ? 'bankers' : 'line') };
}

/** Extract the net (tax-exclusive) amount from a gross (tax-inclusive) figure. */
export function netFromGross(gross: number, ratePct: number): { net: number; tax: number } {
  const value = Math.max(0, Number(gross) || 0);
  const rate = Math.max(0, Number(ratePct) || 0);
  if (rate === 0) return { net: round2(value), tax: 0 };
  const net = round2(value / (1 + rate / 100));
  return { net, tax: round2(value - net) };
}

export interface CertificateLike {
  status: 'active' | 'expired' | 'revoked';
  issuedOn: string;
  expiresOn?: string | null;
}

/** Validate that an exemption certificate covers the supply date. */
export function validateExemption(
  certificate: CertificateLike | null | undefined,
  date: string,
): { valid: boolean; reason: string } {
  if (!certificate) return { valid: false, reason: 'no_certificate' };
  if (certificate.status === 'revoked') return { valid: false, reason: 'revoked' };
  if (certificate.status === 'expired') return { valid: false, reason: 'expired' };
  if (certificate.issuedOn && date < certificate.issuedOn) {
    return { valid: false, reason: 'not_yet_valid' };
  }
  if (certificate.expiresOn && date > certificate.expiresOn) {
    return { valid: false, reason: 'expired' };
  }
  return { valid: true, reason: 'valid' };
}

/** Last calendar day of a YYYY-MM period. */
export function periodEnd(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${period}-${String(lastDay).padStart(2, '0')}`;
}

/** Add whole months to a YYYY-MM period, returning a new YYYY-MM period. */
export function addMonthsToPeriod(period: string, months: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return '';
  let year = Number(match[1]);
  let month = Number(match[2]) - 1 + Math.trunc(months);
  year += Math.floor(month / 12);
  month = ((month % 12) + 12) % 12;
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

/**
 * Statutory due date for a filing period: the 20th of the following month for
 * monthly/quarterly/annual filers. Falls back to the period end when the period
 * is malformed.
 */
export function dueDateForPeriod(period: string): string {
  const next = addMonthsToPeriod(period, 1);
  if (!next) return periodEnd(period);
  return `${next}-20`;
}

export interface FilingLines {
  direction: 'sale' | 'purchase';
  taxableBase: number;
  taxAmount: number;
}

/** Aggregate determinations into a net VAT/GST payable for a filing period. */
export function summarizeFiling(lines: FilingLines[]): {
  taxableSales: number;
  outputTax: number;
  taxablePurchases: number;
  inputTax: number;
  netPayable: number;
} {
  let taxableSales = 0;
  let outputTax = 0;
  let taxablePurchases = 0;
  let inputTax = 0;
  for (const line of lines || []) {
    const base = round2(Math.max(0, Number(line.taxableBase) || 0));
    const tax = round2(Math.max(0, Number(line.taxAmount) || 0));
    if (line.direction === 'sale') {
      taxableSales += base;
      outputTax += tax;
    } else {
      taxablePurchases += base;
      inputTax += tax;
    }
  }
  taxableSales = round2(taxableSales);
  outputTax = round2(outputTax);
  taxablePurchases = round2(taxablePurchases);
  inputTax = round2(inputTax);
  return {
    taxableSales,
    outputTax,
    taxablePurchases,
    inputTax,
    netPayable: round2(outputTax - inputTax),
  };
}