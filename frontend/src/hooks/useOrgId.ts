import { useAuthStore } from '@/stores/auth-store';

export function useOrgId() {
  const { user } = useAuthStore();
  return user?.organization_id || null;
}