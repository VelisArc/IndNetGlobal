import { apiGet, apiPost, apiPatch, apiDelete } from './api';

/**
 * Automation rules client: rules, runs, templates, event log and scheduled
 * checks. Backed by the automation module (`/api/v1/private/automation`).
 */
export const automationApi = {
  summary: () => apiGet<any>('/private/automation/summary'),
  listEvents: (params?: any) => apiGet<any[]>('/private/automation/events', { params }),
  listTemplates: () => apiGet<any[]>('/private/automation/templates'),
  installTemplate: (key: string) =>
    apiPost<any>(`/private/automation/templates/${key}/install`, {}),
  listRuns: (params?: any) => apiGet<{ items: any[]; total: number }>('/private/automation/runs', { params }),
  listRules: (params?: any) => apiGet<{ items: any[]; total: number }>('/private/automation/rules', { params }),
  getRule: (id: string) => apiGet<any>(`/private/automation/rules/${id}`),
  createRule: (body: any) => apiPost<any>('/private/automation/rules', body),
  updateRule: (id: string, body: any) => apiPatch<any>(`/private/automation/rules/${id}`, body),
  deleteRule: (id: string) => apiDelete<{ deleted: boolean }>(`/private/automation/rules/${id}`),
  toggleRule: (id: string, body?: any) =>
    apiPost<any>(`/private/automation/rules/${id}/toggle`, body || {}),
  runRule: (id: string) => apiPost<any>(`/private/automation/rules/${id}/run`, {}),
  runChecks: () => apiPost<any>('/private/automation/checks/run', {}),
};

/**
 * Workflow builder/engine client: definitions, executions and approvals.
 * Backed by the workflow engine (`/api/v1/private/workflows`).
 */
export const workflowEngineApi = {
  summary: () => apiGet<any>('/private/workflows/summary'),
  listTemplates: () => apiGet<any[]>('/private/workflows/templates'),
  installTemplate: (key: string) =>
    apiPost<any>(`/private/workflows/templates/${key}/install`, {}),
  listDefinitions: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/workflows/definitions', { params }),
  createDefinition: (body: any) => apiPost<any>('/private/workflows/definitions', body),
  getDefinition: (id: string) => apiGet<any>(`/private/workflows/definitions/${id}`),
  updateDefinition: (id: string, body: any) =>
    apiPatch<any>(`/private/workflows/definitions/${id}`, body),
  deleteDefinition: (id: string) => apiDelete<{ deleted: boolean }>(`/private/workflows/definitions/${id}`),
  setDefinitionStatus: (id: string, body: any) =>
    apiPatch<any>(`/private/workflows/definitions/${id}/status`, body),
  executeDefinition: (id: string, body?: any) =>
    apiPost<any>(`/private/workflows/definitions/${id}/execute`, body || {}),
  listExecutions: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/workflows/executions', { params }),
  getExecution: (id: string) => apiGet<any>(`/private/workflows/executions/${id}`),
  cancelExecution: (id: string) => apiPost<any>(`/private/workflows/executions/${id}/cancel`, {}),
  retryExecution: (id: string) => apiPost<any>(`/private/workflows/executions/${id}/retry`, {}),
  cleanup: () => apiPost<any>('/private/workflows/cleanup', {}),
};