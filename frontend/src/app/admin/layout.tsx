'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { apiGet } from '@/lib/api';
import { Sidebar } from '@/components/sidebar';
import { WorkspaceHeader } from '@/components/workspace-header';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { AdminActionConfirmProvider } from '@/components/admin/admin-action-confirm-provider';
import { canAccessAdminPath } from '@/lib/admin-access';

/**
 * Platform admin console.
 *
 * It stays a separate surface at `/admin` (never a business workspace page or
 * workspace navigation item), but reuses the exact workspace UI. The platform
 * owner has full access; platform staff are restricted by role and API guards.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, hasHydrated, isAuthenticated, isLoading, loadUser, updateUser } = useAuthStore();
  const userId = user?.id;
  const [resolvedFor, setResolvedFor] = useState<string>();
  const ready = Boolean(userId && resolvedFor === userId);
  const hasAdminAccess = canAccessAdminPath(user?.role, '/admin');
  const canOpenPage = canAccessAdminPath(user?.role, pathname);

  useEffect(() => {
    loadUser();
    window.addEventListener('indnet-auth-changed', loadUser);
    return () => window.removeEventListener('indnet-auth-changed', loadUser);
  }, [loadUser]);

  useEffect(() => {
    if (!hasHydrated || !isAuthenticated || !userId) {
      setResolvedFor(undefined);
      return;
    }

    let current = true;
    type Profile = Partial<NonNullable<typeof user>>;
    apiGet<Profile | { user?: Profile; data?: Profile }>('/private/iam/users/me')
      .then((response) => {
        const signedInUser = useAuthStore.getState().user;
        if (!current || signedInUser?.id !== userId || !response) return;
        const profile = 'user' in response ? response.user : 'data' in response ? response.data : response;
        if (profile && (!('id' in profile) || profile.id === userId)) {
          updateUser({ ...signedInUser, ...profile });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (current) setResolvedFor(userId);
      });

    return () => { current = false; };
  }, [hasHydrated, isAuthenticated, userId, updateUser]);

  useEffect(() => {
    if (!hasHydrated || isLoading) return;
    if (!isAuthenticated || !userId) router.replace('/login');
    else if (ready && !hasAdminAccess) router.replace('/workspace');
    else if (ready && !canOpenPage) router.replace('/admin');
  }, [hasHydrated, isLoading, isAuthenticated, userId, ready, hasAdminAccess, canOpenPage, router]);

  if (!hasHydrated || isLoading || (isAuthenticated && userId && !ready)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <LoadingIndicator />
      </div>
    );
  }

  if (!isAuthenticated || !ready || !canOpenPage) return null;

  return (
    <AdminActionConfirmProvider>
      <div className="workspace-type flex h-screen bg-gradient-to-br from-slate-50 via-slate-100/50 to-blue-50/25">
        <Sidebar variant="admin" />
        <main className="flex flex-1 flex-col overflow-hidden">
          <WorkspaceHeader variant="admin" />
          <div className="flex-1 overflow-y-auto p-3 pt-16 animate-slide-up lg:p-4 lg:pt-6">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
    </AdminActionConfirmProvider>
  );
}
