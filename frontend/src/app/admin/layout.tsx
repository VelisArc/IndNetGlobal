'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { apiGet } from '@/lib/api';
import { Sidebar } from '@/components/sidebar';
import { WorkspaceHeader } from '@/components/workspace-header';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { AdminActionConfirmProvider } from '@/components/admin/admin-action-confirm-provider';
import { ADMIN_ROLE_PATHS, canAccessAdminPath } from '@/lib/admin-access';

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
  const [profile, setProfile] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const fetchedFor = useRef<string | null>(null);

  useEffect(() => {
    loadUser();
    const onAuthChanged = () => loadUser();
    window.addEventListener('indnet-auth-changed', onAuthChanged);
    return () => window.removeEventListener('indnet-auth-changed', onAuthChanged);
  }, [loadUser]);

  // Reconcile the cached browser profile with the database so a freshly
  // promoted administrator does not have to sign out and back in.
  useEffect(() => {
    if (!hasHydrated || isLoading) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (!user?.id || fetchedFor.current === user.id) return;

    fetchedFor.current = user.id;
    let alive = true;
    apiGet<any>('/private/iam/users/me')
      .then((me) => {
        if (!alive) return;
        const canonicalUser = me?.user ?? me?.data ?? me;
        // Some API adapters wrap entity results. Keep the signed-in identity
        // and role while refreshing fields so a partial response cannot kick
        // an administrator out of a dossier route.
        const mergedUser = { ...user, ...canonicalUser };
        setProfile(mergedUser);
        updateUser(mergedUser);
      })
      .catch(() => {
        if (alive) setProfile(user);
      })
      .finally(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
    };
  }, [hasHydrated, isAuthenticated, isLoading, user?.id, router, updateUser]);

  const effective = profile?.role ? profile : user;

  useEffect(() => {
    if (!hasHydrated || !ready) return;
    if (!effective) {
      router.replace('/login');
      return;
    }
    if (!ADMIN_ROLE_PATHS[effective.role]) {
      router.replace('/workspace');
      return;
    }
    if (!canAccessAdminPath(effective.role, pathname)) {
      router.replace('/admin');
    }
  }, [hasHydrated, ready, effective, pathname, router]);

  if (!hasHydrated || isLoading || (isAuthenticated && !ready)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <LoadingIndicator />
      </div>
    );
  }

  if (
    !isAuthenticated ||
    !effective ||
    !ADMIN_ROLE_PATHS[effective.role]
  ) {
    return null;
  }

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
