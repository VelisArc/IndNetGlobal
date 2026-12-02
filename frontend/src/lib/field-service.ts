import { apiGet, apiPost, apiPatch, apiPut } from './api';

/**
 * Field Service Management (FSM) client: service requests, dispatch board,
 * technicians, parts and contracts. Backed by `FieldServiceModule`
 * (`/api/v1/private/field-service`).
 */
export const fieldServiceApi = {
  // Service requests
  createServiceRequest: (body: any) => apiPost<any>('/private/field-service/service-requests', body),
  listServiceRequests: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/field-service/service-requests', { params }),
  getServiceRequest: (id: string) => apiGet<any>(`/private/field-service/service-requests/${id}`),
  triageServiceRequest: (id: string, body: any) =>
    apiPost<any>(`/private/field-service/service-requests/${id}/triage`, body),
  addServiceRequestNote: (id: string, body: { note: string }) =>
    apiPost<any>(`/private/field-service/service-requests/${id}/notes`, body),
  requestSlas: (id: string) =>
    apiGet<any[]>(`/private/field-service/service-requests/${id}/slas`),

  // Appointments
  createAppointment: (body: any) => apiPost<any>('/private/field-service/appointments', body),
  getAppointment: (id: string) => apiGet<any>(`/private/field-service/appointments/${id}`),
  updateAppointmentStatus: (id: string, body: any) =>
    apiPut<any>(`/private/field-service/appointments/${id}/status`, body),
  rescheduleAppointment: (id: string, body: any) =>
    apiPost<any>(`/private/field-service/appointments/${id}/reschedule`, body),
  technicianAppointments: (technicianId: string, params?: any) =>
    apiGet<{ items: any[]; total: number }>(
      `/private/field-service/technicians/${technicianId}/appointments`,
      { params },
    ),
  dispatchBoard: (params?: any) =>
    apiGet<any>('/private/field-service/dispatch-board', { params }),

  // Technicians
  createTechnician: (body: any) => apiPost<any>('/private/field-service/technicians', body),
  listTechnicians: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/field-service/technicians', { params }),
  getTechnician: (id: string) => apiGet<any>(`/private/field-service/technicians/${id}`),
  updateTechnicianStatus: (id: string, body: any) =>
    apiPut<any>(`/private/field-service/technicians/${id}/status`, body),
  addTechnicianSkill: (id: string, body: any) =>
    apiPost<any>(`/private/field-service/technicians/${id}/skills`, body),
  technicianAvailability: (id: string, params?: any) =>
    apiGet<any>(`/private/field-service/technicians/${id}/availability`, { params }),
  updateTechnicianSchedule: (id: string, body: any) =>
    apiPut<any>(`/private/field-service/technicians/${id}/schedule`, body),

  // Parts & time
  createPart: (body: any) => apiPost<any>('/private/field-service/parts', body),
  usePart: (id: string, body: any) => apiPost<any>(`/private/field-service/parts/${id}/use`, body),
  createTimeEntry: (body: any) => apiPost<any>('/private/field-service/time-entries', body),

  // Contracts
  createContract: (body: any) => apiPost<any>('/private/field-service/contracts', body),
  listContracts: (params?: any) =>
    apiGet<{ items: any[]; total: number }>('/private/field-service/contracts', { params }),
  addContractSla: (id: string, body: any) =>
    apiPost<any>(`/private/field-service/contracts/${id}/slas`, body),

  patchServiceRequest: (id: string, body: any) =>
    apiPatch<any>(`/private/field-service/service-requests/${id}`, body),
};