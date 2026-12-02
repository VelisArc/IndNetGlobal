import { apiGet, apiPost } from './api';

export const backupRecoveryApi = {
  listJobs: () => apiGet<any[]>('/private/backup-recovery/jobs'),
  createJob: (body: any) => apiPost<any>('/private/backup-recovery/jobs', body),
  getJob: (id: string) => apiGet<any>(`/private/backup-recovery/jobs/${id}`),
  cancelJob: (id: string) => apiPost<any>(`/private/backup-recovery/jobs/${id}/cancel`, {}),
  listRestorePoints: () => apiGet<any[]>('/private/backup-recovery/restore-points'),
  createRestorePoint: (body: any) => apiPost<any>('/private/backup-recovery/restore-points', body),
  listDrills: () => apiGet<any[]>('/private/backup-recovery/drills'),
  createDrill: (body: any) => apiPost<any>('/private/backup-recovery/drills', body),
  completeDrill: (id: string, body: any) => apiPost<any>(`/private/backup-recovery/drills/${id}/complete`, body),
};
