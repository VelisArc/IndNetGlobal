'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';

export function useOrganization() {
  const { user } = useAuthStore();
  const organizationId = user?.organization_id ?? null;

  return {
    orgId: organizationId,
    organizationId,
    user,
    isAuthenticated: !!user?.id,
  };
}

export function useActiveOrganization() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // In a real app, this would come from auth context/store
    const storedOrgId = localStorage.getItem('organization_id');
    setOrgId(storedOrgId);
    setLoading(false);
  }, []);

  return { orgId, loading };
}