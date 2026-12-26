'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiDelete, apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';

interface UserDeviceRow {
  id: string;
  device_name: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  os: string;
  browser: string;
  ip_address: string;
  last_used_at: string;
  is_trusted: boolean;
}

interface LoginHistoryRow {
  timestamp: string;
  ip: string;
  success: boolean;
  user_agent?: string;
}

interface SuspiciousRow {
  id?: string;
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  detected_at: string;
  details?: Record<string, unknown>;
}

interface SsoProviderRow {
  id: string;
  type: string;
  name: string;
  enabled: boolean;
  domain_whitelist?: string[];
  default_role?: string;
  auto_provision?: boolean;
}

function detectBrowserMeta(): {
  device_name: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  os: string;
  browser: string;
} {
  if (typeof navigator === 'undefined') {
    return { device_name: 'Web Browser', device_type: 'desktop', os: 'Unknown OS', browser: 'Unknown Browser' };
  }
  const ua = navigator.userAgent || '';
  const device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown' = /ipad|tablet/i.test(ua)
    ? 'tablet'
    : /mobi|android|iphone/i.test(ua)
      ? 'mobile'
      : 'desktop';
  const os = /windows/i.test(ua)
    ? 'Windows'
    : /mac os/i.test(ua)
      ? 'macOS'
      : /android/i.test(ua)
        ? 'Android'
        : /iphone|ipad|ios/i.test(ua)
          ? 'iOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return { device_name: `${browser} on ${os}`, device_type, os, browser };
}

function renderDeviceIcon(type?: string) {
  if (type === 'mobile') return <Smartphone className="h-4 w-4 text-text-muted shrink-0" />;
  if (type === 'tablet') return <Tablet className="h-4 w-4 text-text-muted shrink-0" />;
  return <Laptop className="h-4 w-4 text-text-muted shrink-0" />;
}

export function BackupCodesCard() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    if (
      !window.confirm(
        'Generate 10 new backup recovery codes? Any previously saved backup codes will stop working.',
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost<{ codes: string[] }>('/auth/2fa/backup-codes', { count: 10 });
      setCodes(Array.isArray(res.codes) ? res.codes : []);
      setCopied(false);
      toast.success('New 2FA backup recovery codes generated. Save them now.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to generate backup codes'));
    } finally {
      setBusy(false);
    }
  };

  const copyCodes = async () => {
    if (!codes?.length) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      toast.success('Backup codes copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy codes to clipboard');
    }
  };

  const downloadCodes = () => {
    if (!codes?.length) return;
    const content = [
      'IndNetGlobal 2FA Backup Recovery Codes',
      `Generated: ${new Date().toISOString()}`,
      'Each code can be used once if you lose access to your authenticator app.',
      '',
      ...codes,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `indnet-2fa-backup-codes-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Two-Factor Backup Recovery Codes</CardTitle>
          <p className="text-xs text-text-muted mt-0.5">
            One-time recovery codes let you sign in if you lose your authenticator app. Store them safely offline.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          isLoading={busy}
          leftIcon={<KeyRound className="h-3.5 w-3.5" />}
          onClick={() => void generate()}
        >
          {codes ? 'Regenerate Codes' : 'Generate Backup Codes'}
        </Button>
      </div>

      {codes && codes.length > 0 && (
        <div className="space-y-3 rounded-md border border-warning-200 bg-warning-50/40 p-4">
          <p className="text-xs font-medium text-warning-700">
            Save these codes now — for your security, they are shown only once and cannot be retrieved again.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {codes.map((code) => (
              <code
                key={code}
                className="rounded border border-border bg-white px-2 py-1.5 text-center font-mono text-xs font-semibold text-text select-all"
              >
                {code}
              </code>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void copyCodes()}
            >
              {copied ? 'Copied' : 'Copy All'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={downloadCodes}
            >
              Download .txt
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function TrustedDevicesCard() {
  const [devices, setDevices] = useState<UserDeviceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<UserDeviceRow[]>('/auth/devices');
      setDevices(Array.isArray(data) ? data : []);
    } catch {
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const registerCurrent = async () => {
    setRegistering(true);
    try {
      await apiPost('/auth/devices', { ...detectBrowserMeta(), is_trusted: true });
      toast.success('Current device registered as trusted');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not register this device'));
    } finally {
      setRegistering(false);
    }
  };

  const trustDevice = async (id: string) => {
    setBusyId(id);
    try {
      await apiPost(`/auth/devices/${id}/trust`, {});
      toast.success('Device marked as trusted');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not trust device'));
    } finally {
      setBusyId(null);
    }
  };

  const removeDevice = async (id: string) => {
    setBusyId(id);
    try {
      await apiDelete(`/auth/devices/${id}`);
      setDevices((rows) => rows.filter((d) => d.id !== id));
      toast.success('Device removed');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove device'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Trusted Devices</CardTitle>
          <p className="text-xs text-text-muted mt-0.5">
            Track browsers and devices associated with your account and mark trusted hardware.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            isLoading={registering}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => void registerCurrent()}
          >
            Trust this browser
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-text-muted">Loading registered devices…</p>
      ) : devices.length === 0 ? (
        <p className="text-xs text-text-muted">No devices registered yet.</p>
      ) : (
        <div className="divide-y divide-border">
          {devices.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                {renderDeviceIcon(d.device_type)}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-text">{d.device_name}</p>
                    {d.is_trusted && <Badge variant="success">Trusted</Badge>}
                  </div>
                  <p className="text-xs text-text-muted">
                    {d.browser} · {d.os} · {d.ip_address || 'Unknown IP'} · Last used{' '}
                    {new Date(d.last_used_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {!d.is_trusted && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId !== null}
                    leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                    onClick={() => void trustDevice(d.id)}
                  >
                    Trust
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => void removeDevice(d.id)}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function LoginSecurityActivityCard() {
  const [view, setView] = useState<'history' | 'alerts'>('history');
  const [history, setHistory] = useState<LoginHistoryRow[]>([]);
  const [alerts, setAlerts] = useState<SuspiciousRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [histRes, alertRes] = await Promise.allSettled([
        apiGet<LoginHistoryRow[]>('/auth/login-history', { limit: 25 }),
        apiGet<SuspiciousRow[]>('/auth/security/suspicious-activity'),
      ]);
      setHistory(histRes.status === 'fulfilled' && Array.isArray(histRes.value) ? histRes.value : []);
      setAlerts(alertRes.status === 'fulfilled' && Array.isArray(alertRes.value) ? alertRes.value : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Sign-In History &amp; Security Alerts</CardTitle>
          <p className="text-xs text-text-muted mt-0.5">
            Monitor recent login attempts and automated suspicious-activity detections on your account.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={() => void load()}
          disabled={loading}
        >
          Refresh
        </Button>
      </div>

      <div className="flex gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setView('history')}
          className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            view === 'history'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-text-muted hover:text-text'
          }`}
        >
          Login History ({history.length})
        </button>
        <button
          type="button"
          onClick={() => setView('alerts')}
          className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            view === 'alerts'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-text-muted hover:text-text'
          }`}
        >
          Security Alerts ({alerts.length})
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-text-muted">Loading security activity…</p>
      ) : view === 'history' ? (
        history.length === 0 ? (
          <p className="text-xs text-text-muted">No login attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 pr-3">Browser / Agent</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((row, idx) => (
                  <tr key={`${row.timestamp}-${idx}`}>
                    <td className="py-2 pr-3">
                      <Badge variant={row.success ? 'success' : 'danger'}>
                        {row.success ? 'Success' : 'Failed'}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 font-mono text-text-muted">{row.ip || '—'}</td>
                    <td className="py-2 pr-3 max-w-xs truncate text-text-muted">{row.user_agent || '—'}</td>
                    <td className="py-2 whitespace-nowrap text-text-muted">
                      {new Date(row.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : alerts.length === 0 ? (
        <p className="text-xs text-text-muted">No suspicious activity alerts detected.</p>
      ) : (
        <div className="divide-y divide-border">
          {alerts.map((alert, idx) => (
            <div key={alert.id || `${alert.type}-${idx}`} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" />
                <div>
                  <p className="text-xs font-semibold text-text capitalize">
                    {String(alert.type || 'alert').replace(/_/g, ' ')}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {alert.details ? JSON.stringify(alert.details).slice(0, 140) : 'Automated detection'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    alert.severity === 'critical' || alert.severity === 'high'
                      ? 'danger'
                      : alert.severity === 'medium'
                        ? 'warning'
                        : 'info'
                  }
                >
                  {alert.severity}
                </Badge>
                <span className="text-[11px] text-text-muted">
                  {new Date(alert.detected_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function SsoProvidersCard() {
  const role = useAuthStore((state) => state.user?.role);
  const canManage = ['owner', 'super_admin', 'org_admin'].includes(role || '');
  const [providers, setProviders] = useState<SsoProviderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [type, setType] = useState('oidc');
  const [name, setName] = useState('');
  const [issuerUrl, setIssuerUrl] = useState('');
  const [clientId, setClientId] = useState('');
  const [domains, setDomains] = useState('');
  const [defaultRole, setDefaultRole] = useState('viewer');
  const [autoProvision, setAutoProvision] = useState(false);

  const load = useCallback(async () => {
    if (!canManage) return;
    setLoading(true);
    try {
      const data = await apiGet<SsoProviderRow[]>('/auth/sso/providers');
      setProviders(Array.isArray(data) ? data : []);
    } catch {
      setProviders([]);
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canManage) return null;

  const createProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiPost('/auth/sso/providers', {
        type,
        name: name.trim(),
        enabled: true,
        config: {
          ...(issuerUrl.trim() ? { issuer_url: issuerUrl.trim() } : {}),
          ...(clientId.trim() ? { client_id: clientId.trim() } : {}),
        },
        domain_whitelist: domains
          .split(',')
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
        default_role: defaultRole,
        auto_provision: autoProvision,
      });
      toast.success('SSO provider added');
      setModalOpen(false);
      setName('');
      setIssuerUrl('');
      setClientId('');
      setDomains('');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to register SSO provider'));
    } finally {
      setBusy(false);
    }
  };

  const removeProvider = async (id: string) => {
    if (!window.confirm('Remove this SSO provider configuration?')) return;
    setBusy(true);
    try {
      await apiDelete(`/auth/sso/providers/${id}`);
      setProviders((rows) => rows.filter((p) => p.id !== id));
      toast.success('SSO provider removed');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to remove SSO provider'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Enterprise Single Sign-On (SSO)</CardTitle>
          <p className="text-xs text-text-muted mt-0.5">
            Configure SAML, OIDC, Google Workspace, Azure AD, or Okta identity providers for your organization.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setModalOpen(true)}
        >
          Add SSO Provider
        </Button>
      </div>

      {loading ? (
        <p className="text-xs text-text-muted">Loading SSO providers…</p>
      ) : providers.length === 0 ? (
        <p className="text-xs text-text-muted">No SSO providers configured for this organization.</p>
      ) : (
        <div className="divide-y divide-border">
          {providers.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-text">{p.name}</p>
                  <Badge variant={p.enabled ? 'success' : 'default'}>{p.enabled ? 'Enabled' : 'Disabled'}</Badge>
                  <Badge variant="info">{p.type.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="text-xs text-text-muted mt-0.5">
                  Default role: {p.default_role || 'viewer'} · Domains:{' '}
                  {p.domain_whitelist?.length ? p.domain_whitelist.join(', ') : 'Any'}
                  {p.auto_provision ? ' · Auto-provision ON' : ''}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => void removeProvider(p.id)}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => !busy && setModalOpen(false)} title="Add SSO Provider" size="md">
        <form onSubmit={(e) => void createProvider(e)} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-text">Provider Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
            >
              <option value="oidc">OIDC</option>
              <option value="saml">SAML 2.0</option>
              <option value="google_workspace">Google Workspace</option>
              <option value="azure_ad">Azure AD / Entra ID</option>
              <option value="okta">Okta</option>
              <option value="oauth2">OAuth 2.0</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text">Display Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Corporate Okta SSO"
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text">Issuer / Metadata URL</label>
              <input
                value={issuerUrl}
                onChange={(e) => setIssuerUrl(e.target.value)}
                placeholder="https://idp.company.com"
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text">Client ID</label>
              <input
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Optional client identifier"
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text">Allowed Domains (comma-separated)</label>
              <input
                value={domains}
                onChange={(e) => setDomains(e.target.value)}
                placeholder="company.com, group.in"
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text">Default Role</label>
              <select
                value={defaultRole}
                onChange={(e) => setDefaultRole(e.target.value)}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text"
              >
                <option value="viewer">Viewer</option>
                <option value="procurement_manager">Procurement Manager</option>
                <option value="approver">Approver</option>
                <option value="finance_viewer">Finance Viewer</option>
                <option value="product_designer">Product Designer</option>
                <option value="org_admin">Org Admin</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-text cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={autoProvision}
              onChange={(e) => setAutoProvision(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            Automatically provision new users from allowed domains
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busy} className="!bg-primary-600 hover:!bg-primary-700 !text-white">
              Save Provider
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
