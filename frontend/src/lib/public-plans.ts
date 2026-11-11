export interface PublicPlan {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: 'monthly' | 'yearly';
  features: string[];
  limits: Record<string, number>;
  is_active?: boolean;
  contact_only?: boolean;
}

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'https://api.indnet.in/api/v1'
)
  .trim()
  .replace(/\/+$/, '');

// Accept both `https://host` and `https://host/api/v1` in env config, exactly
// like lib/api.ts. Without this, a bare-host NEXT_PUBLIC_API_URL fetched
// `${host}/plans` (404) and silently served stale fallback plans on /pricing.
const API_BASE = /\/api\/v\d+$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : /\/api$/i.test(RAW_API_BASE)
    ? `${RAW_API_BASE}/v1`
    : `${RAW_API_BASE}/api/v1`;

/**
 * Mirrors the canonical catalogue in backend/src/subscription so pricing stays
 * useful when the API is unreachable during a build.
 */
export const FALLBACK_PLANS: PublicPlan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'INR',
    interval: 'monthly',
    features: [
      'browse_suppliers',
      'view_profiles',
      'send_3_inquiries_per_month',
      'basic_search',
    ],
    limits: {
      max_products: 10,
      max_inquiries: 3,
      max_team_members: 1,
      max_storage_mb: 100,
    },
  },
  {
    id: 'premium',
    name: 'Premium',
    price: 2999,
    currency: 'INR',
    interval: 'monthly',
    features: [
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
    limits: {
      max_products: 100,
      max_inquiries: -1,
      max_team_members: 5,
      max_storage_mb: 5000,
    },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 24999,
    currency: 'INR',
    interval: 'monthly',
    contact_only: true,
    features: [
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
    limits: {
      max_products: -1,
      max_inquiries: -1,
      max_team_members: -1,
      max_storage_mb: 50000,
    },
  },
];

export const PLAN_FEATURE_LABELS: Record<string, string> = {
  browse_suppliers: 'Browse verified suppliers',
  view_profiles: 'Company profiles and contact details',
  send_3_inquiries_per_month: '3 sourcing inquiries per month',
  basic_search: 'Marketplace search and categories',
  unlimited_inquiries: 'Unlimited sourcing inquiries',
  advanced_search: 'Advanced search, filters and saved views',
  priority_listing: 'Priority marketplace listing',
  verified_badge: 'Verified supplier badge',
  analytics_dashboard: 'Sourcing analytics dashboard',
  team_members_5: 'Up to 5 team members',
  team_members_unlimited: 'Unlimited team members and branches',
  export_data: 'CSV exports for records and reports',
  api_access: 'Workspace API keys and integrations',
  custom_branding: 'Custom branding and buyer portal',
  dedicated_support: 'Dedicated onboarding and support',
};

export const PLAN_LIMIT_LABELS: Record<string, string> = {
  max_products: 'Product listings',
  max_inquiries: 'Inquiries / month',
  max_team_members: 'Team members',
  max_storage_mb: 'Document storage',
};

export function planFeatureLabel(feature: string): string {
  return (
    PLAN_FEATURE_LABELS[feature] ||
    feature.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export function planLimitLabel(
  key: string,
  value: number,
): string {
  if (value === -1) return 'Unlimited';
  if (key === 'max_storage_mb') return `${value} MB`;
  return String(value);
}

export async function getPublicPlans(): Promise<PublicPlan[]> {
  try {
    const response = await fetch(`${API_BASE}/plans`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 300 },
    });
    if (!response.ok) return FALLBACK_PLANS;
    const payload = (await response.json()) as { plans?: PublicPlan[] };
    const plans = (payload.plans || []).filter(
      (plan) => plan.is_active !== false,
    );
    return plans.length ? plans : FALLBACK_PLANS;
  } catch {
    return FALLBACK_PLANS;
  }
}
