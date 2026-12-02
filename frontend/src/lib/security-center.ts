import { apiGet, apiPost, apiPatch, apiDelete } from './api';

export const securityCenterApi = {
  getMfa: () => apiGet<any>('/private/security-center/mfa'),
  setupMfa: (body: any) => apiPost<any>('/private/security-center/mfa/setup', body),
  verifyMfa: () => apiPost<any>('/private/security-center/mfa/verify', {}),
  listDevices: () => apiGet<any[]>('/private/security-center/devices'),
  registerDevice: (body: any) => apiPost<any>('/private/security-center/devices/register', body),
  logEvent: (body: any) => apiPost<any>('/private/security-center/events/log', body),
  listEvents: (params?: { limit?: string }) => apiGet<any[]>('/private/security-center/events', { params }),
  createSession: (body: any) => apiPost<any>('/private/security-center/sessions', body),
  listSessions: () => apiGet<any[]>('/private/security-center/sessions'),
  revokeSession: (id: string) => apiDelete<{ revoked: boolean }>(`/private/security-center/sessions/${id}`),
};
