import { apiGet, apiPost, apiPatch } from './api';

export const traceErrorsApi = {
  recordTrace: (body: any) => apiPost<any>('/private/trace-errors/traces', body),
  listTraces: (params?: { limit?: string }) => apiGet<any[]>('/private/trace-errors/traces', { params }),
  recordError: (body: any) => apiPost<any>('/private/trace-errors/errors', body),
  listErrors: (params?: { limit?: string }) => apiGet<any[]>('/private/trace-errors/errors', { params }),
  resolveError: (id: string) => apiPatch<any>(`/private/trace-errors/errors/${id}/resolve`, {}),
  recordMetric: (body: any) => apiPost<any>('/private/trace-errors/metrics', body),
  listMetrics: (params?: { limit?: string }) => apiGet<any[]>('/private/trace-errors/metrics', { params }),
};
