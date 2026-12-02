/**
 * Pure arithmetic for accounts-payable, three-way matching, early-payment
 * discount optimisation, payment-run grouping and payables ageing.
 *
 * No Nest, TypeORM or database imports live here so the whole surface can be
 * unit-tested in isolation and reused by the service layer unchanged.
 */

export type InvoiceStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'paid'
  | 'rejected'
  | 'on_hold';

export type MatchStatus = 'matched' | 'tolerance' | 'mismatch' | 'unmatched';

export type DueState = 'current' | 'due_soon' | 'overdue';

export type AgingBucket = 'not_due' | '1-30' | '31-60' | '61-90' | '90+';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Inclusive-free day count between two instants (target - start). */
export function daysBetween(start: string | Date, target: string | Date): number {
  const a = new Date(start).getTime();
  const b = new Date(target).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.ceil((b - a) / 86400000);
}

/** Calendar-safe date addition in UTC so time zones cannot shift the day. */
export function addDays(value: string | Date, days: number): Date {
  const result = new Date(value instanceof Date ? value.getTime() : new Date(value).getTime());
  result.setUTCDate(result.getUTCDate() + Math.trunc(days));
  return result;
}

// ----------------------------------------------------------------- Invoice math

export interface LineLike {
  quantity?: number | string | null;
  unit_price?: number | string | null;
}

export function lineTotal(quantity: unknown, unitPrice: unknown): number {
  return round2(Math.max(0, num(quantity)) * Math.max(0, num(unitPrice)));
}

export interface InvoiceTotals {
  subtotal: number;
  tax: number;
  total: number;
}

/** Subtotal is the sum of line totals; tax is applied to the subtotal. */
export function invoiceTotals(lines: LineLike[], taxRatePct = 0): InvoiceTotals {
  const subtotal = round2(
    (lines || []).reduce((sum, line) => sum + lineTotal(line.quantity, line.unit_price), 0),
  );
  const rate = Math.max(0, num(taxRatePct));
  const tax = round2(subtotal * (rate / 100));
  return { subtotal, tax, total: round2(subtotal + tax) };
}

const TERM_PATTERN = /(\d+)\s*days?/i;

/**
 * Resolve a due date from a payment-terms string. Supports "net 30",
 * "net 45", "due on receipt"/"immediate" (0) and bare day counts. Unknown or
 * empty terms fall back to `fallbackDays` (default 30) rather than guessing.
 */
export function resolveDueDate(
  invoiceDate: string | Date,
  terms: string | null | undefined,
  fallbackDays = 30,
): Date {
  const text = String(terms || '').trim();
  let days = fallbackDays;
  if (!text) {
    days = fallbackDays;
  } else if (/receipt|immediate|due\s*now|cod/i.test(text)) {
    days = 0;
  } else {
    const match = text.match(TERM_PATTERN);
    days = match ? Math.max(0, parseInt(match[1], 10)) : fallbackDays;
  }
  return addDays(invoiceDate, days);
}

export interface DueStatus {
  state: DueState;
  days_relative: number;
}

/** Positive days_relative means the due date is in the future. */
export function dueStatus(
  dueDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  soonDays = 7,
): DueStatus {
  if (!dueDate) return { state: 'current', days_relative: 36500 };
  const days = daysBetween(asOf, dueDate);
  if (days < 0) return { state: 'overdue', days_relative: days };
  if (days <= Math.max(0, Math.trunc(soonDays))) return { state: 'due_soon', days_relative: days };
  return { state: 'current', days_relative: days };
}

export function agingBucket(
  dueDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): AgingBucket {
  if (!dueDate) return 'not_due';
  const overdue = -daysBetween(asOf, dueDate);
  if (overdue <= 0) return 'not_due';
  if (overdue <= 30) return '1-30';
  if (overdue <= 60) return '31-60';
  if (overdue <= 90) return '61-90';
  return '90+';
}

// --------------------------------------------------------------- Three-way match

export interface MatchLineInput {
  line_number?: number | null;
  invoice_quantity?: number | string | null;
  invoice_price?: number | string | null;
  ordered_quantity?: number | string | null;
  ordered_price?: number | string | null;
  received_quantity?: number | string | null;
}

export interface MatchLineResult {
  line_number: number;
  invoice_amount: number;
  ordered_amount: number | null;
  received_amount: number | null;
  amount_variance: number;
  quantity_variance: number;
  status: MatchStatus;
}

export interface MatchOptions {
  quantityTolerancePct?: number;
  amountTolerancePct?: number;
}

export interface MatchSummary {
  lines: MatchLineResult[];
  status: MatchStatus;
  invoice_total: number;
  ordered_total: number;
  received_total: number;
  amount_variance: number;
  max_amount_variance: number;
  unmatched_lines: number;
  tolerance: MatchOptions;
}

function has(value: unknown): boolean {
  return value !== null && value !== undefined && value !== '';
}

/**
 * Three-way match of an invoice against purchase-order and goods-receipt data.
 * A line with neither an ordered nor a received quantity is "unmatched". When a
 * received quantity exists it is the baseline, otherwise the ordered quantity
 * is used. Variances inside the configured tolerances are "matched"; an amount
 * inside tolerance but a quantity outside it is flagged "tolerance"; anything
 * worse is a "mismatch".
 */
export function threeWayMatch(
  lines: MatchLineInput[],
  options: MatchOptions = {},
): MatchSummary {
  const qtyTol = Math.max(0, num(options.quantityTolerancePct));
  const amtTol = Math.max(0, num(options.amountTolerancePct));

  const results: MatchLineResult[] = (lines || []).map((line, index) => {
    const lineNumber = Math.trunc(num(line.line_number) || index + 1);
    const invoiceQty = Math.max(0, num(line.invoice_quantity));
    const invoicePrice = Math.max(0, num(line.invoice_price));
    const invoiceAmount = round2(invoiceQty * invoicePrice);

    const hasOrdered = has(line.ordered_quantity);
    const hasReceived = has(line.received_quantity);
    const orderedQty = hasOrdered ? Math.max(0, num(line.ordered_quantity)) : null;
    const receivedQty = hasReceived ? Math.max(0, num(line.received_quantity)) : null;

    const orderedPrice = has(line.ordered_price) ? Math.max(0, num(line.ordered_price)) : invoicePrice;
    const orderedAmount = orderedQty !== null ? round2(orderedQty * orderedPrice) : null;
    const receivedAmount = receivedQty !== null ? round2(receivedQty * orderedPrice) : null;

    if (!hasOrdered && !hasReceived) {
      return {
        line_number: lineNumber,
        invoice_amount: invoiceAmount,
        ordered_amount: null,
        received_amount: null,
        amount_variance: invoiceAmount,
        quantity_variance: invoiceQty,
        status: 'unmatched',
      };
    }

    const baselineAmount = (receivedAmount ?? orderedAmount) as number;
    const baselineQty = (receivedQty ?? orderedQty) as number;
    const amountVariance = round2(invoiceAmount - baselineAmount);
    const quantityVariance = round2(invoiceQty - baselineQty);

    const amountToleranceAbs = baselineAmount * (amtTol / 100);
    const qtyToleranceAbs = baselineQty * (qtyTol / 100);
    const amountOk = Math.abs(amountVariance) <= amountToleranceAbs + 0.005;
    const qtyOk = Math.abs(quantityVariance) <= qtyToleranceAbs + 0.0005;

    let status: MatchStatus;
    if (amountOk && qtyOk) status = 'matched';
    else if (amountOk && !qtyOk) status = 'tolerance';
    else status = 'mismatch';

    return {
      line_number: lineNumber,
      invoice_amount: invoiceAmount,
      ordered_amount: orderedAmount,
      received_amount: receivedAmount,
      amount_variance: amountVariance,
      quantity_variance: quantityVariance,
      status,
    };
  });

  const invoiceTotal = round2(results.reduce((sum, row) => sum + row.invoice_amount, 0));
  const orderedTotal = round2(
    results.reduce((sum, row) => sum + (row.ordered_amount ?? 0), 0),
  );
  const receivedTotal = round2(
    results.reduce((sum, row) => sum + (row.received_amount ?? 0), 0),
  );
  const amountVariance = round2(invoiceTotal - (receivedTotal || orderedTotal));
  const maxAmountVariance = results.reduce(
    (max, row) => Math.max(max, Math.abs(row.amount_variance)),
    0,
  );
  const unmatchedLines = results.filter((row) => row.status === 'unmatched').length;

  let status: MatchStatus = 'matched';
  if (unmatchedLines > 0) status = 'unmatched';
  else if (results.some((row) => row.status === 'mismatch')) status = 'mismatch';
  else if (results.some((row) => row.status === 'tolerance')) status = 'tolerance';

  return {
    lines: results,
    status,
    invoice_total: invoiceTotal,
    ordered_total: orderedTotal,
    received_total: receivedTotal,
    amount_variance: amountVariance,
    max_amount_variance: round2(maxAmountVariance),
    unmatched_lines: unmatchedLines,
    tolerance: { quantityTolerancePct: qtyTol, amountTolerancePct: amtTol },
  };
}

// ------------------------------------------------------- Early-payment discount

export interface EarlyPaymentInput {
  invoice_total: number | string;
  discount_pct: number | string;
  discount_days: number | string;
  net_days: number | string;
  cost_of_capital_pct?: number | string;
}

export interface EarlyPaymentDecision {
  gross_amount: number;
  discount_amount: number;
  net_amount: number;
  days_saved: number;
  effective_annual_return_pct: number;
  financing_cost: number;
  net_savings: number;
  recommend_early: boolean;
}

/**
 * Decide whether to capture an early-payment discount. The annualised return of
 * forgoing the discount is `d/(1-d) * 365/(net-discount)`; paying early is
 * worthwhile when that return beats the firm's cost of capital.
 */
export function earlyPaymentDecision(input: EarlyPaymentInput): EarlyPaymentDecision {
  const gross = round2(Math.max(0, num(input.invoice_total)));
  const discountPct = Math.min(100, Math.max(0, num(input.discount_pct)));
  const discountDays = Math.max(0, Math.trunc(num(input.discount_days)));
  const netDays = Math.max(0, Math.trunc(num(input.net_days)));
  const capitalPct = Math.max(0, num(input.cost_of_capital_pct));

  const discountAmount = round2(gross * (discountPct / 100));
  const netAmount = round2(gross - discountAmount);
  const daysSaved = Math.max(0, netDays - discountDays);

  let annualReturn = 0;
  if (discountPct > 0 && discountPct < 100 && daysSaved > 0) {
    annualReturn = round2((discountPct / (100 - discountPct)) * (365 / daysSaved) * 100);
  }

  const financingCost = round2(netAmount * (capitalPct / 100) * (daysSaved / 365));
  const netSavings = round2(discountAmount - financingCost);
  const recommendEarly = discountAmount > 0 && annualReturn > capitalPct && netSavings > 0;

  return {
    gross_amount: gross,
    discount_amount: discountAmount,
    net_amount: netAmount,
    days_saved: daysSaved,
    effective_annual_return_pct: annualReturn,
    financing_cost: financingCost,
    net_savings: netSavings,
    recommend_early: recommendEarly,
  };
}

// ----------------------------------------------------------- Payment-run grouping

export interface PaymentRunInvoiceInput {
  invoice_id?: string | null;
  invoice_number?: string | null;
  vendor_ref: string;
  vendor_name?: string | null;
  currency: string;
  total_amount: number | string;
  discount_pct?: number | string | null;
  discount_days?: number | string | null;
  net_days?: number | string | null;
  cost_of_capital_pct?: number | string | null;
}

export interface PaymentRunItem {
  invoice_id: string | null;
  invoice_number: string | null;
  gross_amount: number;
  discount_amount: number;
  net_amount: number;
  pay_early: boolean;
}

export interface PaymentGroup {
  vendor_ref: string;
  vendor_name: string | null;
  currency: string;
  invoice_count: number;
  gross_total: number;
  discount_total: number;
  net_total: number;
  items: PaymentRunItem[];
}

/**
 * Group invoices into per-vendor, per-currency payment groups and compute the
 * optimal early-payment discount for each invoice. Currencies are never mixed
 * inside a group so a payment run can be settled in a single currency.
 */
export function groupInvoicesForPayment(
  invoices: PaymentRunInvoiceInput[],
): PaymentGroup[] {
  const groups = new Map<string, PaymentGroup>();

  for (const invoice of invoices || []) {
    const vendorRef = String(invoice.vendor_ref || '').trim();
    const currency = String(invoice.currency || '').trim().toUpperCase();
    if (!vendorRef || !currency) continue;
    const key = `${vendorRef}::${currency}`;

    const decision = earlyPaymentDecision({
      invoice_total: invoice.total_amount,
      discount_pct: invoice.discount_pct ?? 0,
      discount_days: invoice.discount_days ?? 0,
      net_days: invoice.net_days ?? 0,
      cost_of_capital_pct: invoice.cost_of_capital_pct ?? 0,
    });

    const item: PaymentRunItem = {
      invoice_id: invoice.invoice_id ?? null,
      invoice_number: invoice.invoice_number ?? null,
      gross_amount: decision.gross_amount,
      discount_amount: decision.recommend_early ? decision.discount_amount : 0,
      net_amount: decision.recommend_early ? decision.net_amount : decision.gross_amount,
      pay_early: decision.recommend_early,
    };

    const existing = groups.get(key);
    if (existing) {
      existing.invoice_count += 1;
      existing.gross_total = round2(existing.gross_total + item.gross_amount);
      existing.discount_total = round2(existing.discount_total + item.discount_amount);
      existing.net_total = round2(existing.net_total + item.net_amount);
      existing.items.push(item);
    } else {
      groups.set(key, {
        vendor_ref: vendorRef,
        vendor_name: invoice.vendor_name ?? null,
        currency,
        invoice_count: 1,
        gross_total: item.gross_amount,
        discount_total: item.discount_amount,
        net_total: item.net_amount,
        items: [item],
      });
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) => b.net_total - a.net_total || a.vendor_ref.localeCompare(b.vendor_ref),
  );
}

// --------------------------------------------------------------- Ageing summary

export interface AgingInput {
  due_date?: string | Date | null;
  total_amount: number | string;
}

export interface AgingRow {
  bucket: AgingBucket;
  count: number;
  amount: number;
}

export interface AgingSummary {
  as_of: string;
  buckets: AgingRow[];
  total_amount: number;
  overdue_amount: number;
  overdue_pct: number;
}

const BUCKET_ORDER: AgingBucket[] = ['not_due', '1-30', '31-60', '61-90', '90+'];

export function agingSummary(
  invoices: AgingInput[],
  asOf: string | Date = new Date(),
): AgingSummary {
  const buckets = new Map<AgingBucket, AgingRow>(
    BUCKET_ORDER.map((bucket) => [bucket, { bucket, count: 0, amount: 0 }]),
  );
  let total = 0;
  let overdue = 0;

  for (const invoice of invoices || []) {
    const bucket = agingBucket(invoice.due_date, asOf);
    const amount = round2(Math.max(0, num(invoice.total_amount)));
    const row = buckets.get(bucket)!;
    row.count += 1;
    row.amount = round2(row.amount + amount);
    total = round2(total + amount);
    if (bucket !== 'not_due') overdue = round2(overdue + amount);
  }

  return {
    as_of: new Date(asOf).toISOString().slice(0, 10),
    buckets: BUCKET_ORDER.map((bucket) => buckets.get(bucket)!),
    total_amount: total,
    overdue_amount: overdue,
    overdue_pct: total > 0 ? round2((overdue / total) * 100) : 0,
  };
}

// ----------------------------------------------------------- Duplicate detection

/** Normalised fingerprint used to flag potential duplicate vendor invoices. */
export function invoiceFingerprint(
  vendorRef: string,
  invoiceNumber: string,
): string {
  const vendor = String(vendorRef || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const number = String(invoiceNumber || '').trim().toUpperCase().replace(/[\s-]+/g, '');
  return `${vendor}::${number}`;
}

export interface PayablesStatsInput {
  status: string;
  total_amount: number | string;
  due_date?: string | Date | null;
}

export function payablesStats(
  invoices: PayablesStatsInput[],
  asOf: string | Date = new Date(),
) {
  const rows = invoices || [];
  const open = rows.filter((row) => !['paid', 'rejected'].includes(row.status));
  const overdue = open.filter((row) => dueStatus(row.due_date, asOf).state === 'overdue');
  const dueSoon = open.filter((row) => dueStatus(row.due_date, asOf).state === 'due_soon');
  const sum = (list: PayablesStatsInput[]) =>
    round2(list.reduce((total, row) => total + Math.max(0, num(row.total_amount)), 0));

  return {
    total: rows.length,
    open_count: open.length,
    open_amount: sum(open),
    overdue_count: overdue.length,
    overdue_amount: sum(overdue),
    due_soon_count: dueSoon.length,
    due_soon_amount: sum(dueSoon),
    paid_count: rows.filter((row) => row.status === 'paid').length,
    pending_approval_count: rows.filter((row) => row.status === 'pending_approval').length,
    scheduled_count: rows.filter((row) => row.status === 'scheduled').length,
  };
}