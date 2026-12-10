import type { NextRequest } from 'next/server';

/**
 * Transparent proxy for `/api/*` on the public site domains.
 *
 * `next.config` used to express this as an external `afterFiles` rewrite.
 * On the Cloudflare/OpenNext runtime that rewrite followed backend redirects
 * server-side: `GET /api/v1/auth/oauth/:provider/callback` returned the login
 * page HTML with status 200 instead of passing the backend's 302 through.
 * Clients also received HTML (instead of the backend's JSON 404) for unknown
 * API paths.
 *
 * The route preserves API redirects and independent response cookies. The
 * browser follows the OAuth redirect itself.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const REQUEST_HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  'forwarded',
  'true-client-ip',
  'x-real-ip',
  'cf-connecting-ip',
]);

const RESPONSE_HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
]);

function apiOrigin(siteHost: string): URL {
  const configured =
    process.env.NEXT_PUBLIC_API_ORIGIN ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'https://api.indnet.in';
  const origin = new URL(configured.trim());
  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.username || origin.password || origin.search || origin.hash ||
    !/^\/(?:api(?:\/v\d+)?\/?)?$/i.test(origin.pathname)
  ) {
    throw new Error('Invalid API origin');
  }
  // Requests proxied within the same Cloudflare zone retain its client IP.
  if (
    origin.origin === 'https://api.indnet.in' &&
    ['indnetglobal.com', 'www.indnetglobal.com'].includes(siteHost)
  ) {
    return new URL('https://api.indnetglobal.com');
  }
  return new URL(origin.origin);
}

function proxyHeaders(source: Headers, excluded: Set<string>): Headers {
  const headers = new Headers();
  const connectionHeaders = new Set(
    source.get('connection')?.toLowerCase().split(',').map((name) => name.trim()),
  );
  source.forEach((value, name) => {
    if (
      !excluded.has(name) &&
      !connectionHeaders.has(name) &&
      !/^(?:x-middleware-|x-nextjs-|x-vercel-|x-forwarded-)/.test(name) &&
      name !== 'set-cookie'
    ) {
      headers.set(name, value);
    }
  });
  if (!connectionHeaders.has('set-cookie')) {
    for (const cookie of source.getSetCookie()) headers.append('set-cookie', cookie);
  }
  return headers;
}

function jsonError(
  status: number,
  message: string,
  code: string,
): Response {
  return new Response(
    JSON.stringify({
      statusCode: status,
      error: status === 400 ? 'Bad Request' : status === 504 ? 'Gateway Timeout' : status === 502 ? 'Bad Gateway' : 'Internal Server Error',
      message,
      code,
      path: '/api',
      timestamp: new Date().toISOString(),
    }),
    {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    },
  );
}

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  let target: URL;
  try {
    target = apiOrigin(request.nextUrl.hostname);
  } catch {
    return jsonError(
      500,
      'API origin is not configured correctly',
      'API_ORIGIN_INVALID',
    );
  }

  const { path } = await context.params;
  if (!path?.length || path.some(
    (segment) => !segment || segment === '.' || segment === '..' || /[/\\%\u0000-\u001f\u007f]/.test(segment),
  )) {
    return jsonError(400, 'Invalid API path', 'API_PATH_INVALID');
  }
  target.pathname = '/api/' + path.map(encodeURIComponent).join('/');
  target.search = request.nextUrl.search;

  // Never proxy to ourselves: a misconfigured origin would recurse until the
  // worker hits its subrequest limit.
  if (target.origin === request.nextUrl.origin) {
    return jsonError(
      500,
      'API origin points at the site itself',
      'API_ORIGIN_LOOP',
    );
  }

  const headers = proxyHeaders(request.headers, REQUEST_HOP_BY_HOP);

  const method = request.method.toUpperCase();
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers,
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(60_000),
  };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half';
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch (error: any) {
    const timedOut =
      error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return jsonError(
      timedOut ? 504 : 502,
      timedOut
        ? 'The API did not respond in time'
        : 'The API is temporarily unavailable',
      timedOut ? 'API_TIMEOUT' : 'API_UNAVAILABLE',
    );
  }

  const responseHeaders = proxyHeaders(upstream.headers, RESPONSE_HOP_BY_HOP);
  if (
    method !== 'GET' && method !== 'HEAD' ||
    /^\/api\/v\d+\/(?:auth|private|admin)(?:\/|$)/i.test(target.pathname) ||
    ['authorization', 'x-api-key', 'cookie'].some((name) => request.headers.has(name)) ||
    responseHeaders.has('set-cookie')
  ) {
    responseHeaders.set('cache-control', 'private, no-store');
    responseHeaders.delete('cdn-cache-control');
    responseHeaders.delete('cloudflare-cdn-cache-control');
    responseHeaders.delete('surrogate-control');
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export function GET(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function POST(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function PUT(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function PATCH(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function DELETE(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function OPTIONS(request: NextRequest, context: any) {
  return proxy(request, context);
}

export function HEAD(request: NextRequest, context: any) {
  return proxy(request, context);
}
