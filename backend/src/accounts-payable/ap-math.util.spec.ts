import {
  addDays,
  agingBucket,
  agingSummary,
  daysBetween,
  dueStatus,
  earlyPaymentDecision,
  groupInvoicesForPayment,
  invoiceFingerprint,
  invoiceTotals,
  lineTotal,
  payablesStats,
  resolveDueDate,
  round2,
  threeWayMatch,
} from './ap-math.util';

describe('accounts-payable math', () => {
  it('computes line and invoice totals with tax', () => {
    expect(lineTotal(3, 10.5)).toBe(31.5);
    const totals = invoiceTotals(
      [
        { quantity: 2, unit_price: 100 },
        { quantity: 1, unit_price: 50 },
      ],
      18,
    );
    expect(totals.subtotal).toBe(250);
    expect(totals.tax).toBe(45);
    expect(totals.total).toBe(295);
  });

  it('treats negative and invalid line inputs as zero', () => {
    expect(lineTotal(-5, 10)).toBe(0);
    expect(lineTotal('x', 10)).toBe(0);
    expect(invoiceTotals([]).total).toBe(0);
  });

  it('resolves due dates from payment terms', () => {
    const base = '2026-01-01T00:00:00.000Z';
    expect(resolveDueDate(base, 'net 30').toISOString().slice(0, 10)).toBe('2026-01-31');
    expect(resolveDueDate(base, 'due on receipt').toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(resolveDueDate(base, '', 45).toISOString().slice(0, 10)).toBe('2026-02-15');
    expect(resolveDueDate(base, 'garbage', 15).toISOString().slice(0, 10)).toBe('2026-01-16');
  });

  it('adds days across month boundaries in UTC', () => {
    expect(addDays('2026-01-31T00:00:00.000Z', 1).toISOString().slice(0, 10)).toBe('2026-02-01');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
  });

  it('classifies due status and ageing buckets', () => {
    const asOf = '2026-06-01T00:00:00.000Z';
    expect(dueStatus('2026-05-01', asOf).state).toBe('overdue');
    expect(dueStatus('2026-06-03', asOf).state).toBe('due_soon');
    expect(dueStatus('2026-07-01', asOf).state).toBe('current');
    expect(agingBucket('2026-05-20', asOf)).toBe('1-30');
    expect(agingBucket('2026-03-01', asOf)).toBe('90+');
    expect(agingBucket('2026-07-20', asOf)).toBe('not_due');
  });

  it('matches three-way lines within and beyond tolerance', () => {
    const summary = threeWayMatch(
      [
        { line_number: 1, invoice_quantity: 10, invoice_price: 5, ordered_quantity: 10, ordered_price: 5, received_quantity: 10 },
        { line_number: 2, invoice_quantity: 10, invoice_price: 5, ordered_quantity: 10, ordered_price: 5, received_quantity: 8 },
        { line_number: 3, invoice_quantity: 5, invoice_price: 5 },
      ],
      { quantityTolerancePct: 0, amountTolerancePct: 0 },
    );
    expect(summary.lines[0].status).toBe('matched');
    expect(summary.lines[1].status).toBe('mismatch');
    expect(summary.lines[2].status).toBe('unmatched');
    expect(summary.status).toBe('unmatched');
    expect(summary.unmatched_lines).toBe(1);
    expect(summary.invoice_total).toBe(125);
  });

  it('flags a quantity-only variance as tolerance when amount is inside tolerance', () => {
    const summary = threeWayMatch(
      [{ invoice_quantity: 10, invoice_price: 5, ordered_quantity: 10, ordered_price: 5, received_quantity: 10 }],
      { quantityTolerancePct: 0, amountTolerancePct: 5 },
    );
    // amount matches exactly, quantity matches exactly -> matched
    expect(summary.status).toBe('matched');

    const qtyDrift = threeWayMatch(
      [{ invoice_quantity: 11, invoice_price: 5, ordered_quantity: 10, ordered_price: 5, received_quantity: 10 }],
      { quantityTolerancePct: 0, amountTolerancePct: 20 },
    );
    // amount variance 5 on baseline 50 = 10% (inside 20%), quantity drift -> tolerance
    expect(qtyDrift.lines[0].status).toBe('tolerance');
    expect(qtyDrift.status).toBe('tolerance');
  });

  it('computes an early-payment decision and recommends when return beats capital', () => {
    const decision = earlyPaymentDecision({
      invoice_total: 1000,
      discount_pct: 2,
      discount_days: 10,
      net_days: 30,
      cost_of_capital_pct: 12,
    });
    expect(decision.discount_amount).toBe(20);
    expect(decision.net_amount).toBe(980);
    expect(decision.days_saved).toBe(20);
    expect(decision.effective_annual_return_pct).toBeGreaterThan(30);
    expect(decision.recommend_early).toBe(true);
    expect(decision.net_savings).toBeGreaterThan(0);
  });

  it('does not recommend early payment when capital is expensive', () => {
    const decision = earlyPaymentDecision({
      invoice_total: 1000,
      discount_pct: 1,
      discount_days: 5,
      net_days: 30,
      cost_of_capital_pct: 80,
    });
    expect(decision.recommend_early).toBe(false);
  });

  it('groups invoices per vendor and currency and applies optimal discounts', () => {
    const groups = groupInvoicesForPayment([
      { invoice_id: 'a', vendor_ref: 'V1', currency: 'usd', total_amount: 1000, discount_pct: 2, discount_days: 10, net_days: 30, cost_of_capital_pct: 12 },
      { invoice_id: 'b', vendor_ref: 'V1', currency: 'USD', total_amount: 500 },
      { invoice_id: 'c', vendor_ref: 'V2', currency: 'EUR', total_amount: 200 },
    ]);
    expect(groups).toHaveLength(2);
    const v1 = groups.find((group) => group.vendor_ref === 'V1')!;
    expect(v1.invoice_count).toBe(2);
    expect(v1.currency).toBe('USD');
    expect(v1.gross_total).toBe(1500);
    expect(v1.discount_total).toBe(20);
    expect(v1.net_total).toBe(1480);
  });

  it('summarises ageing and overdue exposure', () => {
    const summary = agingSummary(
      [
        { due_date: '2026-05-01', total_amount: 100 },
        { due_date: '2026-07-01', total_amount: 300 },
      ],
      '2026-06-01T00:00:00.000Z',
    );
    expect(summary.total_amount).toBe(400);
    expect(summary.overdue_amount).toBe(100);
    expect(summary.overdue_pct).toBe(25);
  });

  it('builds a stable duplicate fingerprint', () => {
    expect(invoiceFingerprint('acme corp', 'inv-001')).toBe(
      invoiceFingerprint('ACME CORP', 'INV001'),
    );
  });

  it('produces payables statistics', () => {
    const stats = payablesStats(
      [
        { status: 'approved', total_amount: 100, due_date: '2026-05-01' },
        { status: 'paid', total_amount: 50 },
        { status: 'pending_approval', total_amount: 25, due_date: '2026-07-01' },
      ],
      '2026-06-01T00:00:00.000Z',
    );
    expect(stats.open_count).toBe(2);
    expect(stats.overdue_count).toBe(1);
    expect(stats.overdue_amount).toBe(100);
    expect(stats.paid_count).toBe(1);
    expect(round2(stats.open_amount)).toBe(125);
  });
});