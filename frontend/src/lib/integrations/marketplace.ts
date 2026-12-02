'use client';

export interface Integration {
  id: string;
  name: string;
  description: string;
  longDescription: string;
  version: string;
  category: IntegrationCategory;
  subcategory: string;
  icon: string;
  logoUrl: string;
  screenshots: string[];
  videoUrl?: string;
  developer: IntegrationDeveloper;
  pricing: IntegrationPricing;
  features: string[];
  requirements: IntegrationRequirement[];
  compatibilities: string[];
  tags: string[];
  rating: number;
  reviewCount: number;
  installCount: number;
  isOfficial: boolean;
  isVerified: boolean;
  isFeatured: boolean;
  status: 'draft' | 'published' | 'deprecated' | 'removed';
  publishedAt: Date;
  updatedAt: Date;
  changelog: ChangelogEntry[];
  documentation: DocumentationLink[];
  support: SupportInfo;
  api: IntegrationAPI;
  webhooks: WebhookDefinition[];
  oauth: OAuthConfig;
  permissions: IntegrationPermission[];
  settings: IntegrationSetting[];
}

export type IntegrationCategory =
  | 'erp'
  | 'crm'
  | 'ecommerce'
  | 'accounting'
  | 'logistics'
  | 'payment'
  | 'communication'
  | 'analytics'
  | 'ai_ml'
  | 'document_management'
  | 'quality_management'
  | 'compliance'
  | 'sustainability'
  | 'procurement'
  | 'inventory'
  | 'supplier_management'
  | 'contract_management'
  | 'risk_management'
  | 'custom';

export interface IntegrationDeveloper {
  id: string;
  name: string;
  email: string;
  website: string;
  logoUrl: string;
  verified: boolean;
  partnerTier: 'community' | 'silver' | 'gold' | 'platinum';
  integrationsCount: number;
  totalInstalls: number;
}

export interface IntegrationPricing {
  model: 'free' | 'freemium' | 'subscription' | 'usage' | 'one_time' | 'custom';
  price: number;
  currency: string;
  billingPeriod?: 'monthly' | 'yearly';
  freeTrialDays?: number;
  tiers?: PricingTier[];
  setupFee?: number;
}

export interface PricingTier {
  name: string;
  price: number;
  features: string[];
  /** Numeric quotas (per month) plus cadence strings such as `refresh: 'daily'`. */
  limits: Record<string, number | string>;
  popular?: boolean;
}

export interface IntegrationRequirement {
  type: 'plan' | 'permission' | 'module' | 'api_version' | 'region' | 'custom';
  name: string;
  description: string;
  required: boolean;
  value?: string;
}

export interface ChangelogEntry {
  version: string;
  date: Date;
  changes: { type: 'added' | 'changed' | 'deprecated' | 'removed' | 'fixed' | 'security'; description: string }[];
}

export interface DocumentationLink {
  title: string;
  url: string;
  type: 'guide' | 'api_reference' | 'tutorial' | 'faq' | 'changelog' | 'release_notes';
}

export interface SupportInfo {
  email: string;
  website: string;
  docsUrl: string;
  slackChannel?: string;
  responseTime: string;
  supportHours: string;
  sla?: string;
}

export interface IntegrationAPI {
  baseUrl: string;
  version: string;
  authType: 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom';
  endpoints: APIEndpoint[];
  rateLimits: RateLimit[];
  webhooks: WebhookDefinition[];
}

export interface APIEndpoint {
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  description: string;
  parameters: APIParameter[];
  responses: APIResponse[];
  requiresAuth: boolean;
  scopes: string[];
}

export interface APIParameter {
  name: string;
  in: 'query' | 'path' | 'header' | 'body';
  type: string;
  required: boolean;
  description: string;
  example?: any;
}

export interface APIResponse {
  status: number;
  description: string;
  schema?: any;
}

export interface RateLimit {
  endpoint: string;
  requests: number;
  window: string;
  scope: 'global' | 'per_user' | 'per_ip' | 'per_app';
}

export interface WebhookDefinition {
  id: string;
  name: string;
  description: string;
  events: string[];
  payloadSchema: any;
  retryPolicy: RetryPolicy;
  headers: Record<string, string>;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMultiplier: number;
  initialDelayMs: number;
  maxDelayMs: number;
}

export interface OAuthConfig {
  authorizationUrl: string;
  tokenUrl: string;
  scopes: OAuthScope[];
  pkceRequired: boolean;
  clientId: string;
}

export interface OAuthScope {
  scope: string;
  description: string;
  required: boolean;
}

export interface IntegrationPermission {
  id: string;
  name: string;
  description: string;
  scope: string;
  required: boolean;
  category: 'read' | 'write' | 'delete' | 'admin' | 'execute';
}

export interface IntegrationSetting {
  id: string;
  name: string;
  label: string;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json' | 'secret' | 'oauth';
  defaultValue?: any;
  required: boolean;
  options?: { value: any; label: string }[];
  validation?: { pattern?: string; min?: number; max?: number };
  group: string;
  dependsOn?: { settingId: string; value: any };
}

export interface InstalledIntegration {
  id: string;
  integrationId: string;
  integration: Integration;
  organizationId: string;
  status: 'active' | 'inactive' | 'error' | 'pending_setup' | 'uninstalling';
  config: Record<string, any>;
  credentials: IntegrationCredentials;
  installedBy: string;
  installedAt: Date;
  lastSyncAt?: Date;
  lastError?: string;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error';
  usageStats: UsageStats;
  webhooks: InstalledWebhook[];
}

export interface IntegrationCredentials {
  type: 'oauth2' | 'api_key' | 'basic' | 'custom';
  encrypted: boolean;
  data: Record<string, string>;
  expiresAt?: Date;
  refreshToken?: string;
}

export interface UsageStats {
  apiCallsToday: number;
  apiCallsThisMonth: number;
  dataTransferredMB: number;
  errorsToday: number;
  avgResponseTimeMs: number;
  lastActivity: Date;
}

export interface InstalledWebhook {
  id: string;
  webhookId: string;
  url: string;
  events: string[];
  status: 'active' | 'inactive' | 'failed';
  secret: string;
  createdAt: Date;
  lastTriggeredAt?: Date;
  failureCount: number;
}

export interface IntegrationTemplate {
  id: string;
  name: string;
  description: string;
  category: IntegrationCategory;
  integrations: string[];
  useCase: string;
  estimatedSetupTime: string;
  difficulty: 'easy' | 'medium' | 'hard';
  popularity: number;
  tags: string[];
}

export const INTEGRATION_CATEGORIES: { value: IntegrationCategory; label: string; icon: string; description: string }[] = [
  { value: 'erp', label: 'ERP Systems', icon: '🏢', description: 'Enterprise Resource Planning integrations' },
  { value: 'crm', label: 'CRM Platforms', icon: '👥', description: 'Customer Relationship Management' },
  { value: 'ecommerce', label: 'E-Commerce', icon: '🛒', description: 'Online store and marketplace integrations' },
  { value: 'accounting', label: 'Accounting & Finance', icon: '💰', description: 'Financial management and bookkeeping' },
  { value: 'logistics', label: 'Logistics & Shipping', icon: '🚚', description: 'Transportation and delivery management' },
  { value: 'payment', label: 'Payments', icon: '💳', description: 'Payment gateways and processors' },
  { value: 'communication', label: 'Communication', icon: '💬', description: 'Messaging, email, and collaboration tools' },
  { value: 'analytics', label: 'Analytics & BI', icon: '📊', description: 'Business intelligence and reporting' },
  { value: 'ai_ml', label: 'AI & Machine Learning', icon: '🤖', description: 'Artificial intelligence and ML services' },
  { value: 'document_management', label: 'Document Management', icon: '📄', description: 'Document storage and processing' },
  { value: 'quality_management', label: 'Quality Management', icon: '✅', description: 'QMS and compliance tools' },
  { value: 'compliance', label: 'Compliance & Legal', icon: '⚖️', description: 'Regulatory and legal compliance' },
  { value: 'sustainability', label: 'Sustainability & ESG', icon: '🌱', description: 'Environmental and social governance' },
  { value: 'procurement', label: 'Procurement', icon: '📋', description: 'Purchasing and sourcing automation' },
  { value: 'inventory', label: 'Inventory Management', icon: '📦', description: 'Stock and warehouse management' },
  { value: 'supplier_management', label: 'Supplier Management', icon: '🤝', description: 'Vendor and supplier relationship tools' },
  { value: 'contract_management', label: 'Contract Management', icon: '📝', description: 'Contract lifecycle management' },
  { value: 'risk_management', label: 'Risk Management', icon: '🛡️', description: 'Risk assessment and mitigation' },
  { value: 'custom', label: 'Custom Integrations', icon: '🔧', description: 'Custom API and webhook integrations' },
];

export function getCategoryInfo(category: IntegrationCategory) {
  return INTEGRATION_CATEGORIES.find(c => c.value === category) || INTEGRATION_CATEGORIES[INTEGRATION_CATEGORIES.length - 1];
}

export const FEATURED_INTEGRATIONS: Integration[] = [
  {
    id: 'sap-s4hana',
    name: 'SAP S/4HANA',
    description: 'Seamless integration with SAP S/4HANA for procurement, finance, and supply chain',
    longDescription: 'Connect IndNetGlobal with SAP S/4HANA to synchronize purchase orders, invoices, supplier data, and inventory in real-time. Supports both cloud and on-premise deployments.',
    version: '2.1.0',
    category: 'erp',
    subcategory: 'SAP',
    icon: '🏢',
    logoUrl: '/integrations/sap-logo.png',
    screenshots: ['/integrations/sap-1.png', '/integrations/sap-2.png'],
    developer: {
      id: 'sap-partner',
      name: 'SAP Partner Integration Team',
      email: 'integrations@sap.com',
      website: 'https://partners.sap.com',
      logoUrl: '/integrations/sap-partner-logo.png',
      verified: true,
      partnerTier: 'platinum',
      integrationsCount: 12,
      totalInstalls: 2847,
    },
    pricing: {
      model: 'subscription',
      price: 2999,
      currency: 'USD',
      billingPeriod: 'monthly',
      freeTrialDays: 30,
      tiers: [
        { name: 'Standard', price: 2999, features: ['PO Sync', 'Invoice Sync', 'Supplier Sync'], limits: { api_calls: 100000 }, popular: true },
        { name: 'Enterprise', price: 7999, features: ['All Standard', 'Inventory Sync', 'Advanced Mapping', 'Custom Fields'], limits: { api_calls: 1000000 } },
      ],
    },
    features: ['Real-time PO synchronization', 'Automated invoice processing', 'Supplier master data sync', 'Material master integration', 'Goods receipt posting', 'Error handling & retry logic'],
    requirements: [
      { type: 'plan', name: 'Premium Plan', description: 'Requires IndNetGlobal Premium subscription', required: true },
      { type: 'permission', name: 'Admin Access', description: 'Organization admin permissions required', required: true },
      { type: 'api_version', name: 'S/4HANA 1909+', description: 'Minimum S/4HANA 1909 release', required: true },
    ],
    compatibilities: ['SAP S/4HANA Cloud', 'SAP S/4HANA On-Premise', 'SAP ECC 6.0 EHP8+'],
    tags: ['erp', 'sap', 'procurement', 'finance', 'supply-chain'],
    rating: 4.8,
    reviewCount: 127,
    installCount: 2847,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2023-01-15'),
    updatedAt: new Date('2024-01-20'),
    changelog: [
      { version: '2.1.0', date: new Date('2024-01-20'), changes: [{ type: 'added', description: 'Support for S/4HANA Cloud Public Edition' }, { type: 'fixed', description: 'Fixed tax calculation for EU countries' }] },
      { version: '2.0.0', date: new Date('2023-11-15'), changes: [{ type: 'added', description: 'New material master sync' }, { type: 'changed', description: 'Improved error handling' }] },
    ],
    documentation: [
      { title: 'Installation Guide', url: 'https://docs.indnet.in/integrations/sap', type: 'guide' },
      { title: 'API Reference', url: 'https://docs.indnet.in/integrations/sap/api', type: 'api_reference' },
      { title: 'Troubleshooting', url: 'https://docs.indnet.in/integrations/sap/troubleshooting', type: 'faq' },
    ],
    support: {
      email: 'sap-support@indnet.in',
      website: 'https://support.indnet.in/sap',
      docsUrl: 'https://docs.indnet.in/integrations/sap',
      slackChannel: '#sap-integration',
      responseTime: '4 hours',
      supportHours: '24/7 for Enterprise',
      sla: '99.9% uptime',
    },
    api: {
      baseUrl: 'https://api.indnet.in/v1/integrations/sap',
      version: '2.1',
      authType: 'oauth2',
      endpoints: [
        { path: '/purchase-orders', method: 'POST', description: 'Create PO in SAP', parameters: [], responses: [], requiresAuth: true, scopes: ['po:write'] },
        { path: '/invoices', method: 'POST', description: 'Post invoice to SAP', parameters: [], responses: [], requiresAuth: true, scopes: ['invoice:write'] },
        { path: '/suppliers', method: 'GET', description: 'Sync suppliers from SAP', parameters: [], responses: [], requiresAuth: true, scopes: ['supplier:read'] },
      ],
      rateLimits: [{ endpoint: '*', requests: 1000, window: 'minute', scope: 'per_app' }],
      webhooks: [],
    },
    webhooks: [
      { id: 'po-created', name: 'Purchase Order Created', description: 'Triggered when PO is created in IndNetGlobal', events: ['purchase_order.created'], payloadSchema: {}, retryPolicy: { maxAttempts: 5, backoffMultiplier: 2, initialDelayMs: 1000, maxDelayMs: 300000 }, headers: {} },
      { id: 'invoice-received', name: 'Invoice Received', description: 'Triggered when supplier invoice is received', events: ['invoice.received'], payloadSchema: {}, retryPolicy: { maxAttempts: 5, backoffMultiplier: 2, initialDelayMs: 1000, maxDelayMs: 300000 }, headers: {} },
    ],
    oauth: {
      authorizationUrl: 'https://accounts.sap.com/oauth/authorize',
      tokenUrl: 'https://accounts.sap.com/oauth/token',
      scopes: [
        { scope: 'po:read', description: 'Read purchase orders', required: true },
        { scope: 'po:write', description: 'Create purchase orders', required: true },
        { scope: 'invoice:read', description: 'Read invoices', required: false },
        { scope: 'invoice:write', description: 'Create invoices', required: true },
        { scope: 'supplier:read', description: 'Read supplier data', required: true },
        { scope: 'material:read', description: 'Read material master', required: false },
      ],
      pkceRequired: true,
      clientId: 'indnetglobal-sap-integration',
    },
    permissions: [
      { id: 'po-read', name: 'Read Purchase Orders', description: 'Access to read purchase order data', scope: 'po:read', required: true, category: 'read' },
      { id: 'po-write', name: 'Write Purchase Orders', description: 'Create and update purchase orders', scope: 'po:write', required: true, category: 'write' },
      { id: 'invoice-read', name: 'Read Invoices', description: 'Access to read invoice data', scope: 'invoice:read', required: false, category: 'read' },
      { id: 'invoice-write', name: 'Write Invoices', description: 'Create and update invoices', scope: 'invoice:write', required: true, category: 'write' },
      { id: 'supplier-read', name: 'Read Suppliers', description: 'Access to read supplier master data', scope: 'supplier:read', required: true, category: 'read' },
    ],
    settings: [
      { id: 'sync_interval', name: 'Sync Interval', label: 'Sync Frequency', description: 'How often to synchronize data', type: 'select', defaultValue: '15', required: true, options: [{ value: '5', label: 'Every 5 minutes' }, { value: '15', label: 'Every 15 minutes' }, { value: '30', label: 'Every 30 minutes' }, { value: '60', label: 'Hourly' }], group: 'synchronization' },
      { id: 'auto_create_po', name: 'Auto Create PO', label: 'Auto-create PO in SAP', description: 'Automatically create PO in SAP when approved in IndNetGlobal', type: 'boolean', defaultValue: true, required: false, group: 'synchronization' },
      { id: 'tax_mapping', name: 'Tax Mapping', label: 'Tax Code Mapping', description: 'Map IndNetGlobal tax codes to SAP tax codes', type: 'json', defaultValue: {}, required: false, group: 'mapping' },
    ],
  },
  {
    id: 'salesforce',
    name: 'Salesforce CRM',
    description: 'Bidirectional sync with Salesforce for leads, opportunities, and accounts',
    longDescription: 'Integrate IndNetGlobal with Salesforce to automatically sync supplier information, procurement opportunities, and contract data. Supports custom objects and fields.',
    version: '1.5.2',
    category: 'crm',
    subcategory: 'Salesforce',
    icon: '👥',
    logoUrl: '/integrations/salesforce-logo.png',
    screenshots: ['/integrations/sf-1.png', '/integrations/sf-2.png'],
    developer: {
      id: 'salesforce-partner',
      name: 'Salesforce Integration Team',
      email: 'integrations@salesforce.com',
      website: 'https://appexchange.salesforce.com',
      logoUrl: '/integrations/sf-partner-logo.png',
      verified: true,
      partnerTier: 'gold',
      integrationsCount: 8,
      totalInstalls: 1523,
    },
    pricing: {
      model: 'freemium',
      price: 0,
      currency: 'USD',
      freeTrialDays: 14,
      tiers: [
        { name: 'Free', price: 0, features: ['Lead Sync', 'Account Sync', 'Basic Mapping'], limits: { records: 10000, api_calls: 50000 } },
        { name: 'Professional', price: 499, features: ['All Free', 'Opportunity Sync', 'Custom Objects', 'Advanced Mapping'], limits: { records: 100000, api_calls: 500000 }, popular: true },
        { name: 'Enterprise', price: 1499, features: ['All Professional', 'Contract Sync', 'CPQ Integration', 'Real-time Sync'], limits: { records: -1, api_calls: -1 } },
      ],
    },
    features: ['Lead and account synchronization', 'Opportunity management', 'Custom field mapping', 'Real-time bidirectional sync', 'Conflict resolution', 'Audit trail'],
    requirements: [
      { type: 'plan', name: 'Any Plan', description: 'Available on all IndNetGlobal plans', required: true },
      { type: 'permission', name: 'Salesforce Admin', description: 'Salesforce System Administrator profile', required: true },
    ],
    compatibilities: ['Salesforce Lightning', 'Salesforce Classic', 'Salesforce CPQ'],
    tags: ['crm', 'salesforce', 'leads', 'opportunities', 'accounts'],
    rating: 4.7,
    reviewCount: 89,
    installCount: 1523,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2023-03-10'),
    updatedAt: new Date('2024-02-15'),
    changelog: [
      { version: '1.5.2', date: new Date('2024-02-15'), changes: [{ type: 'fixed', description: 'Fixed OAuth token refresh issue' }] },
    ],
    documentation: [
      { title: 'Setup Guide', url: 'https://docs.indnet.in/integrations/salesforce', type: 'guide' },
      { title: 'Field Mapping', url: 'https://docs.indnet.in/integrations/salesforce/mapping', type: 'guide' },
    ],
    support: {
      email: 'sf-support@indnet.in',
      website: 'https://support.indnet.in/salesforce',
      docsUrl: 'https://docs.indnet.in/integrations/salesforce',
      responseTime: '8 hours',
      supportHours: 'Business hours',
    },
    api: {
      baseUrl: 'https://api.indnet.in/v1/integrations/salesforce',
      version: '1.5',
      authType: 'oauth2',
      endpoints: [],
      rateLimits: [{ endpoint: '*', requests: 500, window: 'minute', scope: 'per_app' }],
      webhooks: [],
    },
    webhooks: [],
    oauth: {
      authorizationUrl: 'https://login.salesforce.com/services/oauth2/authorize',
      tokenUrl: 'https://login.salesforce.com/services/oauth2/token',
      scopes: [
        { scope: 'api', description: 'Full API access', required: true },
        { scope: 'refresh_token', description: 'Offline access', required: true },
      ],
      pkceRequired: false,
      clientId: 'indnetglobal-salesforce',
    },
    permissions: [],
    settings: [],
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks Online',
    description: 'Automated invoice and payment synchronization with QuickBooks Online',
    longDescription: 'Connect your IndNetGlobal procurement workflow with QuickBooks Online for seamless financial management. Automatically sync invoices, payments, vendors, and chart of accounts.',
    version: '1.3.0',
    category: 'accounting',
    subcategory: 'Intuit',
    icon: '💰',
    logoUrl: '/integrations/quickbooks-logo.png',
    screenshots: ['/integrations/qb-1.png'],
    developer: {
      id: 'intuit-partner',
      name: 'Intuit Developer Team',
      email: 'developer@intuit.com',
      website: 'https://developer.intuit.com',
      logoUrl: '/integrations/intuit-logo.png',
      verified: true,
      partnerTier: 'silver',
      integrationsCount: 5,
      totalInstalls: 892,
    },
    pricing: {
      model: 'subscription',
      price: 199,
      currency: 'USD',
      billingPeriod: 'monthly',
      freeTrialDays: 30,
    },
    features: ['Invoice synchronization', 'Vendor management', 'Payment reconciliation', 'Chart of accounts sync', 'Tax calculation', 'Multi-currency support'],
    requirements: [
      { type: 'plan', name: 'Professional+', description: 'Requires Professional plan or higher', required: true },
      { type: 'permission', name: 'QuickBooks Admin', description: 'Company admin access in QuickBooks', required: true },
    ],
    compatibilities: ['QuickBooks Online (all regions)'],
    tags: ['accounting', 'quickbooks', 'invoices', 'payments', 'finance'],
    rating: 4.6,
    reviewCount: 54,
    installCount: 892,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2023-06-20'),
    updatedAt: new Date('2024-01-10'),
    changelog: [],
    documentation: [],
    support: { email: 'qb-support@indnet.in', website: 'https://support.indnet.in/quickbooks', docsUrl: 'https://docs.indnet.in/integrations/quickbooks', responseTime: '12 hours', supportHours: 'Business hours' },
    api: { baseUrl: 'https://api.indnet.in/v1/integrations/quickbooks', version: '1.3', authType: 'oauth2', endpoints: [], rateLimits: [{ endpoint: '*', requests: 200, window: 'minute', scope: 'per_app' }], webhooks: [] },
    webhooks: [],
    oauth: { authorizationUrl: 'https://appcenter.intuit.com/connect/oauth2', tokenUrl: 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', scopes: [{ scope: 'com.intuit.quickbooks.accounting', description: 'QuickBooks Accounting API', required: true }], pkceRequired: true, clientId: 'indnetglobal-quickbooks' },
    permissions: [],
    settings: [],
  },
  {
    id: 'fedex',
    name: 'FedEx Shipping',
    description: 'Real-time shipping rates, label generation, and tracking with FedEx',
    longDescription: 'Integrate FedEx shipping directly into your procurement workflow. Get real-time rates, generate labels, schedule pickups, and track shipments automatically.',
    version: '2.0.1',
    category: 'logistics',
    subcategory: 'Carrier',
    icon: '🚚',
    logoUrl: '/integrations/fedex-logo.png',
    screenshots: ['/integrations/fedex-1.png'],
    developer: {
      id: 'fedex-dev',
      name: 'FedEx Developer Portal',
      email: 'developer@fedex.com',
      website: 'https://developer.fedex.com',
      logoUrl: '/integrations/fedex-dev-logo.png',
      verified: true,
      partnerTier: 'gold',
      integrationsCount: 3,
      totalInstalls: 2156,
    },
    pricing: {
      model: 'usage',
      price: 0,
      currency: 'USD',
      tiers: [
        { name: 'Pay per shipment', price: 0, features: ['Rate Shopping', 'Label Generation', 'Tracking', 'Pickup Scheduling'], limits: { shipments: -1 } },
      ],
    },
    features: ['Real-time rate quotes', 'Label generation & printing', 'Shipment tracking', 'Pickup scheduling', 'International shipping', 'Customs documentation'],
    requirements: [
      { type: 'plan', name: 'Any Plan', description: 'Available on all plans', required: true },
      { type: 'custom', name: 'FedEx Account', description: 'Active FedEx account number required', required: true },
    ],
    compatibilities: ['FedEx Express', 'FedEx Ground', 'FedEx Freight', 'FedEx International'],
    tags: ['shipping', 'fedex', 'logistics', 'tracking', 'labels'],
    rating: 4.9,
    reviewCount: 234,
    installCount: 2156,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2022-11-01'),
    updatedAt: new Date('2024-03-01'),
    changelog: [
      { version: '2.0.1', date: new Date('2024-03-01'), changes: [{ type: 'fixed', description: 'Fixed international customs form generation' }] },
    ],
    documentation: [],
    support: { email: 'fedex-support@indnet.in', website: 'https://support.indnet.in/fedex', docsUrl: 'https://docs.indnet.in/integrations/fedex', responseTime: '4 hours', supportHours: '24/7' },
    api: { baseUrl: 'https://api.indnet.in/v1/integrations/fedex', version: '2.0', authType: 'api_key', endpoints: [], rateLimits: [{ endpoint: '*', requests: 1000, window: 'minute', scope: 'per_app' }], webhooks: [] },
    webhooks: [],
    oauth: { authorizationUrl: '', tokenUrl: '', scopes: [], pkceRequired: false, clientId: '' },
    permissions: [],
    settings: [],
  },
  {
    id: 'slack',
    name: 'Slack Notifications',
    description: 'Real-time procurement notifications and approvals in Slack channels',
    longDescription: 'Bring IndNetGlobal notifications directly into your Slack workspace. Receive alerts for PO approvals, delivery updates, invoice status changes, and more. Take actions without leaving Slack.',
    version: '1.2.0',
    category: 'communication',
    subcategory: 'Messaging',
    icon: '💬',
    logoUrl: '/integrations/slack-logo.png',
    screenshots: ['/integrations/slack-1.png'],
    developer: {
      id: 'slack-dev',
      name: 'Slack Platform Team',
      email: 'platform@slack.com',
      website: 'https://api.slack.com',
      logoUrl: '/integrations/slack-dev-logo.png',
      verified: true,
      partnerTier: 'platinum',
      integrationsCount: 15,
      totalInstalls: 5432,
    },
    pricing: {
      model: 'free',
      price: 0,
      currency: 'USD',
    },
    features: ['Real-time notifications', 'Interactive approval buttons', 'Custom channel routing', 'Rich message formatting', 'Slash commands', 'Workflow Builder integration'],
    requirements: [
      { type: 'plan', name: 'Any Plan', description: 'Available on all plans', required: true },
      { type: 'custom', name: 'Slack Workspace', description: 'Admin access to install Slack app', required: true },
    ],
    compatibilities: ['Slack Free', 'Slack Pro', 'Slack Business+', 'Slack Enterprise Grid'],
    tags: ['slack', 'notifications', 'approvals', 'messaging', 'collaboration'],
    rating: 4.8,
    reviewCount: 412,
    installCount: 5432,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2023-02-15'),
    updatedAt: new Date('2024-02-20'),
    changelog: [],
    documentation: [],
    support: { email: 'slack-support@indnet.in', website: 'https://support.indnet.in/slack', docsUrl: 'https://docs.indnet.in/integrations/slack', responseTime: '2 hours', supportHours: '24/7' },
    api: { baseUrl: 'https://api.indnet.in/v1/integrations/slack', version: '1.2', authType: 'oauth2', endpoints: [], rateLimits: [{ endpoint: '*', requests: 500, window: 'minute', scope: 'per_user' }], webhooks: [] },
    webhooks: [],
    oauth: { authorizationUrl: 'https://slack.com/oauth/v2/authorize', tokenUrl: 'https://slack.com/api/oauth.v2.access', scopes: [{ scope: 'chat:write', description: 'Send messages', required: true }, { scope: 'commands', description: 'Slash commands', required: true }, { scope: 'channels:read', description: 'Read channels', required: true }], pkceRequired: false, clientId: 'indnetglobal-slack' },
    permissions: [],
    settings: [],
  },
  {
    id: 'powerbi',
    name: 'Power BI Connector',
    description: 'Advanced procurement analytics and dashboards in Microsoft Power BI',
    longDescription: 'Connect IndNetGlobal data to Power BI for stunning visualizations and executive dashboards. Pre-built templates for spend analysis, supplier performance, inventory optimization, and more.',
    version: '1.1.0',
    category: 'analytics',
    subcategory: 'Business Intelligence',
    icon: '📊',
    logoUrl: '/integrations/powerbi-logo.png',
    screenshots: ['/integrations/pbi-1.png', '/integrations/pbi-2.png'],
    developer: {
      id: 'microsoft-partner',
      name: 'Microsoft Power BI Team',
      email: 'powerbi@microsoft.com',
      website: 'https://powerbi.microsoft.com',
      logoUrl: '/integrations/ms-logo.png',
      verified: true,
      partnerTier: 'platinum',
      integrationsCount: 4,
      totalInstalls: 1876,
    },
    pricing: {
      model: 'freemium',
      price: 0,
      currency: 'USD',
      tiers: [
        { name: 'Free', price: 0, features: ['Standard Reports', 'Basic Dashboards', 'Scheduled Refresh'], limits: { datasets: 5, refresh: 'daily' } },
        { name: 'Pro', price: 299, features: ['All Free', 'Custom Reports', 'Real-time Streaming', 'AI Insights', 'Paginated Reports'], limits: { datasets: 50, refresh: 'hourly' }, popular: true },
      ],
    },
    features: ['Pre-built procurement templates', 'Custom report builder', 'Real-time data streaming', 'AI-powered insights', 'Row-level security', 'Export to PDF/PowerPoint'],
    requirements: [
      { type: 'plan', name: 'Professional+', description: 'Requires Professional plan or higher', required: true },
      { type: 'custom', name: 'Power BI Pro License', description: 'Each user needs Power BI Pro license', required: true },
    ],
    compatibilities: ['Power BI Service', 'Power BI Desktop', 'Power BI Report Server', 'Power BI Embedded'],
    tags: ['analytics', 'powerbi', 'bi', 'dashboards', 'reports', 'microsoft'],
    rating: 4.7,
    reviewCount: 98,
    installCount: 1876,
    isOfficial: true,
    isVerified: true,
    isFeatured: true,
    status: 'published',
    publishedAt: new Date('2023-08-10'),
    updatedAt: new Date('2024-01-25'),
    changelog: [],
    documentation: [],
    support: { email: 'pbi-support@indnet.in', website: 'https://support.indnet.in/powerbi', docsUrl: 'https://docs.indnet.in/integrations/powerbi', responseTime: '8 hours', supportHours: 'Business hours' },
    api: { baseUrl: 'https://api.indnet.in/v1/integrations/powerbi', version: '1.1', authType: 'oauth2', endpoints: [], rateLimits: [{ endpoint: '*', requests: 200, window: 'minute', scope: 'per_app' }], webhooks: [] },
    webhooks: [],
    oauth: { authorizationUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scopes: [{ scope: 'https://analysis.windows.net/powerbi/api', description: 'Power BI API', required: true }], pkceRequired: false, clientId: 'indnetglobal-powerbi' },
    permissions: [],
    settings: [],
  },
];

export function getFeaturedIntegrations(): Integration[] {
  return FEATURED_INTEGRATIONS.filter(i => i.isFeatured && i.status === 'published');
}

export function getIntegrationsByCategory(category: IntegrationCategory): Integration[] {
  return FEATURED_INTEGRATIONS.filter(i => i.category === category && i.status === 'published');
}

export function getIntegrationById(id: string): Integration | undefined {
  return FEATURED_INTEGRATIONS.find(i => i.id === id);
}

export function searchIntegrations(query: string): Integration[] {
  const lower = query.toLowerCase();
  return FEATURED_INTEGRATIONS.filter(i =>
    i.status === 'published' &&
    (i.name.toLowerCase().includes(lower) ||
     i.description.toLowerCase().includes(lower) ||
     i.tags.some(t => t.toLowerCase().includes(lower)) ||
     i.category.toLowerCase().includes(lower))
  );
}