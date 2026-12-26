/** Roles permitted to manage and generate workspace report definitions. */
export function canManageWorkspaceReports(role: string | null | undefined): boolean {
  return !!role && ['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager'].includes(role);
}
