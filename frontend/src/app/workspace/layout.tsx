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
import { I18nProvider } from '@/components/i18n/LanguageSelector';
import { PWAProvider } from '@/components/pwa/PWAProvider';


export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // The messenger is a full-height workspace, not a padded content card.
  const isChat = pathname === '/workspace/chat';
  const { isAuthenticated, isLoading, hasHydrated, loadUser } = useAuthStore();
  // Workspace UI state
  const [settings, setSettings] = useState({
    // General
    soundAlerts: true,
    webhookAlerts: true,
    layoutDensity: 'cozy',
    
    // Overview
    overviewRefresh: 10,
    overviewHealth: true,
    overviewLimit: 5,
    
    // Advanced Ecosystem
    lmeRefresh: 'fast',
    freightIndex: 'diesel',
    riskWeight: 'balanced',
    
    // Products
    productsMarkup: 20,
    productsCeiling: 500000,
    
    // Suppliers
    suppliersMinTrust: 3.0,
    suppliersHideUnverified: false,
    suppliersLeadWarning: 3,
    
    // Inquiries
    inquiriesPriority: 'medium',
    inquiriesSla: 24,
    
    // Approvals
    approvalsLimit: 100000,
    approvalsStrict: false,
    
    // Purchase Orders
    ordersGst: 18,
    ordersDelay: 5,
    
    // Inventory
    inventoryCapacity: 85,
    inventoryLow: 50,
    
    // Documents
    documentsWatermark: 'CONFIDENTIAL',
    documentsEncryption: 'aes256',
    
    // Geo Commerce
    geoTile: 'dark',
    geoThickness: 2,
    
    // Audit Log
    auditSeverity: 'all',
    auditRefresh: true,
    
    // Analytics
    analyticsForecast: '6m',
    analyticsSecondary: true
  });

  // Load from localStorage on mount
  useEffect(() => {
    loadUser();

    if (typeof window !== 'undefined') {
      const getStored = (key: string, fallback: any) => {
        const stored = localStorage.getItem(key);
        if (stored === null) return fallback;
        if (typeof fallback === 'boolean') return stored === 'true';
        if (typeof fallback === 'number') return Number(stored);
        return stored;
      };

      setSettings({
        soundAlerts: getStored('indnet_sound_alerts', true),
        webhookAlerts: getStored('indnet_webhook_alerts', true),
        layoutDensity: getStored('indnet_layout_density', 'cozy'),
        overviewRefresh: getStored('indnet_overview_refresh', 10),
        overviewHealth: getStored('indnet_overview_health', true),
        overviewLimit: getStored('indnet_overview_limit', 5),
        lmeRefresh: getStored('indnet_lme_refresh', 'fast'),
        freightIndex: getStored('indnet_freight_index', 'diesel'),
        riskWeight: getStored('indnet_risk_weight', 'balanced'),
        productsMarkup: getStored('indnet_products_markup', 20),
        productsCeiling: getStored('indnet_products_ceiling', 500000),
        suppliersMinTrust: getStored('indnet_suppliers_min_trust', 3.0),
        suppliersHideUnverified: getStored('indnet_suppliers_hide_unverified', false),
        suppliersLeadWarning: getStored('indnet_suppliers_lead_warning', 3),
        inquiriesPriority: getStored('indnet_inquiries_priority', 'medium'),
        inquiriesSla: getStored('indnet_inquiries_sla', 24),
        approvalsLimit: getStored('indnet_approvals_limit', 100000),
        approvalsStrict: getStored('indnet_approvals_strict', false),
        ordersGst: getStored('indnet_orders_gst', 18),
        ordersDelay: getStored('indnet_orders_delay', 5),
        inventoryCapacity: getStored('indnet_inventory_capacity', 85),
        inventoryLow: getStored('indnet_inventory_low', 50),
        documentsWatermark: getStored('indnet_documents_watermark', 'CONFIDENTIAL'),
        documentsEncryption: getStored('indnet_documents_encryption', 'aes256'),
        geoTile: getStored('indnet_geo_tile', 'dark'),
        geoThickness: getStored('indnet_geo_thickness', 2),
        auditSeverity: getStored('indnet_audit_severity', 'all'),
        auditRefresh: getStored('indnet_audit_refresh', true),
        analyticsForecast: getStored('indnet_analytics_forecast', '6m'),
        analyticsSecondary: getStored('indnet_analytics_secondary', true)
      });
    }
  }, [loadUser]);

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
      <I18nProvider>
        <PWAProvider>
          <div
            className={`workspace-type flex h-screen bg-gradient-to-br from-slate-50 via-slate-100/50 to-blue-50/25 ${settings.layoutDensity === 'compact' ? 'layout-compact' : ''}`}
          >
            <Sidebar />
            <main className="flex-1 flex flex-col overflow-hidden">
              <WorkspaceHeader />
              <div className={
                isChat
                  ? 'flex-1 min-h-0 overflow-hidden pt-12 lg:pt-0'
                  : `flex-1 pt-16 overflow-y-auto lg:pt-6 ${
                      settings.layoutDensity === 'compact' ? 'p-2 lg:p-3' : 'p-3 lg:p-4'
                    } animate-slide-up`
              }>
                <ErrorBoundary>
                  <CompanyOnlyGate>{children}</CompanyOnlyGate>
                </ErrorBoundary>
              </div>
            </main>
          </div>
        </PWAProvider>
      </I18nProvider>
    </AccountKindProvider>
  );
}
