import { Injectable, Inject, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';
import { Observable, throwError, of } from 'rxjs';

export interface ApiClientConfig {
  baseUrl: string;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
  defaultHeaders?: Record<string, string>;
  apiKey?: string;
  oauthToken?: string;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  params?: Record<string, any>;
  timeout?: number;
  retry?: boolean;
  retries?: number;
  body?: any;
}

export interface ApiResponse<T = any> {
  data: T;
  status: number;
  headers: Record<string, string>;
  duration: number;
}

@Injectable()
export class ApiClientWrapperService {
  private readonly defaultConfig: ApiClientConfig;

  constructor(
    @Inject(ConfigService)
    private readonly configService: ConfigService,
  ) {
    this.defaultConfig = {
      baseUrl: this.configService.get<string>('API_BASE_URL', 'http://localhost:3001/api/v1'),
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 1000,
      defaultHeaders: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    };
  }

  async request<T = any>(
    endpoint: string,
    options: ApiRequestOptions = {},
    orgId?: string,
    apiKey?: string,
  ): Promise<ApiResponse<T>> {
    const startTime = Date.now();
    const method = options.method || 'GET';
    const baseUrl = this.defaultConfig.baseUrl;
    const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

    const headers: Record<string, string> = {
      ...this.defaultConfig.defaultHeaders,
      ...options.headers,
    };

    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    if (orgId) {
      headers['x-org-id'] = orgId;
    }

    const response = await this.fetchWithRetry<T>(
      url,
      {
        method,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        ...(options.params && { search: new URLSearchParams(options.params).toString() }),
      },
      options.timeout || this.defaultConfig.timeout,
      options.retry ?? true,
      options.retries || this.defaultConfig.retryAttempts,
    );

    return {
      data: response.data,
      status: response.status,
      headers: response.headers,
      duration: Date.now() - startTime,
    };
  }

  private async fetchWithRetry<T>(
    url: string,
    options: RequestInit,
    timeout: number,
    retry: boolean,
    maxRetries: number,
  ): Promise<ApiResponse<T>> {
    let lastError: any = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        const data = await response.json().catch(() => null);

        if (!response.ok) {
          const error = new Error(data?.message || `HTTP ${response.status}`);
          (error as any).status = response.status;
          (error as any).data = data;
          throw error;
        }

        return {
          data,
          status: response.status,
          headers: Object.fromEntries(response.headers.entries()),
          duration: 0,
        };
      } catch (error) {
        lastError = error;

        if (!retry || attempt >= maxRetries) {
          throw error;
        }

        if (error.name === 'AbortError') {
          continue;
        }

        const delay = (this.defaultConfig.retryDelay || 1000) * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }

  get<T>(endpoint: string, options: Omit<ApiRequestOptions, 'method'> = {}, orgId?: string, apiKey?: string) {
    return this.request<T>(endpoint, { ...options, method: 'GET' }, orgId, apiKey);
  }

  post<T>(endpoint: string, body: any, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}, orgId?: string, apiKey?: string) {
    return this.request<T>(endpoint, { ...options, method: 'POST', body }, orgId, apiKey);
  }

  put<T>(endpoint: string, body: any, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}, orgId?: string, apiKey?: string) {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body }, orgId, apiKey);
  }

  patch<T>(endpoint: string, body: any, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}, orgId?: string, apiKey?: string) {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body }, orgId, apiKey);
  }

  delete<T>(endpoint: string, options: Omit<ApiRequestOptions, 'method'> = {}, orgId?: string, apiKey?: string) {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' }, orgId, apiKey);
  }

  // Bulk operations
  async batchRequest<T>(
    requests: Array<{ endpoint: string; options?: ApiRequestOptions }>,
    orgId?: string,
    apiKey?: string,
  ): Promise<ApiResponse<T[]>[]> {
    const results: ApiResponse<T[]>[] = [];
    
    for (const req of requests) {
      try {
        const result = await this.request<T>(req.endpoint, req.options, orgId, apiKey);
        results.push({ ...result, data: [result.data] } as ApiResponse<T[]>);
      } catch (error) {
        results.push({
          data: [],
          status: error.status || 500,
          headers: {},
          duration: 0,
        } as ApiResponse<T[]>);
      }
    }

    return results;
  }

  // Health check
  async healthCheck(orgId?: string, apiKey?: string): Promise<boolean> {
    try {
      const response = await this.get('/healthz', {}, orgId, apiKey);
      return response.status === 200;
    } catch {
      return false;
    }
  }
}