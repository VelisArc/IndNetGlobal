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
 * A route handler gives us `redirect: 'manual'`, preserves cookies and returns
 * the backend status/body/headers unchanged. The browser then follows the
 * OAuth redirect itself.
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

function apiOrigin(): string {
  const configured =
    process.env.NEXT_PUBLIC_API_ORIGIN ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'https://api.indnet.in';
  return configured
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/v\d+$/i, '')
    .replace(/\/api$/i, '');
}

function jsonError(
  status: number,
  message: string,
  code: string,
): Response {
  return new Response(
    JSON.stringify({
      statusCode: status,
      error: status === 502 ? 'Bad Gateway' : 'Internal Server Error',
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
  const origin = apiOrigin();
  if (!origin) {
    return jsonError(
      500,
      'API origin is not configured',
      'API_ORIGIN_MISSING',
    );
  }

  const { path } = await context.params;
  const target = new URL(
    `${origin}/api/${(path || []).map(encodeURIComponent).join('/')}`,
  );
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

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!REQUEST_HOP_BY_HOP.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  headers.set('x-forwarded-host', request.nextUrl.host);
  headers.set(
    'x-forwarded-proto',
    request.nextUrl.protocol.replace(/:$/, ''),
  );

  const method = request.method.toUpperCase();
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers,
    redirect: 'manual',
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

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!RESPONSE_HOP_BY_HOP.has(key.toLowerCase())) {
      responseHeaders.set(key, value);
    }
  });

  // Multiple Set-Cookie headers must survive independently. `forEach` folds
  // them into one comma-joined value on some runtimes.
  const getSetCookie = (upstream.headers as any).getSetCookie;
  if (typeof getSetCookie === 'function') {
    const cookies: string[] = getSetCookie.call(upstream.headers) || [];
    if (cookies.length > 0) {
      responseHeaders.delete('set-cookie');
      for (const cookie of cookies) {
        responseHeaders.append('set-cookie', cookie);
      }
    }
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
