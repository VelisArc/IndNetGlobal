'use client';

import { QueryClient } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { logger } from './logger';

let cachedQueryClient: QueryClient | null = null;

export function getQueryClient(): QueryClient {
  if (cachedQueryClient) return cachedQueryClient;

  cachedQueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60 * 1000,
        retry: (failureCount: number, error: any) => {
          if (error?.response?.status === 401 || error?.response?.status === 403) return false;
          if (error?.response?.status >= 500) return failureCount < 2;
          return failureCount < 1;
        },
        refetchOnWindowFocus: false,
        refetchOnReconnect: 'always',
        throwOnError: false,
      },
      mutations: {
        retry: false,
        onError: (error: any) => {
          logger.error('Mutation failed:', error);
        },
      },
    },
  });

  if (typeof window !== 'undefined') {
    const persister = createSyncStoragePersister({
      storage: window.localStorage,
      key: 'indnet-query-cache',
      throttleTime: 1000,
      serialize: JSON.stringify,
      deserialize: JSON.parse,
    });

    persistQueryClient({
      queryClient: cachedQueryClient,
      persister,
      maxAge: 1000 * 60 * 60 * 24,
      buster: 'indnet-v1',
    });
  }

  return cachedQueryClient;
}

export const queryClient = getQueryClient();