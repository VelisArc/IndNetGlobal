import { useEffect, useState } from 'react';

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
  '/workspace/ip-portfolio',
  '/workspace/freight-audit',
  '/workspace/document-generation',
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
  '/workspace/po-change-orders',
  '/workspace/requisitions',
  '/workspace/sales-orders',
  '/workspace/barcode-studio',
  '/workspace/payments',
  '/workspace/quotes',
  '/workspace/inventory',
  '/workspace/quality',
  '/workspace/spc',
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
  '/workspace/pipeline',
  '/workspace/crm',
  '/workspace/promotions',
  '/workspace/contracts',
  '/workspace/risk-management',
  '/workspace/customer-success',
  '/workspace/ehs',
  '/workspace/ai-negotiation',
  '/workspace/supplier-intelligence',
  '/workspace/procurement-intelligence',
  '/workspace/spend-analytics',
  '/workspace/trade-finance',
  '/workspace/mes',
  '/workspace/field-service',
  '/workspace/freight',
  '/workspace/insurance',
  '/workspace/supply-chain-digital-twin',
  '/workspace/units',
  '/workspace/automation',
  '/workspace/integration-hub',
  '/workspace/integration-connectors',
  '/workspace/support',
  '/workspace/zero-trust-security',
  '/workspace/business-intelligence',
  '/workspace/ai-intelligence',
  '/workspace/ai-agent-marketplace',
  '/workspace/document-intelligence',
  '/workspace/ai-procurement-intelligence',
  '/workspace/customer-portal',
  '/workspace/collaboration',
  '/workspace/rebates',
  '/workspace/communication-hub',
  '/workspace/intercompany-billing',
  '/workspace/recruiting',
  '/workspace/ip-portfolio',
  '/workspace/freight-audit',
  '/workspace/document-generation',
  '/workspace/facilities',
  '/workspace/spaces',
  '/workspace/work-orders',
  '/workspace/assets',
  '/workspace/pm-plans',
  '/workspace/vendors',
  '/workspace/activity',
  '/workspace/catalog',
  '/workspace/compliance',
  '/workspace/suppliers',
  '/workspace/orders',
  '/workspace/requisitions',
  '/workspace/approvals',
  '/workspace/inventory',
  '/workspace/risk-management',
  '/workspace/esg',
  '/workspace/analytics',
  '/workspace/documents',
  '/workspace/control-tower',
  '/workspace/control-tower/analytics',
  '/workspace/control-tower/risk',
  '/workspace/control-tower/network',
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
  '/workspace/po-change-orders': 'PO Change Orders',
  '/workspace/requisitions': 'Requisitions',
  '/workspace/sales-orders': 'Sales Orders & Returns',
  '/workspace/barcode-studio': 'Barcode Studio',
  '/workspace/payments': 'Payments',
  '/workspace/inventory': 'Inventory',
  '/workspace/quality': 'Quality & NCR',
  '/workspace/spc': 'SPC & Process Capability',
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
  '/workspace/pipeline': 'Sales Pipeline',
  '/workspace/crm': 'Contacts & Deals',
  '/workspace/promotions': 'Promotions & Coupons',
  '/workspace/risk-management': 'Risk Management',
  '/workspace/customer-success': 'Customer Success',
  '/workspace/ehs': 'EHS Management',
  '/workspace/ai-negotiation': 'AI Procurement Negotiation',
  '/workspace/supplier-intelligence': 'Supplier Intelligence',
  '/workspace/procurement-intelligence': 'Procurement Intelligence',
  '/workspace/spend-analytics': 'Spend Analytics',
  '/workspace/trade-finance': 'Trade Finance',
  '/workspace/mes': 'MES & Shop Floor',
  '/workspace/field-service': 'Field Service',
  '/workspace/freight': 'Freight & Carriers',
  '/workspace/insurance': 'Insurance Management',
  '/workspace/supply-chain-digital-twin': 'Supply Chain Twin',
  '/workspace/units': 'Units of Measure',
  '/workspace/automation': 'Automation Rules',
  '/workspace/integration-hub': 'Integration Hub',
  '/workspace/integration-connectors': 'Integration Connectors',
  '/workspace/support': 'Support Desk',
  '/workspace/zero-trust-security': 'Zero Trust Security',
  '/workspace/business-intelligence': 'Business Intelligence',
  '/workspace/ai-intelligence': 'AI Intelligence',
  '/workspace/ai-agent-marketplace': 'AI Agent Marketplace',
  '/workspace/document-intelligence': 'Document Intelligence',
  '/workspace/ai-procurement-intelligence': 'AI Procurement Intelligence',
  '/workspace/customer-portal': 'Customer Portal',
  '/workspace/collaboration': 'Collaboration Spaces',
  '/workspace/rebates': 'Supplier Rebates',
  '/workspace/communication-hub': 'Communication Hub',
  '/workspace/intercompany-billing': 'Intercompany Billing',
  '/workspace/recruiting': 'Talent Acquisition',
  '/workspace/ip-portfolio': 'IP Portfolio',
  '/workspace/freight-audit': 'Freight Audit',
  '/workspace/document-generation': 'Document Generation',
  '/workspace/facilities': 'Facilities Management',
  '/workspace/spaces': 'Facility Spaces',
  '/workspace/work-orders': 'Facilities Work Orders',
  '/workspace/assets': 'Facility Assets',
  '/workspace/pm-plans': 'Preventive Maintenance',
  '/workspace/vendors': 'Facility Vendors',
  '/workspace/activity': 'Activity Ledger',
  '/workspace/catalog': 'Product Catalog',
  '/workspace/compliance': 'Compliance Management',
  '/workspace/esg': 'ESG & Sustainability',
  '/workspace/control-tower': 'Supply Chain Control Tower',
  '/workspace/control-tower/analytics': 'Control Tower Analytics',
  '/workspace/control-tower/risk': 'Risk Intelligence',
  '/workspace/control-tower/network': 'Network Visualization',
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

/**
 * Client-side helper for pages that render company-only modules. `hasAccess`
 * returns true for company accounts and for personal accounts on routes that
 * do not require an organisation.
 */
export function useAccountAccess() {
  const [isPersonal, setIsPersonal] = useState(false);

  useEffect(() => {
    try {
      setIsPersonal(!localStorage.getItem('organization_id'));
    } catch {
      setIsPersonal(false);
    }
  }, []);

  return {
    isPersonal,
    hasAccess: (pathname: string) => !isPersonal || !matchedCompanyOnlyPrefix(pathname),
  };
}
