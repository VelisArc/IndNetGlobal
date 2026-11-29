/**
 * Which workspace modules a personal account may use, and which modules need a
 * registered company. Kept in one place so the sidebar and the route gate can
 * never disagree.
 */

/** Modules a personal account genuinely needs. */
export const PERSONAL_NAV_HREFS = new Set<string>([
  '/workspace',
  '/search',
  '/workspace/geo',
  '/workspace/connections',
  '/workspace/inquiries',
  '/workspace/purchases',
  '/workspace/disputes',
  '/workspace/chat',
  '/workspace/notifications',
  '/workspace/account',
  '/workspace/favorites',
  '/workspace/settings',
]);

/** Modules that only make sense once a company profile exists. */
export const COMPANY_ONLY_PREFIXES: readonly string[] = [
  '/workspace/inbound',
  '/workspace/stock-control',
  '/workspace/operations',
  '/workspace/products',
  '/workspace/suppliers',
  '/workspace/quotes',
  '/workspace/approvals',
  '/workspace/orders',
  '/workspace/sourcing',
  '/workspace/contracts',
  '/workspace/payments',
  '/workspace/quotes',
  '/workspace/inventory',
  '/workspace/quality',
  '/workspace/asset-serials',
  '/workspace/service',
  '/workspace/messaging',
  '/workspace/shipments',
  '/workspace/documents',
  '/workspace/assistant',
  '/workspace/analytics',
  '/workspace/audit',
  '/workspace/api-keys',
  '/workspace/webhooks',
  '/workspace/team',
  '/workspace/verification',
  '/workspace/reviews',
  '/workspace/subscriptions',
  '/workspace/rfqs',
  '/workspace/integrations',
  '/workspace/portal',
  '/workspace/warranty',
];

const MODULE_LABELS: Record<string, string> = {
  '/workspace/inbound': 'Inbound Receiving',
  '/workspace/stock-control': 'Stock Control',
  '/workspace/operations': 'Operations Center',
  '/workspace/products': 'Products & BOM',
  '/workspace/suppliers': 'Supplier Network',
  '/workspace/connections': 'Ecosystem Connections',
  '/workspace/quotes': 'Quotes',
  '/workspace/approvals': 'Approvals',
  '/workspace/orders': 'Purchase Orders',
  '/workspace/sourcing': 'e-Sourcing RFx',
  '/workspace/contracts': 'Rate Contracts',
  '/workspace/payments': 'Payments',
  '/workspace/inventory': 'Inventory',
  '/workspace/quality': 'Quality & NCR',
  '/workspace/shipments': 'Shipments',
  '/workspace/documents': 'Documents',
  '/workspace/assistant': 'AI Assistant',
  '/workspace/analytics': 'Analytics',
  '/workspace/audit': 'Audit Log',
  '/workspace/api-keys': 'API Keys',
  '/workspace/webhooks': 'Webhooks & Events',
  '/workspace/team': 'Team & Activity',
  '/workspace/verification': 'Company Verification',
  '/workspace/reviews': 'Customer Reviews',
  '/workspace/subscriptions': 'Subscription',
  '/workspace/rfqs': 'RFQs',
  '/workspace/integrations': 'Integrations Hub',
  '/workspace/portal': 'Supplier Portal',
  '/workspace/warranty': 'Warranty & Field Service',
};

export function matchedCompanyOnlyPrefix(pathname: string): string | null {
  for (const prefix of COMPANY_ONLY_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return prefix;
    }
  }
  return null;
}

export function companyModuleLabel(prefix: string): string {
  return MODULE_LABELS[prefix] || 'Company workspace';
}
