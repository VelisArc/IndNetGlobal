import { apiGet, apiPost, apiPatch, apiDelete } from './api';

export type DigitalAsset = {
  id: string;
  organization_id: string;
  original_filename: string;
  storage_path: string;
  storage_key: string;
  mime_type: string;
  size_bytes: number;
  sha256: string | null;
  folder: string | null;
  description: string | null;
  tags: string[];
  status: 'active' | 'archived' | 'expired';
  is_public: boolean;
  created_at: string;
  updated_at: string;
};

export const digitalAssetsApi = {
  upload: (body: any) => apiPost<DigitalAsset>('/private/digital-assets', body),
  list: (params?: any) => apiGet<{ items: DigitalAsset[]; total: number }>('/private/digital-assets', { params }),
  get: (id: string) => apiGet<DigitalAsset>(`/private/digital-assets/${id}`),
  update: (id: string, body: any) => apiPatch<DigitalAsset>(`/private/digital-assets/${id}`, body),
  remove: (id: string) => apiDelete<{ deleted: boolean }>(`/private/digital-assets/${id}`),
};
