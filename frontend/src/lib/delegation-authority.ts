import { apiGet, apiPost, apiPatch, apiDelete } from './api';

/**
 * Client for the Delegation & Authority Matrix backend
 * (`api/v1/private/delegation-authority`).
 *
 * Supports delegation rules, delegation requests, authority matrix
 * entries, and approval authority resolution.
 */

export interface DelegationRule {
  id: string;
  organizationId: string;
  ruleCode: string;
  name: string;
  description?: string;
  ruleType: string;
  status: 'active' | 'inactive' | 'draft' | 'archived';
  scope: 'global' | 'region' | 'country' | 'business_unit' | 'department' | 'cost_center';
  scopeValue?: string;
  delegatorId: string;
  delegateeId?: string;
  approvalLimitAmount: number;
  currency: string;
  requiresSecondaryApproval: boolean;
  secondaryApprovalLimitAmount: number;
  effectiveFrom: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface DelegationRequest {
  id: string;
  organizationId: string;
  requestNumber: string;
  requestType: 'temporary_delegation' | 'permanent_delegation' | 'emergency_delegation' | 'authority_escalation';
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked' | 'executed';
  delegationRuleId: string;
  delegatorId: string;
  delegateeId: string;
  approverId?: string;
  requestedAt: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  delegatedLimitAmount: number;
  currency: string;
  businessJustification: string;
  approvalNotes?: string;
  decidedAt?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface AuthorityMatrix {
  id: string;
  organizationId: string;
  matrixCode: string;
  name: string;
  description?: string;
  matrixType: string;
  status: 'active' | 'inactive' | 'draft';
  roleId: string;
  roleName: string;
  minAmount: number;
  maxAmount: number;
  currency: string;
  requiredApproverRoleId?: string;
  requiredApproverRoleName?: string;
  requiresSecondaryApproval: boolean;
  secondaryApproverCount: number;
  effectiveFrom: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
  createdById?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DelegationAuthorityStats {
  totalRules: number;
  activeRules: number;
  pendingRequests: number;
  approvedRequests: number;
  rejectedRequests: number;
  totalMatrixEntries: number;
  activeMatrixEntries: number;
}

export interface AuthorityResolution {
  authorized: boolean;
  maxAmount: number;
  requiredApproverRoleId: string | null;
  requiresSecondaryApproval: boolean;
  matrix: AuthorityMatrix | null;
}

// ---------- Delegation Rules ----------

export async function createDelegationRule(data: {
  ruleCode: string;
  name: string;
  description?: string;
  ruleType: string;
  status?: string;
  scope?: string;
  scopeValue?: string;
  delegatorId: string;
  delegateeId?: string;
  approvalLimitAmount: number;
  currency?: string;
  requiresSecondaryApproval?: boolean;
  secondaryApprovalLimitAmount?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
}): Promise<DelegationRule> {
  return apiPost('/api/v1/private/delegation-authority/rules', data);
}

export async function listDelegationRules(params?: {
  status?: string;
  ruleType?: string;
  scope?: string;
  delegatorId?: string;
  delegateeId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: DelegationRule[]; total: number }> {
  return apiGet('/api/v1/private/delegation-authority/rules', { params });
}

export async function getDelegationRule(id: string): Promise<DelegationRule> {
  return apiGet(`/api/v1/private/delegation-authority/rules/${id}`);
}

export async function updateDelegationRule(id: string, data: {
  name?: string;
  description?: string;
  ruleType?: string;
  status?: string;
  scope?: string;
  scopeValue?: string;
  delegateeId?: string;
  approvalLimitAmount?: number;
  currency?: string;
  requiresSecondaryApproval?: boolean;
  secondaryApprovalLimitAmount?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
}): Promise<DelegationRule> {
  return apiPatch(`/api/v1/private/delegation-authority/rules/${id}`, data);
}

export async function deleteDelegationRule(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/delegation-authority/rules/${id}`);
}

// ---------- Delegation Requests ----------

export async function createDelegationRequest(data: {
  delegationRuleId: string;
  requestType: string;
  delegateeId: string;
  effectiveFrom: string;
  effectiveTo: string;
  delegatedLimitAmount: number;
  currency?: string;
  businessJustification: string;
  metadata?: Record<string, any>;
}): Promise<DelegationRequest> {
  return apiPost('/api/v1/private/delegation-authority/requests', data);
}

export async function listDelegationRequests(params?: {
  status?: string;
  requestType?: string;
  delegatorId?: string;
  delegateeId?: string;
  delegationRuleId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: DelegationRequest[]; total: number }> {
  return apiGet('/api/v1/private/delegation-authority/requests', { params });
}

export async function getDelegationRequest(id: string): Promise<DelegationRequest> {
  return apiGet(`/api/v1/private/delegation-authority/requests/${id}`);
}

export async function updateDelegationRequestStatus(id: string, data: {
  status: string;
  approvalNotes?: string;
}): Promise<DelegationRequest> {
  return apiPatch(`/api/v1/private/delegation-authority/requests/${id}/status`, data);
}

export async function deleteDelegationRequest(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/delegation-authority/requests/${id}`);
}

// ---------- Authority Matrix ----------

export async function createAuthorityMatrix(data: {
  matrixCode: string;
  name: string;
  description?: string;
  matrixType: string;
  status?: string;
  roleId: string;
  roleName: string;
  minAmount: number;
  maxAmount: number;
  currency?: string;
  requiredApproverRoleId?: string;
  requiredApproverRoleName?: string;
  requiresSecondaryApproval?: boolean;
  secondaryApproverCount?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
}): Promise<AuthorityMatrix> {
  return apiPost('/api/v1/private/delegation-authority/matrix', data);
}

export async function listAuthorityMatrix(params?: {
  status?: string;
  matrixType?: string;
  roleId?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: AuthorityMatrix[]; total: number }> {
  return apiGet('/api/v1/private/delegation-authority/matrix', { params });
}

export async function getAuthorityMatrix(id: string): Promise<AuthorityMatrix> {
  return apiGet(`/api/v1/private/delegation-authority/matrix/${id}`);
}

export async function updateAuthorityMatrix(id: string, data: {
  name?: string;
  description?: string;
  matrixType?: string;
  status?: string;
  roleId?: string;
  roleName?: string;
  minAmount?: number;
  maxAmount?: number;
  currency?: string;
  requiredApproverRoleId?: string;
  requiredApproverRoleName?: string;
  requiresSecondaryApproval?: boolean;
  secondaryApproverCount?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  conditions?: string;
  metadata?: Record<string, any>;
}): Promise<AuthorityMatrix> {
  return apiPatch(`/api/v1/private/delegation-authority/matrix/${id}`, data);
}

export async function deleteAuthorityMatrix(id: string): Promise<void> {
  return apiDelete(`/api/v1/private/delegation-authority/matrix/${id}`);
}

// ---------- Authority Resolution ----------

export async function resolveApprovalAuthority(params: {
  matrixType: string;
  amount: number;
  roleId: string;
}): Promise<AuthorityResolution> {
  return apiGet('/api/v1/private/delegation-authority/resolve-authority', { params });
}

// ---------- Stats ----------

export async function getDelegationAuthorityStats(): Promise<DelegationAuthorityStats> {
  return apiGet('/api/v1/private/delegation-authority/stats');
}
