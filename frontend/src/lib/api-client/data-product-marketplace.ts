/**
 * Data Product Marketplace API Client
 *
 * Mirrors backend/src/data-product-marketplace
 * (controller base: api/v1/private/data-product-marketplace).
 * Entity/DTO shapes are camelCase as defined in the module's dto/index.ts and entities.
 */

import { APIClient } from './client';
import { API_BASE_URL } from '../api';

/* ------------------------------------------------------------------ enums */

export type DataProductStatus = 'draft' | 'published' | 'deprecated';

export type DataProductDomain =
  | 'sales'
  | 'finance'
  | 'supply_chain'
  | 'hr'
  | 'customer'
  | 'operations'
  | 'risk'
  | 'product';

export type DataProductFormat =
  | 'table'
  | 'api'
  | 'dashboard'
  | 'model'
  | 'event_stream'
  | 'document';

export type DataSensitivity = 'public' | 'internal' | 'confidential' | 'restricted';

export type DataPriceModel = 'free' | 'internal' | 'usage_based' | 'subscription';

export type DataSubscriptionStatus =
  | 'requested'
  | 'active'
  | 'suspended'
  | 'revoked'
  | 'expired';

export type DataAccessLevel = 'read' | 'aggregate' | 'raw';

export type DataQualityMetricType =
  | 'completeness'
  | 'accuracy'
  | 'freshness'
  | 'consistency'
  | 'validity'
  | 'uniqueness'
  | 'lineage_coverage';

export type DataQualityStatus = 'pass' | 'warn' | 'fail';

export type DataReviewStatus = 'published' | 'flagged';

/* -------------------------------------------------------------- entities */

export interface DataProduct {
  id: string;
  organizationId: string;
  createdById: string | null;
  productCode: string;
  name: string;
  description: string | null;
  domain: DataProductDomain;
  format: DataProductFormat;
  status: DataProductStatus;
  ownerTeam: string | null;
  steward: string | null;
  sensitivity: DataSensitivity;
  tags: string[] | null;
  schema: Record<string, any> | null;
  freshnessMinutes: number;
  slaUptimeTarget: number;
  priceModel: DataPriceModel;
  pricePerUse: number;
  qualityScore: number;
  averageRating: number;
  usageCount: number;
  subscriptionCount: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DataSubscription {
  id: string;
  organizationId: string;
  productId: string;
  subscriberTeam: string;
  subscriberUser: string | null;
  purpose: string | null;
  status: DataSubscriptionStatus;
  accessLevel: DataAccessLevel;
  approvedBy: string | null;
  approvedAt: string | null;
  expiresAt: string | null;
  usageCount: number;
  lastAccessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Backwards-compatible alias for the subscription entity shape. */
export type DataProductSubscription = DataSubscription;

export interface DataQualityMetric {
  id: string;
  organizationId: string;
  productId: string;
  metricType: DataQualityMetricType;
  measuredValue: number;
  targetValue: number;
  status: DataQualityStatus;
  measuredAt: string | null;
  details: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataProductReview {
  id: string;
  organizationId: string;
  productId: string;
  reviewer: string;
  rating: number;
  comment: string | null;
  status: DataReviewStatus;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------- response shapes */

/** Backwards-compatible alias for the product entity shape. */
export type DataProductResponse = DataProduct;

export interface DataProductDetail extends DataProduct {
  subscriptions: DataSubscription[];
  qualityMetrics: DataQualityMetric[];
  reviews: DataProductReview[];
}

export interface CatalogItem {
  id: string;
  productCode: string;
  name: string;
  description: string | null;
  domain: DataProductDomain;
  format: DataProductFormat;
  sensitivity: DataSensitivity;
  tags: string[] | null;
  qualityScore: number;
  averageRating: number;
  usageCount: number;
  subscriptionCount: number;
  freshnessMinutes: number;
  priceModel: DataPriceModel;
}

export interface MarketplaceStats {
  totalProducts: number;
  byStatus: Record<string, number>;
  byDomain: Record<string, number>;
  averageQualityScore: number;
  activeSubscriptions: number;
  pendingSubscriptions: number;
  totalUsage: number;
  failingMetrics: number;
  warningMetrics: number;
}

export interface RecordUsageResult {
  productId: string;
  usageCount: number;
}

export interface RecordMetricResult {
  metric: DataQualityMetric;
  qualityScore: number;
}

export interface QualityScoreResult {
  productId: string;
  qualityScore: number;
  metricCount: number;
  failingMetrics: number;
  failingDetails: Array<{
    metricType: DataQualityMetricType;
    measuredValue: number;
    targetValue: number;
  }>;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListResponse<T> {
  data: T[];
  total: number;
}

/* ------------------------------------------------------------------ dtos */

export interface CreateDataProductDto {
  name: string;
  description?: string;
  domain?: DataProductDomain;
  format?: DataProductFormat;
  sensitivity?: DataSensitivity;
  ownerTeam?: string;
  steward?: string;
  tags?: string[];
  schema?: Record<string, any>;
  freshnessMinutes?: number;
  slaUptimeTarget?: number;
  priceModel?: DataPriceModel;
  pricePerUse?: number;
}

export interface UpdateDataProductDto {
  name?: string;
  description?: string;
  domain?: DataProductDomain;
  format?: DataProductFormat;
  sensitivity?: DataSensitivity;
  ownerTeam?: string;
  steward?: string;
  tags?: string[];
  schema?: Record<string, any>;
  freshnessMinutes?: number;
  slaUptimeTarget?: number;
  priceModel?: DataPriceModel;
  pricePerUse?: number;
}

export interface ListDataProductsDto {
  search?: string;
  status?: DataProductStatus;
  domain?: DataProductDomain;
  format?: DataProductFormat;
  sensitivity?: DataSensitivity;
  page?: number;
  limit?: number;
}

export interface RequestSubscriptionDto {
  subscriberTeam: string;
  subscriberUser?: string;
  purpose?: string;
  accessLevel?: DataAccessLevel;
}

export interface UpdateSubscriptionDto {
  status?: DataSubscriptionStatus;
  accessLevel?: DataAccessLevel;
  expiresAt?: string;
}

export interface RecordQualityMetricDto {
  metricType: DataQualityMetricType;
  measuredValue: number;
  targetValue: number;
  measuredAt?: string;
  details?: Record<string, any>;
}

export interface AddReviewDto {
  reviewer: string;
  rating: number;
  comment?: string;
}

export interface RecordUsageDto {
  count?: number;
}

/* ------------------------------------------------------------ api client */

function buildQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      sp.append(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export class DataProductMarketplaceAPI {
  constructor(private client: APIClient) {}

  /* ---------------- products ---------------- */

  async listProducts(query?: ListDataProductsDto): Promise<PaginatedResponse<DataProduct>> {
    return this.client.get(`/private/data-product-marketplace/products${buildQuery(query)}`);
  }

  async getProduct(id: string): Promise<DataProductDetail> {
    return this.client.get(`/private/data-product-marketplace/products/${id}`);
  }

  async createProduct(data: CreateDataProductDto): Promise<DataProduct> {
    return this.client.post('/private/data-product-marketplace/products', data);
  }

  async updateProduct(id: string, data: UpdateDataProductDto): Promise<DataProduct> {
    return this.client.patch(`/private/data-product-marketplace/products/${id}`, data);
  }

  async deleteProduct(id: string): Promise<DataProduct> {
    return this.client.delete(`/private/data-product-marketplace/products/${id}`);
  }

  async publishProduct(id: string): Promise<DataProduct> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/publish`);
  }

  async deprecateProduct(id: string): Promise<DataProduct> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/deprecate`);
  }

  async recordUsage(id: string, data?: RecordUsageDto): Promise<RecordUsageResult> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/usage`, data ?? { count: 1 });
  }

  /* ---------------- catalog ---------------- */

  async catalog(): Promise<ListResponse<CatalogItem>> {
    return this.client.get('/private/data-product-marketplace/catalog');
  }

  async topProducts(limit = 10): Promise<ListResponse<DataProduct>> {
    return this.client.get(`/private/data-product-marketplace/top-products${buildQuery({ limit })}`);
  }

  /* ---------------- subscriptions ---------------- */

  async requestSubscription(id: string, data: RequestSubscriptionDto): Promise<DataSubscription> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/subscriptions`, data);
  }

  async listSubscriptions(productId?: string): Promise<ListResponse<DataSubscription>> {
    return this.client.get(`/private/data-product-marketplace/subscriptions${buildQuery({ productId })}`);
  }

  async updateSubscription(subscriptionId: string, data: UpdateSubscriptionDto): Promise<DataSubscription> {
    return this.client.patch(`/private/data-product-marketplace/subscriptions/${subscriptionId}`, data);
  }

  async expireSubscriptions(): Promise<{ expired: number }> {
    return this.client.post('/private/data-product-marketplace/subscriptions/expire');
  }

  /* ---------------- quality ---------------- */

  async recordMetric(id: string, data: RecordQualityMetricDto): Promise<RecordMetricResult> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/quality-metrics`, data);
  }

  async listMetrics(id: string): Promise<ListResponse<DataQualityMetric>> {
    return this.client.get(`/private/data-product-marketplace/products/${id}/quality-metrics`);
  }

  async qualityScore(id: string): Promise<QualityScoreResult> {
    return this.client.get(`/private/data-product-marketplace/products/${id}/quality-score`);
  }

  /* ---------------- reviews ---------------- */

  async addReview(id: string, data: AddReviewDto): Promise<DataProductReview> {
    return this.client.post(`/private/data-product-marketplace/products/${id}/reviews`, data);
  }

  async listReviews(id: string): Promise<ListResponse<DataProductReview>> {
    return this.client.get(`/private/data-product-marketplace/products/${id}/reviews`);
  }

  /* ---------------- analytics ---------------- */

  async summary(): Promise<MarketplaceStats> {
    return this.client.get('/private/data-product-marketplace/summary');
  }
}

let dataProductMarketplaceAPIInstance: DataProductMarketplaceAPI | null = null;

export function getDataProductMarketplaceAPI(baseURL: string): DataProductMarketplaceAPI {
  if (!dataProductMarketplaceAPIInstance) {
    dataProductMarketplaceAPIInstance = new DataProductMarketplaceAPI(new APIClient({ baseURL }));
  }
  return dataProductMarketplaceAPIInstance;
}

export const dataProductMarketplaceAPI = getDataProductMarketplaceAPI(API_BASE_URL);

export default DataProductMarketplaceAPI;