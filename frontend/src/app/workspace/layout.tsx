'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Sidebar } from '@/components/sidebar';
import { WorkspaceHeader } from '@/components/workspace-header';
import { LoadingIndicator } from '@/components/ui/loading-indicator';


export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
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

  useEffect(() => {
    if (!hasHydrated || isLoading) return;
    if (isAuthenticated) return;

    const debugSnapshot = () => {
      const token = localStorage.getItem('access_token');
      const userStr = localStorage.getItem('user');
      let userShapeOk = false;
      try {
        const u = userStr ? JSON.parse(userStr) : null;
        userShapeOk = !!(u && u.id && u.email);
      } catch {}
      // eslint-disable-next-line no-console
      console.log('[workspace] auth state', {
        pathname: window.location.pathname,
        isAuthenticated,
        hasHydrated,
        hasToken: !!token,
        hasUserBlob: !!userStr,
        userShapeOk,
      });
    };
    debugSnapshot();

    let resyncTimer: number | undefined;
    const onAuthChanged = () => {
      loadUser();
    };
    window.addEventListener('indnet-auth-changed', onAuthChanged);

    const token = localStorage.getItem('access_token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u && u.id && u.email) {
          loadUser();
          return () => {
            window.removeEventListener('indnet-auth-changed', onAuthChanged);
            if (resyncTimer) window.clearTimeout(resyncTimer);
          };
        }
      } catch {}
    }

    resyncTimer = window.setTimeout(() => {
      const t = localStorage.getItem('access_token');
      const u = localStorage.getItem('user');
      if (!t || !u) {
        router.replace('/login');
      } else {
        loadUser();
      }
    }, 50);

    return () => {
      window.removeEventListener('indnet-auth-changed', onAuthChanged);
      if (resyncTimer) window.clearTimeout(resyncTimer);
    };
  }, [hasHydrated, isAuthenticated, isLoading, router, loadUser]);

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
    <div 
      className={`workspace-type flex h-screen bg-gradient-to-br from-slate-50 via-slate-100/50 to-blue-50/25 ${settings.layoutDensity === 'compact' ? 'layout-compact' : ''}`}
    >
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        <WorkspaceHeader />
        <div className={`flex-1 pt-16 overflow-y-auto lg:pt-6 ${
          settings.layoutDensity === 'compact' ? 'p-2 lg:p-3' : 'p-3 lg:p-4'
        } animate-slide-up`}>
          {children}
        </div>
      </main>

      <style jsx global>{`
        .layout-compact .p-4 { padding: 0.5rem !important; }
        .layout-compact .p-5 { padding: 0.75rem !important; }
        .layout-compact .p-6 { padding: 0.75rem !important; }
        .layout-compact .space-y-6 { margin-top: 0.5rem !important; }
        .layout-compact h2 { font-size: 1.25rem !important; }
        .layout-compact h1 { font-size: 1.5rem !important; }
      `}</style>
    </div>
  );
}
