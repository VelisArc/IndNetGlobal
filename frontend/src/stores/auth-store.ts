import { create } from 'zustand';
import { apiPost, apiGet } from '@/lib/api';
import { disconnectRealtime } from '@/lib/realtime';
import { logger } from '@/lib/logger';
import type { User, AuthResult } from '@/lib/types';

function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    logger.error(`Failed to persist ${key}:`, err);
    return false;
  }
}

function persistAuthSession(result: AuthResult): boolean {
  const allPersisted =
    safeSet('access_token', result.tokens.access_token) &&
    (result.tokens.refresh_token ? safeSet('refresh_token', result.tokens.refresh_token) : true) &&
    (result.sessionId ? safeSet('session_id', result.sessionId) : true) &&
    safeSet('user', JSON.stringify(result.user)) &&
    (result.user.organization_id ? safeSet('organization_id', result.user.organization_id) : true);

  if (allPersisted) {
    window.dispatchEvent(new Event('indnet-auth-changed'));
  }

  return allPersisted;
}

interface RefreshTokenResult {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  sessionId: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasHydrated: boolean;
  error: string | null;
  login: (email: string, password: string, mfaToken?: string, rememberMe?: boolean) => Promise<{ requires2FA: boolean }>;
  register: (data: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    organization_name?: string;
    organization_type?: string;
    phone?: string;
    country_code?: string;
    address_line_1?: string;
    city?: string;
    country?: string;
    invitation_token?: string;
  }) => Promise<{ requires2FA: boolean }>;
  /**
   * Final step of the verified sign-up wizard. The account only exists once
   * this succeeds, and the server has already proven the email address.
   */
  completeRegistration: (data: {
    email: string;
    registration_token: string;
    country_code: string;
    phone: string;
    country: string;
    address_line_1: string;
    city: string;
  }) => Promise<{ requires2FA: boolean }>;
  logout: () => Promise<void>;
  loadUser: () => void;
  clearError: () => void;
  updateUser: (user: User) => void;
  tokenRefresh: () => Promise<void>;
  verify2FA: (code: string, rememberDevice?: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  hasHydrated: false,
  error: null,

  login: async (
    email: string,
    password: string,
    mfaToken?: string,
    rememberMe = false,
  ) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiPost<AuthResult>('/auth/login', {
        email,
        password,
        ...(mfaToken ? { mfa_token: mfaToken } : {}),
        ...(rememberMe ? { remember_me: true } : {}),
      });
      if (result.requires2FA) {
        set({ isLoading: false });
        return { requires2FA: true };
      }
      if (!persistAuthSession(result)) {
        set({ isLoading: false, error: 'Failed to save session. Please try again.' });
        throw new Error('Session persistence failed');
      }
      set({ user: result.user, isAuthenticated: true, isLoading: false, hasHydrated: true });
      return { requires2FA: false };
    } catch (error: any) {
      const message = error.response?.data?.message || 'Login failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },

  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiPost<AuthResult>('/auth/register', data);
      if (result.requires2FA) {
        set({ isLoading: false });
        return { requires2FA: true };
      }
      if (!persistAuthSession(result)) {
        set({ isLoading: false, error: 'Failed to save session. Please try again.' });
        throw new Error('Session persistence failed');
      }
      set({ user: result.user, isAuthenticated: true, isLoading: false, hasHydrated: true });
      return { requires2FA: false };
    } catch (error: any) {
      const message = error.response?.data?.message || 'Registration failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },

  completeRegistration: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiPost<AuthResult>('/auth/register/complete', data);
      if (result.requires2FA) {
        set({ isLoading: false });
        return { requires2FA: true };
      }
      if (!persistAuthSession(result)) {
        set({ isLoading: false, error: 'Failed to save session. Please try again.' });
        throw new Error('Session persistence failed');
      }
      set({ user: result.user, isAuthenticated: true, isLoading: false, hasHydrated: true });
      return { requires2FA: false };
    } catch (error: any) {
      const message = error.response?.data?.message || 'Registration failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },

  logout: async () => {
    try {
      await apiPost('/auth/logout');
    } catch {
      // Server-side logout is best-effort
    }
    // The session is revoked server-side; the gateway would drop the socket on
    // its next reconnect anyway, so close it immediately here.
    disconnectRealtime();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('session_id');
      localStorage.removeItem('user');
      localStorage.removeItem('organization_id');
    }
    set({ user: null, isAuthenticated: false, hasHydrated: false });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('indnet-auth-changed'));
    }
  },

  loadUser: () => {
    // Always reconcile with storage. Event listeners call this on login,
    // logout (including in other tabs) and when a 401 clears the session, so
    // an early `hasHydrated` return would leave the UI authenticated after
    // the tokens had already been removed.
    if (typeof window === 'undefined') {
      set({ hasHydrated: true });
      return;
    }
    const token = localStorage.getItem('access_token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        if (user && typeof user === 'object' && user.id && user.email) {
          if (user.organization_id) {
            localStorage.setItem('organization_id', user.organization_id);
          }
          set({ user, isAuthenticated: true, hasHydrated: true });
          return;
        }
        throw new Error('Invalid user payload');
      } catch {
        localStorage.removeItem('user');
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('session_id');
        localStorage.removeItem('organization_id');
        set({ user: null, isAuthenticated: false, hasHydrated: true });
      }
    } else {
      if (token && !userStr) {
        // Never keep an access token without its user payload: the next call
        // would authenticate a user we cannot describe in the UI.
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('session_id');
        localStorage.removeItem('organization_id');
      }
      set({ user: null, isAuthenticated: false, hasHydrated: true });
    }
  },

  clearError: () => set({ error: null }),
  updateUser: (user: User) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('user', JSON.stringify(user));
      if (user.organization_id) {
        localStorage.setItem('organization_id', user.organization_id);
      }
    }
    set({ user });
  },
  tokenRefresh: async () => {
    set({ isLoading: true });
    try {
      const refreshToken =
        typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;
      if (!refreshToken) {
        throw new Error('No refresh token available');
      }
      const result = await apiPost<RefreshTokenResult>('/auth/refresh-token', {
        refresh_token: refreshToken,
      });
      safeSet('access_token', result.access_token);
      safeSet('refresh_token', result.refresh_token);
      safeSet('session_id', result.sessionId);
      set({ isLoading: false });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('indnet-auth-changed'));
      }
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Session refresh failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },
  verify2FA: async (code: string, rememberDevice?: boolean) => {
    set({ isLoading: true });
    try {
      const result = await apiPost<{ verified: boolean }>('/auth/2fa/verify', {
        code,
        remember_device: rememberDevice,
      });
      if (!result.verified) {
        throw new Error('Invalid 2FA code');
      }
      set({ isLoading: false });
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || '2FA verification failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },
}));
