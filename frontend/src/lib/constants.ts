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
  enableCompliance: appConfig.features.enableCompliance,
  enableFinance: appConfig.features.enableFinance,
  enableDataMarketplace: appConfig.features.enableDataMarketplace,
  enableAISecurity: appConfig.features.enableAISecurity,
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

  // Enterprise expansion modules (2026-12-07 cycle)
  '/workspace/third-party-risk-management': FEATURE_FLAGS.enableProcurement,
  '/workspace/business-continuity-management': FEATURE_FLAGS.enableCompliance,
  '/workspace/payroll-management': FEATURE_FLAGS.enableFinance,
  '/workspace/fpna': FEATURE_FLAGS.enableFinance,
  '/workspace/cloud-finops': FEATURE_FLAGS.enableFinance,
  '/workspace/data-product-marketplace': FEATURE_FLAGS.enableDataMarketplace,
  '/workspace/ai-red-teaming': FEATURE_FLAGS.enableAISecurity,
};

// Role hierarchy for permissions
export const ROLE_HIERARCHY: Record<string, string[]> = {
  owner: [
    'super_admin',
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'viewer',
    'third_party_risk_manager',
    'business_continuity_manager',
    'payroll_manager',
    'fpna_analyst',
    'data_product_owner',
    'ai_security_analyst',
    'cloud_finops_manager',
  ],
  super_admin: [
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'viewer',
    'third_party_risk_manager',
    'business_continuity_manager',
    'payroll_manager',
    'fpna_analyst',
    'data_product_owner',
    'ai_security_analyst',
    'cloud_finops_manager',
  ],
  org_admin: [
    'procurement_manager',
    'approver',
    'finance_viewer',
    'viewer',
    'third_party_risk_manager',
    'business_continuity_manager',
    'payroll_manager',
    'fpna_analyst',
    'data_product_owner',
    'ai_security_analyst',
    'cloud_finops_manager',
  ],
  procurement_manager: ['approver', 'finance_viewer', 'viewer', 'third_party_risk_manager'],
  approver: ['finance_viewer', 'viewer'],
  finance_viewer: ['viewer', 'fpna_analyst', 'payroll_manager', 'cloud_finops_manager'],
  viewer: [],
};