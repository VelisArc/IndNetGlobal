/** Isolated tenant used only for internal IndNet platform staff invitations. */
export const PLATFORM_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';
export const PLATFORM_TEAM_NAME = 'IndNet Platform Team';

export const PLATFORM_STAFF_ROLES = [
  'platform_admin',
  'platform_operations',
  'platform_support',
  'platform_finance',
  'platform_auditor',
  'platform_viewer',
] as const;

export type PlatformStaffRole = (typeof PLATFORM_STAFF_ROLES)[number];

export const PLATFORM_ROLE_DETAILS: Record<
  PlatformStaffRole,
  { label: string; description: string }
> = {
  platform_admin: {
    label: 'Platform Admin',
    description:
      'Manage platform organizations, teams, users, connections, and configuration.',
  },
  platform_operations: {
    label: 'Operations Manager',
    description:
      'Manage organizations, customer teams, and ecosystem connections.',
  },
  platform_support: {
    label: 'Support Manager',
    description:
      'Review company and user records and help resolve account access issues.',
  },
  platform_finance: {
    label: 'Finance Manager',
    description: 'Review payments and manage subscription plans.',
  },
  platform_auditor: {
    label: 'Auditor',
    description: 'Read platform records, payment activity, and audit history.',
  },
  platform_viewer: {
    label: 'Read-only Viewer',
    description:
      'View overview, organizations, users, and ecosystem connections.',
  },
};

const allStaffRoles = [...PLATFORM_STAFF_ROLES];
export const PLATFORM_READ_ROLES = ['owner', 'super_admin', ...allStaffRoles];
export const PLATFORM_ADMIN_ROLES = ['owner', 'super_admin', 'platform_admin'];
export const PLATFORM_OPERATIONS_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_operations',
];
export const PLATFORM_SUPPORT_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_support',
];
export const PLATFORM_TEAM_READ_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_operations',
  'platform_support',
  'platform_auditor',
  'platform_viewer',
];
export const PLATFORM_USER_READ_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_operations',
  'platform_support',
  'platform_auditor',
  'platform_viewer',
];
export const PLATFORM_AUDIT_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_auditor',
];
export const PLATFORM_PAYMENT_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_finance',
  'platform_auditor',
];
/** Auditors can read payments but must never move money. */
export const PLATFORM_REFUND_ROLES = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_finance',
];

export const isPlatformStaffRole = (role: string): role is PlatformStaffRole =>
  PLATFORM_STAFF_ROLES.includes(role as PlatformStaffRole);
