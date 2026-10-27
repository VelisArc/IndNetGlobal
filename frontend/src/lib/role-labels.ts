const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  super_admin: 'Owner',
  workspace_owner: 'Owner',
  org_admin: 'Organization Admin',
  procurement_manager: 'Procurement Manager',
  approver: 'Approver',
  finance_viewer: 'Finance Viewer',
  product_designer: 'Product Designer',
  viewer: 'Viewer',
  platform_admin: 'Platform Admin',
  platform_operations: 'Operations Manager',
  platform_support: 'Support Manager',
  platform_finance: 'Finance Manager',
  platform_auditor: 'Auditor',
  platform_viewer: 'Read-only Viewer',
};

/** Use the canonical role name in account and team views (never label an owner as admin). */
export function formatRoleLabel(role?: string | null): string {
  if (!role) return 'Member';
  return ROLE_LABELS[role] || role.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}
