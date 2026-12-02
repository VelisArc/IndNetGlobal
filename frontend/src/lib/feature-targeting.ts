import { apiGet, apiPost, apiPut, apiDelete } from './api';

const BASE = '/private/feature-targeting';

export interface FeatureFlag {
  id: string;
  organization_id: string;
  key: string;
  name: string;
  description?: string | null;
  enabled: boolean;
  default_variant: 'on' | 'off';
  rollout_percentage: number;
  status: 'draft' | 'active' | 'archived';
  created_at: string;
  updated_at: string;
}

export interface TargetingRule {
  id: string;
  flag_id: string;
  name: string;
  conditions: any;
  priority: number;
  enabled: boolean;
}

export interface AudienceSegment {
  id: string;
  name: string;
  description?: string | null;
  conditions: any;
  member_count: number;
}

export interface EvaluateResult {
  variant: 'on' | 'off';
  enabled: boolean;
  reason: 'targeting' | 'rollout' | 'default';
  flag_id: string;
  flag_key: string;
}

export interface Dashboard {
  flags: { total: number; active: number; draft: number; archived: number };
  rules: number;
  segments: number;
  evaluations: number;
  recent_evaluations: any[];
  top_flags: any[];
}

export async function ftListFlags(orgId: string, params?: { status?: string; page?: number; limit?: number }) {
  const response = await apiGet<{ items: FeatureFlag[]; total: number; page: number; limit: number }>(
    `${BASE}/flags`,
    { orgId, ...params },
  );
  return response;
}

export async function ftCreateFlag(orgId: string, data: {
  key: string; name: string; description?: string; enabled?: boolean;
  default_variant?: 'on' | 'off'; rollout_percentage?: number;
}) {
  const response = await apiPost<FeatureFlag>(`${BASE}/flags?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function ftUpdateFlag(orgId: string, id: string, data: {
  name?: string; description?: string; enabled?: boolean;
  default_variant?: 'on' | 'off'; rollout_percentage?: number;
  status?: 'draft' | 'active' | 'archived';
}) {
  const response = await apiPut<FeatureFlag>(`${BASE}/flags/${id}?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function ftDeleteFlag(orgId: string, id: string) {
  await apiDelete(`${BASE}/flags/${id}?orgId=${encodeURIComponent(orgId)}`);
  return { deleted: true };
}

export async function ftGetFlag(orgId: string, id: string) {
  const response = await apiGet<FeatureFlag & { rules: TargetingRule[]; segments: AudienceSegment[] }>(
    `${BASE}/flags/${id}`,
    { orgId },
  );
  return response;
}

export async function ftCreateRule(orgId: string, flagId: string, data: {
  name: string; conditions: any[]; priority?: number; enabled?: boolean;
}) {
  const response = await apiPost<TargetingRule>(
    `${BASE}/flags/${flagId}/rules?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function ftListRules(orgId: string, flagId: string) {
  const response = await apiGet<TargetingRule[]>(
    `${BASE}/flags/${flagId}/rules`, { orgId });
  return response;
}

export async function ftCreateSegment(orgId: string, data: {
  name: string; description?: string; conditions: any[]; enabled?: boolean;
}) {
  const response = await apiPost<AudienceSegment>(
    `${BASE}/segments?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function ftListSegments(orgId: string) {
  const response = await apiGet<AudienceSegment[]>(`${BASE}/segments`, { orgId });
  return response;
}

export async function ftEvaluateFlag(orgId: string, data: {
  flagId: string; userId?: string; context?: Record<string, unknown>;
}) {
  const response = await apiPost<EvaluateResult>(`${BASE}/evaluate?orgId=${encodeURIComponent(orgId)}`, data);
  return response;
}

export async function ftDistribution(orgId: string, flagId: string) {
  const response = await apiGet<any>(`${BASE}/flags/${flagId}/distribution`, { orgId });
  return response;
}

export async function ftListEvaluations(orgId: string, flagId?: string) {
  const response = await apiGet<any[]>(`${BASE}/evaluations`, { orgId, flagId });
  return response;
}

export async function ftDashboard(orgId: string) {
  const response = await apiGet<Dashboard>(`${BASE}/dashboard`, { orgId });
  return response;
}
