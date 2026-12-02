/**
 * Pure arithmetic and matching rules for customs declarations. No Nest,
 * TypeORM or network imports: valuation, duty, screening and risk rules are
 * deterministic and independently testable.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const INCOTERMS_WITHOUT_FREIGHT = ['CIF', 'CFR', 'DAP', 'DDP', 'DAT', 'DPU'];
const INCOTERMS_WITHOUT_INSURANCE = ['CIF', 'DAP', 'DDP', 'DAT', 'DPU'];

export interface ValuationInput {
  invoice_value: number;
  freight?: number;
  insurance?: number;
  currency_rate?: number;
  incoterm?: string;
}

export interface ValuationResult {
  assessable_foreign: number;
  assessable_local: number;
  freight_added: number;
  insurance_added: number;
  incoterm: string;
}

/**
 * Build the customs assessable value. Incoterms already including freight or
 * insurance are not charged twice; all other terms add both conservatively.
 */
export function assessableValue(input: ValuationInput): ValuationResult {
  const invoice = Math.max(0, Number(input.invoice_value) || 0);
  const term = String(input.incoterm || 'FOB').toUpperCase();
  const freight = Math.max(0, Number(input.freight) || 0);
  const insurance = Math.max(0, Number(input.insurance) || 0);
  const rate = Number(input.currency_rate) > 0 ? Number(input.currency_rate) : 1;
  const freightAdded = INCOTERMS_WITHOUT_FREIGHT.includes(term) ? 0 : freight;
  const insuranceAdded = INCOTERMS_WITHOUT_INSURANCE.includes(term) ? 0 : insurance;
  const foreign = round2(invoice + freightAdded + insuranceAdded);
  return {
    assessable_foreign: foreign,
    assessable_local: round2(foreign * rate),
    freight_added: round2(freightAdded),
    insurance_added: round2(insuranceAdded),
    incoterm: term,
  };
}

export interface DutyInput {
  assessable_value: number;
  duty_rate_pct?: number;
  tax_rate_pct?: number;
  cess_rate_pct?: number;
  anti_dumping_rate_pct?: number;
}

export interface DutyResult {
  assessable_value: number;
  duty_amount: number;
  tax_amount: number;
  cess_amount: number;
  anti_dumping_amount: number;
  total_payable: number;
}

/** Duty and cess are charged on assessable value; tax is charged on the sum. */
export function computeDuty(input: DutyInput): DutyResult {
  const assessable = round2(Math.max(0, Number(input.assessable_value) || 0));
  const duty = round2(assessable * Math.max(0, Number(input.duty_rate_pct) || 0) / 100);
  const antiDumping = round2(
    assessable * Math.max(0, Number(input.anti_dumping_rate_pct) || 0) / 100,
  );
  const cess = round2(duty * Math.max(0, Number(input.cess_rate_pct) || 0) / 100);
  const taxBase = assessable + duty + antiDumping;
  const tax = round2(taxBase * Math.max(0, Number(input.tax_rate_pct) || 0) / 100);
  return {
    assessable_value: assessable,
    duty_amount: duty,
    tax_amount: tax,
    cess_amount: cess,
    anti_dumping_amount: antiDumping,
    total_payable: round2(duty + tax + cess + antiDumping),
  };
}

/** A consignment below the threshold attracts no duty. */
export function isDeMinimis(invoiceValue: number, threshold: number): boolean {
  const value = Math.max(0, Number(invoiceValue) || 0);
  const limit = Math.max(0, Number(threshold) || 0);
  return limit > 0 && value <= limit;
}

/** Harmonised system codes are 6 to 10 digits, optionally dotted. */
export function isValidHsCode(code: string): boolean {
  const digits = String(code || '').replace(/[.\s]/g, '');
  return /^\d{6,10}$/.test(digits);
}

export function canonicalHsCode(code: string): string {
  return String(code || '').replace(/[.\s]/g, '');
}

const LEGAL_SUFFIXES = new Set([
  'PRIVATE', 'LIMITED', 'LTD', 'LLC', 'INC', 'CORP', 'CORPORATION',
  'COMPANY', 'CO', 'GMBH', 'PLC', 'SRL', 'SA', 'PVT',
]);

export function normalizePartyName(name: string): string[] {
  return String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !LEGAL_SUFFIXES.has(token));
}

export interface WatchEntry {
  name: string;
  country?: string;
  program?: string;
}

export interface ScreeningResult {
  match_score: number;
  matched_entries: Array<{ name: string; program?: string; score: number }>;
  disposition: 'clear' | 'review' | 'blocked';
}

/**
 * Token-overlap screening against a supplied watchlist. Country agreement is
 * a weak signal on its own and cannot produce a block without a name match.
 */
export function screenParty(
  candidateName: string,
  candidateCountry: string,
  watchlist: WatchEntry[],
): ScreeningResult {
  const candidateTokens = normalizePartyName(candidateName);
  const candidateSet = new Set(candidateTokens);
  const country = String(candidateCountry || '').toUpperCase();
  const matches: ScreeningResult['matched_entries'] = [];

  for (const entry of watchlist) {
    const entryTokens = normalizePartyName(entry.name);
    if (!entryTokens.length || !candidateSet.size) continue;
    const shared = entryTokens.filter((token) => candidateSet.has(token)).length;
    const overlap = shared / Math.max(entryTokens.length, candidateSet.size);
    const countryBonus =
      country && entry.country && country === String(entry.country).toUpperCase() ? 15 : 0;
    const score = Math.min(100, Math.round(overlap * 100 + countryBonus));
    if (score >= 40) {
      matches.push({ name: entry.name, program: entry.program, score });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  const best = matches[0]?.score || 0;
  const disposition: ScreeningResult['disposition'] =
    best >= 85 ? 'blocked' : best >= 60 ? 'review' : 'clear';
  return { match_score: best, matched_entries: matches.slice(0, 5), disposition };
}

export type OriginValidity = 'not_issued' | 'valid' | 'expiring' | 'expired';

/** An origin certificate within 30 days of expiry is flagged as expiring. */
export function originValidity(
  issueDate: string | Date | null | undefined,
  expiryDate: string | Date | null | undefined,
  asOf: Date = new Date(),
): OriginValidity {
  if (!issueDate || !expiryDate) return 'not_issued';
  const issued = new Date(issueDate).getTime();
  const expiry = new Date(expiryDate).getTime();
  const now = asOf.getTime();
  if (!Number.isFinite(issued) || !Number.isFinite(expiry)) return 'not_issued';
  if (issued > now || expiry <= now) return expiry <= now ? 'expired' : 'not_issued';
  if (expiry - now <= 30 * 86400000) return 'expiring';
  return 'valid';
}

export interface DeclarationRiskInput {
  restricted_hs: boolean;
  license_required: boolean;
  screening_score: number;
  origin_status: OriginValidity;
  duty_unpaid: boolean;
  missing_documents: number;
}

export interface DeclarationRiskResult {
  score: number;
  band: 'low' | 'medium' | 'high' | 'critical';
  reasons: string[];
}

/** Transparent additive risk score used to place a customs hold. */
export function declarationRisk(input: DeclarationRiskInput): DeclarationRiskResult {
  const reasons: string[] = [];
  let score = 0;
  if (input.restricted_hs) { score += 35; reasons.push('restricted classification'); }
  if (input.license_required) { score += 15; reasons.push('license required'); }
  const screening = Math.max(0, Number(input.screening_score) || 0);
  if (screening >= 85) { score += 40; reasons.push('restricted party match'); }
  else if (screening >= 60) { score += 20; reasons.push('screening review'); }
  if (input.origin_status === 'expired' || input.origin_status === 'not_issued') {
    score += 15;
    reasons.push('origin certificate unavailable');
  } else if (input.origin_status === 'expiring') {
    score += 5;
    reasons.push('origin certificate expiring');
  }
  if (input.duty_unpaid) { score += 20; reasons.push('duty unpaid'); }
  const missing = Math.max(0, Number(input.missing_documents) || 0);
  if (missing > 0) { score += Math.min(20, missing * 5); reasons.push('documents missing'); }
  const bounded = Math.min(100, score);
  const band: DeclarationRiskResult['band'] =
    bounded >= 80 ? 'critical' : bounded >= 55 ? 'high' : bounded >= 30 ? 'medium' : 'low';
  return { score: bounded, band, reasons };
}
