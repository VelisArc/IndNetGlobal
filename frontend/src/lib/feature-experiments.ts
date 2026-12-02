import { apiGet, apiPost, apiPatch, apiDelete } from './api';

export const featureExperimentsApi = {
  listFlags: () => apiGet<any[]>('/private/feature-experiments/flags'),
  createFlag: (body: any) => apiPost<any>('/private/feature-experiments/flags', body),
  updateFlag: (id: string, body: any) => apiPatch<any>(`/private/feature-experiments/flags/${id}`, body),
  deleteFlag: (id: string) => apiDelete<{ deleted: boolean }>(`/private/feature-experiments/flags/${id}`),
  isEnabled: (key: string, params?: { org?: string; roles?: string }) =>
    apiGet<{ enabled: boolean }>(`/private/feature-experiments/flags/${key}/enabled`, { params }),
  listExperiments: () => apiGet<any[]>('/private/feature-experiments/experiments'),
  createExperiment: (body: any) => apiPost<any>('/private/feature-experiments/experiments', body),
  recordEvent: (body: any) => apiPost<any>('/private/feature-experiments/events', body),
};
