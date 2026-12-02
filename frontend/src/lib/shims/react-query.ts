// Minimal, dependency-free stand-in for @tanstack/react-query.
// Implements the subset of the API this app uses: QueryClient, useQuery,
// useMutation, useInfiniteQuery, useQueryClient, QueryClientProvider.
// The cache is a simple in-memory Map keyed by the JSON-serialised queryKey.

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type QueryKey = readonly unknown[];

export interface QueryClientConfig {
  defaultOptions?: {
    queries?: Record<string, any>;
    mutations?: Record<string, any>;
  };
}

interface CacheEntry {
  data: any;
  error: any;
  updatedAt: number;
  promise?: Promise<any>;
}

function keyOf(queryKey: QueryKey): string {
  return JSON.stringify(queryKey);
}

export class QueryClient {
  private cache = new Map<string, CacheEntry>();
  private listeners = new Map<string, Set<() => void>>();
  public defaultOptions: QueryClientConfig['defaultOptions'];

  constructor(config: QueryClientConfig = {}) {
    this.defaultOptions = config.defaultOptions;
  }

  getQueryData<T = any>(queryKey: QueryKey): T | undefined {
    return this.cache.get(keyOf(queryKey))?.data as T | undefined;
  }

  setQueryData<T = any>(queryKey: QueryKey, data: T | ((prev: T | undefined) => T)): T {
    const key = keyOf(queryKey);
    const prev = this.cache.get(key)?.data as T | undefined;
    const next = typeof data === 'function' ? (data as (p: T | undefined) => T)(prev) : data;
    this.cache.set(key, { data: next, error: undefined, updatedAt: Date.now() });
    this.emit(key);
    return next;
  }

  invalidateQueries(filters?: QueryKey | { queryKey?: QueryKey }): void {
    const queryKey = Array.isArray(filters) ? (filters as QueryKey) : (filters as { queryKey?: QueryKey } | undefined)?.queryKey;
    const prefix = queryKey ? keyOf(queryKey) : null;
    for (const key of [...this.cache.keys()]) {
      if (!prefix || key === prefix || key.startsWith(prefix.slice(0, -1))) {
        const entry = this.cache.get(key);
        if (entry) this.cache.set(key, { ...entry, updatedAt: 0 });
        this.emit(key);
      }
    }
  }

  async prefetchQuery(options: { queryKey: QueryKey; queryFn: () => Promise<any> }): Promise<void> {
    const key = keyOf(options.queryKey);
    if (this.cache.has(key)) return;
    try {
      const data = await options.queryFn();
      this.cache.set(key, { data, error: undefined, updatedAt: Date.now() });
      this.emit(key);
    } catch {
      /* prefetch is best-effort */
    }
  }

  async fetchQuery(options: { queryKey: QueryKey; queryFn: () => Promise<any>; staleTime?: number }): Promise<any> {
    const key = keyOf(options.queryKey);
    const entry = this.cache.get(key);
    if (entry && entry.data !== undefined && Date.now() - entry.updatedAt < (options.staleTime ?? 0)) {
      return entry.data;
    }
    if (entry?.promise) return entry.promise;
    const promise = options
      .queryFn()
      .then((data) => {
        this.cache.set(key, { data, error: undefined, updatedAt: Date.now() });
        this.emit(key);
        return data;
      })
      .catch((error) => {
        this.cache.set(key, { data: entry?.data, error, updatedAt: Date.now() });
        this.emit(key);
        throw error;
      })
      .finally(() => {
        const e = this.cache.get(key);
        if (e) this.cache.set(key, { ...e, promise: undefined });
      });
    this.cache.set(key, { data: entry?.data, error: entry?.error, updatedAt: entry?.updatedAt ?? 0, promise });
    return promise;
  }

  subscribe(key: string, cb: () => void): () => void {
    if (!this.listeners.has(key)) this.listeners.set(key, new Set());
    const set = this.listeners.get(key)!;
    set.add(cb);
    return () => {
      set.delete(cb);
    };
  }

  private emit(key: string): void {
    this.listeners.get(key)?.forEach((cb) => cb());
  }
}

const defaultClient = new QueryClient();

const QueryClientContext = createContext<QueryClient>(defaultClient);

export function QueryClientProvider({ client, children }: { client?: QueryClient; children: React.ReactNode }) {
  const value = client ?? defaultClient;
  return React.createElement(QueryClientContext.Provider, { value }, children);
}

export function useQueryClient(): QueryClient {
  return useContext(QueryClientContext) ?? defaultClient;
}

export type UseQueryOptions<TQueryFnData = any, TError = any, TData = TQueryFnData, TQueryKey extends QueryKey = QueryKey> = {
  queryKey: TQueryKey;
  queryFn: (context?: any) => Promise<TQueryFnData>;
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
  retry?: boolean | number | ((failureCount: number, error: TError) => boolean);
  refetchOnWindowFocus?: boolean;
  refetchInterval?: number | false;
  onSuccess?: (data: TQueryFnData) => void;
  onError?: (error: TError) => void;
  select?: (data: TQueryFnData) => TData;
  [key: string]: any;
};

export type UseMutationOptions<TData = any, TError = any, TVariables = any, TContext = any> = {
  mutationFn: (variables: TVariables) => Promise<TData>;
  onSuccess?: (data: TData, variables: NoInfer<TVariables>, context: TContext) => void;
  onError?: (error: TError, variables: NoInfer<TVariables>, context: TContext) => void;
  onSettled?: (data: TData | undefined, error: TError | null, variables: NoInfer<TVariables>, context: TContext) => void;
  retry?: boolean | number;
  [key: string]: any;
};

export type UseInfiniteQueryOptions<
  TQueryFnData = any,
  TError = any,
  TData = TQueryFnData,
  TQueryData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> = {
  queryKey: TQueryKey;
  queryFn: (context: { pageParam?: any }) => Promise<TQueryFnData>;
  getNextPageParam?: (lastPage: TQueryFnData, allPages: TQueryFnData[], lastPageParam: any, allPageParams: any[]) => any;
  getPreviousPageParam?: (firstPage: TQueryFnData, allPages: TQueryFnData[]) => any;
  initialPageParam?: any;
  enabled?: boolean;
  staleTime?: number;
  [key: string]: any;
};

interface QueryState<T> {
  data: T | undefined;
  error: any;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  isSuccess: boolean;
  status: 'pending' | 'error' | 'success';
}

export function useQuery<TQueryFnData = any, TError = any, TData = TQueryFnData, TQueryKey extends QueryKey = QueryKey>(
  options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>
): QueryState<TData> & { refetch: () => Promise<void>; data: TData | undefined } {
  const client = useQueryClient();
  const key = keyOf(options.queryKey);
  const enabled = options.enabled !== false;
  const [state, setState] = useState<QueryState<any>>(() => {
    const entry = client.getQueryData<any>(options.queryKey);
    return entry !== undefined
      ? { data: options.select ? options.select(entry) : entry, error: undefined, isLoading: false, isFetching: false, isError: false, isSuccess: true, status: 'success' }
      : { data: undefined, error: undefined, isLoading: enabled, isFetching: enabled, isError: false, isSuccess: false, status: 'pending' };
  });
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const run = useCallback(async () => {
    const opts = optionsRef.current;
    if (opts.enabled === false) return;
    setState((s) => ({ ...s, isFetching: true }));
    const maxAttempts = typeof opts.retry === 'number' ? opts.retry + 1 : opts.retry === false ? 1 : 2;
    let lastError: any;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const data = await client.fetchQuery({
          queryKey: opts.queryKey,
          queryFn: () => opts.queryFn(),
          staleTime: opts.staleTime ?? 0,
        });
        const selected = opts.select ? opts.select(data) : data;
        setState({ data: selected, error: undefined, isLoading: false, isFetching: false, isError: false, isSuccess: true, status: 'success' });
        opts.onSuccess?.(data);
        return;
      } catch (error) {
        lastError = error;
        const retry = typeof opts.retry === 'function' ? opts.retry(attempt, error as TError) : attempt + 1 < maxAttempts;
        if (!retry) break;
      }
    }
    setState((s) => ({ ...s, error: lastError, isLoading: false, isFetching: false, isError: true, status: 'error' }));
    optionsRef.current.onError?.(lastError);
  }, [client, key, enabled]);

  useEffect(() => {
    const unsub = client.subscribe(key, () => {
      const entry = client.getQueryData<any>(optionsRef.current.queryKey);
      if (entry !== undefined) {
        setState((s) => ({ ...s, data: optionsRef.current.select ? optionsRef.current.select(entry) : entry, isSuccess: true, status: 'success' }));
      }
    });
    void run();
    let interval: ReturnType<typeof setInterval> | undefined;
    if (optionsRef.current.refetchInterval) {
      interval = setInterval(() => void run(), optionsRef.current.refetchInterval as number);
    }
    return () => {
      unsub();
      if (interval) clearInterval(interval);
    };
  }, [client, key, enabled, run]);

  const refetch = useCallback(async () => {
    client.invalidateQueries({ queryKey: optionsRef.current.queryKey });
    await run();
  }, [client, run]);

  return useMemo(() => ({ ...state, refetch }), [state, refetch]);
}

export function useMutation<TData = any, TError = any, TVariables = any, TContext = any>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  options?: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, 'mutationFn'>,
): ReturnType<typeof useMutationImpl<TData, TError, TVariables, TContext>>;
export function useMutation<TData = any, TError = any, TVariables = any, TContext = any>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>,
): ReturnType<typeof useMutationImpl<TData, TError, TVariables, TContext>>;
export function useMutation<TData = any, TError = any, TVariables = any, TContext = any>(
  optionsOrFn: UseMutationOptions<TData, TError, TVariables, TContext> | ((variables: TVariables) => Promise<TData>),
  maybeOptions?: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, 'mutationFn'>,
) {
  const options: UseMutationOptions<TData, TError, TVariables, TContext> =
    typeof optionsOrFn === 'function'
      ? { ...(maybeOptions as any), mutationFn: optionsOrFn }
      : optionsOrFn;
  return useMutationImpl<TData, TError, TVariables, TContext>(options);
}

function useMutationImpl<TData = any, TError = any, TVariables = any, TContext = any>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>,
) {
  const [state, setState] = useState<{ isPending: boolean; isError: boolean; isSuccess: boolean; data: TData | undefined; error: TError | null }>({
    isPending: false,
    isError: false,
    isSuccess: false,
    data: undefined,
    error: null,
  });
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const mutateAsync = useCallback(async (variables?: TVariables): Promise<TData> => {
    const vars = variables as TVariables;
    setState({ isPending: true, isError: false, isSuccess: false, data: undefined, error: null });
    try {
      const data = await optionsRef.current.mutationFn(vars);
      setState({ isPending: false, isError: false, isSuccess: true, data, error: null });
      optionsRef.current.onSuccess?.(data, vars, undefined as TContext);
      optionsRef.current.onSettled?.(data, null, vars, undefined as TContext);
      return data;
    } catch (error) {
      setState({ isPending: false, isError: true, isSuccess: false, data: undefined, error: error as TError });
      optionsRef.current.onError?.(error as TError, vars, undefined as TContext);
      optionsRef.current.onSettled?.(undefined, error as TError, vars, undefined as TContext);
      throw error;
    }
  }, []);

  const mutate = useCallback((variables?: TVariables) => {
    void mutateAsync(variables).catch(() => undefined);
  }, [mutateAsync]);

  const reset = useCallback(() => {
    setState({ isPending: false, isError: false, isSuccess: false, data: undefined, error: null });
  }, []);

  return useMemo(() => ({ ...state, mutate, mutateAsync, reset }), [state, mutate, mutateAsync, reset]);
}

export function useInfiniteQuery<
  TQueryFnData = any,
  TError = any,
  TData = TQueryFnData,
  TQueryData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(options: UseInfiniteQueryOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey>) {
  const client = useQueryClient();
  const key = keyOf(options.queryKey);
  const enabled = options.enabled !== false;
  const [pages, setPages] = useState<TQueryFnData[]>([]);
  const [pageParams, setPageParams] = useState<any[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);
  const [error, setError] = useState<any>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const fetchPage = useCallback(async (pageParam: any, append: boolean) => {
    const opts = optionsRef.current;
    const data = await opts.queryFn({ pageParam });
    setPages((prev) => (append ? [...prev, data] : [data]));
    setPageParams((prev) => (append ? [...prev, pageParam] : [pageParam]));
    return data;
  }, []);

  const run = useCallback(async () => {
    if (optionsRef.current.enabled === false) return;
    setIsFetching(true);
    setError(null);
    try {
      await fetchPage(optionsRef.current.initialPageParam ?? 1, false);
    } catch (e) {
      setError(e);
    } finally {
      setIsFetching(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    void run();
  }, [key, enabled, run]);

  const fetchNextPage = useCallback(async () => {
    const opts = optionsRef.current;
    if (pages.length === 0) return;
    const lastPage = pages[pages.length - 1];
    const nextParam = opts.getNextPageParam?.(lastPage, pages, pageParams[pageParams.length - 1], pageParams);
    if (nextParam === undefined || nextParam === null) return;
    setIsFetchingNextPage(true);
    try {
      await fetchPage(nextParam, true);
    } catch (e) {
      setError(e);
    } finally {
      setIsFetchingNextPage(false);
    }
  }, [fetchPage, pages, pageParams]);

  const lastPage = pages[pages.length - 1];
  const hasNextPage = lastPage !== undefined && (optionsRef.current.getNextPageParam?.(lastPage, pages, pageParams[pageParams.length - 1], pageParams) ?? undefined) !== undefined;

  return {
    data: pages.length ? { pages, pageParams } : undefined,
    error,
    isLoading: isFetching && pages.length === 0,
    isFetching,
    isFetchingNextPage,
    isError: error !== null,
    hasNextPage,
    fetchNextPage,
    refetch: run,
  };
}

export default { QueryClient, useQuery, useMutation, useInfiniteQuery, useQueryClient, QueryClientProvider };
