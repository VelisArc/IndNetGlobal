import { NextResponse, type NextRequest } from 'next/server';

/**
 * The admin console used to live under `/workspace/admin`. Netlify-style hosts
 * and Cloudflare normalise the legacy URL with a trailing slash before the
 * Next router sees it, so `next.config` redirects alone do not always fire.
 * Handle the move here as well so every old bookmark lands on `/admin`.
 */
const LEGACY_ADMIN_PREFIX = '/workspace/admin';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === LEGACY_ADMIN_PREFIX ||
    pathname.startsWith(`${LEGACY_ADMIN_PREFIX}/`)
  ) {
    const url = request.nextUrl.clone();
    url.pathname = `/admin${pathname.slice(LEGACY_ADMIN_PREFIX.length)}`;
    return NextResponse.redirect(url, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/workspace/admin', '/workspace/admin/:path*'],
};
