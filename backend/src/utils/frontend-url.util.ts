/**
 * Resolve browser-facing frontend origins from the deployment configuration.
 *
 * Payment providers redirect the payer's browser back to a public site. The
 * return URL must never come from request input (open redirect) and must not
 * default to a domain the deployment does not actually serve. `FRONTEND_URL`
 * is the canonical site; `FRONTEND_URLS`, `CORS_ORIGINS` and `APP_BASE_URL`
 * are accepted as additional allow-listed origins.
 */
export function allowedFrontendOrigins(): string[] {
  const raw = [
    process.env.FRONTEND_URLS,
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.APP_BASE_URL,
  ]
    .filter(Boolean)
    .join(',');

  const origins = new Set<string>();
  for (const entry of raw.split(',')) {
    const value = entry.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        origins.add(url.origin);
      }
    } catch {
      // Ignore malformed configuration entries instead of failing a payment.
    }
  }
  return [...origins];
}

/** Return a trusted frontend origin, optionally constrained to `candidate`. */
export function resolveFrontendOrigin(candidate?: string | null): string {
  const allowed = allowedFrontendOrigins();

  if (candidate) {
    try {
      const parsed = new URL(String(candidate));
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        allowed.includes(parsed.origin)
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall through to the configured default.
    }
  }

  const preferred = String(process.env.FRONTEND_URL || '').trim();
  if (preferred) {
    try {
      return new URL(preferred).origin;
    } catch {
      // Fall through to the first allowed origin.
    }
  }

  return allowed[0] || 'https://indnet.in';
}

/** Canonical PayU browser return URL hosted by the frontend application. */
export function resolvePayUCallbackUrl(candidate?: string | null): string {
  return `${resolveFrontendOrigin(candidate)}/payment/payu/callback`;
}
