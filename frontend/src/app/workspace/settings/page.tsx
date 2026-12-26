'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  Bell,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Globe,
  LayoutGrid,
  Map,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sliders,
  Truck,
  Volume2,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { NotificationDevices } from '@/components/notification-devices';
import { NotificationQueuePanel } from '@/components/notification-queue-panel';
import { WorkspaceWebhookConfig, WorkspaceWebhookStatus } from '@/components/workspace-webhook-config';
import { NotificationTemplatesPanel } from '@/components/notification-templates-panel';
import { AccountPrivacyControls } from '@/components/account-privacy-controls';
import {
  BackupCodesCard,
  LoginSecurityActivityCard,
  SsoProvidersCard,
  TrustedDevicesCard,
} from '@/components/security-ecosystem-panels';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';

type SettingsTabId = 'notifications' | 'security' | 'customizations' | 'account';

const SETTINGS_TABS: Array<{ id: SettingsTabId; label: string }> = [
  { id: 'notifications', label: 'Notifications' },
  { id: 'security', label: 'Security' },
  { id: 'customizations', label: 'Ecosystem Options' },
  { id: 'account', label: 'Account & Data' },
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
  'saved_search_alert',
  'report_generated', 'operations_task_overdue', 'shipment_incident_overdue',
] as const;

const NOTIFICATION_ITEMS: Array<{
  key: (typeof NOTIFICATION_TYPE_KEYS)[number];
  label: string;
  desc: string;
}> = [
  { key: 'rfq_received', label: 'Sourcing Requests', desc: 'When a new sourcing request is available' },
  { key: 'quote_received', label: 'New Quotes', desc: 'When you receive new quotes' },
  { key: 'approval_required', label: 'Approval Requests', desc: 'When something needs your approval' },
  { key: 'po_created', label: 'Purchase Orders', desc: 'When a purchase order is created' },
  { key: 'inquiry_received', label: 'New Inquiries', desc: 'When a sourcing inquiry is received' },
  { key: 'po_received', label: 'Supplier Orders', desc: 'When your workspace receives a purchase order' },
  { key: 'marketplace_order', label: 'Marketplace Orders', desc: 'When a marketplace order is placed' },
  { key: 'operations_task_assigned', label: 'Task Assignments', desc: 'When a task is assigned to you' },
  { key: 'saved_search_alert', label: 'Discovery Alerts', desc: 'When new results enter your saved searches' },
  { key: 'report_generated', label: 'Scheduled Reports', desc: 'When a scheduled report snapshot is ready' },
  { key: 'operations_task_overdue', label: 'Overdue Tasks', desc: 'When an assigned operations task passes its deadline' },
  { key: 'shipment_incident_overdue', label: 'Overdue Shipment Incidents', desc: 'When an assigned shipment incident passes its deadline' },
];

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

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

  const selectTab = (tabId: string) => {
    const tab = (
      tabId === 'security' || tabId === 'customizations' || tabId === 'account'
        ? tabId
        : 'notifications'
    ) as SettingsTabId;
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`/workspace/settings?${params.toString()}`, { scroll: false });
  };

  // Notifications
  const [notificationEmail, setNotificationEmail] = useState<Record<string, boolean>>({});
  const [notificationInApp, setNotificationInApp] = useState<Record<string, boolean>>({});
  const [notificationInAppAll, setNotificationInAppAll] = useState(true);
  const [notificationLoaded, setNotificationLoaded] = useState(false);
  const [notificationsSaving, setNotificationsSaving] = useState(false);

  // Security
  const [sessions, setSessions] = useState<Array<{
    id: string;
    device?: string;
    device_info?: string;
    user_agent?: string;
    ip_address?: string;
    last_active_at?: string;
    last_activity_at?: string;
    created_at: string;
  }>>([]);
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
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Ecosystem options
  const [lmeRefresh, setLmeRefresh] = useState('fast');
  const [freightIndex, setFreightIndex] = useState('diesel');
  const [riskWeight, setRiskWeight] = useState('balanced');
  const [webhookAlerts, setWebhookAlerts] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<WorkspaceWebhookStatus | null>(null);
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
      const serverPrefs = await apiGet<Record<string, unknown>>('/private/settings/preferences');
      if (serverPrefs && Object.keys(serverPrefs).length > 0) {
        const next = {
          lmeRefresh: typeof serverPrefs.lmeRefresh === 'string' ? serverPrefs.lmeRefresh : 'fast',
          freightIndex: typeof serverPrefs.freightIndex === 'string' ? serverPrefs.freightIndex : 'diesel',
          riskWeight: typeof serverPrefs.riskWeight === 'string' ? serverPrefs.riskWeight : 'balanced',
          webhookAlerts: serverPrefs.webhookConsent === true,
          mapTheme: typeof serverPrefs.mapTheme === 'string' ? serverPrefs.mapTheme : 'standard',
          defaultZoom: typeof serverPrefs.defaultZoom === 'string' ? serverPrefs.defaultZoom : 'balanced',
          markerClustering: serverPrefs.markerClustering !== false,
          layoutDensity: typeof serverPrefs.layoutDensity === 'string' ? serverPrefs.layoutDensity : 'cozy',
          pageTransitions: typeof serverPrefs.pageTransitions === 'string' ? serverPrefs.pageTransitions : 'fluid',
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
    void apiGet<WorkspaceWebhookStatus>('/private/settings/webhook-status')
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
      toast.success('Workspace customization settings saved and synced.');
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
      toast.info('Customizations reset to default values.');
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
      const data = await apiGet<Array<{
        id: string;
        device?: string;
        device_info?: string;
        user_agent?: string;
        ip_address?: string;
        last_active_at?: string;
        last_activity_at?: string;
        created_at: string;
      }>>('/auth/sessions');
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
    apiGet<{
      email_enabled?: boolean;
      in_app_enabled?: boolean;
      per_type?: Record<string, { email?: boolean; in_app?: boolean }>;
    }>('/private/notifications/preferences')
      .then((prefs) => {
        if (cancelled) return;
        const perType = prefs?.per_type || {};
        const email: Record<string, boolean> = {};
        const inApp: Record<string, boolean> = {};
        for (const key of NOTIFICATION_TYPE_KEYS) {
          email[key] = prefs?.email_enabled === true &&
            (['saved_search_alert', 'report_generated', 'operations_task_overdue', 'shipment_incident_overdue'].includes(key) ? perType[key]?.email === true : perType[key]?.email !== false);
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

  const inputClass =
    'w-full px-3 py-2 rounded-md border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500';
  const selectClass =
    'w-full px-3 py-2 rounded-md border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500';
  const primaryBtnClass = '!bg-primary-600 hover:!bg-primary-700 !text-white';

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div>
        <h2 className="text-2xl font-bold text-text">Settings</h2>
        <p className="text-sm text-text-muted mt-1">
          Manage your account, notifications and workspace preferences
        </p>
      </div>

      <Tabs tabs={SETTINGS_TABS} activeTab={activeTab} onChange={selectTab} />

      {activeTab === 'notifications' && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
            <div>
              <CardTitle>Notification Preferences</CardTitle>
              <p className="text-xs text-text-muted mt-0.5">
                Choose which workspace alerts you receive by email and in-app.
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-7 pr-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              <span className="w-14 text-center">Email</span>
              <span className="w-14 text-center">In-app</span>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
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
                toast.success('Preferences saved');
              } catch (error) {
                toast.error(apiErrorMessage(error, 'Failed to save preferences'));
              } finally {
                setNotificationsSaving(false);
              }
            }}
            className="mt-1"
          >
            {NOTIFICATION_ITEMS.map((n) => (
              <div
                key={n.key}
                className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-border"
              >
                <div>
                  <p className="text-sm font-medium text-text">{n.label}</p>
                  <p className="text-xs text-text-muted">{n.desc}</p>
                </div>
                <div className="flex items-center gap-7 pr-1 text-xs text-text-muted">
                  <label className="w-14 flex items-center justify-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name={`${n.key}_email`}
                      checked={notificationEmail[n.key] === true}
                      onChange={(e) =>
                        setNotificationEmail((prev) => ({ ...prev, [n.key]: e.target.checked }))
                      }
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                    <span className="sm:hidden">Email</span>
                  </label>
                  <label className="w-14 flex items-center justify-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name={`${n.key}_in_app`}
                      checked={notificationInApp[n.key] !== false}
                      onChange={(e) =>
                        setNotificationInApp((prev) => ({ ...prev, [n.key]: e.target.checked }))
                      }
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 accent-blue-600 cursor-pointer"
                    />
                    <span className="sm:hidden">In-app</span>
                  </label>
                </div>
              </div>
            ))}

            <label className="flex items-center justify-between gap-4 py-3.5 border-b border-border cursor-pointer">
              <div>
                <p className="text-sm font-medium text-text">In-App Notifications</p>
                <p className="text-xs text-text-muted">Show workspace broadcasts in the app</p>
              </div>
              <input
                type="checkbox"
                name="in_app_all"
                checked={notificationInAppAll}
                onChange={(e) => setNotificationInAppAll(e.target.checked)}
                className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 mr-5 accent-blue-600 cursor-pointer"
              />
            </label>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-text-muted">
                Email alerts require a verified account email and a configured delivery provider.
              </p>
              <Button type="submit" isLoading={notificationsSaving} className={primaryBtnClass}>
                Save Preferences
              </Button>
            </div>
          </form>

          <NotificationDevices />
          <NotificationQueuePanel />
          <NotificationTemplatesPanel />
        </Card>
      )}

      {activeTab === 'security' && (
        <div className="space-y-6">
          <Card>
            <CardTitle>Change Password</CardTitle>
            <p className="text-xs text-text-muted mt-0.5">
              Use at least 8 characters with uppercase, lowercase, and a number.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const fd = new FormData(form);
                const current_password = String(fd.get('current_password') || '');
                const new_password = String(fd.get('new_password') || '');
                const confirm_password = String(fd.get('confirm_password') || '');
                if (new_password !== confirm_password) {
                  toast.error('Passwords do not match');
                  return;
                }
                setPasswordBusy(true);
                try {
                  await apiPost('/auth/change-password', {
                    current_password,
                    new_password,
                    confirm_password,
                  });
                  form.reset();
                  toast.success('Password changed');
                } catch (error) {
                  toast.error(apiErrorMessage(error, 'Failed to change password'));
                } finally {
                  setPasswordBusy(false);
                }
              }}
              className="space-y-4 mt-4 max-w-2xl"
            >
              <div>
                <label className="block text-xs font-semibold text-text mb-1.5">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    name="current_password"
                    required
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-light hover:text-text"
                    aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1.5">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      name="new_password"
                      required
                      minLength={8}
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-light hover:text-text"
                      aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text mb-1.5">Confirm New Password</label>
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    name="confirm_password"
                    required
                    minLength={8}
                    className={inputClass}
                  />
                </div>
              </div>
              <Button type="submit" isLoading={passwordBusy} className={primaryBtnClass}>
                Update Password
              </Button>
            </form>
          </Card>

          <Card>
            <CardTitle>Two-Factor Authentication</CardTitle>
            <div className="mt-3 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-text-muted">
                    Add an extra layer of security to your account for logins and account deletion requests.
                  </p>
                  {twoFactorStatus?.enabled && (
                    <p className="mt-1 text-xs font-semibold text-success-700">
                      Enabled
                      {twoFactorStatus.enabled_at
                        ? ` since ${new Date(twoFactorStatus.enabled_at).toLocaleDateString()}`
                        : ''}
                    </p>
                  )}
                  {twoFactorStatus?.pending && !twoFactorStatus.enabled && (
                    <p className="mt-1 text-xs font-semibold text-warning-700">
                      Setup started — confirm a code to finish enabling.
                    </p>
                  )}
                </div>
                {twoFactorLoading ? (
                  <p className="text-xs text-text-muted">Loading 2FA status…</p>
                ) : twoFactorError || !twoFactorStatus ? (
                  <div role="alert" className="flex items-center gap-2">
                    <p className="text-xs text-danger-700">Could not load 2FA status.</p>
                    <Button variant="outline" size="sm" onClick={() => void loadTwoFactorStatus()}>
                      Retry
                    </Button>
                  </div>
                ) : twoFactorStatus.enabled ? (
                  <Button
                    variant="outline"
                    onClick={() => setShowDisable2FA((value) => !value)}
                    leftIcon={<ShieldAlert className="w-4 h-4" />}
                  >
                    Disable 2FA
                  </Button>
                ) : (
                  <Button
                    isLoading={twoFactorBusy}
                    className={primaryBtnClass}
                    onClick={async () => {
                      setTwoFactorBusy(true);
                      try {
                        const data = await apiPost<{ secret: string; qrCode: string }>('/auth/2fa/setup', {});
                        setTwoFactorData(data);
                        setTwoFactorCode('');
                        setShowTwoFactorModal(true);
                      } catch (err) {
                        toast.error(apiErrorMessage(err, 'Failed to start 2FA setup'));
                      } finally {
                        setTwoFactorBusy(false);
                      }
                    }}
                    leftIcon={<Shield className="w-4 h-4" />}
                  >
                    {twoFactorStatus.pending ? 'Restart setup' : 'Enable 2FA'}
                  </Button>
                )}
              </div>

              {showDisable2FA && twoFactorStatus?.enabled && (
                <div className="rounded-md border border-danger-200 bg-danger-50/40 p-3 space-y-2 max-w-md">
                  <p className="text-xs text-text-muted">
                    Enter a current authenticator code to disable two-factor authentication.
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={disableCode}
                      onChange={(event) => setDisableCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      inputMode="numeric"
                      placeholder="123456"
                      className="w-32 px-3 py-2 rounded-md border border-border bg-white text-sm font-mono tracking-widest"
                    />
                    <Button
                      variant="danger"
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
                        } catch (err) {
                          toast.error(apiErrorMessage(err, 'Failed to disable 2FA'));
                        } finally {
                          setTwoFactorBusy(false);
                        }
                      }}
                    >
                      Confirm disable
                    </Button>
                  </div>
                </div>
              )}

              {showTwoFactorModal && twoFactorData && (
                <Modal
                  isOpen={showTwoFactorModal}
                  onClose={() => void cancelTwoFactorSetup()}
                  title="Two-Factor Authentication Setup"
                >
                  <div className="space-y-4">
                    <p className="text-sm text-text-muted">
                      Scan the QR code with your authenticator app (Google Authenticator, Authy, 1Password…), then enter the 6-digit code to activate 2FA.
                    </p>
                    {twoFactorData.qrCode && (
                      <div className="flex justify-center">
                        <img src={twoFactorData.qrCode} alt="2FA QR Code" className="border border-border rounded-md p-2 bg-white" />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-text mb-1">Or enter this secret manually:</label>
                      <code className="block p-2 rounded-md bg-surface-muted border border-border text-xs font-mono break-all select-all">
                        {twoFactorData.secret}
                      </code>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text mb-1">Authenticator code</label>
                      <input
                        value={twoFactorCode}
                        onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        placeholder="123456"
                        className="w-full px-3 py-2 rounded-md border border-border bg-white text-sm font-mono tracking-widest"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        className={`flex-1 ${primaryBtnClass}`}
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
                          } catch (err) {
                            toast.error(apiErrorMessage(err, 'Failed to verify 2FA code'));
                          } finally {
                            setTwoFactorBusy(false);
                          }
                        }}
                      >
                        Verify &amp; Enable
                      </Button>
                      <Button variant="outline" disabled={twoFactorBusy} onClick={() => void cancelTwoFactorSetup()}>
                        Cancel setup
                      </Button>
                    </div>
                  </div>
                </Modal>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Active Sessions</CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (!window.confirm('Sign out of all active sessions on every device?')) return;
                    try {
                      await apiPost('/auth/logout-all', {});
                      toast.success('All sessions signed out');
                      await loadSessions();
                    } catch (error) {
                      toast.error(apiErrorMessage(error, 'Failed to sign out all sessions'));
                    }
                  }}
                >
                  Sign out all devices
                </Button>
                <Button variant="outline" size="sm" onClick={() => void loadSessions()} disabled={sessionsLoading}>
                  Refresh
                </Button>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              <p className="text-sm text-text-muted">Manage devices where you&apos;re logged in.</p>
              {sessionsLoading ? (
                <p className="text-xs text-text-muted">Loading sessions…</p>
              ) : sessionsError ? (
                <div role="alert" className="flex items-center gap-2">
                  <p className="text-xs text-danger-700">Could not load active sessions.</p>
                  <Button variant="outline" size="sm" onClick={() => void loadSessions()}>
                    Retry
                  </Button>
                </div>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-text-muted">No active sessions found.</p>
              ) : (
                sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 border-b border-border last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text">
                        {s.device || s.device_info || s.user_agent || 'Unknown device'}
                      </p>
                      <p className="text-xs text-text-muted">
                        {s.ip_address || 'IP unavailable'} • Last active:{' '}
                        {new Date(s.last_active_at || s.last_activity_at || s.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={revokingSessionId !== null}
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
                ))
              )}
            </div>
          </Card>

          <BackupCodesCard />
          <TrustedDevicesCard />
          <LoginSecurityActivityCard />
          <SsoProvidersCard />

          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle>Data Export &amp; Account Deletion</CardTitle>
              <p className="text-xs text-text-muted mt-1">
                Download your account archive or submit an OTP-verified deactivation and deletion request.
              </p>
            </div>
            <Button variant="outline" onClick={() => selectTab('account')}>
              Manage Account &amp; Data
            </Button>
          </Card>
        </div>
      )}

      {activeTab === 'customizations' && (
        <div className="space-y-6">
          {/* Clean light panel matching all other workspace pages (no black/dark banner) */}
          <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-primary-200 bg-primary-50/40">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Sliders className="w-4 h-4 text-primary-600" />
                <CardTitle>Ecosystem Customization Panel</CardTitle>
                {hasUnsavedEcosystemChanges && (
                  <span className="border border-warning-200 bg-warning-50 px-2 py-0.5 text-[10px] font-semibold text-warning-700">
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted mt-1 max-w-2xl">
                Configure sourcing scenario weights, index refresh intervals, interactive GIS layers, layout density, and alert audio across IndNet workspace views.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                disabled={customSaving}
                onClick={() => void resetCustomizations()}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Reset Defaults
              </Button>
              <Button
                size="sm"
                isLoading={customSaving}
                onClick={() => void saveCustomizations()}
                className={primaryBtnClass}
              >
                Apply Customizations
              </Button>
            </div>
          </Card>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardTitle className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-primary-600" />
                Sourcing &amp; SCM Pricing Engines
              </CardTitle>
              <p className="text-xs text-text-muted mt-0.5">
                Configure the illustrative sourcing scenario on blueprint detail pages.
              </p>

              <div className="space-y-5 mt-5">
                <div>
                  <label className="text-xs font-semibold text-text uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-primary-600" />
                    Commodity Simulation Refresh Rate
                  </label>
                  <select value={lmeRefresh} onChange={(e) => setLmeRefresh(e.target.value)} className={selectClass}>
                    <option value="fast">Fast Tick Interval (4s Feed Simulation)</option>
                    <option value="normal">Normal Tick Interval (10s Balanced Feed)</option>
                    <option value="slow">Slow Tick Interval (30s Lazy Feed)</option>
                    <option value="frozen">Frozen Spot (No background ticking)</option>
                  </select>
                  <p className="text-[11px] text-text-muted mt-1">
                    Controls the optional illustrative commodity simulation in the BOM cost scenario. No exchange feed is connected.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-text uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-primary-600" />
                    Freight Corridor Logistics Index
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-muted border border-border rounded-md">
                    <button
                      type="button"
                      onClick={() => setFreightIndex('diesel')}
                      className={`py-2 px-3 text-xs font-semibold rounded-sm text-center transition-all ${
                        freightIndex === 'diesel'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Simulated Diesel-Base
                    </button>
                    <button
                      type="button"
                      onClick={() => setFreightIndex('constant')}
                      className={`py-2 px-3 text-xs font-semibold rounded-sm text-center transition-all ${
                        freightIndex === 'constant'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Constant Rates Index
                    </button>
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">
                    Diesel-base applies the entered diesel adjustment to the scenario freight estimate. Constant rates use base freight.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-text uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-primary-600" />
                    Supplier Compliance Risk Weights
                  </label>
                  <select value={riskWeight} onChange={(e) => setRiskWeight(e.target.value)} className={selectClass}>
                    <option value="balanced">Balanced Sourcing Index (50% GST / 50% ESG)</option>
                    <option value="environmental">Environmental-First Scoring (70% ESG Rating)</option>
                    <option value="financial">Financial-First Integrity Index (70% GST Compliance)</option>
                  </select>
                  <p className="text-[11px] text-text-muted mt-1">
                    Weights the GST and ESG scores entered in the BOM sourcing scenario.
                  </p>
                </div>

                <label className="flex items-center justify-between gap-4 pt-3 border-t border-border cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-text flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-primary-600" />
                      Dispatch webhooks
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {!webhookStatus?.configured
                        ? 'Configure a webhook endpoint to enable delivery.'
                        : !webhookStatus.canManage
                          ? 'A workspace administrator can manage delivery.'
                          : 'Send event types only to the configured channel.'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={webhookAlerts}
                    disabled={!webhookStatus?.configured || !webhookStatus.canManage}
                    onChange={(e) => setWebhookAlerts(e.target.checked)}
                    className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 accent-blue-600 shrink-0"
                  />
                </label>
                <WorkspaceWebhookConfig status={webhookStatus} onChange={setWebhookStatus} />
              </div>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardTitle className="flex items-center gap-2">
                  <Map className="w-4 h-4 text-primary-600" />
                  Geo Commerce Map Settings
                </CardTitle>
                <p className="text-xs text-text-muted mt-0.5">
                  Refine visual mapping tiles, interaction speed, and default scale factors.
                </p>

                <div className="space-y-5 mt-5">
                  <div>
                    <label className="text-xs font-semibold text-text uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-primary-600" />
                      Visual GIS Theme Layer
                    </label>
                    <select value={mapTheme} onChange={(e) => setMapTheme(e.target.value)} className={selectClass}>
                      <option value="standard">Standard Road Map (OpenStreetMap)</option>
                      <option value="topographic">Topographic &amp; Elevation Map</option>
                      <option value="streets">Infrastructure &amp; Street Map (Esri Streets)</option>
                      <option value="satellite">Satellite Terrain Map (Esri World Imagery)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-text uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-primary-600" />
                      Default view zoom scale
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-surface-muted border border-border rounded-md">
                      {(['focused', 'balanced', 'wide'] as const).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setDefaultZoom(z)}
                          className={`py-2 px-1 text-xs font-semibold rounded-sm text-center capitalize transition-all ${
                            defaultZoom === z
                              ? 'bg-white text-primary-700 border border-primary-200'
                              : 'text-text-muted hover:text-text'
                          }`}
                        >
                          {z}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-4 pt-3 border-t border-border cursor-pointer">
                    <div>
                      <span className="text-xs font-semibold text-text flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-primary-600" />
                        Marker Point Clustering
                      </span>
                      <span className="block text-[11px] text-text-muted mt-0.5">
                        Cluster adjacent location dots under dynamic badges when zoomed out.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={markerClustering}
                      onChange={(e) => setMarkerClustering(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 accent-blue-600 shrink-0"
                    />
                  </label>
                </div>
              </Card>

              <Card className="space-y-2.5">
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-primary-600" />
                  Procurement approvals
                </CardTitle>
                <p className="text-sm text-text-muted">
                  Manage purchase order approval policies in the approvals workspace. Policies apply to the organization.
                </p>
                <Link href="/workspace/approvals" className="inline-block text-sm font-semibold text-primary-700 hover:underline">
                  Open approvals
                </Link>
              </Card>
            </div>

            <Card className="lg:col-span-2">
              <CardTitle className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-primary-600" />
                Workspace UI &amp; UX Parameters
              </CardTitle>
              <p className="text-xs text-text-muted mt-0.5">
                Configure application density, transitions, and notification audio feedback.
              </p>

              <div className="grid md:grid-cols-3 gap-6 mt-5">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-text uppercase tracking-wider">Dashboard Density</span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-muted border border-border rounded-md">
                    <button
                      type="button"
                      onClick={() => setLayoutDensity('cozy')}
                      className={`py-1.5 text-xs font-semibold rounded-sm text-center transition-all ${
                        layoutDensity === 'cozy'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Cozy (Default)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutDensity('compact')}
                      className={`py-1.5 text-xs font-semibold rounded-sm text-center transition-all ${
                        layoutDensity === 'compact'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Compact Desk
                    </button>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Compact reduces workspace panel paddings for dense matrix views.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-text uppercase tracking-wider">Micro-Animations</span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-muted border border-border rounded-md">
                    <button
                      type="button"
                      onClick={() => setPageTransitions('fluid')}
                      className={`py-1.5 text-xs font-semibold rounded-sm text-center transition-all ${
                        pageTransitions === 'fluid'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Fluid Motion
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageTransitions('instant')}
                      className={`py-1.5 text-xs font-semibold rounded-sm text-center transition-all ${
                        pageTransitions === 'instant'
                          ? 'bg-white text-primary-700 border border-primary-200'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Instant Swap
                    </button>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Choose smooth motion transitions or instant panel updates.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-text uppercase tracking-wider">Workspace Audio Feedback</span>
                  <label className="flex items-center justify-between p-2.5 bg-surface-muted border border-border rounded-md cursor-pointer">
                    <span className="text-xs font-semibold text-text flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-primary-600" />
                      Auditory Alert Ping
                    </span>
                    <input
                      type="checkbox"
                      checked={soundAlerts}
                      onChange={(e) => setSoundAlerts(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4 accent-blue-600 shrink-0"
                    />
                  </label>
                  <p className="text-[11px] text-text-muted">
                    Plays a subtle sound when new notifications arrive.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'account' && <AccountPrivacyControls />}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-14 w-64 animate-pulse rounded-md bg-slate-100" />
          <div className="h-10 w-full animate-pulse border-b border-border bg-slate-50" />
          <div className="h-80 w-full animate-pulse rounded-md border border-slate-200 bg-white" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
