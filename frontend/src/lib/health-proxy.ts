/**
 * Root health aliases for the public site domains.
 *
 * Load balancers and uptime monitors probe `/health`, `/healthz`, `/ready` and
 * `/readyz` on the hostname they know. The Cloudflare Worker used to answer
 * those with the Next.js HTML 404; proxy them to the API's JSON endpoints so
 * both the site and `api.` hostnames report the same state.
 */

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

export async function proxyHealth(
  path: 'health' | 'healthz' | 'ready' | 'readyz',
): Promise<Response> {
  try {
    const response = await fetch(`${apiOrigin()}/api/v1/${path}`, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    const body = await response.text();
    return new Response(body, {
      status: response.status,
      headers: {
        'content-type':
          response.headers.get('content-type') || 'application/json',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return Response.json(
      {
        status: 'error',
        service: 'indnetglobal-backend',
        message: 'Health probe timed out or the API is unreachable',
      },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
