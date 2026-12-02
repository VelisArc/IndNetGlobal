// API Gateway Client Library
// Provides hooks and utilities for managing API routes, keys, and analytics

import { apiClient } from './api';

export interface ApiRoute {
  id: string;
  route_path: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS' | 'HEAD';
  target_service: string;
  target_path: string;
  target_url?: string;
  headers: Record<string, any>;
  query_params: Record<string, any>;
  request_transform: Record<string, any>;
  response_transform: Record<string, any>;
  rate_limit: {
    requests_per_minute: number;
    burst: number;
    requests_per_hour?: number;
    requests_per_day?: number;
  };
  auth_config: {
    api_key_required: boolean;
    jwt_required: boolean;
    required_scopes: string[];
    allowed_roles: string[];
  };
  circuit_breaker: {
    threshold: number;
    timeout: number;
    reset_time: number;
  };
  hit_count: number;
  error_count: number;
  avg_response_time_ms?: number;
  is_active: boolean;
  status: 'active' | 'paused' | 'disabled' | 'deprecated';
  allow_caching: boolean;
  cache_ttl_seconds?: number;
  versioning?: string[];
  created_at: string;
  updated_at: string;
}

export interface ApiKey {
  id: string;
  key_name: string;
  key_prefix: string;
  scopes: Record<string, any>;
  allowed_routes: string[];
  rate_limit: {
    requests_per_minute: number;
    burst: number;
  };
  is_active: boolean;
  last_used_at?: string;
  usage_count: number;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ApiVersion {
  id: string;
  version: string;
  path_prefix: string;
  is_active: boolean;
  deprecated: boolean;
  deprecated_message?: string;
  sunset_date?: string;
  migration_guide?: string;
  created_at: string;
  updated_at: string;
}

export interface GatewayAnalytics {
  period: 'hour' | 'day' | 'week' | 'month';
  period_start: string;
  period_end: string;
  total_requests: number;
  avg_response_time_ms: number;
  error_count: number;
  error_rate: number;
  total_routes: number;
  active_routes: number;
  total_api_keys: number;
  active_api_keys: number;
  requests_by_method: Record<string, number>;
  requests_by_status: Record<string, number>;
  top_routes: Array<{ route: string; count: number; avg_response_time: number }>;
}

// API Routes API
export const apiRoutes = {
  async list(filters?: { status?: string; method?: string }): Promise<ApiRoute[]> {
    const res = await apiClient.get('/api/v1/private/api-gateway/routes', { params: filters });
    return res.data;
  },

  async get(id: string): Promise<ApiRoute> {
    const res = await apiClient.get(`/api/v1/private/api-gateway/routes/${id}`);
    return res.data;
  },

  async create(data: Omit<ApiRoute, 'id' | 'hit_count' | 'error_count' | 'avg_response_time_ms' | 'created_at' | 'updated_at'> & {
    method: ApiRoute['method'];
    headers?: Record<string, any>;
    query_params?: Record<string, any>;
    request_transform?: Record<string, any>;
    response_transform?: Record<string, any>;
    rate_limit?: ApiRoute['rate_limit'];
    auth_config?: ApiRoute['auth_config'];
    circuit_breaker?: ApiRoute['circuit_breaker'];
    metadata?: Record<string, any>;
    allow_caching?: boolean;
    cache_ttl_seconds?: number;
    versioning?: string[];
  }): Promise<ApiRoute> {
    const res = await apiClient.post('/api/v1/private/api-gateway/routes', data);
    return res.data;
  },

  async update(id: string, data: Partial<ApiRoute>): Promise<ApiRoute> {
    const res = await apiClient.put(`/api/v1/private/api-gateway/routes/${id}`, data);
    return res.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/private/api-gateway/routes/${id}`);
  },

  async duplicate(id: string, newName?: string): Promise<ApiRoute> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/routes/${id}/duplicate`, { new_path: newName });
    return res.data;
  },

  async activate(id: string): Promise<ApiRoute> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/routes/${id}/activate`);
    return res.data;
  },

  async pause(id: string): Promise<ApiRoute> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/routes/${id}/pause`);
    return res.data;
  }
};

// API Keys API
export const apiKeys = {
  async list(): Promise<ApiKey[]> {
    const res = await apiClient.get('/api/v1/private/api-gateway/keys');
    return res.data;
  },

  async get(id: string): Promise<ApiKey> {
    const res = await apiClient.get(`/api/v1/private/api-gateway/keys/${id}`);
    return res.data;
  },

  async create(data: {
    key_name: string;
    scopes?: Record<string, any>;
    allowed_routes?: string[];
    rate_limit?: ApiRoute['rate_limit'];
    callback_url?: string;
    expires_in_hours?: number;
    metadata?: Record<string, any>;
  }): Promise<ApiKey & { raw_key: string }> {
    const res = await apiClient.post('/api/v1/private/api-gateway/keys', data);
    return res.data;
  },

  async rotate(id: string): Promise<ApiKey & { raw_key: string }> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/keys/${id}/rotate`);
    return res.data;
  },

  async revoke(id: string): Promise<{ revoked: boolean }> {
    const res = await apiClient.delete(`/api/v1/private/api-gateway/keys/${id}`);
    return res.data;
  },

  async getStats(id: string): Promise<{
    key_name: string;
    key_prefix: string;
    is_active: boolean;
    usage_count: number;
    last_used_at?: string;
    expires_at?: string;
    total_requests: number;
    error_count: number;
    error_rate: number;
    avg_response_time_ms: number;
    recent_logs: ApiRoute[];
  }> {
    const res = await apiClient.get(`/api/v1/private/api-gateway/keys/${id}/stats`);
    return res.data;
  }
};

// API Versions API
export const apiVersions = {
  async list(): Promise<ApiVersion[]> {
    const res = await apiClient.get('/api/v1/private/api-gateway/versions');
    return res.data;
  },

  async getActive(): Promise<ApiVersion[]> {
    const res = await apiClient.get('/api/v1/private/api-gateway/versions/active');
    return res.data;
  },

  async create(data: {
    version: string;
    path_prefix: string;
    deprecated?: boolean;
    deprecated_message?: string;
    sunset_date?: string;
    migration_guide?: string;
  }): Promise<ApiVersion> {
    const res = await apiClient.post('/api/v1/private/api-gateway/versions', data);
    return res.data;
  },

  async deprecate(id: string, message?: string): Promise<ApiVersion> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/versions/${id}/deprecate`, { message });
    return res.data;
  },

  async setSunset(id: string, sunsetDate: string): Promise<ApiVersion> {
    const res = await apiClient.post(`/api/v1/private/api-gateway/versions/${id}/sunset`, { sunset_date: sunsetDate });
    return res.data;
  }
};

// Gateway Analytics API
export const gatewayAnalytics = {
  async get(period: 'hour' | 'day' | 'week' | 'month' = 'day'): Promise<GatewayAnalytics> {
    const res = await apiClient.get('/api/v1/private/api-gateway/analytics', { params: { period } });
    return res.data;
  }
};

// Request Logs API
export const requestLogs = {
  async list(filters?: {
    route_id?: string;
    route_path?: string;
    method?: string;
    min_status?: number;
    max_status?: number;
    limit?: number;
  }): Promise<Array<{
    id: string;
    route_path: string;
    method: string;
    key_id?: string;
    status_code?: number;
    response_time_ms?: number;
    request_size_bytes?: number;
    response_size_bytes?: number;
    client_ip?: string;
    user_agent?: string;
    error_message?: string;
    created_at: string;
  }>> {
    const res = await apiClient.get('/api/v1/private/api-gateway/logs', { params: filters });
    return res.data;
  }
};

// Route Access Validation
export const routeAccess = {
  async validate(method: string, routeId: string): Promise<{
    allowed: boolean;
    reason?: string;
    route?: ApiRoute;
  }> {
    const res = await apiClient.get(`/api/v1/private/api-gateway/routes/${routeId}/validate`, {
      params: { method }
    });
    return res.data;
  }
};

// Health Check
export const apiGatewayHealth = {
  async check(): Promise<{ status: string; timestamp: string }> {
    const res = await apiClient.get('/api/v1/public/api-gateway/health');
    return res.data;
  }
};