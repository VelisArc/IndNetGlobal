/**
 * A company only exists on IndNetGlobal once its public business identity is
 * usable by buyers and partners. These are the details every registered
 * company must provide; without them the account stays on its personal
 * workspace instead of unlocking company modules.
 */
export interface CompanyProfileCompletenessSource {
  company_name?: string | null;
  email?: string | null;
  phone?: string | null;
  company_type?: string | null;
  establishment_nature?: string | null;
  founded_year?: number | string | null;
  employee_count_range?: string | null;
  revenue_range?: string | null;
  logo_url?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  description?: string | null;
}

export interface CompanyProfileFieldRequirement {
  field: keyof CompanyProfileCompletenessSource;
  label: string;
  numeric?: boolean;
}

export const REQUIRED_COMPANY_PROFILE_FIELDS: CompanyProfileFieldRequirement[] =
  [
    { field: 'company_name', label: 'Company name' },
    { field: 'email', label: 'Business email' },
    { field: 'phone', label: 'Business phone' },
    { field: 'company_type', label: 'Company type' },
    { field: 'establishment_nature', label: 'Nature of establishment' },
    { field: 'founded_year', label: 'Founded year', numeric: true },
    { field: 'employee_count_range', label: 'Employee count range' },
    { field: 'revenue_range', label: 'Annual revenue range' },
    { field: 'logo_url', label: 'Company logo' },
    { field: 'latitude', label: 'Company latitude', numeric: true },
    { field: 'longitude', label: 'Company longitude', numeric: true },
    { field: 'description', label: 'Company description' },
  ];

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasNumber(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  return Number.isFinite(Number(value));
}

/** Human-readable labels for every required detail still missing. */
export function getMissingCompanyProfileFields(
  profile: CompanyProfileCompletenessSource | null | undefined,
): string[] {
  if (!profile)
    return REQUIRED_COMPANY_PROFILE_FIELDS.map((item) => item.label);
  return REQUIRED_COMPANY_PROFILE_FIELDS.filter((item) =>
    item.numeric
      ? !hasNumber(profile[item.field])
      : !hasText(profile[item.field]),
  ).map((item) => item.label);
}

export function isCompanyProfileComplete(
  profile: CompanyProfileCompletenessSource | null | undefined,
): boolean {
  return getMissingCompanyProfileFields(profile).length === 0;
}
