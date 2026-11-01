import { headers } from 'next/headers';

/**
 * Both public domains serve the same build. Each apex is canonical for itself
 * (www variants canonicalise to the apex) so the same page can be reached from
 * either domain without one being treated as a duplicate of the other.
 */
export const PRIMARY_ORIGIN = 'https://indnet.in';
export const GLOBAL_ORIGIN = 'https://indnetglobal.com';

const ORIGIN_BY_HOST: Record<string, string> = {
  'indnet.in': PRIMARY_ORIGIN,
  'www.indnet.in': PRIMARY_ORIGIN,
  'indnetglobal.com': GLOBAL_ORIGIN,
  'www.indnetglobal.com': GLOBAL_ORIGIN,
};

function hostFromHeaders(get: (name: string) => string | null): string {
  const raw =
    get('host') ||
    get('x-forwarded-host') ||
    get('x-forwarded-server') ||
    '';
  return raw.split(',')[0].trim().split(':')[0].toLowerCase();
}

/**
 * Origin of the page currently being rendered. Falls back to the configured
 * site URL when request headers are not available (static generation, build).
 */
export async function getSiteOrigin(): Promise<string> {
  try {
    const store = await headers();
    const origin = ORIGIN_BY_HOST[hostFromHeaders((name) => store.get(name))];
    if (origin) return origin;
  } catch {
    // headers() throws outside a request scope; use the configured default.
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || PRIMARY_ORIGIN).replace(/\/+$/, '');
}
