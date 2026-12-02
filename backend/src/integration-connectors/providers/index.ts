export { BaseProviderAdapter } from './base.adapter';
export { ShopifyAdapter } from './shopify.adapter';
export { SapAdapter } from './sap.adapter';
export { NetSuiteAdapter } from './netsuite.adapter';
export { SalesforceAdapter } from './salesforce.adapter';
export { HubSpotAdapter } from './hubspot.adapter';
export { QuickBooksAdapter } from './quickbooks.adapter';
export { ShiprocketAdapter } from './shiprocket.adapter';
export { RazorpayAdapter } from './razorpay.adapter';
export { StripeAdapter } from './stripe.adapter';
export { CustomAdapter } from './custom.adapter';
export type { CustomAdapterConfig } from './custom.adapter';
export { ProviderRegistry } from './provider.registry';
export type { IntegrationProvider } from './provider.registry';

export type {
  AuthResult,
  PaginatedResult,
  SyncResult,
  CreateEntityResult,
  UpdateEntityResult,
} from './base.adapter';

export type {
  ProviderCredentials,
  FieldMapping,
  FieldMappingRule,
  SyncConfig,
  TransformRule,
  ProviderCapabilities,
  RateLimitConfig,
  WebhookEvent,
  EntityType,
  SyncDirection,
  SyncRunStatus,
  SyncTrigger,
  ConnectorType,
  ConnectorStatus,
} from '../entities';
