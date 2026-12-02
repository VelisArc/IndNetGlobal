// Feature flags for workspace pages
import { appConfig } from '@/../src/lib/config';

export const FEATURE_FLAGS = {
  enableGeoCommerce: appConfig.features.enableGeoCommerce,
  enableSupplierNetwork: appConfig.features.enableSupplierNetwork,
  enableProcurement: appConfig.features.enableProcurement,
  enableChat: appConfig.features.enableChat,
  enableAnalytics: appConfig.features.enableAnalytics,
  enableWallet: appConfig.features.enableWallet,
  enableLoyalty: appConfig.features.enableLoyalty,
};

// Workspace page feature flags
export const WORKSPACE_FEATURE_FLAGS: Record<string, boolean> = {
  // IAM & Security
  '/workspace/advanced-iam': true,
  '/workspace/zero-trust-security': true,
  '/workspace/security-center': true,
  '/workspace/api-governance': true,

  // Procurement
  '/workspace/quotes': FEATURE_FLAGS.enableProcurement,
  '/workspace/purchases': FEATURE_FLAGS.enableProcurement,
  '/workspace/inquiries': FEATURE_FLAGS.enableProcurement,
  '/workspace/approvals': FEATURE_FLAGS.enableProcurement,
  '/workspace/orders': FEATURE_FLAGS.enableProcurement,
  '/workspace/contracts': FEATURE_FLAGS.enableProcurement,

  // Analytics
  '/workspace/analytics': FEATURE_FLAGS.enableAnalytics,
  '/workspace/advanced-reporting': FEATURE_FLAGS.enableAnalytics,
  '/workspace/assistant': FEATURE_FLAGS.enableAnalytics,

  // AI Modules
  '/workspace/ai-agent-orchestration': true,
  '/workspace/ai-multi-agent-orchestration': true,
  '/workspace/realtime-collaboration': true,
};

// Role hierarchy for permissions
export const ROLE_HIERARCHY: Record<string, string[]> = {
  owner: ['super_admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'viewer'],
  super_admin: ['org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'viewer'],
  org_admin: ['procurement_manager', 'approver', 'finance_viewer', 'viewer'],
  procurement_manager: ['approver', 'finance_viewer', 'viewer'],
  approver: ['finance_viewer', 'viewer'],
  finance_viewer: ['viewer'],
  viewer: [],
};