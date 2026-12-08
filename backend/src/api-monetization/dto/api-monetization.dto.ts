import {
  ApiProductStatus,
  ApiPlanType,
  ApiSubscriptionStatus,
  ApiKeyStatus,
} from '../api-monetization-enums';

export interface CreateApiProductDto {
  name: string;
  description?: string;
  version?: string;
  base_path: string;
  specs?: Record<string, unknown>;
  tags?: string[];
  is_public?: boolean;
}

export interface ApiProductQuery {
  status?: ApiProductStatus | 'all';
  is_public?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateApiPlanDto {
  product_id: string;
  name: string;
  type: ApiPlanType;
  price: number;
  currency?: string;
  billing_interval?: string;
  rate_limit_per_minute?: number;
  rate_limit_per_day?: number;
  quota_per_month?: number;
  features?: Record<string, unknown>;
}

export interface SubscribeDto {
  product_id: string;
  plan_id: string;
  consumer_organization_id: string;
}

export interface CreateApiKeyDto {
  subscription_id: string;
  name: string;
  scopes?: string[];
  rate_limit_per_minute?: number;
  expires_at?: string;
}

export interface VerifyApiKeyDto {
  key: string;
}

export interface RecordUsageDto {
  subscription_id: string;
  endpoint: string;
  method: string;
  response_status: number;
  request_size?: number;
  response_size?: number;
  duration_ms?: number;
}

export interface UsageQuery {
  subscription_id?: string;
  endpoint?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface CreateInvoiceDto {
  subscription_id: string;
  amount: number;
  currency?: string;
  due_date: string;
}

export interface PayInvoiceDto {
  invoice_id: string;
  paid_at?: string;
}

export interface DeveloperPortalConfigDto {
  portal_name?: string;
  theme?: Record<string, unknown>;
  domains?: string[];
  is_enabled?: boolean;
}

export interface ApiProductView {
  id: string;
  name: string;
  description: string;
  status: ApiProductStatus;
  version: string;
  base_path: string;
  specs: Record<string, unknown>;
  tags: string[];
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ApiPlanView {
  id: string;
  product_id: string;
  name: string;
  type: ApiPlanType;
  price: number;
  currency: string;
  billing_interval: string;
  rate_limit_per_minute: number;
  rate_limit_per_day: number;
  quota_per_month: number;
  features: Record<string, unknown>;
  is_active: boolean;
  created_at: Date;
}

export interface ApiSubscriptionView {
  id: string;
  product_id: string;
  plan_id: string;
  consumer_organization_id: string;
  status: ApiSubscriptionStatus;
  api_key_id?: string;
  started_at: Date;
  expires_at?: Date;
  created_at: Date;
}

export interface ApiKeyView {
  id: string;
  subscription_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  status: ApiKeyStatus;
  rate_limit_per_minute: number;
  expires_at?: Date;
  last_used_at?: Date;
  created_at: Date;
  /**
   * Plain-text key material, present only on the create response. The server
   * stores a hash and a short display prefix, so this is the single chance a
   * consumer has to record the key.
   */
  _rawKey?: string;
}

export interface UsageRecordView {
  id: string;
  subscription_id: string;
  endpoint: string;
  method: string;
  response_status: number;
  duration_ms: number;
  timestamp: Date;
}

export interface UsageSummary {
  total_calls: number;
  total_errors: number;
  by_endpoint: Record<string, { calls: number; errors: number }>;
  by_status: Record<number, number>;
}

export interface InvoiceView {
  id: string;
  subscription_id: string;
  amount: number;
  currency: string;
  status: string;
  due_date: Date;
  paid_at?: Date;
  created_at: Date;
}

export interface MonetizationSummary {
  total_products: number;
  total_plans: number;
  total_subscriptions: number;
  total_api_keys: number;
  total_calls: number;
  total_revenue: number;
  active_subscriptions: number;
}
