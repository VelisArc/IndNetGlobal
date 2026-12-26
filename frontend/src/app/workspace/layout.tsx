'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Sidebar } from '@/components/sidebar';
import { WorkspaceHeader } from '@/components/workspace-header';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { AccountKindProvider } from '@/components/account-kind-provider';
import { CompanyOnlyGate } from '@/components/company-only-gate';
import { apiGet } from '@/lib/api';
import { applyWorkspacePreferences, snapshotWorkspacePreferences } from '@/lib/workspace-preferences';


export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // The messenger is a full-height workspace, not a padded content card.
  const isChat = pathname === '/workspace/chat';
  const { user, isAuthenticated, isLoading, hasHydrated, loadUser } = useAuthStore();
  const [layoutDensity, setLayoutDensity] = useState('cozy');
  const [pageTransitions, setPageTransitions] = useState('fluid');

  useEffect(() => {
    loadUser();
    const syncPreferences = () => {
      try {
        setLayoutDensity(localStorage.getItem('indnet_layout_density') === 'compact' ? 'compact' : 'cozy');
        setPageTransitions(localStorage.getItem('indnet_page_transitions') === 'instant' ? 'instant' : 'fluid');
      } catch {
        // Storage may be unavailable in restricted browser contexts.
      }
    };
    syncPreferences();
    window.addEventListener('indnet-ecosystem-update', syncPreferences);
    window.addEventListener('storage', syncPreferences);
    return () => {
      window.removeEventListener('indnet-ecosystem-update', syncPreferences);
      window.removeEventListener('storage', syncPreferences);
    };
  }, [loadUser]);

  useEffect(() => {
    if (!hasHydrated || !isAuthenticated || !user?.id) return;
    let active = true;
    const before = snapshotWorkspacePreferences();
    apiGet<Record<string, unknown>>('/private/settings/preferences')
      .then(preferences => {
        if (active && preferences && typeof preferences === 'object') applyWorkspacePreferences(preferences, before);
      })
      .catch(() => { /* Keep the cached preferences while offline. */ });
    return () => { active = false; };
  }, [hasHydrated, isAuthenticated, user?.id]);

  // Listen for auth-changed events (from other tabs or logout)
  useEffect(() => {
    const onAuthChanged = () => {
      loadUser();
    };
    window.addEventListener('indnet-auth-changed', onAuthChanged);
    return () => window.removeEventListener('indnet-auth-changed', onAuthChanged);
  }, [loadUser]);

  // Guard: redirect to login if not authenticated after hydration
  useEffect(() => {
    if (!hasHydrated || isLoading) return;
    if (isAuthenticated) return;

    router.replace('/login');
  }, [hasHydrated, isAuthenticated, isLoading, router]);

  if (isLoading || !hasHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <LoadingIndicator />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }



  return (
    <AccountKindProvider>
      <div 
        className={`workspace-type flex h-screen bg-gradient-to-br from-slate-50 via-slate-100/50 to-blue-50/25 ${layoutDensity === 'compact' ? 'layout-compact' : ''} ${pageTransitions === 'instant' ? 'workspace-instant' : ''}`}
      >
        <Sidebar />
        <main className="flex-1 flex flex-col overflow-hidden">
          <WorkspaceHeader />
          <div className={
            isChat
              ? 'flex-1 min-h-0 overflow-hidden pt-12 lg:pt-0'
              : `flex-1 pt-16 overflow-y-auto lg:pt-6 ${
                  layoutDensity === 'compact' ? 'p-2 lg:p-3' : 'p-3 lg:p-4'
                } animate-slide-up`
          }>
            <ErrorBoundary key={pathname}>
              <CompanyOnlyGate>{children}</CompanyOnlyGate>
            </ErrorBoundary>
          </div>
        </main>


      </div>
    </AccountKindProvider>
  );
}
