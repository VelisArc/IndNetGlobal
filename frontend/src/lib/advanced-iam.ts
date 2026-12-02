/**
 * Advanced IAM API Client
 *
 * Features:
 * - Permission Templates with inheritance
 * - Access Requests with approval workflows
 * - Just-in-Time Access management
 * - Session Analytics and anomaly detection
 */

import { api, apiPost, apiGet, apiPut, apiDelete } from './api';

// Permission Templates
export interface PermissionTemplate {
  id: string;
  name: string;
  description?: string;
  template_type: 'role_based' | 'resource_based' | 'conditional' | 'hierarchical';
  organization_id: string;
  permissions: string[];
  conditions?: Record<string, any>;
  resource_scopes?: Record<string, string[]>;
  parent_template_id?: string;
  inheritance_level: number;
  status: 'draft' | 'active' | 'deprecated';
  is_system: boolean;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreatePermissionTemplateDto {
  name: string;
  description?: string;
  template_type: 'role_based' | 'resource_based' | 'conditional' | 'hierarchical';
  permissions: string[];
  conditions?: Record<string, any>;
  resource_scopes?: Record<string, string[]>;
  is_system?: boolean;
  metadata?: Record<string, any>;
}

export interface UpdatePermissionTemplateDto {
  name?: string;
  description?: string;
  permissions?: string[];
  conditions?: Record<string, any>;
  resource_scopes?: Record<string, string[]>;
  status?: 'draft' | 'active' | 'deprecated';
  metadata?: Record<string, any>;
}

export async function createPermissionTemplate(
  orgId: string,
  data: CreatePermissionTemplateDto,
): Promise<PermissionTemplate> {
  const response = await apiPost<PermissionTemplate>(
    `/private/advanced-iam/permission-templates?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function listPermissionTemplates(
  orgId: string,
  filters?: { status?: string; type?: string; search?: string },
): Promise<PermissionTemplate[]> {
  const response = await apiGet<PermissionTemplate[]>(
    `/private/advanced-iam/permission-templates?orgId=${encodeURIComponent(orgId)}`,
    { params: filters },
  );
  return response;
}

export async function getPermissionTemplate(
  orgId: string,
  templateId: string,
): Promise<PermissionTemplate> {
  const response = await apiGet<PermissionTemplate>(
    `/private/advanced-iam/permission-templates/${templateId}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function updatePermissionTemplate(
  orgId: string,
  templateId: string,
  data: UpdatePermissionTemplateDto,
): Promise<PermissionTemplate> {
  const response = await apiPost<PermissionTemplate>(
    `/private/advanced-iam/permission-templates/${templateId}?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function deletePermissionTemplate(
  orgId: string,
  templateId: string,
): Promise<void> {
  await apiDelete(
    `/private/advanced-iam/permission-templates/${templateId}?orgId=${encodeURIComponent(orgId)}`,
  );
}

export async function clonePermissionTemplate(
  orgId: string,
  data: {
    source_template_id: string;
    new_name: string;
    new_description?: string;
    overrides?: Record<string, any>;
  },
): Promise<PermissionTemplate> {
  const response = await apiPost<PermissionTemplate>(
    `/private/advanced-iam/permission-templates/clone?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

// Access Requests
export interface AccessRequest {
  id: string;
  organization_id: string;
  requester_id: string;
  resource_type: string;
  resource_id: string;
  requested_permissions: string[];
  requested_conditions?: Record<string, any>;
  status: 'pending' | 'approved' | 'denied' | 'expired' | 'revoked';
  approved_by?: string;
  approved_at?: Date;
  approval_notes?: string;
  approval_conditions?: Record<string, any>;
  expires_at?: Date;
  retry_count: number;
  justification?: string;
  business_impact?: string;
  risk_assessment?: string;
  threat_level?: 'low' | 'medium' | 'high' | 'critical';
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreateAccessRequestDto {
  resource_type: string;
  resource_id: string;
  permissions: string[];
  justification?: string;
  business_impact?: string;
  risk_assessment?: string;
  threat_level?: 'low' | 'medium' | 'high' | 'critical';
}

export interface ApproveAccessRequestDto {
  approval_notes?: string;
  approval_conditions?: Record<string, any>;
}

export async function createAccessRequest(
  orgId: string,
  data: CreateAccessRequestDto,
): Promise<AccessRequest> {
  const response = await apiPost<AccessRequest>(
    `/private/advanced-iam/access-requests?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function listAccessRequests(
  orgId: string,
  filters?: { status?: string; requester_id?: string; resource_type?: string },
): Promise<AccessRequest[]> {
  const response = await apiGet<AccessRequest[]>(
    `/private/advanced-iam/access-requests?orgId=${encodeURIComponent(orgId)}`,
    { params: filters },
  );
  return response;
}

export async function getAccessRequest(
  orgId: string,
  requestId: string,
): Promise<AccessRequest> {
  const response = await apiGet<AccessRequest>(
    `/private/advanced-iam/access-requests/${requestId}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function approveAccessRequest(
  orgId: string,
  requestId: string,
  data: ApproveAccessRequestDto,
): Promise<AccessRequest> {
  const response = await apiPut<AccessRequest>(
    `/private/advanced-iam/access-requests/${requestId}/approve?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function denyAccessRequest(
  orgId: string,
  requestId: string,
  notes?: string,
): Promise<AccessRequest> {
  const response = await apiPut<AccessRequest>(
    `/private/advanced-iam/access-requests/${requestId}/deny?orgId=${encodeURIComponent(orgId)}`,
    { notes },
  );
  return response;
}

// Just-in-Time Access
export interface JITAccessRequest {
  id: string;
  organization_id: string;
  requester_id: string;
  target_user_id: string;
  resource_type: string;
  resource_id?: string;
  permissions: string[];
  access_type: 'temporary' | 'elevated' | 'break_glass';
  reason?: string;
  justification?: string;
  business_justification?: string;
  urgency?: 'low' | 'medium' | 'high' | 'critical';
  pre_approval_required?: boolean;
  approval_threshold?: number;
  status: 'pending' | 'approved' | 'denied' | 'expired' | 'revoked';
  approved_by?: string;
  approved_at?: Date;
  granted_at?: Date;
  expires_at?: Date;
  auto_revoke_after_minutes: number;
  extension_count?: number;
  constraints?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface JITAccessSummary {
  id: string;
  target_user: string;
  resource_type: string;
  resource_id?: string;
  permissions: string[];
  status: string;
  granted_at?: Date;
  expires_at?: Date;
  time_remaining_minutes?: number;
  is_expired: boolean;
}

export interface CreateJITAccessRequestDto {
  target_user_id: string;
  resource_type: string;
  resource_id?: string;
  permissions: string[];
  access_type?: 'temporary' | 'elevated' | 'break_glass';
  reason?: string;
  justification?: string;
  business_justification?: string;
  urgency?: 'low' | 'medium' | 'high' | 'critical';
  pre_approval_required?: boolean;
  approval_threshold?: number;
  auto_revoke_after_minutes?: number;
  constraints?: Record<string, any>;
}

export async function createJITAccess(
  orgId: string,
  data: CreateJITAccessRequestDto,
): Promise<JITAccessRequest> {
  const response = await apiPost<JITAccessRequest>(
    `/private/advanced-iam/jit-access?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function listJITAccess(
  orgId: string,
  filters?: { status?: string; target_user_id?: string; resource_type?: string },
): Promise<JITAccessRequest[]> {
  const response = await apiGet<JITAccessRequest[]>(
    `/private/advanced-iam/jit-access?orgId=${encodeURIComponent(orgId)}`,
    { params: filters },
  );
  return response;
}

export async function listActiveJITAccessForUser(
  orgId: string,
  userId: string,
): Promise<JITAccessSummary[]> {
  const response = await apiGet<JITAccessSummary[]>(
    `/private/advanced-iam/jit-access/user/${userId}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function checkActiveJITAccess(
  orgId: string,
  requestId: string,
  userId: string,
): Promise<{ has_active_access: boolean }> {
  const response = await apiGet<{ has_active_access: boolean }>(
    `/private/advanced-iam/jit-access/${requestId}/active?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function extendJITAccess(
  orgId: string,
  requestId: string,
  additionalMinutes?: number,
): Promise<void> {
  await apiPost(
    `/private/advanced-iam/jit-access/${requestId}/extend?orgId=${encodeURIComponent(orgId)}`,
    { additional_minutes: additionalMinutes },
  );
}

// Session Analytics
export interface SessionAnomaly {
  id: string;
  user_id: string;
  session_id: string;
  device_type?: string;
  device_name?: string;
  ip_address?: string;
  location?: string;
  browser?: string;
  os?: string;
  login_count: number;
  last_activity_at?: Date;
  session_duration_seconds?: number;
  access_patterns?: Record<string, any>;
  risk_indicators?: Record<string, any>;
  anomaly_score: number;
  risk_level?: 'low' | 'medium' | 'high' | 'critical';
  flags?: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface SessionAnalyticsReport {
  total_sessions: number;
  unique_users: number;
  risk_distribution: Record<string, number>;
  top_devices: Array<{ device_type: string; count: number }>;
  anomalies: SessionAnomaly[];
}

export async function logSessionActivity(
  orgId: string,
  activity: {
    device_type?: string;
    device_name?: string;
    ip_address?: string;
    browser?: string;
    os?: string;
    access_patterns?: Record<string, any>;
  },
): Promise<void> {
  await apiPost(`/private/advanced-iam/session/analytics?orgId=${encodeURIComponent(orgId)}`, activity);
}

export async function getSessionAnalytics(
  orgId: string,
  filters?: {
    risk_level?: string;
    date_from?: string;
    date_to?: string;
  },
): Promise<SessionAnalyticsReport> {
  const response = await apiGet<SessionAnalyticsReport>(
    `/private/advanced-iam/session/analytics?orgId=${encodeURIComponent(orgId)}`,
    { params: filters },
  );
  return response;
}

// Role Hierarchy
export interface RoleHierarchy {
  parent_role: string;
  child_role: string;
  inheritance_depth: number;
}

export async function listRoleHierarchies(orgId: string): Promise<RoleHierarchy[]> {
  const response = await apiGet<RoleHierarchy[]>(
    `/private/advanced-iam/role-hierarchy?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function createRoleHierarchy(
  orgId: string,
  data: { parent_role: string; child_role: string; notes?: string },
): Promise<void> {
  await apiPost(
    `/private/advanced-iam/role-hierarchy?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
}

export async function deleteRoleHierarchy(
  orgId: string,
  parentRole: string,
  childRole: string,
): Promise<void> {
  await apiDelete(
    `/private/advanced-iam/role-hierarchy?orgId=${encodeURIComponent(orgId)}&parent_role=${encodeURIComponent(parentRole)}&child_role=${encodeURIComponent(childRole)}`,
  );
}