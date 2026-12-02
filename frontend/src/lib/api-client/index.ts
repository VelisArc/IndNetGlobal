/**
 * Advanced API Client for IndNetGlobal
 * Generated for ecosystem expansion - includes clients for all advanced modules
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

export interface APIError extends Error {
  status?: number;
  code?: string;
  requestId?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface APIClientConfig {
  baseURL: string;
  timeout?: number;
  retries?: number;
  retryDelay?: number;
  credentials?: {
    accessToken?: string;
    apiKey?: string;
  };
}

export class APIClient {
  private client: AxiosInstance;
  private config: APIClientConfig;
  private requestId: string;

  constructor(config: APIClientConfig) {
    this.config = {
      timeout: 30000,
      retries: 3,
      retryDelay: 1000,
      ...config,
    };

    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': this.generateRequestId(),
      },
    });

    this.requestId = this.generateRequestId();
    this.setupInterceptors();
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private setupInterceptors(): void {
    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        const token = this.config.credentials?.accessToken || localStorage.getItem('accessToken');
        const apiKey = this.config.credentials?.apiKey || localStorage.getItem('apiKey');

        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        if (apiKey && !token) {
          config.headers['x-api-key'] = apiKey;
        }

        config.headers['X-Request-Id'] = this.requestId;
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => {
        this.requestId = this.generateRequestId();
        return response;
      },
      async (error) => {
        const originalRequest = error.config;

        // Handle 401 - refresh token
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          try {
            const newToken = await this.refreshToken();
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return this.client(originalRequest);
          } catch (refreshError) {
            this.clearCredentials();
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(this.formatError(error));
      }
    );
  }

  private async refreshToken(): Promise<string> {
    const refreshToken = localStorage.getItem('refreshToken');
    const response = await axios.post(`${this.config.baseURL}/auth/refresh`, {
      refresh_token: refreshToken,
    });
    const newToken = response.data.access_token;
    localStorage.setItem('accessToken', newToken);
    return newToken;
  }

  private formatError(error: any): APIError {
    const apiError = new Error(
      error.response?.data?.message || error.message || 'An error occurred'
    ) as APIError;
    
    apiError.status = error.response?.status;
    apiError.code = error.response?.data?.code;
    apiError.requestId = error.response?.headers['x-request-id'];
    
    return apiError;
  }

  private clearCredentials(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('apiKey');
  }

  // Generic CRUD methods
  async get<T>(url: string, params?: Record<string, any>): Promise<T> {
    const response = await this.client.get<T>(url, { params });
    return response.data;
  }

  async post<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.post<T>(url, data);
    return response.data;
  }

  async put<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.put<T>(url, data);
    return response.data;
  }

  async patch<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.patch<T>(url, data);
    return response.data;
  }

  async delete<T>(url: string): Promise<T> {
    const response = await this.client.delete<T>(url);
    return response.data;
  }

  // Pagination support
  async paginate<T>(url: string, options: { page?: number; limit?: number; sortBy?: string; sortOrder?: 'ASC' | 'DESC' } = {}): Promise<PaginatedResponse<T>> {
    const params = {
      page: options.page || 1,
      limit: options.limit || 20,
      sort_by: options.sortBy,
      sort_order: options.sortOrder,
    };
    const response = await this.client.get<PaginatedResponse<T>>(url, { params });
    return response.data;
  }

  // File upload
  async upload<T>(url: string, file: File, onProgress?: (progress: number) => void): Promise<T> {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await this.client.post<T>(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: onProgress ? (progressEvent) => {
        const progress = (progressEvent.loaded * 100) / (progressEvent.total || 1);
        onProgress(progress);
      } : undefined,
    });
    return response.data;
  }

  // Download file
  async download(url: string, filename?: string): Promise<Blob> {
    const response = await this.client.get(url, {
      responseType: 'blob',
    });
    return response.data;
  }
}

// Factory function
export function createAPIClient(baseURL: string, options?: Partial<APIClientConfig>): APIClient {
  return new APIClient({
    baseURL,
    ...options,
  });
}

// Export advanced module API clients
export { ControlTowerAPI, controlTowerAPI } from './control-tower';
export { AIDecisionIntelligenceAPI, aiDecisionIntelligenceAPI } from './ai-decision-intelligence';
export { RiskRadarAPI, riskRadarAPI } from './risk-radar';

// Export types
export type {
  Shipment,
  ShipmentAlert,
  Milestone,
  ShipmentDocument,
  RiskAssessment,
  RiskFactor,
  KPIMetrics,
  CarrierPerformance,
  LanePerformance,
  NetworkNode,
  WeatherAlert,
  CustomsAlert,
  ControlTowerFilters,
} from './control-tower';

export type {
  DecisionInsight,
  ModelPerformance,
  DecisionRequest,
  AlternativeOption,
  AIInsightRequest,
  AIInsightResponse,
  ModelExecutionResult,
} from './ai-decision-intelligence';

export type {
  RiskEvent,
  RiskTimeline,
  EarlyWarning,
  RiskCategory,
  Indicator,
  RiskMetric,
  Threat,
  RiskDashboardData,
  RiskFilters,
} from './risk-radar';

export type {
  DecisionInsight as AIDecisionInsight,
  ModelPerformance as AIModelPerformance,
  DecisionRequest as AIRequest,
} from './ai-decision-intelligence';

export type {
  RiskEvent as RadarRiskEvent,
  EarlyWarning as RadarEarlyWarning,
  RiskCategory as RadarRiskCategory,
} from './risk-radar';
