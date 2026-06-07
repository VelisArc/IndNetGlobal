import { create } from 'zustand';
import { apiPost, apiGet } from '@/lib/api';
import type { User, AuthResult } from '@/lib/types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    organization_name?: string;
    organization_type?: string;
    phone?: string;
  }) => Promise<void>;
  logout: () => void;
  loadUser: () => void;
  clearError: () => void;
  updateUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const result = await apiPost<AuthResult>('/auth/login', { email, password });
      if (result.requires2FA) {
        set({ isLoading: false });
        return;
      }
      localStorage.setItem('access_token', result.tokens.access_token);
      if (result.tokens.refresh_token) {
        localStorage.setItem('refresh_token', result.tokens.refresh_token);
      }
      localStorage.setItem('user', JSON.stringify(result.user));
      localStorage.setItem('organization_id', result.user.organization_id);
      set({ user: result.user, isAuthenticated: true, isLoading: false });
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
      localStorage.setItem('access_token', result.tokens.access_token);
      if (result.tokens.refresh_token) {
        localStorage.setItem('refresh_token', result.tokens.refresh_token);
      }
      localStorage.setItem('user', JSON.stringify(result.user));
      localStorage.setItem('organization_id', result.user.organization_id);
      set({ user: result.user, isAuthenticated: true, isLoading: false });
    } catch (error: any) {
      const message = error.response?.data?.message || 'Registration failed';
      set({ isLoading: false, error: Array.isArray(message) ? message[0] : message });
      throw error;
    }
  },

  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    localStorage.removeItem('organization_id');
    set({ user: null, isAuthenticated: false });
    window.dispatchEvent(new Event('indnet-auth-changed'));
  },

  loadUser: () => {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('access_token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        set({ user, isAuthenticated: true });
      } catch {
        localStorage.removeItem('user');
        localStorage.removeItem('access_token');
        set({ user: null, isAuthenticated: false });
      }
    } else {
      set({ user: null, isAuthenticated: false });
    }
  },

  clearError: () => set({ error: null }),
  updateUser: (user: User) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('user', JSON.stringify(user));
    }
    set({ user });
  },
}));
