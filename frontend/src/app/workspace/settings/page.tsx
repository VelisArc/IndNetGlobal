'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Coins,
  Compass,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  Globe,
  KeyRound,
  Laptop,
  LayoutGrid,
  Lock,
  Mail,
  Map,
  Monitor,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Truck,
  Users,
  Volume2,
  Webhook,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { NotificationDevices } from '@/components/notification-devices';
import { NotificationQueuePanel } from '@/components/notification-queue-panel';
import { AccountPrivacyControls } from '@/components/account-privacy-controls';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { formatRoleLabel } from '@/lib/role-labels';

type SettingsTabId = 'notifications' | 'security' | 'customizations' | 'account';

const SETTINGS_SECTIONS: Array<{
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Alerts, email & push devices',
    icon: Bell,
    tone: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  {
    id: 'security',
    label: 'Security',
    subtitle: 'Password, 2FA & sessions',
    icon: ShieldCheck,
    tone: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'customizations',
    label: 'Ecosystem Options',
    subtitle: 'Sourcing, GIS maps & UI',
    icon: Sliders,
    tone: 'text-cyan-700 bg-cyan-50 border-cyan-200',
  },
  {
    id: 'account',
    label: 'Account & Data',
    subtitle: 'Export & OTP account deletion',
    icon: Database,
    tone: 'text-rose-600 bg-rose-50 border-rose-200',
  },
];

const NOTIFICATION_TYPE_KEYS = [
  'rfq_received',
  'quote_received',
  'approval_required',
  'po_created',
  'inquiry_received',
  'po_received',
  'marketplace_order',
  'operations_task_assigned',
] as const;

const NOTIFICATION_ITEMS: Array<{
  key: (typeof NOTIFICATION_TYPE_KEYS)[number];
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'rfq_received',
    label: 'Sourcing Requests',
    desc: 'When a new sourcing request matches your workspace',
    icon: Sparkles,
  },
  {
    key: 'quote_received',
    label: 'New Quotes',
    desc: 'When suppliers submit or update quotes for your RFQs',
    icon: FileCheck2,
  },
  {
    key: 'approval_required',
    label: 'Approval Requests',
    desc: 'When a purchase order or policy action awaits your review',
    icon: Shield,
  },
  {
    key: 'po_created',
    label: 'Purchase Orders',
    desc: 'When a new purchase order is issued from your workspace',
    icon: ShoppingBag,
  },
  {
    key: 'inquiry_received',
    label: 'New Inquiries',
    desc: 'When a buyer or partner sends a sourcing inquiry',
    icon: Mail,
  },
  {
    key: 'po_received',
    label: 'Supplier Orders',
    desc: 'When your organization receives an incoming purchase order',
    icon: Truck,
  },
  {
    key: 'marketplace_order',
    label: 'Marketplace Orders',
    desc: 'When a direct marketplace order is placed or updated',
    icon: Coins,
  },
  {
    key: 'operations_task_assigned',
    label: 'Task Assignments',
    desc: 'When an operations or fulfillment task is assigned to you',
    icon: Users,
  },
];

function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  name,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  name?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      name={name}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'border-blue-600 bg-blue-600'
          : 'border-slate-300 bg-slate-200 hover:bg-slate-300/80'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function deviceIcon(label?: string) {
  const value = String(label || '').toLowerCase();
  if (value.includes('mobile') || value.includes('phone') || value.includes('android') || value.includes('iphone')) {
    return Smartphone;
  }
  if (value.includes('tablet') || value.includes('ipad')) {
    return Tablet;
  }
  if (value.includes('mac') || value.includes('windows') || value.includes('linux') || value.includes('laptop')) {
    return Laptop;
  }
  return Monitor;
}

function evaluatePasswordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score += 1;
  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Excellent'];
  const colors = ['bg-rose-500', 'bg-amber-500', 'bg-amber-400', 'bg-emerald-500', 'bg-emerald-600'];
  return { score, label: labels[score], color: colors[score] };
}

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((state) => state.user);

  const initialTab = useMemo<SettingsTabId>(() => {
    const param = searchParams.get('tab');
    if (param === 'security' || param === 'customizations' || param === 'account' || param === 'notifications') {
      return param;
    }
    return 'notifications';
  }, [searchParams]);

  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'security' || param === 'customizations' || param === 'account' || param === 'notifications') {
      setActiveTab(param);
    }
  }, [searchParams]);

  const selectTab = (tab: SettingsTabId) => {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`/workspace/settings?${params.toString()}`, { scroll: false });
  };

  // Notifications state
  const [notificationEmail, setNotificationEmail] = useState<Record<string, boolean>>({});
  const [notificationInApp, setNotificationInApp] = useState<Record<string, boolean>>({});
  const [notificationInAppAll, setNotificationInAppAll] = useState(true);
  const [notificationLoaded, setNotificationLoaded] = useState(false);
  const [notificationsSaving, setNotificationsSaving] = useState(false);

  // Security state
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState(false);
  const [showTwoFactorModal, setShowTwoFactorModal] = useState(false);
  const [twoFactorData, setTwoFactorData] = useState<{ secret: string; qrCode: string } | null>(null);
  const [twoFactorStatus, setTwoFactorStatus] = useState<{
    enabled: boolean;
    pending: boolean;
    enabled_at?: string | null;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [showDisable2FA, setShowDisable2FA] = useState(false);
  const [disableCode, setDisableCode] = useState('');

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Ecosystem customization state
  const [lmeRefresh, setLmeRefresh] = useState('fast');
  const [freightIndex, setFreightIndex] = useState('diesel');
  const [riskWeight, setRiskWeight] = useState('balanced');
  const [webhookAlerts, setWebhookAlerts] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{ configured: boolean; canManage: boolean } | null>(null);
  const [mapTheme, setMapTheme] = useState('standard');
  const [defaultZoom, setDefaultZoom] = useState('balanced');
  const [markerClustering, setMarkerClustering] = useState(true);
  const [layoutDensity, setLayoutDensity] = useState('cozy');
  const [pageTransitions, setPageTransitions] = useState('fluid');
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [customSaving, setCustomSaving] = useState(false);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        lmeRefresh,
        freightIndex,
        riskWeight,
        webhookAlerts,
        mapTheme,
        defaultZoom,
        markerClustering,
        layoutDensity,
        pageTransitions,
        soundAlerts,
      }),
    [
      lmeRefresh,
      freightIndex,
      riskWeight,
      webhookAlerts,
      mapTheme,
      defaultZoom,
      markerClustering,
      layoutDensity,
      pageTransitions,
      soundAlerts,
    ],
  );
  const hasUnsavedEcosystemChanges = Boolean(savedSnapshot) && currentSnapshot !== savedSnapshot;

  const loadConfig = async () => {
    try {
      const serverPrefs = await apiGet<Record<string, any>>('/private/settings/preferences');
      if (serverPrefs && Object.keys(serverPrefs).length > 0) {
        const next = {
          lmeRefresh: serverPrefs.lmeRefresh || 'fast',
          freightIndex: serverPrefs.freightIndex || 'diesel',
          riskWeight: serverPrefs.riskWeight || 'balanced',
          webhookAlerts: serverPrefs.webhookConsent === true,
          mapTheme: serverPrefs.mapTheme || 'standard',
          defaultZoom: serverPrefs.defaultZoom || 'balanced',
          markerClustering: serverPrefs.markerClustering !== false,
          layoutDensity: serverPrefs.layoutDensity || 'cozy',
          pageTransitions: serverPrefs.pageTransitions || 'fluid',
          soundAlerts: serverPrefs.soundAlerts !== false,
        };
        setLmeRefresh(next.lmeRefresh);
        setFreightIndex(next.freightIndex);
        setRiskWeight(next.riskWeight);
        setWebhookAlerts(next.webhookAlerts);
        setMapTheme(next.mapTheme);
        setDefaultZoom(next.defaultZoom);
        setMarkerClustering(next.markerClustering);
        setLayoutDensity(next.layoutDensity);
        setPageTransitions(next.pageTransitions);
        setSoundAlerts(next.soundAlerts);
        setSavedSnapshot(JSON.stringify(next));
        return;
      }
    } catch {
      // Fall back to cached preferences when offline.
    }

    if (typeof window !== 'undefined') {
      const next = {
        lmeRefresh: localStorage.getItem('indnet_lme_refresh') || 'fast',
        freightIndex: localStorage.getItem('indnet_freight_index') || 'diesel',
        riskWeight: localStorage.getItem('indnet_risk_weight') || 'balanced',
        webhookAlerts: false,
        mapTheme: localStorage.getItem('indnet_map_theme') || 'standard',
        defaultZoom: localStorage.getItem('indnet_default_zoom') || 'balanced',
        markerClustering: localStorage.getItem('indnet_marker_clustering') !== 'false',
        layoutDensity: localStorage.getItem('indnet_layout_density') || 'cozy',
        pageTransitions: localStorage.getItem('indnet_page_transitions') || 'fluid',
        soundAlerts: localStorage.getItem('indnet_sound_alerts') !== 'false',
      };
      setLmeRefresh(next.lmeRefresh);
      setFreightIndex(next.freightIndex);
      setRiskWeight(next.riskWeight);
      setWebhookAlerts(next.webhookAlerts);
      setMapTheme(next.mapTheme);
      setDefaultZoom(next.defaultZoom);
      setMarkerClustering(next.markerClustering);
      setLayoutDensity(next.layoutDensity);
      setPageTransitions(next.pageTransitions);
      setSoundAlerts(next.soundAlerts);
      setSavedSnapshot(JSON.stringify(next));
    }
  };

  useEffect(() => {
    void loadConfig();
    void apiGet<{ configured: boolean; canManage: boolean }>('/private/settings/webhook-status')
      .then(setWebhookStatus)
      .catch(() => setWebhookStatus(null));

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset) {
        setLmeRefresh('fast');
        setFreightIndex('diesel');
        setRiskWeight('balanced');
        setWebhookAlerts(false);
        setMapTheme('standard');
        setDefaultZoom('balanced');
        setMarkerClustering(true);
        setLayoutDensity('cozy');
        setPageTransitions('fluid');
        setSoundAlerts(true);
        return;
      }

      if (customEvent.detail && customEvent.detail.key) {
        const { key, value } = customEvent.detail;
        switch (key) {
          case 'lmeRefresh': setLmeRefresh(value); break;
          case 'freightIndex': setFreightIndex(value); break;
          case 'riskWeight': setRiskWeight(value); break;
          case 'webhookAlerts': setWebhookAlerts(value); break;
          case 'mapTheme': setMapTheme(value); break;
          case 'defaultZoom': setDefaultZoom(value); break;
          case 'markerClustering': setMarkerClustering(value); break;
          case 'layoutDensity': setLayoutDensity(value); break;
          case 'pageTransitions': setPageTransitions(value); break;
          case 'soundAlerts': setSoundAlerts(value); break;
          default: break;
        }
      } else {
        void loadConfig();
      }
    };

    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  const persistLocalEcosystem = (vals: {
    lmeRefresh: string;
    freightIndex: string;
    riskWeight: string;
    webhookAlerts: boolean;
    mapTheme: string;
    defaultZoom: string;
    markerClustering: boolean;
    layoutDensity: string;
    pageTransitions: string;
    soundAlerts: boolean;
  }) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('indnet_lme_refresh', vals.lmeRefresh);
    localStorage.setItem('indnet_freight_index', vals.freightIndex);
    localStorage.setItem('indnet_risk_weight', vals.riskWeight);
    localStorage.setItem('indnet_webhook_alerts', String(vals.webhookAlerts));
    localStorage.setItem('indnet_map_theme', vals.mapTheme);
    localStorage.setItem('indnet_default_zoom', vals.defaultZoom);
    localStorage.setItem('indnet_marker_clustering', String(vals.markerClustering));
    localStorage.setItem('indnet_layout_density', vals.layoutDensity);
    localStorage.setItem('indnet_page_transitions', vals.pageTransitions);
    localStorage.setItem('indnet_sound_alerts', String(vals.soundAlerts));

    for (const [key, value] of Object.entries(vals)) {
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key, value } }));
    }
  };

  const saveCustomizations = async () => {
    setCustomSaving(true);
    const prefs = {
      lmeRefresh,
      freightIndex,
      riskWeight,
      mapTheme,
      ...(webhookStatus?.canManage ? { webhookConsent: webhookAlerts } : {}),
      defaultZoom,
      markerClustering,
      layoutDensity,
      pageTransitions,
      soundAlerts,
    };

    try {
      await apiPost('/private/settings/preferences', prefs);
      const next = {
        lmeRefresh,
        freightIndex,
        riskWeight,
        webhookAlerts,
        mapTheme,
        defaultZoom,
        markerClustering,
        layoutDensity,
        pageTransitions,
        soundAlerts,
      };
      persistLocalEcosystem(next);
      setSavedSnapshot(JSON.stringify(next));
      toast.success('Workspace preferences saved and synced.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not save workspace preferences'));
    } finally {
      setCustomSaving(false);
    }
  };

  const resetCustomizations = async () => {
    setCustomSaving(true);
    try {
      await apiPost('/private/settings/preferences', {
        lmeRefresh: 'fast',
        freightIndex: 'diesel',
        riskWeight: 'balanced',
        ...(webhookStatus?.canManage ? { webhookConsent: false } : {}),
        mapTheme: 'standard',
        defaultZoom: 'balanced',
        markerClustering: true,
        layoutDensity: 'cozy',
        pageTransitions: 'fluid',
        soundAlerts: true,
      });
      const defaults = {
        lmeRefresh: 'fast',
        freightIndex: 'diesel',
        riskWeight: 'balanced',
        webhookAlerts: false,
        mapTheme: 'standard',
        defaultZoom: 'balanced',
        markerClustering: true,
        layoutDensity: 'cozy',
        pageTransitions: 'fluid',
        soundAlerts: true,
      };
      setLmeRefresh(defaults.lmeRefresh);
      setFreightIndex(defaults.freightIndex);
      setRiskWeight(defaults.riskWeight);
      setWebhookAlerts(defaults.webhookAlerts);
      setMapTheme(defaults.mapTheme);
      setDefaultZoom(defaults.defaultZoom);
      setMarkerClustering(defaults.markerClustering);
      setLayoutDensity(defaults.layoutDensity);
      setPageTransitions(defaults.pageTransitions);
      setSoundAlerts(defaults.soundAlerts);
      setSavedSnapshot(JSON.stringify(defaults));
      persistLocalEcosystem(defaults);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { reset: true } }));
      }
      toast.info('Workspace customizations reset to defaults.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not reset workspace preferences'));
    } finally {
      setCustomSaving(false);
    }
  };

  const loadTwoFactorStatus = async () => {
    setTwoFactorLoading(true);
    setTwoFactorError(false);
    try {
      const status = await apiGet<{
        enabled: boolean;
        pending: boolean;
        enabled_at?: string | null;
      }>('/auth/2fa/status');
      setTwoFactorStatus(status);
    } catch {
      setTwoFactorStatus(null);
      setTwoFactorError(true);
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const loadSessions = async () => {
    setSessionsLoading(true);
    setSessionsError(false);
    try {
      const data = await apiGet<any[]>('/auth/sessions');
      setSessions(Array.isArray(data) ? data : []);
    } catch {
      setSessionsError(true);
    } finally {
      setSessionsLoading(false);
    }
  };

  const cancelTwoFactorSetup = async () => {
    if (twoFactorBusy) return;
    setShowTwoFactorModal(false);
    setTwoFactorData(null);
    setTwoFactorCode('');
    setTwoFactorBusy(true);
    try {
      await apiDelete('/auth/2fa/disable');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not cancel 2FA setup'));
    } finally {
      await loadTwoFactorStatus();
      setTwoFactorBusy(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSessions();
      void loadTwoFactorStatus();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'notifications' || notificationLoaded) return;
    let cancelled = false;
    apiGet<any>('/private/notifications/preferences')
      .then((prefs) => {
        if (cancelled) return;
        const perType = prefs?.per_type || {};
        const email: Record<string, boolean> = {};
        const inApp: Record<string, boolean> = {};
        for (const key of NOTIFICATION_TYPE_KEYS) {
          email[key] = prefs?.email_enabled === true && perType[key]?.email !== false;
          inApp[key] = perType[key]?.in_app !== false;
        }
        setNotificationEmail(email);
        setNotificationInApp(inApp);
        setNotificationInAppAll(prefs?.in_app_enabled !== false);
        setNotificationLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setNotificationLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, notificationLoaded]);

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotificationsSaving(true);
    try {
      await apiPut('/private/notifications/preferences', {
        email_enabled: NOTIFICATION_TYPE_KEYS.some((key) => notificationEmail[key] === true),
        in_app_enabled: notificationInAppAll,
        per_type: Object.fromEntries(
          NOTIFICATION_TYPE_KEYS.map((key) => [
            key,
            {
              email: notificationEmail[key] === true,
              in_app: notificationInApp[key] !== false,
            },
          ]),
        ),
      });
      toast.success('Notification preferences saved');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save notification preferences'));
    } finally {
      setNotificationsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    setPasswordBusy(true);
    try {
      await apiPost('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to change password'));
    } finally {
      setPasswordBusy(false);
    }
  };

  const pwStrength = evaluatePasswordStrength(newPassword);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <Toaster position="top-right" richColors />

      {/* Clean Light Page Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Settings
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Manage alerts, security protections, workspace preferences, and your account lifecycle.
            </p>
          </div>
        </div>
        {user && (
          <div className="flex items-center gap-2.5 self-start rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 sm:self-auto">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              {(user.first_name?.[0] || user.email?.[0] || 'U').toUpperCase()}
            </div>
            <div className="min-w-0 text-left">
              <p className="truncate text-xs font-bold text-slate-900">{user.email}</p>
              <p className="text-[11px] font-medium text-slate-500">
                {formatRoleLabel(user.role)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Responsive Settings Layout */}
      <div className="grid gap-6 lg:grid-cols-[256px_minmax(0,1fr)] items-start">
        {/* Left Navigation Rail (Desktop) & Horizontal Tabs (Mobile) */}
        <aside className="lg:sticky lg:top-4">
          <nav
            aria-label="Settings sections"
            className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-2.5 lg:shadow-xs"
          >
            {SETTINGS_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = activeTab === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => selectTab(section.id)}
                  className={`group flex shrink-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-150 lg:w-full ${
                    isActive
                      ? 'border-blue-200 bg-blue-50/90 text-blue-900 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 lg:border-transparent lg:bg-transparent'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      isActive
                        ? section.tone
                        : 'border-slate-200 bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className={`whitespace-nowrap text-xs font-bold lg:text-sm ${isActive ? 'text-blue-900' : 'text-slate-800'}`}>
                      {section.label}
                    </p>
                    <p className="hidden truncate text-[11px] text-slate-500 lg:block">
                      {section.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Subtle Support Card in Desktop Rail */}
          <div className="mt-4 hidden rounded-xl border border-slate-200 bg-gradient-to-br from-blue-50/60 to-white p-4 lg:block">
            <p className="text-xs font-bold text-slate-900">Need help with your account?</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Our support team assists with 2FA lockouts, billing, and account recovery within 180 days.
            </p>
            <Link
              href="/contact"
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-800 hover:underline"
            >
              Contact Support <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0 space-y-5">
          {/* ======================= NOTIFICATIONS ======================= */}
          {activeTab === 'notifications' && (
            <>
              <form
                onSubmit={(e) => void handleSaveNotifications(e)}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Notification Preferences</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Control which sourcing, procurement, and operations alerts reach you via email or in-app.
                    </p>
                  </div>
                  <div className="hidden items-center gap-6 pr-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:flex">
                    <span className="w-11 text-center">Email</span>
                    <span className="w-11 text-center">In-App</span>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {NOTIFICATION_ITEMS.map((item) => {
                    const ItemIcon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                            <ItemIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                            <p className="text-xs text-slate-500">{item.desc}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 self-end sm:self-center">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium text-slate-500 sm:hidden">Email</span>
                            <ToggleSwitch
                              checked={notificationEmail[item.key] === true}
                              onChange={(next) =>
                                setNotificationEmail((prev) => ({ ...prev, [item.key]: next }))
                              }
                              label={`Email alerts for ${item.label}`}
                              name={`${item.key}_email`}
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium text-slate-500 sm:hidden">In-App</span>
                            <ToggleSwitch
                              checked={notificationInApp[item.key] !== false}
                              onChange={(next) =>
                                setNotificationInApp((prev) => ({ ...prev, [item.key]: next }))
                              }
                              label={`In-app alerts for ${item.label}`}
                              name={`${item.key}_in_app`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Master In-App Broadcast Toggle */}
                  <div className="flex items-center justify-between gap-4 bg-blue-50/40 px-5 py-4 sm:px-6">
                    <div>
                      <p className="text-sm font-bold text-slate-900">Workspace Broadcasts</p>
                      <p className="text-xs text-slate-600">
                        Show important platform announcements and workspace-wide alerts inside the app.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={notificationInAppAll}
                      onChange={setNotificationInAppAll}
                      label="Enable in-app workspace broadcasts"
                      name="in_app_all"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <p className="text-xs text-slate-500">
                    Email alerts require a verified email address and an active delivery provider.
                  </p>
                  <Button
                    type="submit"
                    isLoading={notificationsSaving}
                    className="!bg-blue-600 hover:!bg-blue-700 !text-white shadow-xs shrink-0"
                  >
                    Save Preferences
                  </Button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-6">
                <NotificationDevices />
                <div className="border-t border-slate-100 pt-5">
                  <NotificationQueuePanel />
                </div>
              </div>
            </>
          )}

          {/* ======================= SECURITY ======================= */}
          {activeTab === 'security' && (
            <>
              {/* Compact Security Health Summary */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Lock className="h-3.5 w-3.5 text-blue-600" />
                    Password
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">Protected</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Use 8+ mixed chars &amp; digits</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Two-Factor Auth
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {twoFactorLoading
                      ? 'Checking…'
                      : twoFactorStatus?.enabled
                        ? 'Enabled'
                        : twoFactorStatus?.pending
                          ? 'Setup pending'
                          : 'Not enabled'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {twoFactorStatus?.enabled ? 'Required at login & deletion' : 'Recommended for all accounts'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Monitor className="h-3.5 w-3.5 text-cyan-600" />
                    Active Sessions
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900 tabular-nums">
                    {sessionsLoading ? 'Loading…' : `${sessions.length} device${sessions.length === 1 ? '' : 's'}`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Revoke unrecognized access</p>
                </div>
              </div>

              {/* Change Password */}
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-blue-600" />
                    Change Password
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Update your sign-in password. Other sessions will remain controlled by your active session list below.
                  </p>
                </div>
                <form onSubmit={(e) => void handleChangePassword(e)} className="p-5 sm:p-6 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">Current Password</label>
                    <div className="relative">
                      <input
                        type={showCurrentPw ? 'text' : 'password'}
                        name="current_password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                        placeholder="Enter your current password"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                        aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      >
                        {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">New Password</label>
                      <div className="relative">
                        <input
                          type={showNewPw ? 'text' : 'password'}
                          name="new_password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          minLength={8}
                          placeholder="Minimum 8 characters"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPw((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                          aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        >
                          {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {newPassword && (
                        <div className="mt-2 space-y-1">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4].map((level) => (
                              <span
                                key={level}
                                className={`h-1.5 flex-1 rounded-full transition-colors ${
                                  pwStrength.score >= level ? pwStrength.color : 'bg-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                          <p className="text-[11px] font-medium text-slate-500">
                            Strength: <span className="text-slate-800">{pwStrength.label}</span>
                          </p>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">Confirm New Password</label>
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        name="confirm_password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        minLength={8}
                        placeholder="Repeat new password"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      />
                      {confirmPassword && newPassword !== confirmPassword && (
                        <p className="mt-1.5 text-[11px] font-medium text-rose-600">Passwords do not match</p>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end pt-1">
                    <Button
                      type="submit"
                      isLoading={passwordBusy}
                      className="!bg-blue-600 hover:!bg-blue-700 !text-white"
                    >
                      Update Password
                    </Button>
                  </div>
                </form>
              </section>

              {/* Two-Factor Authentication */}
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Shield className="h-4 w-4 text-emerald-600" />
                        Two-Factor Authentication (TOTP)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Protect sign-ins and account deletion requests with a 6-digit authenticator code.
                      </p>
                    </div>
                    {twoFactorStatus?.enabled && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Active
                      </span>
                    )}
                    {twoFactorStatus?.pending && !twoFactorStatus.enabled && (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                        Setup Pending
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs leading-relaxed text-slate-600">
                      {twoFactorStatus?.enabled ? (
                        <p>
                          Two-factor authentication is enabled
                          {twoFactorStatus.enabled_at
                            ? ` since ${new Date(twoFactorStatus.enabled_at).toLocaleDateString()}`
                            : ''}
                          . You will be asked for a code from your authenticator app on new logins and sensitive actions.
                        </p>
                      ) : (
                        <p>
                          Use Google Authenticator, Authy, 1Password, or any TOTP-compatible app for an extra layer of protection.
                        </p>
                      )}
                    </div>
                    {twoFactorLoading ? (
                      <p className="text-xs text-slate-500 shrink-0">Loading status…</p>
                    ) : twoFactorError || !twoFactorStatus ? (
                      <div role="alert" className="flex items-center gap-2 shrink-0">
                        <p className="text-xs text-rose-700">Unavailable</p>
                        <Button variant="outline" size="sm" onClick={() => void loadTwoFactorStatus()}>
                          Retry
                        </Button>
                      </div>
                    ) : twoFactorStatus.enabled ? (
                      <Button
                        variant="outline"
                        className="shrink-0 border-rose-200 text-rose-700 hover:bg-rose-50"
                        onClick={() => setShowDisable2FA((value) => !value)}
                        leftIcon={<ShieldAlert className="h-4 w-4" />}
                      >
                        Disable 2FA
                      </Button>
                    ) : (
                      <Button
                        isLoading={twoFactorBusy}
                        className="shrink-0 !bg-blue-600 hover:!bg-blue-700 !text-white"
                        onClick={async () => {
                          setTwoFactorBusy(true);
                          try {
                            const data = await apiPost<{ secret: string; qrCode: string }>('/auth/2fa/setup', {});
                            setTwoFactorData(data);
                            setTwoFactorCode('');
                            setShowTwoFactorModal(true);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || 'Failed to start 2FA setup');
                          } finally {
                            setTwoFactorBusy(false);
                          }
                        }}
                        leftIcon={<Shield className="h-4 w-4" />}
                      >
                        {twoFactorStatus.pending ? 'Restart Setup' : 'Enable 2FA'}
                      </Button>
                    )}
                  </div>

                  {showDisable2FA && twoFactorStatus?.enabled && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-4 space-y-2.5">
                      <p className="text-xs font-medium text-rose-900">
                        Enter a current 6-digit authenticator code to disable two-factor authentication.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={disableCode}
                          onChange={(event) => setDisableCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          inputMode="numeric"
                          placeholder="123456"
                          className="w-36 rounded-lg border border-rose-200 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-[0.25em] text-slate-900 outline-none focus:border-rose-500"
                        />
                        <Button
                          variant="danger"
                          className="!bg-rose-600 hover:!bg-rose-700"
                          isLoading={twoFactorBusy}
                          onClick={async () => {
                            if (!/^\d{6}$/.test(disableCode)) {
                              toast.error('Enter the 6-digit authenticator code');
                              return;
                            }
                            setTwoFactorBusy(true);
                            try {
                              await apiDelete('/auth/2fa/disable', { code: disableCode });
                              toast.success('Two-factor authentication disabled');
                              setDisableCode('');
                              setShowDisable2FA(false);
                              await loadTwoFactorStatus();
                            } catch (err: any) {
                              toast.error(err?.response?.data?.message || 'Failed to disable 2FA');
                            } finally {
                              setTwoFactorBusy(false);
                            }
                          }}
                        >
                          Confirm Disable
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Active Sessions */}
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Active Sessions</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Review browsers and devices currently signed into your account.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => void loadSessions()} disabled={sessionsLoading}>
                    Refresh
                  </Button>
                </div>
                <div className="p-5 sm:p-6">
                  {sessionsLoading ? (
                    <p className="text-xs text-slate-500">Loading active sessions…</p>
                  ) : sessionsError ? (
                    <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                      <span>Could not load active sessions.</span>
                      <Button variant="outline" size="sm" onClick={() => void loadSessions()}>Retry</Button>
                    </div>
                  ) : sessions.length === 0 ? (
                    <p className="text-xs text-slate-500">No active sessions found.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {sessions.map((s: any) => {
                        const DevIcon = deviceIcon(s.device || s.device_type || s.user_agent);
                        return (
                          <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/60">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                                <DevIcon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-slate-900">
                                  {s.device || s.device_info || s.user_agent || 'Unknown device'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  <span className="font-mono">{s.ip_address || 'IP unavailable'}</span>
                                  {' · '}
                                  Last active {new Date(s.last_active_at || s.last_activity_at || s.created_at).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={revokingSessionId !== null}
                              className="shrink-0 border-slate-200 text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                              onClick={async () => {
                                setRevokingSessionId(s.id);
                                try {
                                  await apiDelete(`/auth/sessions/${s.id}`);
                                  toast.success('Session revoked');
                                  await loadSessions();
                                } catch {
                                  toast.error('Failed to revoke session');
                                } finally {
                                  setRevokingSessionId(null);
                                }
                              }}
                            >
                              {revokingSessionId === s.id ? 'Revoking…' : 'Revoke'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Direct Shortcut to Account Deletion & Export */}
              <div className="flex flex-col gap-3 rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Data Export &amp; Account Deletion</p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Download your account archive or submit an OTP-verified account deactivation &amp; deletion request (30-day grace + 180-day recovery retention).
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => selectTab('account')}
                >
                  Open Account &amp; Data
                </Button>
              </div>
            </>
          )}

          {/* ======================= ECOSYSTEM OPTIONS ======================= */}
          {activeTab === 'customizations' && (
            <div className="space-y-5">
              {/* Luminous Brand-Matched Header Panel (replaces broken black/dark banner) */}
              <div className="flex flex-col gap-4 rounded-xl border border-blue-200/90 bg-gradient-to-r from-blue-50 via-white to-cyan-50/80 p-5 sm:flex-row sm:items-center sm:justify-between shadow-xs">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                    <Sliders className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold tracking-tight text-slate-900">
                        Ecosystem Customization Panel
                      </h2>
                      {hasUnsavedEcosystemChanges && (
                        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Unsaved changes
                        </span>
                      )}
                    </div>
                    <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600">
                      Configure sourcing scenario weights, refresh intervals, interactive GIS map layers, layout density, and workspace audio alerts.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    disabled={customSaving}
                    onClick={() => void resetCustomizations()}
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    className="border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    Reset Defaults
                  </Button>
                  <Button
                    isLoading={customSaving}
                    onClick={() => void saveCustomizations()}
                    className="!bg-blue-600 hover:!bg-blue-700 !text-white shadow-sm"
                  >
                    Apply Customizations
                  </Button>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Sourcing & SCM Pricing Engines */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600">
                      <Coins className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Sourcing &amp; SCM Pricing Engines</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Tune the illustrative sourcing scenario shown on blueprint detail pages.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-5 flex-1">
                    <div>
                      <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <Activity className="h-3.5 w-3.5 text-blue-600" />
                        Commodity Simulation Refresh Rate
                      </label>
                      <select
                        value={lmeRefresh}
                        onChange={(e) => setLmeRefresh(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      >
                        <option value="fast">Fast Tick Interval (4s Feed Simulation)</option>
                        <option value="normal">Normal Tick Interval (10s Balanced Feed)</option>
                        <option value="slow">Slow Tick Interval (30s Lazy Feed)</option>
                        <option value="frozen">Frozen Spot (No background ticking)</option>
                      </select>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Controls the optional illustrative commodity simulation in the BOM cost scenario. No live exchange feed is connected.
                      </p>
                    </div>

                    <div>
                      <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <Truck className="h-3.5 w-3.5 text-blue-600" />
                        Freight Corridor Logistics Index
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                        <button
                          type="button"
                          onClick={() => setFreightIndex('diesel')}
                          className={`rounded-md px-3 py-2 text-xs font-semibold transition-all ${
                            freightIndex === 'diesel'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Simulated Diesel-Base
                        </button>
                        <button
                          type="button"
                          onClick={() => setFreightIndex('constant')}
                          className={`rounded-md px-3 py-2 text-xs font-semibold transition-all ${
                            freightIndex === 'constant'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Constant Rates Index
                        </button>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Diesel-base applies the entered diesel adjustment to scenario freight estimates. Constant rates use base freight.
                      </p>
                    </div>

                    <div>
                      <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <ShieldAlert className="h-3.5 w-3.5 text-blue-600" />
                        Supplier Compliance Risk Weights
                      </label>
                      <select
                        value={riskWeight}
                        onChange={(e) => setRiskWeight(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      >
                        <option value="balanced">Balanced Sourcing Index (50% GST / 50% ESG)</option>
                        <option value="environmental">Environmental-First Scoring (70% ESG Rating)</option>
                        <option value="financial">Financial-First Integrity Index (70% GST Compliance)</option>
                      </select>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Weights the GST and ESG scores entered inside the BOM sourcing scenario.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                      <div>
                        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Webhook className="h-3.5 w-3.5 text-blue-600" />
                          Dispatch Webhooks
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {!webhookStatus?.configured
                            ? 'An operator must configure a webhook endpoint for this workspace.'
                            : !webhookStatus.canManage
                              ? 'A workspace administrator can manage webhook delivery.'
                              : 'Send event types only to the configured channel.'}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={webhookAlerts}
                        disabled={!webhookStatus?.configured || !webhookStatus.canManage}
                        onChange={setWebhookAlerts}
                        label="Enable webhook dispatch"
                      />
                    </div>
                  </div>
                </section>

                {/* Right Column: GIS Map + Procurement Approvals */}
                <div className="space-y-5">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                    <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
                        <Map className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Geo Commerce Map Settings</h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Refine mapping tile layers, default magnification, and marker performance.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 space-y-5">
                      <div>
                        <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          <Globe className="h-3.5 w-3.5 text-cyan-700" />
                          Visual GIS Theme Layer
                        </label>
                        <select
                          value={mapTheme}
                          onChange={(e) => setMapTheme(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                        >
                          <option value="standard">Standard Road Map (OpenStreetMap)</option>
                          <option value="topographic">Topographic &amp; Elevation Map</option>
                          <option value="streets">Infrastructure &amp; Street Map (Esri Streets)</option>
                          <option value="satellite">Satellite Terrain Map (Esri Imagery)</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          <Compass className="h-3.5 w-3.5 text-cyan-700" />
                          Default View Zoom Scale
                        </label>
                        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                          {(['focused', 'balanced', 'wide'] as const).map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() => setDefaultZoom(z)}
                              className={`rounded-md px-2 py-2 text-xs font-semibold capitalize transition-all ${
                                defaultZoom === z
                                  ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {z}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                        <div>
                          <p className="text-xs font-bold text-slate-900">Marker Point Clustering</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Group nearby suppliers and hubs under dynamic badges when zoomed out.
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={markerClustering}
                          onChange={setMarkerClustering}
                          label="Enable map marker clustering"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/70 via-white to-white p-5 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-600">
                          <Shield className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">Procurement Approvals</h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            Manage purchase order approval thresholds and multi-step reviewer policies across your organization.
                          </p>
                          <Link
                            href="/workspace/approvals"
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-50"
                          >
                            Open Approvals <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Workspace UI & UX Parameters */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs lg:col-span-2">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600">
                      <LayoutGrid className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Workspace UI &amp; UX Parameters</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Tailor layout spacing, transition motion, and subtle audio feedback across your workspace shell.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-5 md:grid-cols-3">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Dashboard Density
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                        <button
                          type="button"
                          onClick={() => setLayoutDensity('cozy')}
                          className={`rounded-md py-2 text-xs font-semibold transition-all ${
                            layoutDensity === 'cozy'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Cozy (Default)
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutDensity('compact')}
                          className={`rounded-md py-2 text-xs font-semibold transition-all ${
                            layoutDensity === 'compact'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Compact Desk
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Compact reduces panel padding to fit more rows on dense screens.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Micro-Animations
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                        <button
                          type="button"
                          onClick={() => setPageTransitions('fluid')}
                          className={`rounded-md py-2 text-xs font-semibold transition-all ${
                            pageTransitions === 'fluid'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Fluid Motion
                        </button>
                        <button
                          type="button"
                          onClick={() => setPageTransitions('instant')}
                          className={`rounded-md py-2 text-xs font-semibold transition-all ${
                            pageTransitions === 'instant'
                              ? 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Instant Swap
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Choose smooth panel motion or instant transitions for maximum speed.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Workspace Audio Feedback
                      </p>
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                          <Volume2 className="h-4 w-4 text-blue-600" />
                          Auditory Alert Ping
                        </span>
                        <ToggleSwitch
                          checked={soundAlerts}
                          onChange={setSoundAlerts}
                          label="Enable auditory alert ping"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Plays a subtle harmonic tone when new notifications arrive.
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ======================= ACCOUNT & DATA ======================= */}
          {activeTab === 'account' && <AccountPrivacyControls />}
        </div>
      </div>

      {/* 2FA Setup Modal */}
      {showTwoFactorModal && twoFactorData && (
        <Modal
          isOpen={showTwoFactorModal}
          onClose={() => void cancelTwoFactorSetup()}
          title="Two-Factor Authentication Setup"
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Scan the QR code with your authenticator app (Google Authenticator, Authy, 1Password…), then enter the 6-digit code to activate 2FA.
            </p>
            {twoFactorData.qrCode && (
              <div className="flex justify-center">
                <img
                  src={twoFactorData.qrCode}
                  alt="2FA QR Code"
                  className="rounded-lg border border-slate-200 bg-white p-2.5"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Or enter this secret manually:
              </label>
              <code className="block select-all break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs text-slate-800">
                {twoFactorData.secret}
              </code>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Authenticator Code</label>
              <input
                value={twoFactorCode}
                onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                placeholder="123456"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1 !bg-blue-600 hover:!bg-blue-700 !text-white"
                isLoading={twoFactorBusy}
                onClick={async () => {
                  if (!/^\d{6}$/.test(twoFactorCode)) {
                    toast.error('Enter the 6-digit authenticator code');
                    return;
                  }
                  setTwoFactorBusy(true);
                  try {
                    const result = await apiPost<{ verified: boolean }>('/auth/2fa/verify', {
                      code: twoFactorCode,
                    });
                    if (!result.verified) {
                      toast.error('That code is invalid or expired. Try the next one.');
                      return;
                    }
                    toast.success('Two-factor authentication enabled');
                    setShowTwoFactorModal(false);
                    setTwoFactorData(null);
                    setTwoFactorCode('');
                    await loadTwoFactorStatus();
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || 'Failed to verify 2FA code');
                  } finally {
                    setTwoFactorBusy(false);
                  }
                }}
              >
                Verify &amp; Enable
              </Button>
              <Button
                variant="outline"
                disabled={twoFactorBusy}
                onClick={() => void cancelTwoFactorSetup()}
              >
                Cancel Setup
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
