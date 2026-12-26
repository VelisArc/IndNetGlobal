import { ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { CompanyProfile } from '../../public-profile/entities/company-profile.entity';
import { isCompanyProfileComplete } from '../../public-profile/company-profile-completeness';

export type OrganizationKind = 'company' | 'personal';

export const PERSONAL_MODULE_MESSAGE =
  'This module requires a completed company profile. Register your company to unlock it.';

interface CacheEntry {
  kind: OrganizationKind;
  expiresAt: number;
}

/** Short-lived cache so the guard does not query the profile on every call. */
const KIND_CACHE = new Map<string, CacheEntry>();
const KIND_TTL_MS = 30_000;
const KIND_CACHE_MAX_SIZE = 5000;

function setKindCache(orgId: string, kind: OrganizationKind): void {
  const now = Date.now();
  if (KIND_CACHE.size >= KIND_CACHE_MAX_SIZE) {
    for (const [key, entry] of KIND_CACHE) {
      if (entry.expiresAt <= now) KIND_CACHE.delete(key);
    }
    while (KIND_CACHE.size >= KIND_CACHE_MAX_SIZE) {
      const oldest = KIND_CACHE.keys().next().value;
      if (oldest === undefined) break;
      KIND_CACHE.delete(oldest);
    }
  }
  KIND_CACHE.set(orgId, { kind, expiresAt: now + KIND_TTL_MS });
}

export function invalidateOrganizationKind(orgId: string): void {
  if (orgId) KIND_CACHE.delete(orgId);
}

/**
 * Same rule as the public identity endpoint: a company exists once its profile
 * is complete. Legacy organisations without any profile keep their stored type;
 * a half-saved profile stays personal.
 */
export async function resolveOrganizationKind(
  orgRepo: Repository<Organization>,
  profileRepo: Repository<CompanyProfile>,
  orgId: string,
): Promise<OrganizationKind> {
  const cached = KIND_CACHE.get(orgId);
  if (cached && cached.expiresAt > Date.now()) return cached.kind;

  const org = await orgRepo.findOne({
    where: { id: orgId },
    select: ['id', 'type', 'status'],
  });
  if (!org) return 'personal';

  let kind: OrganizationKind;
  if (String(org.type || '').toLowerCase() === 'personal') {
    kind = 'personal';
  } else {
    const profile = await profileRepo.findOne({
      where: { org_id: orgId },
      select: [
        'id',
        'company_name',
        'email',
        'phone',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'logo_url',
        'latitude',
        'longitude',
        'description',
      ],
    });
    if (!profile) {
      // Legacy organisation that was always a company but never had a profile
      // row; the identity endpoint treats it as a company.
      kind = 'company';
    } else {
      kind = isCompanyProfileComplete(profile) ? 'company' : 'personal';
    }
  }

  setKindCache(orgId, kind);
  return kind;
}

interface AccessRule {
  methods?: string[];
  pattern: RegExp;
}

/**
 * Personal workspaces may only reach the modules in `docs/permissions.md`.
 * Everything else is a company module and is denied server-side, independently
 * of what the UI happens to render.
 */
const PERSONAL_ALLOWED: AccessRule[] = [
  { pattern: /^\/api\/v1\/auth(?:\/|$)/i },
  { pattern: /^\/api\/v1\/me(?:\/|$)/i },
  // Public organisation profile plus the owner's own company-profile save,
  // which is how a personal account registers a company.
  { pattern: /^\/api\/v1\/orgs(?:\/|$)/i },
  { pattern: /^\/api\/v1\/public(?:\/|$)/i },
  { pattern: /^\/api\/v1\/plans(?:\/|$)/i },
  { methods: ['GET'], pattern: /^\/api\/v1\/subscription(?:\/|$)/i },
  // Product inquiries and the sourcing ecosystem are open to personal buyers.
  { pattern: /^\/api\/v1\/inquiries(?:\/|$)/i },
  { pattern: /^\/api\/v1\/private\/iam\/product-connections(?:\/|$)/i },
  // Reads only: own network list, map, suggestions and partner contacts.
  {
    methods: ['GET'],
    pattern: /^\/api\/v1\/private\/iam\/connections(?:\/|$)/i,
  },
  { pattern: /^\/api\/v1\/private\/iam\/users\/me(?:\/|$)/i },
  {
    methods: ['GET', 'PUT'],
    pattern:
      /^\/api\/v1\/private\/iam\/organizations\/my\/coordinates(?:\/|$)/i,
  },
  {
    methods: ['GET'],
    pattern: /^\/api\/v1\/private\/iam\/organizations\/nearby(?:\/|$)/i,
  },
  { pattern: /^\/api\/v1\/private\/favorites(?:\/|$)/i },
  { pattern: /^\/api\/v1\/private\/notifications(?:\/|$)/i },
  { pattern: /^\/api\/v1\/private\/settings(?:\/|$)/i },
  { pattern: /^\/api\/v1\/private\/chat(?:\/|$)/i },
  { pattern: /^\/api\/v1\/private\/feedback(?:\/|$)/i },
  // The inquiries page reads supplier options and quotes for its own threads.
  {
    methods: ['GET'],
    pattern: /^\/api\/v1\/private\/procurement\/(?:quotes|suppliers)(?:\/|$)/i,
  },
  // Personal buying, order actions and buyer-side shipping requests.
  {
    pattern: /^\/api\/v1\/private\/marketplace\/orders(?:\/|$)/i,
  },
  {
    pattern: /^\/api\/v1\/private\/marketplace\/shipping-requests(?:\/|$)/i,
  },
  {
    methods: ['GET'],
    pattern: /^\/api\/v1\/private\/marketplace\/shipping-partners(?:\/|$)/i,
  },
  { pattern: /^\/api\/v1\/private\/disputes(?:\/|$)/i },
  { pattern: /^\/api\/v1\/geo(?:\/|$)/i },
  { methods: ['GET'], pattern: /^\/api\/v1\/search(?:\/|$)/i },
  { pattern: /^\/api\/v1\/health(?:\/|$)/i },
];

function isPersonalAllowed(method: string, path: string): boolean {
  const verb = method.toUpperCase();
  return PERSONAL_ALLOWED.some(
    (rule) =>
      (!rule.methods || rule.methods.includes(verb)) && rule.pattern.test(path),
  );
}

/**
 * Deny company-only modules for personal workspaces. Platform operators are
 * exempt because they act across tenants by design.
 */
export async function enforcePersonalAccess(
  orgRepo: Repository<Organization>,
  profileRepo: Repository<CompanyProfile>,
  user: any,
  method: string,
  path: string,
): Promise<void> {
  if (!user?.organization_id) return;
  if (user.role === 'owner' || user.role === 'super_admin') return;
  if (String(user.role || '').startsWith('platform_')) return;

  const kind = await resolveOrganizationKind(
    orgRepo,
    profileRepo,
    user.organization_id,
  );
  user.organization_kind = kind;

  if (kind === 'company') return;
  if (isPersonalAllowed(method, path)) return;

  throw new ForbiddenException({
    statusCode: 403,
    error: 'Forbidden',
    code: 'PROFILE_REQUIRED',
    message: PERSONAL_MODULE_MESSAGE,
  });
}
