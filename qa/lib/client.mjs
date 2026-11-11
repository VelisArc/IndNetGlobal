function parseBody(text, contentType = '') {
  if (!text) return null;
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Thin authenticated HTTP client shared by every suite. */
export class ApiClient {
  constructor({ baseUrl, apiKey, token, timeoutMs = 30000, label = 'workspace' }) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.token = token;
    this.timeoutMs = timeoutMs;
    this.label = label;
  }

  normalize(pathname) {
    if (/^https?:\/\//i.test(pathname)) return pathname;
    if (pathname.startsWith('/api/v1')) {
      return `${new URL(this.baseUrl).origin}${pathname}`;
    }
    return `${this.baseUrl}${pathname.startsWith('/') ? '' : '/'}${pathname}`;
  }

  async request(method, pathname, options = {}) {
    const { query, body, form, headers = {}, timeoutMs = this.timeoutMs, retry = 0 } = options;

    const url = new URL(this.normalize(pathname));
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === '') continue;
        url.searchParams.set(key, String(value));
      }
    }

    let payload;
    const outHeaders = { accept: 'application/json', ...headers };
    if (this.apiKey) outHeaders['x-api-key'] = this.apiKey;
    if (this.token) outHeaders['authorization'] = `Bearer ${this.token}`;

    if (form) {
      payload = form;
    } else if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
      payload = JSON.stringify(body);
      outHeaders['content-type'] = 'application/json';
    }

    const started = Date.now();
    const idempotent = ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE'].includes(
      method.toUpperCase(),
    );
    const maxRetry = Math.max(retry, idempotent ? 1 : 0);
    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await fetch(url, {
          method,
          headers: outHeaders,
          body: payload,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await response.text();
        // GET/HEAD/PUT/PATCH/DELETE are safe to repeat: retry a dropped
        // connection or a gateway blip once unless the caller opted out.
        const transient =
          idempotent && [502, 503, 504].includes(response.status);
        if (transient && attempt < maxRetry) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        return {
          status: response.status,
          headers: Object.fromEntries(response.headers.entries()),
          text,
          body: parseBody(text, response.headers.get('content-type') || ''),
          url: url.toString(),
          method,
          path: url.pathname,
          ms: Date.now() - started,
          ok: response.ok,
          requestId: response.headers.get('x-request-id') || '',
        };
      } catch (error) {
        if (attempt < Math.max(maxRetry, 1)) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }
        return {
          status: 0,
          headers: {},
          text: String(error?.message || error),
          body: String(error?.message || error),
          url: url.toString(),
          method,
          path: url.pathname,
          ms: Date.now() - started,
          ok: false,
          error: String(error?.message || error),
          requestId: '',
        };
      }
    }
  }

  get(pathname, options) {
    return this.request('GET', pathname, options);
  }
  post(pathname, body, options = {}) {
    return this.request('POST', pathname, { ...options, body });
  }
  put(pathname, body, options = {}) {
    return this.request('PUT', pathname, { ...options, body });
  }
  patch(pathname, body, options = {}) {
    return this.request('PATCH', pathname, { ...options, body });
  }
  del(pathname, options = {}) {
    return this.request('DELETE', pathname, options);
  }
}

export function compact(value, limit = 300) {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.replace(/\s+/g, ' ').slice(0, limit);
}
