import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { logger } from './logger';

function normalizeApiBaseUrl(raw: string | undefined): string {
  const fallback =
    process.env.NODE_ENV === 'production'
      ? 'https://api.indnet.in/api/v1'
      : 'http://localhost:3001/api/v1';
  const value = (raw || fallback).trim().replace(/\/+$/, '');
  // Accept both `https://host` and `https://host/api/v1` in env config.
  // Every backend controller is mounted under /api/v1.
  if (/\/api\/v\d+$/i.test(value)) return value;
  if (/\/api$/i.test(value)) return `${value}/v1`;
  return `${value}/api/v1`;
}

const API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL,
);

/** Public origin of the API host, used for uploaded files (`/uploads/...`). */
export const API_ORIGIN = (() => {
  const configured = (process.env.NEXT_PUBLIC_API_ORIGIN || '')
    .trim()
    .replace(/\/+$/, '');
  if (configured) return configured;
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return '';
  }
})();

export function resolveAssetUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  // Required so the HttpOnly OAuth state cookie set by /auth/oauth/:provider/url
  // is stored and sent back on the provider callback.
  withCredentials: true,
});

let refreshPromise: Promise<string> | null = null;

function inPaths(pathname: string, paths: string[]): boolean {
  return paths.some((p) => pathname.startsWith(p));
}

const AUTH_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-otp',
  '/verify-email',
  '/auth',
  '/callback',
  '/magic-link',
  '/unauthorized',
  '/session-expired',
  '/2fa',
  '/mfa',
  '/totp',
];

const REFRESH_PATH = '/auth/refresh-token';

// Credential-establishing endpoints must never trigger the transparent token
// refresh/retry flow: a wrong password would otherwise rotate the user's
// current session and then clear it after the retry fails again.
const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-otp',
  '/auth/verify-email',
  '/auth/resend-otp',
  '/auth/account/reactivate/',
  '/auth/accept-invite',
  '/auth/password/validate',
  '/auth/oauth/',
  '/auth/health/',
];

function isPublicAuthRequest(url?: string): boolean {
  if (!url) return false;
  return PUBLIC_AUTH_PATHS.some((path) => url.split('?')[0].startsWith(path));
}

// Routes that genuinely need a session. A 401 on any other (public) page
// must never navigate the visitor to /login — public product/supplier pages
// are expected to work for guests.
const PROTECTED_PATHS = ['/workspace', '/admin', '/dashboard', '/account'];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function clearSession() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('session_id');
    localStorage.removeItem('user');
    localStorage.removeItem('organization_id');
  } catch (err) {
    logger.error('Failed to clear session:', err);
  }
  window.dispatchEvent(new Event('indnet-auth-changed'));
}

// Refresh tokens are single-use. Tabs share localStorage but each has its own
// JavaScript state, so a per-tab promise alone cannot serialize rotation.
function sameTokenIdentity(first: string | null, second: string | null): boolean {
  const identity = (token: string | null): string | null => {
    try {
      const part = token?.split('.')[1];
      if (!part) return null;
      const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
      return payload.sub && payload.organization_id
        ? `${payload.sub}:${payload.organization_id}`
        : null;
    } catch {
      return null;
    }
  };
  const id = identity(first);
  return !!id && id === identity(second);
}

function safeReadStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const observedRefresh = safeReadStorage('refresh_token');
  const observedAccess = safeReadStorage('access_token');
  const rotate = async () => {
    if (safeReadStorage('refresh_token') !== observedRefresh) {
      const currentAccess = safeReadStorage('access_token');
      if (currentAccess && sameTokenIdentity(observedAccess, currentAccess)) return currentAccess;
      throw new axios.CanceledError('Session changed during refresh');
    }
    const refreshToken = safeReadStorage('refresh_token');
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    const response = await axios.post(`${API_BASE_URL}${REFRESH_PATH}`, {
      refresh_token: refreshToken,
    }, { timeout: 15000, withCredentials: true }).catch(error => {
      if (safeReadStorage('refresh_token') !== refreshToken)
        throw new axios.CanceledError('Session changed during refresh');
      throw error;
    });
    // A logout or a new login can finish while the refresh request is pending.
    // Never restore an obsolete session over that newer decision.
    if (safeReadStorage('refresh_token') !== refreshToken)
      throw new axios.CanceledError('Session changed during refresh');
    const { access_token, refresh_token, sessionId, session_id } = response.data || {};
    if (!access_token) {
      throw new Error('Refresh response missing access_token');
    }
    try {
      localStorage.setItem('access_token', access_token);
    } catch (err) {
        logger.error('Failed to persist access_token:', err);
    }
    if (refresh_token) {
      try {
        localStorage.setItem('refresh_token', refresh_token);
      } catch (err) {
        logger.error('Failed to persist refresh_token:', err);
      }
    }
    const nextSessionId = sessionId || session_id;
    if (nextSessionId) {
      try {
        localStorage.setItem('session_id', nextSessionId);
      } catch (err) {
        logger.error('Failed to persist session_id:', err);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('indnet-token-refreshed'));
    }
    return access_token;
  };
  // Web Locks coordinates same-origin tabs. Older browsers still retain the
  // per-tab promise and the session-change checks around the request.
  const operation = typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('indnet-refresh-token', rotate)
    : rotate();
  refreshPromise = operation.finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

function refreshCredentialRejected(error: unknown): boolean {
  return axios.isAxiosError(error) && [400, 401, 403].includes(error.response?.status || 0);
}

interface JwtPayload {
  exp?: number;
  nbf?: number;
  [key: string]: unknown;
}

function isTokenExpiring(token: string, thresholdSeconds = 30): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    const padded = pad ? base64 + '='.repeat(4 - pad) : base64;
    const payload: JwtPayload = JSON.parse(atob(padded));
    const now = Date.now();
    if (payload.nbf && payload.nbf * 1000 > now) return true;
    return typeof payload.exp === 'number' && payload.exp * 1000 <= now + thresholdSeconds * 1000;
  } catch {
    return false;
  }
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (typeof window !== 'undefined') {
      const method = (config.method || 'get').toLowerCase();
      const adminMutation = ['post', 'put', 'patch', 'delete'].includes(method)
        && window.location.pathname.startsWith('/admin')
        && !(config as any).__adminConfirmed;
      if (adminMutation) {
        const confirmAction = window.__indnetAdminConfirm;
        if (!confirmAction || !await confirmAction({ method, url: config.url || '', data: config.data })) {
          return Promise.reject(new axios.CanceledError('Admin action cancelled'));
        }
        (config as any).__adminConfirmed = true;
      }
      let token: string | null = null;
      try {
        token = localStorage.getItem('access_token');
      } catch {
        token = null;
      }
      if (isPublicAuthRequest(config.url)) token = null;
      if (token && isTokenExpiring(token)) {
        const refreshToken = safeReadStorage('refresh_token');
        if (refreshToken) {
          try {
            token = await refreshAccessToken();
          } catch (error) {
            if (refreshCredentialRejected(error)) {
              clearSession();
              token = null;
            } else {
              // A provider outage or timeout is not evidence of an invalid
              // session. Preserve credentials and let the person retry.
              return Promise.reject(error);
            }
          }
        } else {
          // No way to refresh: drop the expired credential so the UI does
          // not keep presenting the visitor as signed in.
          clearSession();
          token = null;
        }
      }
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      try {
        const orgId = localStorage.getItem('organization_id');
        if (orgId && config.headers && !config.headers['x-org-id']) {
          config.headers['x-org-id'] = orgId;
        }
        const sessionId = localStorage.getItem('session_id');
        if (sessionId && config.headers && !config.headers['x-session-id']) {
          config.headers['x-session-id'] = sessionId;
        }
      } catch (err) {
        logger.error('Failed to read auth context:', err);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _indnetRetry?: boolean;
      silentStatuses?: number[];
    };
    const failureData = error.response?.data as any;
    // Optional lookups (for example a company profile for an account that has
    // none) legitimately miss. Callers can silence those expected statuses so
    // the console is not filled with handled 404s.
    const silencesStatus =
      !!error.response &&
      (originalRequest?.silentStatuses || []).includes(error.response.status);
    if (error.response && !silencesStatus) {
      logger.error('API request failed', {
        method: originalRequest?.method?.toUpperCase(),
        url: originalRequest?.url,
        status: error.response.status,
        requestId:
          failureData?.requestId ||
          error.response.headers?.['x-request-id'] ||
          null,
        message: failureData?.message || error.message,
      });
    } else if (!error.response) {
      logger.error('API request failed before receiving a response', {
        method: originalRequest?.method?.toUpperCase(),
        url: originalRequest?.url,
        message: error.message,
      });
    }

    const isRefreshRequest = originalRequest?.url?.endsWith(REFRESH_PATH);
    const isPublicAuth = isPublicAuthRequest(originalRequest?.url);

    // Buying or sending a request is blocked until the contact block exists.
    // Send the person to the profile tab instead of leaving a raw 403 toast.
    if (
      failureData?.code === 'PROFILE_REQUIRED' &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/workspace/account')
    ) {
      window.location.assign(
        '/workspace/account?tab=profile&profile=required',
      );
    }

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._indnetRetry &&
      !isRefreshRequest &&
      !isPublicAuth
    ) {
      originalRequest._indnetRetry = true;

      if (typeof window !== 'undefined') {
        // An in-flight request may belong to a previous login. Never refresh
        // or replay it using a different account's credentials.
        const sent = originalRequest.headers?.Authorization;
        const sentToken = typeof sent === 'string' ? sent.replace(/^Bearer\s+/i, '') : null;
        const currentToken = safeReadStorage('access_token');
        if (currentToken !== sentToken &&
          (!sentToken || !currentToken || !sameTokenIdentity(sentToken, currentToken))) {
          return Promise.reject(new axios.CanceledError('Session changed during request'));
        }
        // Guests hitting public endpoints should simply receive the error;
        // only protected areas send the user to the login screen.
        const hasRefreshToken = (() => {
          try {
            return !!localStorage.getItem('refresh_token');
          } catch {
            return false;
          }
        })();

        if (!hasRefreshToken) {
          clearSession();
          if (
            isProtectedPath(window.location.pathname) &&
            !inPaths(window.location.pathname, AUTH_PATHS)
          ) {
            window.location.assign('/login');
          }
          return Promise.reject(error);
        }

        try {
          // A different tab or a realtime reconnect may already have rotated
          // the session while this request was in flight. Retry with that
          // token instead of consuming the replacement refresh token again.
          if (currentToken && currentToken !== sentToken && sameTokenIdentity(sentToken, currentToken)) {
            originalRequest.headers.Authorization = `Bearer ${currentToken}`;
            return api(originalRequest);
          }
          const accessToken = await refreshAccessToken();
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }
          return api(originalRequest);
        } catch (refreshErr) {
          logger.error('Token refresh failed:', refreshErr);
          if (!refreshCredentialRejected(refreshErr)) return Promise.reject(refreshErr);
          clearSession();
          if (
            isProtectedPath(window.location.pathname) &&
            !inPaths(window.location.pathname, AUTH_PATHS)
          ) {
            window.location.assign('/login');
          }
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;

export async function apiGet<T>(
  url: string,
  params?: Record<string, any>,
  options?: { silentStatuses?: number[]; signal?: AbortSignal },
): Promise<T> {
  const response = await api.get<T>(url, {
    params,
    ...(options?.signal ? { signal: options.signal } : {}),
    ...(options?.silentStatuses?.length
      ? { silentStatuses: options.silentStatuses }
      : {}),
  } as any);
  return response.data;
}

export async function apiPost<T>(url: string, data?: any): Promise<T> {
  const response = await api.post<T>(url, data);
  return response.data;
}

export async function apiPut<T>(url: string, data?: any): Promise<T> {
  const response = await api.put<T>(url, data);
  return response.data;
}

export async function apiPatch<T>(url: string, data?: any): Promise<T> {
  const response = await api.patch<T>(url, data);
  return response.data;
}

export async function apiDelete<T>(url: string, data?: any): Promise<T> {
  const response = await api.delete<T>(url, data === undefined ? undefined : { data });
  return response.data;
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const response = await api.post<T>(url, formData);
  return response.data;
}

/** Actionable API error for UI notifications and support diagnostics. */
export function apiErrorMessage(error: any, fallback: string): string {
  const data = error?.response?.data;
  const rawMessage = data?.message ?? error?.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.filter(Boolean).join(', ')
    : typeof rawMessage === 'string' && rawMessage.trim()
      ? rawMessage.trim()
      : fallback;
  const status = error?.response?.status;
  const requestId =
    data?.requestId || error?.response?.headers?.['x-request-id'];
  const details = [
    status ? `HTTP ${status}` : null,
    requestId ? `Request ID ${requestId}` : null,
  ].filter(Boolean);
  return details.length ? `${message} (${details.join(' · ')})` : message;
}
