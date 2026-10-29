/**
 * Canonical plan catalogue. Kept free of Nest dependencies so platform
 * administration can reuse it without importing the subscription service.
 */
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
  },
  enterprise: {
    max_products: -1,
    max_inquiries: -1,
    max_team_members: -1,
    max_storage_mb: 50000,
  },
};

export const SUBSCRIPTION_PLANS = Object.keys(PLAN_FEATURES);

export const SUBSCRIPTION_STATUSES = [
  'active',
  'trial',
  'past_due',
  'expired',
  'cancelled',
  'pending',
];
