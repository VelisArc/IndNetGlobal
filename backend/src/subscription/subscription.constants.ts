export const FOUNDING_PRO_TRIAL_EMAIL = 'velisarcofficial@gmail.com';
export const FOUNDING_PRO_TRIAL_DAYS = 30;
export const FOUNDING_PRO_TRIAL_SOURCE = 'founding_pro_trial';
export const PREMIUM_MONTHLY_REQUEST_LIMIT = 10_000_000;

export const PLAN_FEATURES: Record<string, string[]> = {
  free: [
    'browse_suppliers',
    'view_profiles',
    'send_3_inquiries_per_month',
    'basic_search',
  ],
  premium: [
    'browse_suppliers',
    'view_profiles',
    'unlimited_inquiries',
    'advanced_search',
    'priority_listing',
    'verified_badge',
    'analytics_dashboard',
    'team_members_5',
    'export_data',
    'pro_1cr_requests_per_month',
  ],
  enterprise: [
    'browse_suppliers',
    'view_profiles',
    'unlimited_inquiries',
    'advanced_search',
    'priority_listing',
    'verified_badge',
    'analytics_dashboard',
    'team_members_unlimited',
    'export_data',
    'api_access',
    'custom_branding',
    'dedicated_support',
  ],
};

export const PLAN_LIMITS: Record<string, any> = {
  free: {
    max_products: 10,
    max_inquiries: 3,
    max_team_members: 1,
    max_storage_mb: 100,
  },
  premium: {
    max_products: 100,
    max_inquiries: -1,
    max_team_members: 5,
    max_storage_mb: 5000,
    max_requests_per_month: PREMIUM_MONTHLY_REQUEST_LIMIT,
  },
  enterprise: {
    max_products: -1,
    max_inquiries: -1,
    max_team_members: -1,
    max_storage_mb: 50000,
    max_requests_per_month: -1,
  },
};
