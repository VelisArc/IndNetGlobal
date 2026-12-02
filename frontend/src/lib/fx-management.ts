import { apiGet, apiPost } from './api';

export const fxManagementApi = {
  listRates: (params?: { base?: string; quote?: string }) =>
    apiGet<any[]>('/private/fx-management/rates', { params }),
  upsertRate: (body: any) => apiPost<any>('/private/fx-management/rates', body),
  convert: (body: any) => apiPost<any>('/private/fx-management/convert', body),
  listConversions: () => apiGet<any[]>('/private/fx-management/conversions'),
  listGainLoss: () => apiGet<any[]>('/private/fx-management/gain-loss'),
  upsertGainLoss: (body: any) => apiPost<any>('/private/fx-management/gain-loss', body),
};
