/**
 * One vocabulary for partner identity across the ecosystem.
 *
 * Every partner surface (inquiries, chat, connections, marketplace, product
 * pages, public profiles) has to answer the same question: is this partner a
 * company with a company profile, or a personal account that must open as a
 * person? Keeping the rules here stops links from silently falling back to
 * product search.
 */

export type EntityKind = 'company' | 'personal';

export interface OrganizationLike {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  status?: string | null;
}

export function isPersonalOrganization(
  org?: OrganizationLike | null,
): boolean {
  if (!org) return false;
  const type = String(org.type || '').trim().toLowerCase();
  const status = String(org.status || '').trim().toLowerCase();
  return type === 'personal' || status === 'personal';
}

export function organizationKind(org?: OrganizationLike | null): EntityKind {
  return isPersonalOrganization(org) ? 'personal' : 'company';
}

export function companyProfileHref(orgId?: string | null): string | null {
  // `/supplier/:id` serves the same profile view but carries generated
  // metadata and a canonical URL; the query-string shell stays as a fallback
  // for older links.
  return orgId ? `/supplier/${encodeURIComponent(orgId)}` : null;
}

export function personProfileHref(orgId?: string | null): string | null {
  return orgId ? `/person/${encodeURIComponent(orgId)}` : null;
}

/**
 * Resolve the public profile URL for an organisation. Personal accounts go to
 * the person page, companies to the company profile.
 */
export function organizationProfileHref(
  org?: OrganizationLike | null,
  fallbackId?: string | null,
): string | null {
  const id = org?.id || fallbackId || null;
  if (!id) return null;
  return isPersonalOrganization(org)
    ? personProfileHref(id)
    : companyProfileHref(id);
}

/**
 * Personal organisations are stored as "<Name> (Personal)"; the badge already
 * carries that meaning, so strip the suffix from display names.
 */
export function displayEntityName(
  name?: string | null,
  fallback = 'Partner',
): string {
  const cleaned = String(name || '')
    .replace(/\s*\(personal\)\s*$/i, '')
    .trim();
  return cleaned || fallback;
}

export function entityKindLabel(kind: EntityKind): string {
  return kind === 'personal' ? 'Personal account' : 'Company';
}
