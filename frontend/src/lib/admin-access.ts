const SHARED_ADMIN_PATHS = ['/admin/modules', '/admin/security-events', '/admin/notification-delivery'];

export const ADMIN_ROLE_PATHS: Record<string, string[]> = {
  owner: ['*'],
  super_admin: ['*'],
  platform_admin: [
    '/admin', '/admin/organizations', '/admin/users', '/admin/teams', '/admin/ecosystem', '/admin/catalog',
    '/admin/payments', '/admin/coverage', '/admin/plans', '/admin/geo', '/admin/synonyms', '/admin/audit', '/admin/feedback', '/admin/api-keys', '/admin/monitoring', '/admin/disputes',
    '/admin/features', '/admin/broadcasts', '/admin/analytics', '/admin/chat-moderation', '/admin/verifications', '/admin/activity',
  ],
  platform_operations: [
    '/admin', '/admin/organizations', '/admin/users', '/admin/teams', '/admin/ecosystem', '/admin/catalog', '/admin/feedback', '/admin/api-keys', '/admin/monitoring', '/admin/disputes',
    '/admin/broadcasts', '/admin/analytics',
  ],
  platform_support: [
    '/admin', '/admin/organizations', '/admin/users', '/admin/teams', '/admin/ecosystem', '/admin/catalog', '/admin/feedback', '/admin/api-keys', '/admin/monitoring', '/admin/disputes',
    '/admin/chat-moderation', '/admin/verifications',
  ],
  platform_finance: ['/admin', '/admin/organizations', '/admin/payments', '/admin/plans', '/admin/api-keys', '/admin/monitoring', '/admin/disputes', '/admin/analytics'],
  platform_auditor: [
    '/admin', '/admin/organizations', '/admin/users', '/admin/teams', '/admin/ecosystem', '/admin/catalog', '/admin/payments', '/admin/audit', '/admin/api-keys', '/admin/monitoring', '/admin/disputes',
    '/admin/analytics', '/admin/verifications', '/admin/activity',
  ],
  platform_viewer: ['/admin', '/admin/organizations', '/admin/users', '/admin/ecosystem', '/admin/catalog', '/admin/api-keys', '/admin/monitoring', '/admin/disputes', '/admin/analytics'],
};

export const PLATFORM_PANEL_NAMES: Record<string, string> = {
  owner: 'Owner Panel',
  super_admin: 'Owner Panel',
  platform_admin: 'Admin Panel',
  platform_operations: 'Manager Panel',
  platform_support: 'Support Panel',
  platform_finance: 'Finance Panel',
  platform_auditor: 'Audit Panel',
  platform_viewer: 'Viewer Panel',
};

export const PLATFORM_ROLE_LABELS: Record<string, string> = {
  platform_admin: 'Platform Admin',
  platform_operations: 'Operations Manager',
  platform_support: 'Support Manager',
  platform_finance: 'Finance Manager',
  platform_auditor: 'Auditor',
  platform_viewer: 'Read-only Viewer',
};

export const canAccessAdminPath = (role: string | undefined, pathname: string) => {
  if (!role || !Object.hasOwn(ADMIN_ROLE_PATHS, role)) return false;
  const allowedPaths = ADMIN_ROLE_PATHS[role];
  if (allowedPaths.includes('*')) return true;
  return [...allowedPaths, ...SHARED_ADMIN_PATHS].some((path) => path === '/admin'
    ? pathname === path
    : pathname === path || pathname.startsWith(`${path}/`));
};

export const canManageCustomerTeams = (role: string | undefined) =>
  ['owner', 'super_admin', 'platform_admin', 'platform_operations'].includes(role || '');

export const canManageUserStatus = (role: string | undefined) =>
  ['owner', 'super_admin', 'platform_admin', 'platform_support'].includes(role || '');

export const canOverrideSubscription = (role: string | undefined) =>
  ['owner', 'super_admin', 'platform_admin'].includes(role || '');
