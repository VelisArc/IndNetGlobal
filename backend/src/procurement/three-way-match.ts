import {
  invoiceCents,
  purchaseInvoiceLine,
} from '../payment/invoice-money';
import type { Invoice } from '../payment/entities';
import type { Delivery } from './entities/delivery.entity';
import type { PurchaseOrder } from './entities/purchase-order.entity';

export interface InboundLineEvidence {
  order_item_id: string;
  accepted: number | string;
  rejected: number | string;
  receipt_count: number | string;
}

export interface InboundLineReturnEvidence {
  order_item_id: string;
  returned: number | string;
  return_count: number | string;
  pending_claims?: number | string;
}

export interface MatchDiscrepancy {
  type: string;
  level: 'pending' | 'variance';
  message: string;
  order_item_id?: string;
  invoice_id?: string;
  ordered?: number;
  received?: number;
  variance?: number;
}

const ineligibleInvoiceStatuses = new Set(['cancelled', 'void', 'refunded']);
const ineligibleOrderStatuses = new Set(['cancelled', 'rejected']);

export function reconcilePurchaseOrder(
  po: PurchaseOrder,
  deliveries: Delivery[],
  inbound: InboundLineEvidence[],
  invoices: Invoice[],
  evidenceTruncated = false,
  returns: InboundLineReturnEvidence[] = [],
) {
  const discrepancies: MatchDiscrepancy[] = [];
  let discrepancyCount = 0;
  let hasVariance = false;
  const issues = (
    type: string,
    message: string,
    identifiers: Partial<MatchDiscrepancy> = {},
    level: MatchDiscrepancy['level'] = 'variance',
  ) => {
    discrepancyCount++;
    if (level === 'variance') hasVariance = true;
    if (discrepancies.length < 250) discrepancies.push({ type, message, level, ...identifiers });
  };

  const lines = (po.order_items ?? []).map((item) => ({
    order_item_id: item.id,
    component_name: item.component_name,
    ordered: item.quantity,
    unit_price: Number(item.unit_price),
    gross_accepted: 0,
    returned: 0,
    accepted: 0,
    rejected: 0,
    invoiced: 0,
    inbound_receipts: 0,
    return_count: 0,
    pending_return_claims: 0,
    legacy_deliveries: 0,
  }));
  const lineById = new Map(lines.map((line) => [line.order_item_id, line]));
  const orderPriceById = new Map(po.order_items?.map((item) => [item.id, invoiceCents(item.unit_price)]));
  if (lines.length === 0 || po.po_type === 'blanket' || ineligibleOrderStatuses.has(po.status)) {
    issues('ORDER_NOT_MATCHABLE', 'Select a purchase order with payable order lines.');
  }
  if (evidenceTruncated) {
    issues('EVIDENCE_LIMIT', 'This order needs manual review because it has more evidence records than the match can process.');
  }

  for (const row of inbound) {
    const line = lineById.get(row.order_item_id);
    if (!line) continue;
    line.gross_accepted += Number(row.accepted);
    line.accepted += Number(row.accepted);
    line.rejected += Number(row.rejected);
    line.inbound_receipts += Number(row.receipt_count);
  }
  for (const row of returns) {
    const line = lineById.get(row.order_item_id);
    if (!line) continue;
    const returned = Number(row.returned) || 0;
    line.returned += returned;
    line.return_count += Number(row.return_count) || 0;
    line.pending_return_claims += Number(row.pending_claims) || 0;
    line.accepted = Math.max(0, Number((line.gross_accepted - line.returned).toFixed(4)));
  }
  for (const delivery of deliveries) {
    if (delivery.status !== 'received' || !Array.isArray(delivery.items_received)) continue;
    const deliveriesByLine = new Set<string>();
    for (const entry of delivery.items_received) {
      const line = lineById.get(entry?.order_item_id);
      const received = Number(entry?.quantity_received);
      if (!line || !Number.isSafeInteger(received) || received < 1 || deliveriesByLine.has(line.order_item_id)) {
        issues('LEGACY_RECEIPT_INVALID', 'A recorded delivery has an unlinked, invalid or repeated line.');
        continue;
      }
      deliveriesByLine.add(line.order_item_id);
      line.gross_accepted += received;
      line.accepted = Math.max(0, Number((line.gross_accepted - line.returned).toFixed(4)));
      line.legacy_deliveries += 1;
    }
  }

  const supplierInvoices = invoices.filter(
    (invoice) => (!invoice.type || invoice.type === 'standard') &&
      !ineligibleInvoiceStatuses.has(invoice.status),
  );
  const creditNotes = invoices.filter(
    (invoice) => invoice.type === 'credit_note' && !ineligibleInvoiceStatuses.has(invoice.status),
  );
  const creditNotesTotal = creditNotes.reduce(
    (sum, note) => sum + (invoiceCents(Math.abs(Number(note.total_amount || 0))) ?? 0n),
    0n,
  );
  if (supplierInvoices.length === 0) {
    issues('INVOICE_MISSING', 'Record a supplier invoice linked to this purchase order.', {}, 'pending');
  }

  let invoiceTotal = 0n;
  for (const invoice of supplierInvoices) {
    const ids = { invoice_id: invoice.id };
    if (invoice.status === 'draft') {
      issues('INVOICE_DRAFT', 'Invoice ' + invoice.invoice_number + ' is still a draft.', ids, 'pending');
    }
    if (invoice.currency !== po.currency) {
      issues('CURRENCY_MISMATCH', 'Invoice ' + invoice.invoice_number + ' uses a different currency from the order.', ids);
    }
    const items = invoice.line_items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
      issues('INVOICE_LINES_MISSING', 'Invoice ' + invoice.invoice_number + ' needs usable purchase order line references.', ids);
      continue;
    }
    const billedLines = new Set<string>();
    let linesTotal = 0n;
    for (const item of items) {
      const input = purchaseInvoiceLine(item);
      const line = input && lineById.get(input.order_item_id);
      if (!line || billedLines.has(input.order_item_id)) {
        issues('INVOICE_LINE_INVALID', 'Invoice ' + invoice.invoice_number + ' contains an invalid or duplicate order line.', ids);
        continue;
      }
      billedLines.add(input.order_item_id);
      line.invoiced += input.quantity;
      const cents = invoiceCents(item.unit_price)!;
      linesTotal += cents * BigInt(input.quantity);
      if (cents !== orderPriceById.get(line.order_item_id)) {
        issues('UNIT_PRICE_MISMATCH', line.component_name + ' has a different unit price on invoice ' + invoice.invoice_number + '.', {
          ...ids, order_item_id: line.order_item_id,
        });
      }
    }
    const subtotal = invoiceCents(invoice.subtotal);
    const tax = invoiceCents(invoice.tax_amount);
    const shipping = invoiceCents(invoice.shipping_amount);
    const discount = invoiceCents(invoice.discount_amount);
    const total = invoiceCents(invoice.total_amount);
    if (subtotal !== linesTotal || tax === undefined || shipping === undefined ||
      discount === undefined || total === undefined || total !== subtotal + tax + shipping - discount) {
      issues('INVOICE_TOTAL_MISMATCH', 'The amounts on invoice ' + invoice.invoice_number + ' do not add up.', ids);
    }
    invoiceTotal += total ?? 0n;
  }

  for (const line of lines) {
    const ids = { order_item_id: line.order_item_id };
    if (!Number.isSafeInteger(line.ordered) || line.ordered <= 0 ||
      orderPriceById.get(line.order_item_id) === undefined) {
      issues('ORDER_LINE_INVALID', line.component_name + ' has an invalid quantity or unit price.', ids);
      continue;
    }
    if (line.accepted < line.ordered) {
      issues('UNDER_RECEIPT', line.component_name + ' still has units to receive.', {
        ...ids, ordered: line.ordered, received: line.accepted, variance: line.ordered - line.accepted,
      }, 'pending');
    }
    if (line.accepted > line.ordered) {
      issues('OVER_RECEIPT', line.component_name + ' has more accepted units than ordered.', ids);
    }
    if (line.invoiced > line.accepted) {
      issues(
        line.returned > 0 ? 'OVER_BILLING_AFTER_RETURN' : 'OVER_BILLING',
        line.returned > 0
          ? `${line.component_name} has ${line.invoiced} billed units vs ${line.accepted} net accepted (${line.returned} returned). Issue a supplier credit note or adjust billing.`
          : line.component_name + ' has more billed units than accepted receipts.',
        { ...ids, ordered: line.ordered, received: line.accepted, variance: line.invoiced - line.accepted },
      );
    } else if (supplierInvoices.length > 0 && line.invoiced < line.ordered) {
      issues('UNDER_BILLING', line.component_name + ' still has units to invoice.', ids, 'pending');
    }
    if (line.pending_return_claims > 0) {
      issues(
        'RETURN_CREDIT_PENDING',
        `${line.component_name} has ${line.pending_return_claims} supplier return claim(s) awaiting credit settlement.`,
        ids,
        'pending',
      );
    }
  }
  const allLinesInvoiced = lines.length > 0 && lines.every((line) => line.invoiced === line.ordered);
  if (allLinesInvoiced && invoiceTotal !== invoiceCents(po.total_amount)) {
    issues('ORDER_TOTAL_MISMATCH', 'Supplier invoice totals differ from the purchase order total.');
  }

  const netInvoicedTotal = invoiceTotal > creditNotesTotal ? invoiceTotal - creditNotesTotal : 0n;
  const matched = discrepancyCount === 0;
  const status = matched ? 'matched' : hasVariance ? 'variance' : 'pending';
  return {
    matched,
    status,
    discrepancies,
    discrepancy_count: discrepancyCount,
    lines,
    invoices: supplierInvoices.map(({ id, invoice_number, status, currency, total_amount }) => ({
      id, invoice_number, status, currency, total_amount,
    })),
    credit_notes: creditNotes.map(({ id, invoice_number, status, currency, total_amount, original_invoice_id }) => ({
      id, invoice_number, status, currency, total_amount, original_invoice_id,
    })),
    credit_notes_total: Number(creditNotesTotal) / 100,
    net_invoiced_amount: Number(netInvoicedTotal) / 100,
  };
}
