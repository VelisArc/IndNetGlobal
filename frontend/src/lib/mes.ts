import { apiGet, apiPost, apiPatch, apiPut } from './api';

/**
 * Manufacturing Execution System (MES) client.
 * Backed by `MesModule` (`/api/v1/private/mes`).
 */
export const mesApi = {
  // Work orders
  createWorkOrder: (body: any) => apiPost<any>('/private/mes/work-orders', body),
  listWorkOrders: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/mes/work-orders', { params }),
  getWorkOrder: (id: string) => apiGet<any>(`/private/mes/work-orders/${id}`),
  releaseWorkOrder: (id: string) => apiPost<any>(`/private/mes/work-orders/${id}/release`, {}),
  cancelWorkOrder: (id: string) => apiPost<any>(`/private/mes/work-orders/${id}/cancel`, {}),
  closeWorkOrder: (id: string) => apiPost<any>(`/private/mes/work-orders/${id}/close`, {}),

  // Operations
  listWorkOrderOperations: (id: string) =>
    apiGet<any[]>(`/private/mes/work-orders/${id}/operations`),
  startOperation: (id: string, body?: any) =>
    apiPost<any>(`/private/mes/operations/${id}/start`, body || {}),
  completeOperation: (id: string, body: any) =>
    apiPost<any>(`/private/mes/operations/${id}/complete`, body),

  // Routings & work centres
  createRouting: (body: any) => apiPost<any>('/private/mes/routings', body),
  getRouting: (id: string) => apiGet<any>(`/private/mes/routings/${id}`),
  activateRouting: (id: string) => apiPost<any>(`/private/mes/routings/${id}/activate`, {}),
  listProductRoutings: (productId: string) =>
    apiGet<any[]>(`/private/mes/products/${productId}/routings`),
  listWorkCenters: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/mes/work-centers', { params }),
  createWorkCenter: (body: any) => apiPost<any>('/private/mes/work-centers', body),
  getWorkCenter: (id: string) => apiGet<any>(`/private/mes/work-centers/${id}`),
  updateWorkCenterStatus: (id: string, body: any) =>
    apiPut<any>(`/private/mes/work-centers/${id}/status`, body),

  // Material & labour
  postMaterialTransaction: (body: any) =>
    apiPost<any>('/private/mes/material-transactions', body),
  listMaterialTransactions: (workOrderId: string) =>
    apiGet<any[]>(`/private/mes/work-orders/${workOrderId}/material-transactions`),
  postLabor: (body: any) => apiPost<any>('/private/mes/labor', body),

  // Quality & OEE
  createQualityInspection: (body: any) =>
    apiPost<any>('/private/mes/quality-inspections', body),
  performQualityInspection: (id: string, body: any) =>
    apiPost<any>(`/private/mes/quality-inspections/${id}/perform`, body),
  listWorkOrderInspections: (workOrderId: string) =>
    apiGet<any[]>(`/private/mes/work-orders/${workOrderId}/quality-inspections`),
  recordOee: (body: any) => apiPost<any>('/private/mes/oee', body),
  workCenterOee: (id: string) => apiGet<any[]>(`/private/mes/work-centers/${id}/oee`),
  recordDowntime: (body: any) => apiPost<any>('/private/mes/downtime', body),
  workCenterDowntime: (id: string) => apiGet<any[]>(`/private/mes/work-centers/${id}/downtime`),

  // Dashboard helpers
  patchWorkOrder: (id: string, body: any) => apiPatch<any>(`/private/mes/work-orders/${id}`, body),
};