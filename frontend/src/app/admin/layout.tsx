'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { apiGet } from '@/lib/api';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { AdminHeader } from '@/components/admin/admin-header';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { ErrorBoundary } from '@/components/ui/error-boundary';

/**
 * Standalone platform administration shell.
 *
 * It deliberately sits outside `/workspace` so business navigation, search
 * and account chrome never wrap the admin console. The visual language
 * (sidebar, header, spacing, cards) mirrors the business workspace.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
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
        setProfile(me);
        updateUser(me);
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

  const effective = profile || user;

  useEffect(() => {
    if (!hasHydrated || !ready) return;
    if (!effective) {
      router.replace('/login');
      return;
    }
    if (effective.role !== 'super_admin') {
      router.replace('/workspace');
    }
  }, [hasHydrated, ready, effective, router]);

  if (!hasHydrated || isLoading || (isAuthenticated && !ready)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <LoadingIndicator />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  if (!effective || effective.role !== 'super_admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <LoadingIndicator />
      </div>
    );
  }

  return (
    <div className="workspace-type flex h-screen bg-gradient-to-br from-slate-50 via-slate-100/50 to-blue-50/25">
      <AdminSidebar />
      <main className="flex flex-1 flex-col overflow-hidden">
        <AdminHeader />
        <div className="flex-1 overflow-y-auto p-3 pt-16 animate-slide-up lg:p-4 lg:pt-6">
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
