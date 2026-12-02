'use client';

import { useQuery, useMutation, useQueryClient, useInfiniteQuery, UseQueryOptions, UseMutationOptions } from '@tanstack/react-query';
export { useQuery, useMutation, useQueryClient, useInfiniteQuery };
export { useInfiniteApiQuery } from './useInfiniteQuery';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete, apiUpload } from '@/lib/api';
import type { ApiError } from '@/lib/types';
import { queryClient } from '@/lib/query-client';

export const queryKeys = {
  auth: {
    user: () => ['auth', 'user'] as const,
    session: () => ['auth', 'session'] as const,
  },
  procurement: {
    blueprints: (params?: Record<string, any>) => ['procurement', 'blueprints', params] as const,
    blueprint: (id: string) => ['procurement', 'blueprint', id] as const,
    quotes: (params?: Record<string, any>) => ['procurement', 'quotes', params] as const,
    quote: (id: string) => ['procurement', 'quote', id] as const,
    purchaseOrders: (params?: Record<string, any>) => ['procurement', 'purchaseOrders', params] as const,
    purchaseOrder: (id: string) => ['procurement', 'purchaseOrder', id] as const,
    approvals: (params?: Record<string, any>) => ['procurement', 'approvals', params] as const,
    rfqs: (params?: Record<string, any>) => ['procurement', 'rfqs', params] as const,
    rfq: (id: string) => ['procurement', 'rfq', id] as const,
    sourcing: (params?: Record<string, any>) => ['procurement', 'sourcing', params] as const,
    contracts: (params?: Record<string, any>) => ['procurement', 'contracts', params] as const,
    agreements: (params?: Record<string, any>) => ['procurement', 'agreements', params] as const,
    payments: (params?: Record<string, any>) => ['procurement', 'payments', params] as const,
    disputes: (params?: Record<string, any>) => ['procurement', 'disputes', params] as const,
    gst: (params?: Record<string, any>) => ['procurement', 'gst', params] as const,
  },
  inventory: {
    items: (params?: Record<string, any>) => ['inventory', 'items', params] as const,
    item: (id: string) => ['inventory', 'item', id] as const,
    stock: (params?: Record<string, any>) => ['inventory', 'stock', params] as const,
    movements: (params?: Record<string, any>) => ['inventory', 'movements', params] as const,
    adjustments: (params?: Record<string, any>) => ['inventory', 'adjustments', params] as const,
    serials: (params?: Record<string, any>) => ['inventory', 'serials', params] as const,
    warehouses: (params?: Record<string, any>) => ['inventory', 'warehouses', params] as const,
    stockControl: (params?: Record<string, any>) => ['inventory', 'stockControl', params] as const,
  },
  suppliers: {
    list: (params?: Record<string, any>) => ['suppliers', 'list', params] as const,
    detail: (id: string) => ['suppliers', 'detail', id] as const,
    performance: (id: string, params?: Record<string, any>) => ['suppliers', 'performance', id, params] as const,
    scorecard: (id: string) => ['suppliers', 'scorecard', id] as const,
    risk: (id: string) => ['suppliers', 'risk', id] as const,
    connections: (params?: Record<string, any>) => ['suppliers', 'connections', params] as const,
    onboarding: (params?: Record<string, any>) => ['suppliers', 'onboarding', params] as const,
    portal: (params?: Record<string, any>) => ['suppliers', 'portal', params] as const,
  },
  operations: {
    overview: () => ['operations', 'overview'] as const,
    inbound: (params?: Record<string, any>) => ['operations', 'inbound', params] as const,
    inboundPlan: (id: string) => ['operations', 'inboundPlan', id] as const,
    shipments: (params?: Record<string, any>) => ['operations', 'shipments', params] as const,
    shipment: (id: string) => ['operations', 'shipment', id] as const,
    transport: (params?: Record<string, any>) => ['operations', 'transport', params] as const,
    freight: (params?: Record<string, any>) => ['operations', 'freight', params] as const,
    production: (params?: Record<string, any>) => ['operations', 'production', params] as const,
    quality: (params?: Record<string, any>) => ['operations', 'quality', params] as const,
    ncr: (params?: Record<string, any>) => ['operations', 'ncr', params] as const,
  },
  analytics: {
    dashboard: (range?: string) => ['analytics', 'dashboard', range] as const,
    supplyChainHealth: () => ['analytics', 'supplyChainHealth'] as const,
    onTimeDelivery: () => ['analytics', 'onTimeDelivery'] as const,
    reports: () => ['analytics', 'reports'] as const,
    spendTrend: (params?: Record<string, any>) => ['analytics', 'spendTrend', params] as const,
    supplierSpend: (params?: Record<string, any>) => ['analytics', 'supplierSpend', params] as const,
    forecasting: (params?: Record<string, any>) => ['analytics', 'forecasting', params] as const,
    pricing: (params?: Record<string, any>) => ['analytics', 'pricing', params] as const,
  },
  catalog: {
    products: (params?: Record<string, any>) => ['catalog', 'products', params] as const,
    product: (id: string) => ['catalog', 'product', id] as const,
    categories: (params?: Record<string, any>) => ['catalog', 'categories', params] as const,
    brands: (params?: Record<string, any>) => ['catalog', 'brands', params] as const,
    search: (query: string, params?: Record<string, any>) => ['catalog', 'search', query, params] as const,
  },
  crm: {
    leads: (params?: Record<string, any>) => ['crm', 'leads', params] as const,
    lead: (id: string) => ['crm', 'lead', id] as const,
    opportunities: (params?: Record<string, any>) => ['crm', 'opportunities', params] as const,
    opportunity: (id: string) => ['crm', 'opportunity', id] as const,
    activities: (params?: Record<string, any>) => ['crm', 'activities', params] as const,
    pipeline: (params?: Record<string, any>) => ['crm', 'pipeline', params] as const,
  },
  documents: {
    list: (params?: Record<string, any>) => ['documents', 'list', params] as const,
    document: (id: string) => ['documents', 'document', id] as const,
    templates: (params?: Record<string, any>) => ['documents', 'templates', params] as const,
    ocr: (id: string) => ['documents', 'ocr', id] as const,
  },
  communications: {
    chat: (params?: Record<string, any>) => ['communications', 'chat', params] as const,
    messages: (params?: Record<string, any>) => ['communications', 'messages', params] as const,
    notifications: (params?: Record<string, any>) => ['communications', 'notifications', params] as const,
    messaging: (params?: Record<string, any>) => ['communications', 'messaging', params] as const,
    emailTemplates: (params?: Record<string, any>) => ['communications', 'emailTemplates', params] as const,
  },
  workflows: {
    list: (params?: Record<string, any>) => ['workflows', 'list', params] as const,
    workflow: (id: string) => ['workflows', 'workflow', id] as const,
    executions: (id: string, params?: Record<string, any>) => ['workflows', 'executions', id, params] as const,
    templates: (params?: Record<string, any>) => ['workflows', 'templates', params] as const,
  },
  integrations: {
    list: (params?: Record<string, any>) => ['integrations', 'list', params] as const,
    integration: (id: string) => ['integrations', 'integration', id] as const,
    webhooks: (params?: Record<string, any>) => ['integrations', 'webhooks', params] as const,
    webhook: (id: string) => ['integrations', 'webhook', id] as const,
    marketplace: (params?: Record<string, any>) => ['integrations', 'marketplace', params] as const,
  },
  account: {
    profile: () => ['account', 'profile'] as const,
    team: (params?: Record<string, any>) => ['account', 'team', params] as const,
    subscriptions: () => ['account', 'subscriptions'] as const,
    settings: () => ['account', 'settings'] as const,
    apiKeys: (params?: Record<string, any>) => ['account', 'apiKeys', params] as const,
    verification: () => ['account', 'verification'] as const,
    reviews: (params?: Record<string, any>) => ['account', 'reviews', params] as const,
    favorites: (params?: Record<string, any>) => ['account', 'favorites', params] as const,
    warranty: (params?: Record<string, any>) => ['account', 'warranty', params] as const,
  },
  admin: {
    overview: () => ['admin', 'overview'] as const,
    organizations: (params?: Record<string, any>) => ['admin', 'organizations', params] as const,
    users: (params?: Record<string, any>) => ['admin', 'users', params] as const,
    teams: (params?: Record<string, any>) => ['admin', 'teams', params] as const,
    catalog: (params?: Record<string, any>) => ['admin', 'catalog', params] as const,
    verifications: (params?: Record<string, any>) => ['admin', 'verifications', params] as const,
    payments: (params?: Record<string, any>) => ['admin', 'payments', params] as const,
    plans: (params?: Record<string, any>) => ['admin', 'plans', params] as const,
    activity: (params?: Record<string, any>) => ['admin', 'activity', params] as const,
    features: (params?: Record<string, any>) => ['admin', 'features', params] as const,
    monitoring: (params?: Record<string, any>) => ['admin', 'monitoring', params] as const,
    geo: (params?: Record<string, any>) => ['admin', 'geo', params] as const,
    synonyms: (params?: Record<string, any>) => ['admin', 'synonyms', params] as const,
    audit: (params?: Record<string, any>) => ['admin', 'audit', params] as const,
  },
  esg: {
    dashboard: () => ['esg', 'dashboard'] as const,
    carbonFootprint: (params?: Record<string, any>) => ['esg', 'carbonFootprint', params] as const,
    sustainability: (params?: Record<string, any>) => ['esg', 'sustainability', params] as const,
    compliance: (params?: Record<string, any>) => ['esg', 'compliance', params] as const,
  },
} as const;

export function useApiQuery<T>(
  key: readonly unknown[],
  url: string,
  params?: Record<string, any>,
  options?: Omit<UseQueryOptions<T, ApiError, T, readonly unknown[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery<T, ApiError, T, readonly unknown[]>({
    queryKey: key,
    queryFn: () => apiGet<T>(url, params),
    ...options,
  });
}

export function useApiMutation<TData, TVariables>(
  url: string,
  method: 'post' | 'put' | 'patch' | 'delete' = 'post',
  options?: Omit<UseMutationOptions<TData, ApiError, TVariables, unknown>, 'mutationFn'>
) {
  const client = useQueryClient();

  const mutationFn = async (variables: TVariables): Promise<TData> => {
    switch (method) {
      case 'post':
        return apiPost<TData>(url, variables);
      case 'put':
        return apiPut<TData>(url, variables);
      case 'patch':
        return apiPatch<TData>(url, variables);
      case 'delete':
        return apiDelete<TData>(url, variables);
      default:
        throw new Error(`Unsupported method: ${method}`);
    }
  };

  return useMutation<TData, ApiError, TVariables, unknown>({
    mutationFn,
    ...options,
    onSuccess: (data, variables, context) => {
      options?.onSuccess?.(data, variables, context);
    },
    onError: (error, variables, context) => {
      options?.onError?.(error, variables, context);
    },
  });
}

export function useInvalidateQuery(key: readonly unknown[]) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: key });
}

export function usePrefetchQuery<T>(key: readonly unknown[], url: string, params?: Record<string, any>) {
  const client = useQueryClient();
  return () => client.prefetchQuery({
    queryKey: key,
    queryFn: () => apiGet<T>(url, params),
  });
}

export function useSetQueryData<T>(key: readonly unknown[]) {
  const client = useQueryClient();
  return (data: T) => client.setQueryData<T>(key, data);
}

export function useGetQueryData<T>(key: readonly unknown[]) {
  const client = useQueryClient();
  return () => client.getQueryData<T>(key);
}