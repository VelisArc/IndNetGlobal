/** Isolated tenant used only for internal IndNet platform staff invitations. */
export const PLATFORM_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';
export const PLATFORM_TEAM_NAME = 'IndNet Platform Team';

export const PLATFORM_STAFF_ROLES = [
  'platform_admin',
  'platform_viewer',
] as const;

export type PlatformStaffRole = (typeof PLATFORM_STAFF_ROLES)[number];

export const isPlatformStaffRole = (role: string): role is PlatformStaffRole =>
  PLATFORM_STAFF_ROLES.includes(role as PlatformStaffRole);
