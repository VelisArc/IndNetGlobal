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
  '/workspace/payments',
  '/workspace/quotes',
  '/workspace/inventory',
  '/workspace/shipments',
  '/workspace/documents',
  '/workspace/ai-assistant',
  '/workspace/analytics',
  '/workspace/audit',
  '/workspace/api-keys',
  '/workspace/team',
  '/workspace/verification',
  '/workspace/reviews',
  '/workspace/subscriptions',
  '/workspace/rfqs',
  '/workspace/financial',
  '/workspace/advanced-analytics',
  '/workspace/srm',
  '/workspace/idp',
  '/workspace/esg',
  '/workspace/integrations',
  '/workspace/contracts',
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
  '/workspace/payments': 'Payments',
  '/workspace/inventory': 'Inventory',
  '/workspace/shipments': 'Shipments',
  '/workspace/documents': 'Documents',
  '/workspace/ai-assistant': 'AI Assistant',
  '/workspace/analytics': 'Analytics',
  '/workspace/audit': 'Audit Log',
  '/workspace/api-keys': 'API Keys',
  '/workspace/team': 'Team & Activity',
  '/workspace/verification': 'Company Verification',
  '/workspace/reviews': 'Customer Reviews',
  '/workspace/subscriptions': 'Subscription',
  '/workspace/rfqs': 'RFQs',
  '/workspace/financial': 'Financial Management',
  '/workspace/advanced-analytics': 'Advanced Analytics',
  '/workspace/srm': 'Supplier Relationship Management',
  '/workspace/idp': 'Intelligent Document Processing',
  '/workspace/esg': 'ESG & Sustainability',
  '/workspace/integrations': 'Integration Marketplace',
  '/workspace/contracts': 'Contract Management',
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
