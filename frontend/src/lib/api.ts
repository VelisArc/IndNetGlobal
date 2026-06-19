import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { logger } from './logger';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://indnetglobal-backend.onrender.com/api/v1'
    : 'http://localhost:3001/api/v1');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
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

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    const response = await axios.post(`${API_BASE_URL}${REFRESH_PATH}`, {
      refresh_token: refreshToken,
    });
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
    return access_token;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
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
      let token: string | null = null;
      try {
        token = localStorage.getItem('access_token');
      } catch {
        token = null;
      }
      if (token && isTokenExpiring(token)) {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          try {
            token = await refreshAccessToken();
          } catch {
            clearSession();
            token = null;
          }
        } else {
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
    const originalRequest = error.config as InternalAxiosRequestConfig & { _indnetRetry?: boolean };

    const isRefreshRequest = originalRequest?.url?.endsWith(REFRESH_PATH);

    if (error.response?.status === 401 && originalRequest && !originalRequest._indnetRetry && !isRefreshRequest) {
      originalRequest._indnetRetry = true;

      if (typeof window !== 'undefined') {
        try {
          const accessToken = await refreshAccessToken();
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }
          return api(originalRequest);
        } catch (refreshErr) {
          logger.error('Token refresh failed:', refreshErr);
          clearSession();
          if (!inPaths(window.location.pathname, AUTH_PATHS)) {
            window.location.assign('/login');
          }
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;

export async function apiGet<T>(url: string, params?: Record<string, any>): Promise<T> {
  const response = await api.get<T>(url, { params });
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

export async function apiDelete<T>(url: string): Promise<T> {
  const response = await api.delete<T>(url);
  return response.data;
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const response = await api.post<T>(url, formData);
  return response.data;
}
