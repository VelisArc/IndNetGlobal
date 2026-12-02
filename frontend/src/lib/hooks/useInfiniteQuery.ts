'use client';

import { useInfiniteQuery, UseInfiniteQueryOptions } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import type { ApiError, ApiResponse } from '@/lib/types';
import { queryKeys } from './useQuery';

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export function useInfiniteApiQuery<T>(
  key: readonly unknown[],
  url: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteQuery<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>({
    queryKey: key,
    queryFn: async ({ pageParam = 1 }) => {
      const params = { ...baseParams, page: pageParam, limit: baseParams?.limit || 20 };
      return apiGet<PaginatedResponse<T>>(url, params);
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.meta.hasNext) {
        return lastPage.meta.page + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
    ...options,
  });
}

export function useInfiniteSearch<T>(
  key: readonly unknown[],
  url: string,
  searchQuery: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteQuery<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>({
    queryKey: [...key, searchQuery],
    queryFn: async ({ pageParam = 1 }) => {
      const params = { ...baseParams, q: searchQuery, page: pageParam, limit: baseParams?.limit || 20 };
      return apiGet<PaginatedResponse<T>>(url, params);
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.meta.hasNext) {
        return lastPage.meta.page + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
    enabled: searchQuery.length >= 2,
    ...options,
  });
}

export function flattenInfiniteData<T>(pages: PaginatedResponse<T>[] | undefined): T[] {
  if (!pages) return [];
  return pages.flatMap((page) => page.data);
}

export function useInfiniteProcurement<T>(
  endpoint: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteApiQuery<T>(
    ['procurement', endpoint, baseParams],
    `/private/procurement/${endpoint}`,
    baseParams,
    options
  );
}

export function useInfiniteInventory<T>(
  endpoint: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteApiQuery<T>(
    ['inventory', endpoint, baseParams],
    `/private/inventory/${endpoint}`,
    baseParams,
    options
  );
}

export function useInfiniteSuppliers<T>(
  endpoint: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteApiQuery<T>(
    ['suppliers', endpoint, baseParams],
    `/private/suppliers/${endpoint}`,
    baseParams,
    options
  );
}

export function useInfiniteOperations<T>(
  endpoint: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteApiQuery<T>(
    ['operations', endpoint, baseParams],
    `/private/operations/${endpoint}`,
    baseParams,
    options
  );
}

export function useInfiniteAnalytics<T>(
  endpoint: string,
  baseParams?: Record<string, any>,
  options?: Omit<UseInfiniteQueryOptions<PaginatedResponse<T>, ApiError, PaginatedResponse<T>, T[], readonly unknown[]>, 'queryKey' | 'queryFn' | 'getNextPageParam'>
) {
  return useInfiniteApiQuery<T>(
    ['analytics', endpoint, baseParams],
    `/private/analytics/${endpoint}`,
    baseParams,
    options
  );
}