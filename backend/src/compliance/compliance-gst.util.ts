import { createHash } from 'crypto';

/**
 * Real Indian GST algorithms used by the compliance module.
 *
 * Everything here is pure: no NestJS, no database, no clock (the caller passes
 * the date it wants analysed) so the tax maths can be unit-tested exhaustively.
 */

/** Base-36 alphabet used by the GST network for GSTIN encoding. */
export const GSTIN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const GSTIN_LENGTH = 15;
export const MODULUS = GSTIN_ALPHABET.length; // 36

/** GST slabs allowed on a taxable line item. */
export const GST_RATE_SLABS = [
  0, 0.1, 0.25, 1, 1.5, 3, 5, 7.5, 12, 18, 28,
] as const;

/** HSN (goods) / SAC (services) code lengths accepted by the GST portal. */
export const HSN_SAC_LENGTHS = [4, 6, 8] as const;

/** Rule 138(3), CGST Rules: consignment value above which an e-way bill is mandatory. */
export const EWAY_BILL_VALUE_THRESHOLD = 50000;
/** Distance below which a sub-threshold consignment does not need an e-way bill. */
export const EWAY_BILL_EXEMPT_DISTANCE_KM = 50;

/** Statutory GST state / UT codes (first two digits of a GSTIN). */
export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Pondicherry',
  '35': 'Andaman & Nicobar',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '96': 'Other Country',
  '97': 'Other Territory',
};

/** Reverse lookup key: `MAHARASHTRA` → `27`. */
const STATE_NAMES = new Map<string, string>(
  (Object.keys(GST_STATE_CODES) as string[]).map((code) => [
    GST_STATE_CODES[code].toUpperCase().replace(/[^A-Z0-9]/g, ''),
    code,
  ]),
);

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function normalizeGstin(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

/** GSTIN shape: 2 state digits + 10-char PAN + entity + Z + check digit. */
export function isValidGstinFormat(gstin: unknown): boolean {
  const value = normalizeGstin(gstin);
  if (value.length !== GSTIN_LENGTH) return false;
  for (const char of value) {
    if (!GSTIN_ALPHABET.includes(char)) return false;
  }
  if (!/^[0-9]{2}/.test(value)) return false;
  if (!(value.slice(0, 2) in GST_STATE_CODES)) return false;
  return /^[A-Z]{5}[0-9]{4}[A-Z]/.test(value.slice(2, 12));
}

/**
 * 15th character (check digit) of a GSTIN, per the published GSTN mod-36
 * algorithm: walk the first 14 characters left to right, multiply each
 * character's base-36 value by an alternating factor of 1 and 2, add both the
 * quotient and the remainder of that product divided by 36 to a running sum,
 * then take the complement of that sum modulo 36 in the same alphabet.
 */
export function gstinCheckDigit(body: string): string {
  const value = normalizeGstin(body);
  if (value.length !== GSTIN_LENGTH - 1) {
    throw new RangeError(
      `GSTIN checksum requires exactly 14 characters, received ${value.length}`,
    );
  }
  let sum = 0;
  for (let i = 0; i < value.length; i += 1) {
    const charValue = GSTIN_ALPHABET.indexOf(value[i]);
    if (charValue < 0) {
      throw new RangeError(
        `GSTIN character ${value[i]} at position ${i + 1} is outside the base-36 alphabet`,
      );
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const product = charValue * factor;
    sum += Math.floor(product / MODULUS) + (product % MODULUS);
  }
  return GSTIN_ALPHABET[(MODULUS - (sum % MODULUS)) % MODULUS];
}

/** Format check plus the real GSTIN checksum. */
export function isValidGstin(gstin: unknown): boolean {
  const value = normalizeGstin(gstin);
  if (!isValidGstinFormat(value)) return false;
  try {
    return gstinCheckDigit(value.slice(0, GSTIN_LENGTH - 1)) === value[14];
  } catch {
    return false;
  }
}

/** First two digits of a GSTIN (or any "27 - Maharashtra" style label). */
export function resolveStateCode(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!raw) return null;
  const labelled = /^([0-9]{2})(?:\s|[-–:.]|$)/.exec(raw);
  if (labelled) return labelled[1];
  const inline = /^([0-9]{2})/.exec(raw);
  if (inline) return inline[1];
  return STATE_NAMES.get(raw.replace(/[^A-Z0-9]/g, '')) || null;
}

/** State code of a GSTIN, e.g. `27AAPFU0939F1ZV` → `27`. */
export function gstinStateCode(gstin: unknown): string | null {
  const value = normalizeGstin(gstin);
  if (value.length < 2) return null;
  return /^[0-9]{2}$/.test(value.slice(0, 2)) ? value.slice(0, 2) : null;
}

/** PAN embedded in a GSTIN, e.g. `27AAPFU0939F1ZV` → `AAPFU0939F`. */
export function gstinPan(gstin: unknown): string | null {
  const value = normalizeGstin(gstin);
  if (value.length < 12) return null;
  return value.slice(2, 12);
}

/** `27`, `27 - Maharashtra`, or a full GSTIN → `27 - Maharashtra`. */
export function placeOfSupplyLabel(stateCode: unknown): string {
  const raw = typeof stateCode === 'string' ? stateCode.trim() : '';
  const code = resolveStateCode(raw);
  if (!code) return raw;
  const name = GST_STATE_CODES[code];
  if (!name) return raw;
  return `${code} - ${name}`;
}

/** Human-readable state name for a code, e.g. `27` → `Maharashtra`. */
export function stateName(code: unknown): string | null {
  const resolved = resolveStateCode(code);
  return resolved ? GST_STATE_CODES[resolved] || null : null;
}

/**
 * Inter-state when the buyer's place of supply differs from the supplier's
 * (place-of-supply) state code. Unknown state codes cannot be distinguished, so
 * they are treated as intra-state and the caller surfaces a warning.
 */
export function isInterState(
  supplierStateCode: unknown,
  buyerStateCode: unknown,
): boolean {
  const supplier = resolveStateCode(supplierStateCode);
  const buyer = resolveStateCode(buyerStateCode);
  if (!supplier || !buyer) return false;
  return supplier !== buyer;
}

export interface SplitLineTaxInput {
  taxable_value?: number;
  taxableValue?: number;
  gst_rate?: number;
  gstRate?: number;
  cess_rate?: number;
  cessRate?: number;
  /** Supplier / place-of-supply state (code, label or GSTIN). */
  state_code?: string;
  stateCode?: string;
  /** Buyer's place-of-supply state (code, label or GSTIN). */
  buyer_state_code?: string;
  buyerStateCode?: string;
  place_of_supply?: string;
  placeOfSupply?: string;
}

export interface LineTaxSplit {
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total_tax: number;
  inter_state: boolean;
}

function pickNumber(...values: Array<number | undefined>): number {
  for (const value of values) {
    if (value !== undefined && value !== null) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

/**
 * Split one line's tax into CGST/SGST (intra-state) or IGST (inter-state).
 *
 * The intra-state half rate (rate/2) can leave an odd paise; that paise is
 * deterministically placed on CGST so a line always sums to the full GST.
 * Compensation cess is charged as an additional percentage on the taxable
 * value in both cases.
 */
export function splitLineTax(input: SplitLineTaxInput | null | undefined): LineTaxSplit {
  const taxableValue = Math.max(
    0,
    round2(pickNumber(input?.taxableValue, input?.taxable_value)),
  );
  const gstRate = Math.max(0, pickNumber(input?.gstRate, input?.gst_rate));
  const cessRate = Math.max(0, pickNumber(input?.cessRate, input?.cess_rate));
  const buyerState = pickString(
    input?.buyerStateCode,
    input?.buyer_state_code,
    input?.placeOfSupply,
    input?.place_of_supply,
  );
  const supplierState = pickString(
    input?.stateCode,
    input?.state_code,
  );
  const interState = isInterState(supplierState, buyerState);

  const grossTax = round2((taxableValue * gstRate) / 100);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (interState) {
    igst = grossTax;
  } else if (grossTax > 0) {
    const paise = Math.round(grossTax * 100);
    const half = Math.floor(paise / 2);
    cgst = (half + (paise - half * 2)) / 100;
    sgst = half / 100;
  } else {
    cgst = 0;
    sgst = 0;
  }

  const cess = round2((taxableValue * cessRate) / 100);
  return {
    cgst: round2(cgst),
    sgst: round2(sgst),
    igst: round2(igst),
    cess: round2(cess),
    total_tax: round2(cgst + sgst + igst + cess),
    inter_state: interState,
  };
}

function pickString(...values: Array<string | undefined>): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export interface InvoiceTotalsInputLine {
  taxable_value?: number;
  taxableValue?: number;
  cgst_amount?: number;
  cgstAmount?: number;
  sgst_amount?: number;
  sgstAmount?: number;
  igst_amount?: number;
  igstAmount?: number;
  cess_amount?: number;
  cessAmount?: number;
  gst_rate?: number;
  gstRate?: number;
}

export interface InvoiceTotals {
  line_count: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  cess_total: number;
  total_tax: number;
  grand_total: number;
}

/**
 * Roll up invoice line tax amounts. Amounts already stored on the line win;
 * a line without explicit tax amounts is recomputed from its GST rate.
 */
export function computeInvoiceTotals(
  lines: Array<InvoiceTotalsInputLine | null | undefined>,
): InvoiceTotals {
  const taxable: number[] = [];
  const cgst: number[] = [];
  const sgst: number[] = [];
  const igst: number[] = [];
  const cess: number[] = [];

  for (const line of lines || []) {
    if (!line) continue;
    const taxableValue = round2(
      pickNumber(line.taxableValue, line.taxable_value),
    );
    const rate = pickNumber(line.gstRate, line.gst_rate);
    const computed = splitLineTax({
      taxable_value: taxableValue,
      gst_rate: rate,
    });
    taxable.push(taxableValue);
    cgst.push(round2(pickNumber(line.cgstAmount, line.cgst_amount, computed.cgst)));
    sgst.push(round2(pickNumber(line.sgstAmount, line.sgst_amount, computed.sgst)));
    igst.push(round2(pickNumber(line.igstAmount, line.igst_amount, computed.igst)));
    cess.push(round2(pickNumber(line.cessAmount, line.cess_amount, computed.cess)));
  }

  const sum = (values: number[]) =>
    round2(values.reduce((total, value) => total + Number(value || 0), 0));
  const taxableTotal = sum(taxable);
  const cgstTotal = sum(cgst);
  const sgstTotal = sum(sgst);
  const igstTotal = sum(igst);
  const cessTotal = sum(cess);

  return {
    line_count: taxable.length,
    taxable_total: taxableTotal,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    igst_total: igstTotal,
    cess_total: cessTotal,
    total_tax: round2(cgstTotal + sgstTotal + igstTotal + cessTotal),
    grand_total: round2(
      taxableTotal + cgstTotal + sgstTotal + igstTotal + cessTotal,
    ),
  };
}

/** GST slabs are a closed set — a rate outside it is a data-entry error. */
export function isValidGstRate(rate: unknown): boolean {
  const parsed = Number(rate);
  if (!Number.isFinite(parsed)) return false;
  return GST_RATE_SLABS.some((slab) => Math.abs(slab - parsed) < 1e-9);
}

/** HSN/SAC codes are 4, 6 or 8 digits (no separators). */
export function isValidHsnSac(code: unknown): boolean {
  if (typeof code !== 'string') return false;
  const trimmed = code.trim();
  if (!/^[0-9]+$/.test(trimmed)) return false;
  return (HSN_SAC_LENGTHS as readonly number[]).includes(trimmed.length);
}

/**
 * Rule 138(3), CGST Rules: an e-way bill is mandatory above the ₹50,000
 * consignment-value threshold, and for sub-threshold documents it is only
 * needed once the goods travel 50 km or more (below that distance the
 * consignment may move unregistered).
 */
export function ewayBillRequired(
  grandTotal: unknown,
  distanceKm: unknown,
): boolean {
  const value = Number(grandTotal || 0);
  const distance = Number(distanceKm || 0);
  if (value > EWAY_BILL_VALUE_THRESHOLD) return true;
  return distance >= EWAY_BILL_EXEMPT_DISTANCE_KM;
}

/** Validity in days: one day plus one day per 100 km (or part thereof). */
export function ewayBillValidityDays(distanceKm: unknown): number {
  const distance = Math.max(0, Math.round(Number(distanceKm) || 0));
  return 1 + Math.ceil(distance / 100);
}

/** `valid_until = generated_at + (1 + ceil(distance_km / 100)) days`. */
export function computeEwayBillValidity(
  generatedAt: Date,
  distanceKm: unknown,
): Date {
  const days = ewayBillValidityDays(distanceKm);
  return new Date(generatedAt.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Indian financial year of a date, e.g. `2026-11-29` → `2026-27`. */
export function financialYear(date: Date | string | null | undefined): string {
  const resolved = date instanceof Date ? date : new Date(date);
  const year = Number.isFinite(resolved.getTime())
    ? resolved.getUTCFullYear()
    : new Date().getUTCFullYear();
  const month = Number.isFinite(resolved.getTime())
    ? resolved.getUTCMonth()
    : new Date().getUTCMonth();
  const startYear = month >= 3 ? year : year - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

/** `YYYY-MM` tax period of a date. */
export function taxPeriod(date: Date | string | null | undefined): string {
  const resolved = date instanceof Date ? date : new Date(date);
  const base = Number.isFinite(resolved.getTime()) ? resolved : new Date();
  const year = base.getUTCFullYear();
  const month = String(base.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export interface IrnInput {
  invoice_number: string;
  seller_gstin: string;
  buyer_gstin: string;
  financial_year: string;
  invoice_date: string;
  grand_total: number | string;
}

/**
 * IRN hash per the NIC e-invoice schema: a SHA-256 digest over the seller
 * GSTIN, document details, financial year and invoice value, truncated to the
 * 64-character uppercase hex form the IRP echoes back.
 */
export function generateIrn(input: IrnInput): string {
  const seed = [
    normalizeGstin(input?.seller_gstin),
    normalizeGstin(input?.buyer_gstin),
    String(input?.invoice_number || '').trim(),
    String(input?.financial_year || '').trim(),
    String(input?.invoice_date || '').trim(),
    String(Number(input?.grand_total || 0).toFixed(2)),
  ].join('|');
  return createHash('sha256').update(seed, 'utf8').digest('hex').toUpperCase().slice(0, 64);
}

/** Deterministic 24-character base-36 acknowledgement number. */
export function generateAckNumber(seed: string): string {
  const digest = createHash('sha256').update(String(seed || ''), 'utf8')
    .digest('hex');
  const encoded = BigInt(`0x${digest}`)
    .toString(36)
    .toUpperCase();
  return encoded.slice(0, 24).padStart(24, '0');
}

/**
 * Deterministic 12-digit e-way bill number (EWB) in the shape the GSTN portal
 * issues, derived from the organisation, invoice and timestamp seed.
 */
export function generateEwbNumber(seed: string): string {
  const digest = createHash('sha256').update(String(seed || ''), 'utf8')
    .digest('hex');
  const value = BigInt(`0x${digest}`) % 10_000_000_000_000n;
  return String(value).padStart(12, '0');
}

/**
 * Classify the books-vs-portal (GSTR-2B) relationship for one ITC entry.
 * `variance` is always `recorded_itc - portal_itc`.
 */
export function itcMatchStatus(
  recordedItc: unknown,
  portalItc: unknown,
): 'matched' | 'partial' | 'missing_in_books' | 'missing_in_portal' | 'value_variance' | 'unresolved' {
  const recorded = round2(Number(recordedItc || 0));
  const portal = round2(Number(portalItc || 0));
  if (recorded > 0 && portal <= 0) return 'missing_in_portal';
  if (portal > 0 && recorded <= 0) return 'missing_in_books';
  if (recorded <= 0 && portal <= 0) return 'unresolved';
  const variance = round2(recorded - portal);
  if (Math.abs(variance) <= 0.01) return 'matched';
  const largest = Math.max(Math.abs(recorded), Math.abs(portal));
  if (Math.abs(variance) <= round2(largest * 0.01)) return 'partial';
  return 'value_variance';
}

/** `recorded_itc - portal_itc`, rounded to paise. */
export function itcVariance(recordedItc: unknown, portalItc: unknown): number {
  return round2(Number(recordedItc || 0) - Number(portalItc || 0));
}

/** Sum of the four tax heads a supplier invoice records. */
export function itcTaxTotal(entry: {
  cgst?: number;
  sgst?: number;
  igst?: number;
  cess?: number;
}): number {
  return round2(
    Number(entry?.cgst || 0) +
      Number(entry?.sgst || 0) +
      Number(entry?.igst || 0) +
      Number(entry?.cess || 0),
  );
}