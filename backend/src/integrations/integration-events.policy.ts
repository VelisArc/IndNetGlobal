/** Only explicitly approved audit actions become integration events. */
export const INTEGRATION_TOPICS = {
  orders: { scope: 'orders:read', actions: {
    'po.create': 'purchase_order', 'po.received': 'purchase_order', 'po.bulk_status': 'purchase_order',
    'marketplace.order_created': 'marketplace_order', 'marketplace.order_cancelled': 'marketplace_order',
    'marketplace.order_status_changed': 'marketplace_order', 'marketplace.order_payment_received': 'marketplace_order',
    'marketplace.order_refunded': 'marketplace_order', 'marketplace.shipping_accepted': 'marketplace_order',
  } },
  inventory: { scope: 'inventory:read', actions: {
    'stock_movement.create': 'inventory_movement', 'stock_adjustment.create': 'inventory_adjustment',
    'stock_transfer.create': 'inventory_transfer', 'stock_transfer.receive': 'inventory_transfer',
  } },
  shipments: { scope: 'shipments:read', actions: {
    'shipment.create': 'shipment', 'shipment.status_update': 'shipment', 'shipment.carrier_event': 'shipment',
  } },
  invoices: { scope: 'payments:read', actions: {
    'invoice.create': 'invoice', 'invoice.credit_note': 'invoice', 'invoice.debit_note': 'invoice',
    'invoice.issued': 'invoice', 'invoice.sent': 'invoice', 'invoice.partial': 'invoice',
    'invoice.paid': 'invoice', 'invoice.overdue': 'invoice', 'invoice.cancelled': 'invoice',
    'invoice.refunded': 'invoice', 'invoice.balance_changed': 'invoice', 'invoice.tax_line': 'invoice',
  } },
} as const;

export type IntegrationTopic = keyof typeof INTEGRATION_TOPICS;
export const isIntegrationTopic = (value: unknown): value is IntegrationTopic =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(INTEGRATION_TOPICS, value);

export function integrationTopic(action: string, resourceType: string): IntegrationTopic | null {
  for (const [topic, policy] of Object.entries(INTEGRATION_TOPICS)) {
    if ((policy.actions as Record<string, string>)[action] === resourceType) return topic as IntegrationTopic;
  }
  return null;
}
