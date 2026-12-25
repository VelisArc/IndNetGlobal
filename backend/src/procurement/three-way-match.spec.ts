import { reconcilePurchaseOrder } from './three-way-match';

const makePo = () =>
  ({
    id: 'po-1',
    po_number: 'PO-2026-0001',
    status: 'received',
    po_type: 'standard',
    currency: 'INR',
    total_amount: 1000,
    order_items: [
      {
        id: 'line-1',
        component_name: 'Steel Plate',
        quantity: 10,
        unit_price: 100,
      },
    ],
  }) as any;

const makeInvoice = (overrides: Record<string, any> = {}) =>
  ({
    id: 'inv-1',
    invoice_number: 'INV-1',
    type: 'standard',
    status: 'issued',
    currency: 'INR',
    subtotal: 1000,
    tax_amount: 0,
    shipping_amount: 0,
    discount_amount: 0,
    total_amount: 1000,
    line_items: [{ order_item_id: 'line-1', quantity: 10, unit_price: 100 }],
    ...overrides,
  }) as any;

describe('reconcilePurchaseOrder with returns & credit notes', () => {
  it('flags OVER_BILLING_AFTER_RETURN when returned stock reduces net accepted below billed', () => {
    const result = reconcilePurchaseOrder(
      makePo(),
      [],
      [{ order_item_id: 'line-1', accepted: 10, rejected: 0, receipt_count: 1 }],
      [makeInvoice()],
      false,
      [{ order_item_id: 'line-1', returned: 2, return_count: 1, pending_claims: 1 }],
    );

    expect(result.matched).toBe(false);
    expect(result.status).toBe('variance');
    expect(result.lines[0].gross_accepted).toBe(10);
    expect(result.lines[0].returned).toBe(2);
    expect(result.lines[0].accepted).toBe(8);
    expect(result.discrepancies.map((d) => d.type)).toEqual(
      expect.arrayContaining(['OVER_BILLING_AFTER_RETURN', 'RETURN_CREDIT_PENDING']),
    );
  });

  it('surfaces credit note totals and net invoiced amount', () => {
    const creditNote = makeInvoice({
      id: 'cn-1',
      invoice_number: 'CN-INV-1',
      type: 'credit_note',
      original_invoice_id: 'inv-1',
      subtotal: -200,
      total_amount: -200,
      line_items: [],
    });
    const result = reconcilePurchaseOrder(
      makePo(),
      [],
      [{ order_item_id: 'line-1', accepted: 10, rejected: 0, receipt_count: 1 }],
      [makeInvoice(), creditNote],
      false,
      [],
    );

    expect(result.matched).toBe(true);
    expect(result.credit_notes).toHaveLength(1);
    expect(result.credit_notes_total).toBe(200);
    expect(result.net_invoiced_amount).toBe(800);
  });
});
