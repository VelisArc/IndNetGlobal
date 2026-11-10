import { NextResponse, type NextRequest } from 'next/server';

/**
 * The admin console used to live under `/workspace/admin`. Netlify-style hosts
 * and Cloudflare normalise the legacy URL with a trailing slash before the
 * Next router sees it, so `next.config` redirects alone do not always fire.
 * Handle the move here as well so every old bookmark lands on `/admin`.
 */
const LEGACY_ADMIN_PREFIX = '/workspace/admin';

/**
 * Authenticated or transaction-only areas. These pages must never appear in
 * search results, but several of them are client components that cannot export
 * route metadata, so the header is applied centrally here.
 */
const PRIVATE_PREFIXES = [
  '/workspace',
  '/admin',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/verify-otp',
  '/company-profile',
  '/api-integrations',
  '/auth',
  '/sign',
  '/track',
  '/product-route',
];

function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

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

  if (isPrivatePath(pathname)) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/workspace/admin',
    '/workspace/admin/:path*',
    '/admin/organizations/:path*',
    '/admin/users/:path*',
    // Private areas that only need the noindex header.
    '/workspace',
    '/workspace/:path*',
    '/admin',
    '/admin/:path*',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/verify-otp',
    '/company-profile',
    '/api-integrations',
    '/api-integrations/:path*',
    '/auth',
    '/auth/:path*',
    '/sign',
    '/sign/:path*',
    '/track',
    '/track/:path*',
    '/product-route',
  ],
};
