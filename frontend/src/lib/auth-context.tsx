'use client';

import { useAuthStore } from '@/stores/auth-store';
import type { User } from '@/lib/types';

export interface AuthOrganization {
  id: string;
  name?: string;
}

export interface AuthContextValue {
  user: User | null;
  organization: AuthOrganization | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export function useAuth(): AuthContextValue {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const organization = user?.organization_id
    ? { id: user.organization_id, name: user.organization_name }
    : null;
  return { user, organization, isAuthenticated, isLoading };
}

export function useOrganization(): AuthOrganization | null {
  return useAuth().organization;
}
