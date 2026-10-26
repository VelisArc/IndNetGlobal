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

  // Some asset-first deployments serve unknown dynamic segments as the public
  // index route. Keep admin dossier deep links on explicit, prebuilt routes.
  const dossierRoute = pathname.match(/^\/admin\/(organizations|users)\/([^/]+)\/?$/);
  if (dossierRoute && dossierRoute[2] !== 'view') {
    const url = request.nextUrl.clone();
    url.pathname = `/admin/${dossierRoute[1]}/view`;
    url.searchParams.set('id', dossierRoute[2]);
    return NextResponse.redirect(url, 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/workspace/admin',
    '/workspace/admin/:path*',
    '/admin/organizations/:path*',
    '/admin/users/:path*',
  ],
};
