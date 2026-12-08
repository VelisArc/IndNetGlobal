import { api } from './api';

/* ============================================================
   Data Product Marketplace API
   ============================================================ */

export type DataProductStatus = 'draft' | 'published' | 'deprecated';
export type DataProductDomain =
  | 'sales' | 'finance' | 'supply_chain' | 'hr'
  | 'customer' | 'operations' | 'risk' | 'product';
export type DataProductFormat =
  | 'table' | 'api' | 'dashboard' | 'model' | 'event_stream' | 'document';
export type DataSensitivity = 'public' | 'internal' | 'confidential' | 'restricted';
export type DataPriceModel = 'free' | 'internal' | 'usage_based' | 'subscription';
export type DataQualityMetricType =
  | 'completeness' | 'accuracy' | 'freshness' | 'consistency'
  | 'validity' | 'uniqueness' | 'lineage_coverage';

export interface DataProduct {
  id: string;
  productCode: string;
  name: string;
  description?: string;
  domain: DataProductDomain;
  format: DataProductFormat;
  status: DataProductStatus;
  ownerTeam?: string;
  steward?: string;
  sensitivity: DataSensitivity;
  tags?: string[];
  schema?: Record<string, any>;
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
}

export interface DataProductListResponse {
  data: DataProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DataSubscription {
  id: string;
  productId: string;
  subscriberTeam: string;
  subscriberUser?: string;
  purpose?: string;
  status: string;
  accessLevel: string;
  approvedBy?: string;
  approvedAt?: string;
  expiresAt?: string;
  usageCount: number;
  lastAccessedAt?: string;
}

export interface DataQualityMetric {
  id: string;
  productId: string;
  metricType: DataQualityMetricType;
  measuredValue: number;
  targetValue: number;
  status: 'pass' | 'warn' | 'fail';
  measuredAt?: string;
  details?: Record<string, any>;
}

export interface DataProductReview {
  id: string;
  productId: string;
  reviewer: string;
  rating: number;
  comment?: string;
  status: string;
  createdAt: string;
}

export interface DataProductSummary {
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

export const dataProductApi = {
  listProducts(params?: {
    search?: string;
    status?: string;
    domain?: string;
    format?: string;
    sensitivity?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<DataProductListResponse>('/private/data-product-marketplace/products', { params });
  },
  createProduct(body: {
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
  }) {
    return api.post<DataProduct>('/private/data-product-marketplace/products', body);
  },
  getProduct(id: string) {
    return api.get<DataProduct & {
      subscriptions: DataSubscription[];
      qualityMetrics: DataQualityMetric[];
      reviews: DataProductReview[];
    }>(`/private/data-product-marketplace/products/${id}`);
  },
  updateProduct(id: string, body: Record<string, any>) {
    return api.patch<DataProduct>(`/private/data-product-marketplace/products/${id}`, body);
  },
  archiveProduct(id: string) {
    return api.delete(`/private/data-product-marketplace/products/${id}`);
  },
  publish(id: string) {
    return api.post<DataProduct>(`/private/data-product-marketplace/products/${id}/publish`, {});
  },
  deprecate(id: string) {
    return api.post<DataProduct>(`/private/data-product-marketplace/products/${id}/deprecate`, {});
  },
  recordUsage(id: string, count = 1) {
    return api.post<{ productId: string; usageCount: number }>(
      `/private/data-product-marketplace/products/${id}/usage`,
      { count },
    );
  },
  requestSubscription(id: string, body: {
    subscriberTeam: string;
    subscriberUser?: string;
    purpose?: string;
    accessLevel?: string;
  }) {
    return api.post<DataSubscription>(
      `/private/data-product-marketplace/products/${id}/subscriptions`,
      body,
    );
  },
  listSubscriptions(productId?: string) {
    return api.get<{ data: DataSubscription[]; total: number }>(
      '/private/data-product-marketplace/subscriptions',
      { params: { productId } },
    );
  },
  updateSubscription(subscriptionId: string, body: { status?: string; accessLevel?: string }) {
    return api.patch<DataSubscription>(
      `/private/data-product-marketplace/subscriptions/${subscriptionId}`,
      body,
    );
  },
  expireSubscriptions() {
    return api.post<{ expired: number }>('/private/data-product-marketplace/subscriptions/expire', {});
  },
  recordMetric(id: string, body: {
    metricType: DataQualityMetricType;
    measuredValue: number;
    targetValue: number;
    measuredAt?: string;
    details?: Record<string, any>;
  }) {
    return api.post<{ metric: DataQualityMetric; qualityScore: number }>(
      `/private/data-product-marketplace/products/${id}/quality-metrics`,
      body,
    );
  },
  listMetrics(id: string) {
    return api.get<{ data: DataQualityMetric[]; total: number }>(
      `/private/data-product-marketplace/products/${id}/quality-metrics`,
    );
  },
  qualityScore(id: string) {
    return api.get<{
      productId: string;
      qualityScore: number;
      metricCount: number;
      failingMetrics: number;
      failingDetails: any[];
    }>(`/private/data-product-marketplace/products/${id}/quality-score`);
  },
  addReview(id: string, body: { reviewer: string; rating: number; comment?: string }) {
    return api.post<DataProductReview>(`/private/data-product-marketplace/products/${id}/reviews`, body);
  },
  listReviews(id: string) {
    return api.get<{ data: DataProductReview[]; total: number }>(
      `/private/data-product-marketplace/products/${id}/reviews`,
    );
  },
  catalog() {
    return api.get<{ data: DataProduct[]; total: number }>('/private/data-product-marketplace/catalog');
  },
  topProducts(limit = 10) {
    return api.get<{ data: DataProduct[]; total: number }>('/private/data-product-marketplace/top-products', {
      params: { limit },
    });
  },
  getSummary() {
    return api.get<DataProductSummary>('/private/data-product-marketplace/summary');
  },
};
