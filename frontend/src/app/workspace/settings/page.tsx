'use client';

import { NotificationDevices } from '@/components/notification-devices';
import { NotificationQueuePanel } from '@/components/notification-queue-panel';
import { AccountPrivacyControls } from '@/components/account-privacy-controls';

import React, { useEffect, useState } from 'react';
import { Bell, Shield, Sliders, Eye, Volume2, RotateCcw, Compass, Map, ShieldAlert, Globe, Activity, Truck, Coins, LayoutGrid, Users } from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const settingsTabs = [
  { id: 'notifications', label: 'Notifications' },
  { id: 'security', label: 'Security' },
  { id: 'customizations', label: 'Ecosystem Options' },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('notifications');

  // Per-type notification preferences. They are loaded from the server so a
  // member who turned an alert off does not see it silently switched back on
  // (and re-enabled by the next save).
  const notificationTypeKeys = [
    'rfq_received',
    'quote_received',
    'approval_required',
    'po_created',
    'inquiry_received',
    'po_received',
    'marketplace_order',
    'operations_task_assigned',
  ] as const;
  const [notificationEmail, setNotificationEmail] = useState<Record<string, boolean>>({});
  const [notificationInApp, setNotificationInApp] = useState<Record<string, boolean>>({});
  const [notificationInAppAll, setNotificationInAppAll] = useState(true);
  const [notificationLoaded, setNotificationLoaded] = useState(false);

  const [sessions, setSessions] = useState<any[]>([]);

  // 2FA State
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

  // Advanced Workspace Sourcing & Geo Commerce Customizations
  const [lmeRefresh, setLmeRefresh] = useState('fast');
  const [freightIndex, setFreightIndex] = useState('diesel');
  const [riskWeight, setRiskWeight] = useState('balanced');
  const [webhookAlerts, setWebhookAlerts] = useState(true);
  const [mapTheme, setMapTheme] = useState('standard');
  const [defaultZoom, setDefaultZoom] = useState('balanced');
  const [markerClustering, setMarkerClustering] = useState(true);
  const [layoutDensity, setLayoutDensity] = useState('cozy');
  const [pageTransitions, setPageTransitions] = useState('fluid');
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [approvalsLimit, setApprovalsLimit] = useState(100000);
  const [approvalsStrict, setApprovalsStrict] = useState(false);

  const loadConfig = async () => {
    try {
      const serverPrefs = await apiGet<Record<string, any>>('/private/settings/preferences');
      if (serverPrefs && Object.keys(serverPrefs).length > 0) {
        setLmeRefresh(serverPrefs.lmeRefresh || 'fast');
        setFreightIndex(serverPrefs.freightIndex || 'diesel');
        setRiskWeight(serverPrefs.riskWeight || 'balanced');
        setWebhookAlerts(serverPrefs.webhookAlerts !== false);
        setMapTheme(serverPrefs.mapTheme || 'standard');
        setDefaultZoom(serverPrefs.defaultZoom || 'balanced');
        setMarkerClustering(serverPrefs.markerClustering !== false);
        setLayoutDensity(serverPrefs.layoutDensity || 'cozy');
        setPageTransitions(serverPrefs.pageTransitions || 'fluid');
        setSoundAlerts(serverPrefs.soundAlerts !== false);
        setApprovalsLimit(Number(serverPrefs.approvalsLimit || 100000));
        setApprovalsStrict(serverPrefs.approvalsStrict === true);
        return;
      }
    } catch {
      // Fall back to localStorage
    }

    if (typeof window !== 'undefined') {
      setLmeRefresh(localStorage.getItem('indnet_lme_refresh') || 'fast');
      setFreightIndex(localStorage.getItem('indnet_freight_index') || 'diesel');
      setRiskWeight(localStorage.getItem('indnet_risk_weight') || 'balanced');
      setWebhookAlerts(localStorage.getItem('indnet_webhook_alerts') !== 'false');
      setMapTheme(localStorage.getItem('indnet_map_theme') || 'standard');
      setDefaultZoom(localStorage.getItem('indnet_default_zoom') || 'balanced');
      setMarkerClustering(localStorage.getItem('indnet_marker_clustering') !== 'false');
      setLayoutDensity(localStorage.getItem('indnet_layout_density') || 'cozy');
      setPageTransitions(localStorage.getItem('indnet_page_transitions') || 'fluid');
      setSoundAlerts(localStorage.getItem('indnet_sound_alerts') !== 'false');
      setApprovalsLimit(Number(localStorage.getItem('indnet_approvals_limit') || 100000));
      setApprovalsStrict(localStorage.getItem('indnet_approvals_strict') === 'true');
    }
  };

  useEffect(() => {
    loadConfig();

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset) {
        setLmeRefresh('fast');
        setFreightIndex('diesel');
        setRiskWeight('balanced');
        setWebhookAlerts(true);
        setMapTheme('standard');
        setDefaultZoom('balanced');
        setMarkerClustering(true);
        setLayoutDensity('cozy');
        setPageTransitions('fluid');
        setSoundAlerts(true);
        setApprovalsLimit(100000);
        setApprovalsStrict(false);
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
          case 'approvalsLimit': setApprovalsLimit(Number(value)); break;
          case 'approvalsStrict': setApprovalsStrict(value === 'true' || value === true); break;
          default: break;
        }
      } else {
        loadConfig();
      }
    };

    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  const saveCustomizations = async () => {
    const prefs = {
      lmeRefresh, freightIndex, riskWeight, webhookAlerts, mapTheme,
      defaultZoom, markerClustering, layoutDensity, pageTransitions,
      soundAlerts, approvalsLimit, approvalsStrict,
    };

    try {
      await apiPost('/private/settings/preferences', prefs);
    } catch {
      // Server save is best-effort
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('indnet_lme_refresh', lmeRefresh);
      localStorage.setItem('indnet_freight_index', freightIndex);
      localStorage.setItem('indnet_risk_weight', riskWeight);
      localStorage.setItem('indnet_webhook_alerts', String(webhookAlerts));
      localStorage.setItem('indnet_map_theme', mapTheme);
      localStorage.setItem('indnet_default_zoom', defaultZoom);
      localStorage.setItem('indnet_marker_clustering', String(markerClustering));
      localStorage.setItem('indnet_layout_density', layoutDensity);
      localStorage.setItem('indnet_page_transitions', pageTransitions);
      localStorage.setItem('indnet_sound_alerts', String(soundAlerts));
      localStorage.setItem('indnet_approvals_limit', String(approvalsLimit));
      localStorage.setItem('indnet_approvals_strict', String(approvalsStrict));

      // Dispatch ecosystem updates
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'lmeRefresh', value: lmeRefresh } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'freightIndex', value: freightIndex } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'riskWeight', value: riskWeight } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'webhookAlerts', value: webhookAlerts } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'mapTheme', value: mapTheme } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'defaultZoom', value: defaultZoom } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'markerClustering', value: markerClustering } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'layoutDensity', value: layoutDensity } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'pageTransitions', value: pageTransitions } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'soundAlerts', value: soundAlerts } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'approvalsLimit', value: approvalsLimit } }));
      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { key: 'approvalsStrict', value: approvalsStrict } }));
    }

    toast.success('Workspace customization settings saved and synced successfully!');
  };

  const resetCustomizations = () => {
    setLmeRefresh('fast');
    setFreightIndex('diesel');
    setRiskWeight('balanced');
    setWebhookAlerts(true);
    setMapTheme('standard');
    setDefaultZoom('balanced');
    setMarkerClustering(true);
    setLayoutDensity('cozy');
    setPageTransitions('fluid');
    setSoundAlerts(true);
    setApprovalsLimit(100000);
    setApprovalsStrict(false);

    if (typeof window !== 'undefined') {
      localStorage.setItem('indnet_lme_refresh', 'fast');
      localStorage.setItem('indnet_freight_index', 'diesel');
      localStorage.setItem('indnet_risk_weight', 'balanced');
      localStorage.setItem('indnet_webhook_alerts', 'true');
      localStorage.setItem('indnet_map_theme', 'standard');
      localStorage.setItem('indnet_default_zoom', 'balanced');
      localStorage.setItem('indnet_marker_clustering', 'true');
      localStorage.setItem('indnet_layout_density', 'cozy');
      localStorage.setItem('indnet_page_transitions', 'fluid');
      localStorage.setItem('indnet_sound_alerts', 'true');
      localStorage.setItem('indnet_approvals_limit', '100000');
      localStorage.setItem('indnet_approvals_strict', 'false');

      window.dispatchEvent(new CustomEvent('indnet-ecosystem-update', { detail: { reset: true } }));
    }
    toast.info('Customizations reset to default values.');
  };


  const loadTwoFactorStatus = async () => {
    try {
      const status = await apiGet<{
        enabled: boolean;
        pending: boolean;
        enabled_at?: string | null;
      }>('/auth/2fa/status');
      setTwoFactorStatus(status);
    } catch {
      setTwoFactorStatus(null);
    }
  };

  const loadSessions = async () => {
    try { const data = await apiGet<any[]>('/auth/sessions'); setSessions(data); }
    catch { setSessions([]); }
  };
  useEffect(() => {
    if (activeTab === 'security') {
      loadSessions();
      loadTwoFactorStatus();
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
        for (const key of notificationTypeKeys) {
          email[key] = prefs?.email_enabled === true && perType[key]?.email !== false;
          inApp[key] = perType[key]?.in_app !== false;
        }
        setNotificationEmail(email);
        setNotificationInApp(inApp);
        setNotificationInAppAll(prefs?.in_app_enabled !== false);
        setNotificationLoaded(true);
      })
      .catch(() => {
        // Email stays off until preferences can be loaded and explicitly saved.
        if (!cancelled) setNotificationLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, notificationLoaded]);


  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div>
        <h2 className="text-2xl font-bold text-text">Settings</h2>
        <p className="text-sm text-text-muted mt-1">Manage your account, notifications and preferences</p>
      </div>

      <Tabs tabs={settingsTabs} activeTab={activeTab} onChange={setActiveTab} />



      {activeTab === 'notifications' && (
        <Card>
          <CardTitle>Notification Preferences</CardTitle>
          <form onSubmit={async (e) => {
            e.preventDefault();
                    try { await apiPut('/private/notifications/preferences', {
                      email_enabled: notificationTypeKeys.some((key) => notificationEmail[key] === true),
                      in_app_enabled: notificationInAppAll,
                      per_type: Object.fromEntries(notificationTypeKeys.map((key) => [key, {
                        email: notificationEmail[key] === true,
                        in_app: notificationInApp[key] !== false,
                      }])),
                    });
                      toast.success('Preferences saved'); }
                    catch { toast.error('Failed to save preferences'); }
          }} className="space-y-4 mt-4">
            {[
              { key: 'rfq_received', label: 'Sourcing Requests', desc: 'When a new sourcing request is available' },
              { key: 'quote_received', label: 'New Quotes', desc: 'When you receive new quotes' },
              { key: 'approval_required', label: 'Approval Requests', desc: 'When something needs your approval' },
              { key: 'po_created', label: 'Purchase Orders', desc: 'When a purchase order is created' },
              { key: 'inquiry_received', label: 'New Inquiries', desc: 'When a sourcing inquiry is received' },
              { key: 'po_received', label: 'Supplier Orders', desc: 'When your workspace receives a purchase order' },
              { key: 'marketplace_order', label: 'Marketplace Orders', desc: 'When a marketplace order is placed' },
              { key: 'operations_task_assigned', label: 'Task Assignments', desc: 'When a task is assigned to you' },
            ].map((n) => (
              <div key={n.key} className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-border last:border-0">
                <div>
                  <p className="text-sm font-medium text-text">{n.label}</p>
                  <p className="text-xs text-text-muted">{n.desc}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-text-muted">
                  <label className="flex items-center gap-2"><input type="checkbox" name={`${n.key}_email`}
                    checked={notificationEmail[n.key] === true}
                    onChange={(e) => setNotificationEmail((prev) => ({ ...prev, [n.key]: e.target.checked }))}
                    className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4" /> Email</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name={`${n.key}_in_app`}
                    checked={notificationInApp[n.key] !== false}
                    onChange={(e) => setNotificationInApp((prev) => ({ ...prev, [n.key]: e.target.checked }))}
                    className="rounded border-border text-primary-600 focus:ring-primary-500 w-4 h-4" /> In-app</label>
                </div>
              </div>
            ))}
            <label className="flex items-center justify-between py-3 border-b border-border last:border-0">
              <div>
                <p className="text-sm font-medium text-text">In-App Notifications</p>
                <p className="text-xs text-text-muted">Show workspace broadcasts in the app</p>
              </div>
              <input type="checkbox" name="in_app_all"
                checked={notificationInAppAll}
                onChange={(e) => setNotificationInAppAll(e.target.checked)}
                className="rounded border-border text-primary-600 focus:ring-primary-500 w-5 h-5" />
            </label>
            <Button type="submit">Save Preferences</Button>
            <p className="text-xs text-text-muted">Email alerts require a verified account email and a configured delivery provider.</p>
          </form>
          <NotificationDevices />
          <NotificationQueuePanel />
        </Card>
      )}

      {activeTab === 'security' && (
        <div className="space-y-6">
          <AccountPrivacyControls />
          <Card>
            <CardTitle>Change Password</CardTitle>
            <form onSubmit={async (e) => {
              e.preventDefault(); const fd = new FormData(e.currentTarget);
              const current_password = fd.get('current_password') as string;
              const new_password = fd.get('new_password') as string;
              const confirm_password = fd.get('confirm_password') as string;
              if (new_password !== confirm_password) { toast.error('Passwords do not match'); return; }
              try { await apiPost('/auth/change-password', { current_password, new_password, confirm_password });
                toast.success('Password changed'); e.currentTarget.reset(); }
              catch { toast.error('Failed to change password'); }
            }} className="space-y-4 mt-4">
              <div>
                <label className="block text-sm font-medium text-text mb-1">Current Password</label>
                <input type="password" name="current_password" required
                  className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text mb-1">New Password</label>
                <input type="password" name="new_password" required minLength={8}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text mb-1">Confirm New Password</label>
                <input type="password" name="confirm_password" required minLength={8}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" />
              </div>
              <Button type="submit">Update Password</Button>
            </form>
          </Card>
          <Card>
            <CardTitle>Two-Factor Authentication</CardTitle>
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-text-muted">
                    Add an extra layer of security to your account.
                  </p>
                  {twoFactorStatus?.enabled && (
                    <p className="mt-1 text-xs font-semibold text-success-700">
                      Enabled{twoFactorStatus.enabled_at ? ` since ${new Date(twoFactorStatus.enabled_at).toLocaleDateString()}` : ''}
                    </p>
                  )}
                  {twoFactorStatus?.pending && !twoFactorStatus.enabled && (
                    <p className="mt-1 text-xs font-semibold text-warning-700">
                      Setup started — confirm a code to finish enabling.
                    </p>
                  )}
                </div>
                {twoFactorStatus?.enabled ? (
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
                    leftIcon={<Shield className="w-4 h-4" />}
                  >
                    {twoFactorStatus?.pending ? 'Restart setup' : 'Enable 2FA'}
                  </Button>
                )}
              </div>

              {showDisable2FA && twoFactorStatus?.enabled && (
                <div className="border border-danger-200 bg-danger-50/40 p-3 space-y-2">
                  <p className="text-xs text-text-muted">
                    Enter a current authenticator code to disable two-factor authentication.
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={disableCode}
                      onChange={(event) => setDisableCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      inputMode="numeric"
                      placeholder="123456"
                      className="w-32 px-3 py-2 border border-border bg-white text-sm font-mono tracking-widest"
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
                        } catch (err: any) {
                          toast.error(err?.response?.data?.message || 'Failed to disable 2FA');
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
                  onClose={() => setShowTwoFactorModal(false)}
                  title="Two-Factor Authentication Setup"
                >
                  <div className="space-y-4">
                    <p className="text-sm text-text-muted">
                      Scan the QR code with your authenticator app (Google Authenticator, Authy, 1Password…), then enter the 6-digit code to activate 2FA.
                    </p>
                    {twoFactorData.qrCode && (
                      <div className="flex justify-center">
                        <img src={twoFactorData.qrCode} alt="2FA QR Code" className="border border-border p-2" />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-text mb-1">Or enter this secret manually:</label>
                      <code className="block p-2 bg-surface-muted border border-border text-xs font-mono break-all select-all">{twoFactorData.secret}</code>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text mb-1">Authenticator code</label>
                      <input
                        value={twoFactorCode}
                        onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        placeholder="123456"
                        className="w-full px-3 py-2 border border-border bg-white text-sm font-mono tracking-widest"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        className="flex-1"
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
                        onClick={async () => {
                          setShowTwoFactorModal(false);
                          try {
                            await apiDelete('/auth/2fa/disable');
                            await loadTwoFactorStatus();
                          } catch {
                            // Pending enrollment may already be gone; nothing to do.
                          }
                        }}
                      >
                        Cancel setup
                      </Button>
                    </div>
                  </div>
                </Modal>
              )}
            </div>
          </Card>
          <Card>
            <CardTitle>Active Sessions</CardTitle>
            <div className="mt-4 space-y-3">
              <p className="text-sm text-text-muted">Manage devices where you're logged in.</p>
              {sessions.length === 0 ? (
                <p className="text-xs text-text-muted">No active sessions found.</p>
              ) : (
                sessions.map((s: any) => (
                  <div key={s.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-sm font-medium text-text">{s.device || s.user_agent || 'Unknown device'}</p>
                      <p className="text-xs text-text-muted">{s.ip_address} • Last active: {new Date(s.last_active_at || s.created_at).toLocaleDateString()}</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={async () => {
                      try { await apiDelete(`/auth/sessions/${s.id}`); toast.success('Session revoked'); loadSessions(); }
                      catch { toast.error('Failed'); }
                    }}>Revoke</Button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'customizations' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-primary-950 via-slate-900 to-accent-950 p-6 rounded-xl border border-border text-white shadow-xl">
            <div>
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-accent-400 animate-pulse" />
                <h3 className="font-extrabold text-lg tracking-tight">Ecosystem Customization Panel</h3>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl">
                Configure advanced sourcing weights, real-time index refresh rates, interactive GIS layers, layout density, and auditory transaction alerts across all IndNet workspace views.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="ghost" onClick={resetCustomizations} className="text-white hover:bg-white/10 hover:text-white/90 border border-white/20 gap-1.5 text-xs font-bold py-1.5 h-auto">
                <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
              </Button>
              <Button onClick={saveCustomizations} className="bg-gradient-brand text-white border-none shadow-md font-bold text-xs py-1.5 h-auto hover:opacity-90 transition-opacity">
                Apply Customizations
              </Button>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Card 1: Advanced Sourcing & Logistics Ecosystem */}
            <Card className="flex flex-col justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-primary-700">
                  <Coins className="w-5 h-5 text-primary-600" />
                  Sourcing & SCM Pricing Engines
                </CardTitle>
                <p className="text-xs text-text-muted mt-0.5">Control live market webhook thresholds and freight formula indices.</p>

                <div className="space-y-5 mt-5">
                  {/* LME commodity price ticker */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-primary-600" />
                      LME Commodity Index Refresh Rate
                    </label>
                    <select
                      value={lmeRefresh}
                      onChange={(e) => setLmeRefresh(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="fast">Fast Tick Interval (4s Feed Simulation)</option>
                      <option value="normal">Normal Tick Interval (10s Balanced Feed)</option>
                      <option value="slow">Slow Tick Interval (30s Lazy Feed)</option>
                      <option value="frozen">Frozen Spot (No background ticking)</option>
                    </select>
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Affects London Metal Exchange copper, aluminum, and steel rebar pricing update cycle frequencies on Sourcing dashboard BOM estimators.
                    </p>
                  </div>

                  {/* Freight cost index */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-primary-600" />
                      Freight Corridor Logistics Index
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-muted border border-border rounded-lg">
                      <button
                        type="button"
                        onClick={() => setFreightIndex('diesel')}
                        className={`py-2 px-3 text-xs font-bold rounded-md text-center transition-all ${
                          freightIndex === 'diesel'
                            ? 'bg-white text-primary-700 shadow-sm border border-border'
                            : 'text-text-muted hover:text-text'
                        }`}
                      >
                        Simulated Diesel-Base
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreightIndex('constant')}
                        className={`py-2 px-3 text-xs font-bold rounded-md text-center transition-all ${
                          freightIndex === 'constant'
                            ? 'bg-white text-primary-700 shadow-sm border border-border'
                            : 'text-text-muted hover:text-text'
                        }`}
                      >
                        Constant Rates index
                      </button>
                    </div>
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Diesel-base injects dynamic state toll & fuel congestion multipliers into the final estimated road cargo pricing.
                    </p>
                  </div>

                  {/* Risk formula weighting */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-primary-600" />
                      Supplier Compliance Risk Weights
                    </label>
                    <select
                      value={riskWeight}
                      onChange={(e) => setRiskWeight(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="balanced">Balanced Sourcing Index (50% GST / 50% ESG)</option>
                      <option value="environmental">Environmental-First Scoring (70% ESG Rating)</option>
                      <option value="financial">Financial-First Integrity Index (70% GST Compliance)</option>
                    </select>
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Customizes scoring equations during automatic supplier compliance audit routines.
                    </p>
                  </div>

                  {/* Auto Webhook alerts checkbox */}
                  <label className="flex items-center justify-between py-2.5 border-t border-border">
                    <div className="pr-4">
                      <span className="text-xs font-bold text-text flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-primary-600" />
                        Automated Dispatch Dispatch-Webhooks
                      </span>
                      <span className="block text-[10px] text-text-light leading-normal mt-0.5">
                        Send notifications immediately on central slack or MS Teams channels.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={webhookAlerts}
                      onChange={(e) => setWebhookAlerts(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>
            </Card>

            {/* Card 2: Sourcing Compliance & Approvals */}
            <Card className="flex flex-col justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-primary-700">
                  <Users className="w-5 h-5 text-primary-600" />
                  Sourcing Compliance & Approvals
                </CardTitle>
                <p className="text-xs text-text-muted mt-0.5">Define internal governance gate thresholds and audit rigor.</p>

                <div className="space-y-5 mt-5">
                  {/* Dual-Approval Cap Limit */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-primary-600" />
                      Dual-Approval Threshold (INR)
                    </label>
                    <input
                      type="number"
                      value={approvalsLimit}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val < 0) {
                          toast.error('Approval threshold cannot be negative');
                          return;
                        }
                        setApprovalsLimit(val);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500"
                      min={0}
                    />
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Transactions exceeding this amount require secondary departmental head or multi-role sign-off before vendor execution.
                    </p>
                  </div>

                  {/* Strict Audit mode */}
                  <label className="flex items-center justify-between py-2.5 border-t border-border">
                    <div className="pr-4">
                      <span className="text-xs font-bold text-text flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-primary-600" />
                        Strict Compliance Gate Audit
                      </span>
                      <span className="block text-[10px] text-text-light leading-normal mt-0.5">
                        Enforce manual verification audits and verify metadata conditions for all approval items.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={approvalsStrict}
                      onChange={(e) => setApprovalsStrict(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>
            </Card>

            {/* Card 3: Geo Commerce Interactive Map Settings */}
            <Card className="flex flex-col justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-primary-700">
                  <Map className="w-5 h-5 text-primary-600" />
                  Geo Commerce Map Settings
                </CardTitle>
                <p className="text-xs text-text-muted mt-0.5">Refine visual mapping tiles, interaction speed, and default scale factors.</p>

                <div className="space-y-5 mt-5">
                  {/* Map visual theme */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-primary-600" />
                      Visual GIS Theme Layer
                    </label>
                    <select
                      value={mapTheme}
                      onChange={(e) => setMapTheme(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-text text-sm outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="standard">Standard Road Map (OpenStreetMap)</option>
                      <option value="topographic">Topographic & Elevation Map (Contours & Buildings)</option>
                      <option value="streets">Infrastructure & Street Map (Esri Streets)</option>
                      <option value="satellite">Satellite Terrain Map (Esri World Imagery)</option>
                    </select>
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Switches visual styling filters and map overlays on openLayers GIS component panels.
                    </p>
                  </div>

                  {/* Default zoom view scale */}
                  <div>
                    <label className="block text-xs font-black text-text uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-primary-600" />
                      Default view zoom scale
                    </label>
                    <div className="grid grid-cols-3 gap-2 p-1.5 bg-surface-muted border border-border rounded-lg">
                      {(['focused', 'balanced', 'wide'] as const).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setDefaultZoom(z)}
                          className={`py-2 px-1 text-[11px] font-bold rounded-md text-center capitalize transition-all ${
                            defaultZoom === z
                              ? 'bg-white text-primary-700 shadow-sm border border-border'
                              : 'text-text-muted hover:text-text'
                          }`}
                        >
                          {z}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-text-light mt-1.5 leading-normal">
                      *Alters primary loading magnification level for mapping components.
                    </p>
                  </div>

                  {/* Marker rendering performance */}
                  <label className="flex items-center justify-between py-2.5 border-t border-border">
                    <div className="pr-4">
                      <span className="text-xs font-bold text-text flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-primary-600" />
                        Marker Point Clustering
                      </span>
                      <span className="block text-[10px] text-text-light leading-normal mt-0.5">
                        Cluster adjacent location dots under dynamic parent badges on map zoom scaling.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={markerClustering}
                      onChange={(e) => setMarkerClustering(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>
            </Card>

            {/* Card 3: Core Workspace Styling */}
            <Card className="lg:col-span-2">
              <CardTitle className="flex items-center gap-2 text-primary-700">
                <LayoutGrid className="w-5 h-5 text-primary-600" />
                Workspace UI & UX Parameters
              </CardTitle>
              <p className="text-xs text-text-muted mt-0.5">Configure general application shells, dynamic transitions and alert modes.</p>

              <div className="grid md:grid-cols-3 gap-6 mt-5 pt-3">
                {/* layout density */}
                <div className="space-y-2">
                  <span className="block text-xs font-black text-text uppercase tracking-wider">Dashboard Density</span>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-surface-muted border border-border rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLayoutDensity('cozy')}
                      className={`py-1.5 text-xs font-bold rounded-md text-center transition-all ${
                        layoutDensity === 'cozy'
                          ? 'bg-white text-primary-700 shadow-sm border border-border'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Cozy (Default)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutDensity('compact')}
                      className={`py-1.5 text-xs font-bold rounded-md text-center transition-all ${
                        layoutDensity === 'compact'
                          ? 'bg-white text-primary-700 shadow-sm border border-border'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Compact Desk
                    </button>
                  </div>
                  <p className="text-[10px] text-text-light leading-normal">
                    Compact style reduces workspace panel paddings, maximizing screen dense matrix views.
                  </p>
                </div>

                {/* dynamic micro animations */}
                <div className="space-y-2">
                  <span className="block text-xs font-black text-text uppercase tracking-wider">Micro-Animations</span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-muted border border-border rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPageTransitions('fluid')}
                      className={`py-1.5 text-xs font-bold rounded-md text-center transition-all ${
                        pageTransitions === 'fluid'
                          ? 'bg-white text-primary-700 shadow-sm border border-border'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Fluid Motion
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageTransitions('instant')}
                      className={`py-1.5 text-xs font-bold rounded-md text-center transition-all ${
                        pageTransitions === 'instant'
                          ? 'bg-white text-primary-700 shadow-sm border border-border'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      Instant Swap
                    </button>
                  </div>
                  <p className="text-[10px] text-text-light leading-normal">
                    Fluid style utilizes Framer-Motion to slide pages, panels, and items smoothly.
                  </p>
                </div>

                {/* Sound Alerts */}
                <div className="space-y-2">
                  <span className="block text-xs font-black text-text uppercase tracking-wider">Workspace Audio Feedback</span>
                  <label className="flex items-center justify-between p-2.5 bg-surface-muted border border-border rounded-lg cursor-pointer">
                    <span className="text-xs font-semibold text-text flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-primary-600" />
                      Auditory Alert Ping
                    </span>
                    <input
                      type="checkbox"
                      checked={soundAlerts}
                      onChange={(e) => setSoundAlerts(e.target.checked)}
                      className="rounded border-border text-primary-600 focus:ring-primary-500 w-5 h-5 cursor-pointer shrink-0"
                    />
                  </label>
                  <p className="text-[10px] text-text-light leading-normal">
                    Triggers a subtle harmonic sound wave upon saving options or completing transaction workflows.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
