import { apiGet, apiPost, apiPatch, apiDelete } from './api';

export type WorkflowDefinition = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'active' | 'archived';
  steps: any[];
  config: Record<string, any>;
  is_default: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkflowExecution = {
  id: string;
  organization_id: string;
  definition_id: string;
  status: string;
  entity_type: string | null;
  entity_id: string | null;
  current_step_index: number;
  created_at: string;
};

export const workflowApi = {
  listDefinitions: (params?: { status?: string; is_default?: string; page?: string; limit?: string }) =>
    apiGet<{ items: WorkflowDefinition[]; total: number }>('/private/workflow/definitions', { params }),
  createDefinition: (body: any) => apiPost<WorkflowDefinition>('/private/workflow/definitions', body),
  getDefinition: (id: string) => apiGet<WorkflowDefinition>(`/private/workflow/definitions/${id}`),
  updateDefinition: (id: string, body: any) => apiPatch<WorkflowDefinition>(`/private/workflow/definitions/${id}`, body),
  deleteDefinition: (id: string) => apiDelete<{ deleted: boolean }>(`/private/workflow/definitions/${id}`),
  startExecution: (body: any) => apiPost<WorkflowExecution>('/private/workflow/executions', body),
  listExecutions: (params?: { status?: string; page?: string; limit?: string }) =>
    apiGet<{ items: WorkflowExecution[]; total: number }>('/private/workflow/executions', { params }),
  getExecution: (id: string) => apiGet<WorkflowExecution>(`/private/workflow/executions/${id}`),
  performAction: (id: string, body: any) => apiPost<WorkflowExecution>(`/private/workflow/executions/${id}/action`, body),
  pendingApprovals: () => apiGet<any[]>('/private/workflow/approvals/pending'),
};
