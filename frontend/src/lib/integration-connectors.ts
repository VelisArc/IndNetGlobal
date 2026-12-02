import { apiGet, apiPost, apiPatch, apiDelete } from './api';

export const integrationConnectorsApi = {
  listConnectors: () => apiGet<any[]>('/private/integrations'),
  createConnector: (body: any) => apiPost<any>('/private/integrations', body),
  getConnector: (id: string) => apiGet<any>(`/private/integrations/${id}`),
  updateConnector: (id: string, body: any) => apiPatch<any>(`/private/integrations/${id}`, body),
  deleteConnector: (id: string) => apiDelete<{ deleted: boolean }>(`/private/integrations/${id}`),
  listTemplates: () => apiGet<any[]>('/private/integrations/templates'),
  runSync: (id: string) => apiPost<any>(`/private/integrations/${id}/sync`, {}),
  listSyncRuns: (id: string) => apiGet<any[]>(`/private/integrations/${id}/sync-runs`),
};
