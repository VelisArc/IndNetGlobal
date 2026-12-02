export enum ApiProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ApiPlanType {
  FREE = 'free',
  FREEMIUM = 'freemium',
  SUBSCRIPTION = 'subscription',
  USAGE = 'usage',
  ONE_TIME = 'one_time',
}

export enum ApiSubscriptionStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  PAST_DUE = 'past_due',
}

export enum ApiKeyStatus {
  ACTIVE = 'active',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

export enum UsageAggregation {
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  MONTH = 'month',
}

export interface ApiProduct {
  id: string;
  organization_id: string;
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

export interface ApiPlan {
  id: string;
  product_id: string;
  organization_id: string;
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

export interface ApiSubscription {
  id: string;
  product_id: string;
  plan_id: string;
  organization_id: string;
  consumer_organization_id: string;
  status: ApiSubscriptionStatus;
  api_key_id?: string;
  started_at: Date;
  expires_at?: Date;
  created_at: Date;
}

export interface ApiKey {
  id: string;
  subscription_id: string;
  organization_id: string;
  name: string;
  key_hash: string;
  key_prefix: string;
  scopes: string[];
  status: ApiKeyStatus;
  rate_limit_per_minute: number;
  expires_at?: Date;
  last_used_at?: Date;
  created_at: Date;
}

export interface UsageRecord {
  id: string;
  subscription_id: string;
  organization_id: string;
  endpoint: string;
  method: string;
  response_status: number;
  request_size: number;
  response_size: number;
  duration_ms: number;
  timestamp: Date;
}

export interface UsageAggregationRecord {
  id: string;
  subscription_id: string;
  organization_id: string;
  endpoint: string;
  period_start: Date;
  period_end: Date;
  call_count: number;
  total_duration_ms: number;
  errors: number;
}

export interface Invoice {
  id: string;
  subscription_id: string;
  organization_id: string;
  amount: number;
  currency: string;
  status: 'draft' | 'sent' | 'paid' | 'void';
  due_date: Date;
  paid_at?: Date;
  created_at: Date;
}

export interface DeveloperPortalConfig {
  id: string;
  organization_id: string;
  portal_name: string;
  theme: Record<string, unknown>;
  domains: string[];
  is_enabled: boolean;
  created_at: Date;
}
