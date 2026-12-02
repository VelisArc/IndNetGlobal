import { apiGet, apiPost } from './api';

export type PushDevice = {
  id: string;
  organization_id: string;
  user_id: string | null;
  provider: string;
  device_token: string;
  is_active: boolean;
  created_at: string;
};

export type PushCampaign = {
  id: string;
  organization_id: string;
  name: string;
  title: string;
  body: string;
  status: string;
  created_at: string;
};

export const pushNotificationsApi = {
  registerDevice: (body: any) => apiPost<PushDevice>('/private/push-notifications/devices/register', body),
  listDevices: () => apiGet<PushDevice[]>('/private/push-notifications/devices'),
  createCampaign: (body: any) => apiPost<PushCampaign>('/private/push-notifications/campaigns', body),
  listCampaigns: () => apiGet<PushCampaign[]>('/private/push-notifications/campaigns'),
  getCampaign: (id: string) => apiGet<PushCampaign>(`/private/push-notifications/campaigns/${id}`),
  sendNotification: (body: any) => apiPost<any>('/private/push-notifications/notifications/send', body),
  listNotifications: () => apiGet<any[]>('/private/push-notifications/notifications'),
};
