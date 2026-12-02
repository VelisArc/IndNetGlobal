/**
 * Pure, deterministic tax-determination arithmetic. No Nest or database
 * dependencies so jurisdiction, place-of-supply and rate-resolution rules can
 * be tested exhaustively. Amounts are rounded to two decimals with a single
 * half-up rule to keep line and document totals reconcilable.
 */

export type SupplyType = 'intrastate' | 'interstate' | 'export' | 'import';
export type ChargeBasis = 'forward' | 'reverse';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Resolve the supply type from supplier and recipient region codes. A blank
 * region is treated as a cross-border export so the caller must supply an
 * explicit region for domestic trade. Matching non-empty regions are
 * intra-state; differing regions are inter-state.
 */
export function resolveSupplyType(
  supplierRegion: string,
  recipientRegion: string,
): SupplyType {
  const from = String(supplierRegion || '').trim().toUpperCase();
  const to = String(recipientRegion || '').trim().toUpperCase();
  if (!from || !to) return 'export';
  return from === to ? 'intrastate' : 'interstate';
}

export interface TaxSplit {
  base: number;
  central: number;
  state: number;
  integrated: number;
  total: number;
}

/**
 * Split a tax amount across the GST component that applies to the supply type:
 * intra-state attracts CGST + SGST (each half of the rate), inter-state
 * attracts IGST (the full rate), and export/import attract IGST. The two
 * halves are rounded independently and the odd paisa is assigned to the
 * central component so the split always reconciles to the document total.
 */
export function splitGst(totalTax: number, supplyType: SupplyType): TaxSplit {
  const total = round2(Math.max(0, num(totalTax)));
  if (supplyType === 'intrastate') {
    const central = round2(total / 2);
    const state = round2(total - central);
    return { base: 0, central, state, integrated: 0, total };
  }
  return { base: 0, central: 0, state: 0, integrated: total, total };
}

export interface LineInput {
  taxable_amount: number;
  rate_pct: number;
  supply_type: SupplyType;
  exempt?: boolean;
  exemption_pct?: number;
  charge_basis?: ChargeBasis;
  quantity?: number;
}

export interface LineResult {
  taxable_amount: number;
  exempt_amount: number;
  effective_taxable: number;
  rate_pct: number;
  tax_amount: number;
  split: TaxSplit;
  charge_basis: ChargeBasis;
}

/**
 * Compute the tax for a single line. Exemption is applied first (full exemption
 * when `exempt` is true, otherwise a partial `exemption_pct`), then the rate is
 * applied to the surviving taxable value. Reverse-charge lines carry the same
 * computed amount but are flagged so the document can post the liability to the
 * recipient instead of the supplier.
 */
export function computeLine(input: LineInput): LineResult {
  const taxable = round2(Math.max(0, num(input.taxable_amount)));
  const rate = Math.max(0, num(input.rate_pct));
  const basis: ChargeBasis = input.charge_basis === 'reverse' ? 'reverse' : 'forward';
  let exemptAmount = 0;
  if (input.exempt === true) {
    exemptAmount = taxable;
  } else if (num(input.exemption_pct) > 0) {
    exemptAmount = round2(taxable * (Math.min(100, num(input.exemption_pct)) / 100));
  }
  const effectiveTaxable = round2(Math.max(0, taxable - exemptAmount));
  const tax = round2(effectiveTaxable * (rate / 100));
  return {
    taxable_amount: taxable,
    exempt_amount: exemptAmount,
    effective_taxable: effectiveTaxable,
    rate_pct: rate,
    tax_amount: tax,
    split: splitGst(tax, input.supply_type),
    charge_basis: basis,
  };
}

export interface RateRow {
  rate_pct: number;
  effective_from: string;
  effective_to?: string | null;
}

/**
 * Resolve the single rate that is effective on a date. Rows are eligible when
 * `effective_from` is on or before the date and `effective_to` is null or on or
 * after it. When several rows qualify the latest `effective_from` wins; ties
 * break deterministically by the higher rate so resolution is stable.
 */
export function resolveRate(rates: RateRow[], date: string): number {
  const day = String(date || '').slice(0, 10);
  const eligible = (rates || []).filter((row) => {
    const from = String(row.effective_from || '').slice(0, 10);
    const to = row.effective_to ? String(row.effective_to).slice(0, 10) : null;
    if (!from || from > day) return false;
    if (to && to < day) return false;
    return true;
  });
  if (eligible.length === 0) return 0;
  eligible.sort((a, b) => {
    const byDate = String(b.effective_from).localeCompare(String(a.effective_from));
    if (byDate !== 0) return byDate;
    return num(b.rate_pct) - num(a.rate_pct);
  });
  return Math.max(0, num(eligible[0].rate_pct));
}

export interface DocumentSummary {
  lines: number;
  taxable: number;
  exempt: number;
  central: number;
  state: number;
  integrated: number;
  tax: number;
  total: number;
}

/** Aggregate line results into document-level totals that always reconcile. */
export function summarize(lines: LineResult[]): DocumentSummary {
  const rows = lines || [];
  const sum = (pick: (line: LineResult) => number) =>
    round2(rows.reduce((acc, line) => acc + pick(line), 0));
  const central = sum((line) => line.split.central);
  const state = sum((line) => line.split.state);
  const integrated = sum((line) => line.split.integrated);
  const tax = round2(central + state + integrated);
  const taxable = sum((line) => line.effective_taxable);
  const exempt = sum((line) => line.exempt_amount);
  return {
    lines: rows.length,
    taxable,
    exempt,
    central,
    state,
    integrated,
    tax,
    total: round2(taxable + tax),
  };
}

/**
 * Determine whether a document is a reverse-charge supply. Any reverse-charge
 * line makes the whole document reverse charge so the recipient posts the
 * liability; this mirrors the "any line triggers" behaviour used by GST.
 */
export function isReverseCharge(lines: LineResult[]): boolean {
  return (lines || []).some((line) => line.charge_basis === 'reverse');
}