import { apiDelete, apiGet, apiPost, apiPut } from './api';

export const procurementPolicyApi = {
  listPolicies: (params?: { status?: string; type?: string }) =>
    apiGet<any[]>('/private/procurement-policy/policies', { params }),
  createPolicy: (body: any) => apiPost<any>('/private/procurement-policy/policies', body),
  updatePolicy: (id: string, body: any) => apiPut<any>(`/private/procurement-policy/policies/${id}`, body),
  deletePolicy: (id: string) => apiDelete<any>(`/private/procurement-policy/policies/${id}`),

  listMatrices: (params?: { status?: string }) =>
    apiGet<any[]>('/private/procurement-policy/matrices', { params }),
  createMatrix: (body: any) => apiPost<any>('/private/procurement-policy/matrices', body),
  updateMatrix: (id: string, body: any) => apiPut<any>(`/private/procurement-policy/matrices/${id}`, body),
  deleteMatrix: (id: string) => apiDelete<any>(`/private/procurement-policy/matrices/${id}`),

  listDelegations: (params?: { status?: string }) =>
    apiGet<any[]>('/private/procurement-policy/delegations', { params }),
  createDelegation: (body: any) => apiPost<any>('/private/procurement-policy/delegations', body),
  revokeDelegation: (id: string) => apiPost<any>(`/private/procurement-policy/delegations/${id}/revoke`, {}),

  evaluate: (body: any) => apiPost<any>('/private/procurement-policy/evaluate', body),
  listEvaluations: (params?: { entity_type?: string; result?: string }) =>
    apiGet<any[]>('/private/procurement-policy/evaluations', { params }),
  summary: () => apiGet<any>('/private/procurement-policy/summary'),
};
