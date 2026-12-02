'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  Globe,
  KeyRound,
  LayoutTemplate,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Server,
  Settings2,
  Shield,
  Trash2,
  Users,
  Webhook,
  X,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';

const BASE = '/private/white-label';

type ChildTab = 'themes' | 'email-templates' | 'feature-flags' | 'users' | 'pages' | 'webhooks' | 'analytics' | 'subscription';

interface Tenant {
  id: string;
  organizationId: string;
  subdomain: string;
  name: string;
  description?: string;
  customDomain?: string;
  customDomainStatus: string;
  status: string;
  themeMode: string;
  userCount: number;
  activeUserCount: number;
  apiRequestCount: number;
  storageUsedBytes: number;
  trialExpiresAt?: string;
  createdAt: string;
}

interface Theme { id: string; tenantId: string; name: string; description?: string; isActive: boolean; isDefault: boolean; colors?: Record<string, unknown>; fonts?: Record<string, unknown> }
interface EmailTemplate { id: string; tenantId: string; name: string; type: string; subject: string; htmlContent: string; isDefault: boolean }
interface FeatureFlag { id: string; tenantId: string; key: string; name?: string; scope: string; enabled: boolean; rolloutPercentage: number }
interface TenantUser { id: string; tenantId: string; email: string; firstName?: string; lastName?: string; roles?: string[]; status: string }
interface CustomPage { id: string; tenantId: string; name: string; slug: string; description?: string; status: string; content: Record<string, unknown> }
interface WebhookRecord { id: string; tenantId: string; name: string; url: string; events: string[]; isActive: boolean }
interface AnalyticsRow { id: string; tenantId: string; date: string; pageViews: number; uniqueVisitors: number; sessions: number; bounceRate: number }
interface BillingPlan { id: string; organizationId: string; name: string; description?: string; priceMonthly: number; priceYearly: number; isPopular: boolean }
interface Subscription { id: string; tenantId: string; planId: string; status: string; billingInterval: string; currentPeriodEnd?: string }

const BADGE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  published: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  pending_setup: 'bg-amber-50 text-amber-700 border border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border border-amber-200',
  suspended: 'bg-rose-50 text-rose-700 border border-rose-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  unverified: 'bg-slate-100 text-slate-600 border border-slate-200',
  failed: 'bg-rose-50 text-rose-700 border border-rose-200',
  trialing: 'bg-blue-50 text-blue-700 border border-blue-200',
  cancelled: 'bg-slate-100 text-slate-600 border border-slate-200',
  enabled: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  disabled: 'bg-slate-100 text-slate-600 border border-slate-200',
  month: 'bg-sky-50 text-sky-700 border border-sky-200',
  year: 'bg-violet-50 text-violet-700 border border-violet-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };

function Badge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${BADGE[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}

const inputClass = 'w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400';

function Dialog({ title, onClose, onSubmit, busy, children }: { title: string; onClose: () => void; onSubmit: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{title}</h2><button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={onSubmit} disabled={busy}>{busy ? <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
        </div>
      </div>
    </div>
  );
}

export default function WhiteLabelPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selected, setSelected] = useState<Tenant | null>(null);
  const [childTab, setChildTab] = useState<ChildTab>('themes');
  const [themes, setThemes] = useState<Theme[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [pages, setPages] = useState<CustomPage[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsRow[]>([]);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [childLoading, setChildLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState<string | false>(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [renderResult, setRenderResult] = useState<string>('');
  const [domainInfo, setDomainInfo] = useState<any>(null);

  const [tenantForm, setTenantForm] = useState({ subdomain: '', name: '', description: '', customDomain: '', trialDays: '14' });
  const [themeForm, setThemeForm] = useState({ name: '', description: '', colors: '{}' });
  const [templateForm, setTemplateForm] = useState({ name: '', type: 'welcome', subject: '', htmlContent: '<p>Hello {{name}}</p>' });
  const [flagForm, setFlagForm] = useState({ key: '', name: '', scope: 'TENANT', enabled: true, rolloutPercentage: '100' });
  const [userForm, setUserForm] = useState({ email: '', firstName: '', lastName: '', roles: 'member' });
  const [pageForm, setPageForm] = useState({ name: '', slug: '', description: '', content: '{}' });
  const [webhookForm, setWebhookForm] = useState({ name: '', url: '', events: 'tenant.created,tenant.updated' });
  const [analyticsForm, setAnalyticsForm] = useState({ date: new Date().toISOString().slice(0, 10), pageViews: '0', uniqueVisitors: '0', sessions: '0' });
  const [planForm, setPlanForm] = useState({ name: '', description: '', priceMonthly: '0', priceYearly: '0' });
  const [subForm, setSubForm] = useState({ planId: '', billingInterval: 'monthly', trialDays: '14' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<{ data: Tenant[] }>(`${BASE}/tenants?page=1&limit=50`);
      setTenants(Array.isArray(result?.data) ? result.data : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load tenants.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadChildren = useCallback(async (tenantId: string) => {
    setChildLoading(true);
    try {
      const calls = [
        apiGet<Theme[]>(`${BASE}/tenants/${tenantId}/themes`),
        apiGet<EmailTemplate[]>(`${BASE}/tenants/${tenantId}/email-templates`),
        apiGet<FeatureFlag[]>(`${BASE}/tenants/${tenantId}/feature-flags`),
        apiGet<TenantUser[]>(`${BASE}/tenants/${tenantId}/users`),
        apiGet<CustomPage[]>(`${BASE}/tenants/${tenantId}/pages`),
        apiGet<WebhookRecord[]>(`${BASE}/tenants/${tenantId}/webhooks`),
        apiGet<AnalyticsRow[]>(`${BASE}/tenants/${tenantId}/analytics`),
        apiGet<Subscription[]>(`${BASE}/tenants/${tenantId}/subscriptions`),
      ];
      const results = await Promise.allSettled(calls);
      const pick = <T,>(i: number): T => (results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : []) as T;
      setThemes(pick<Theme[]>(0)); setTemplates(pick<EmailTemplate[]>(1)); setFlags(pick<FeatureFlag[]>(2));
      setUsers(pick<TenantUser[]>(3)); setPages(pick<CustomPage[]>(4)); setWebhooks(pick<WebhookRecord[]>(5));
      setAnalytics(pick<AnalyticsRow[]>(6)); setSubscriptions(pick<Subscription[]>(7));
      const planResult = await apiGet<BillingPlan[]>(`${BASE}/billing-plans`).catch(() => []);
      setPlans(Array.isArray(planResult) ? planResult : []);
    } finally {
      setChildLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) void loadChildren(selected.id);
  }, [selected, loadChildren]);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      const result = await work();
      if (result && typeof result === 'object') setDetail(result);
      toast.success(success);
      await load();
      if (selected) await loadChildren(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    } finally {
      setBusyId(null);
    }
  };

  const submitCreate = async () => {
    setCreateBusy(true);
    try {
      if (createOpen === 'tenant') {
        await apiPost(`${BASE}/tenants`, {
          subdomain: tenantForm.subdomain, name: tenantForm.name,
          description: tenantForm.description || undefined,
          customDomain: tenantForm.customDomain || undefined,
          trialDays: Number(tenantForm.trialDays),
        });
      } else {
        if (!selected) return;
        const t = selected.id;
        if (createOpen === 'theme') {
          await apiPost(`${BASE}/tenants/${t}/themes`, { name: themeForm.name, description: themeForm.description || undefined, colors: JSON.parse(themeForm.colors) });
        } else if (createOpen === 'template') {
          await apiPost(`${BASE}/tenants/${t}/email-templates`, { name: templateForm.name, type: templateForm.type, subject: templateForm.subject, htmlContent: templateForm.htmlContent });
        } else if (createOpen === 'flag') {
          await apiPost(`${BASE}/tenants/${t}/feature-flags`, { key: flagForm.key, name: flagForm.name || undefined, scope: flagForm.scope, enabled: flagForm.enabled, rolloutPercentage: Number(flagForm.rolloutPercentage) });
        } else if (createOpen === 'user') {
          await apiPost(`${BASE}/tenants/${t}/users/invite`, { email: userForm.email, firstName: userForm.firstName || undefined, lastName: userForm.lastName || undefined, roles: userForm.roles.split(',').map((r) => r.trim()).filter(Boolean) });
        } else if (createOpen === 'page') {
          await apiPost(`${BASE}/tenants/${t}/pages`, { name: pageForm.name, slug: pageForm.slug, description: pageForm.description || undefined, content: JSON.parse(pageForm.content) });
        } else if (createOpen === 'webhook') {
          await apiPost(`${BASE}/tenants/${t}/webhooks`, { name: webhookForm.name, url: webhookForm.url, events: webhookForm.events.split(',').map((e) => e.trim()).filter(Boolean) });
        } else if (createOpen === 'analytics') {
          await apiPost(`${BASE}/tenants/${t}/analytics`, { date: analyticsForm.date, pageViews: Number(analyticsForm.pageViews), uniqueVisitors: Number(analyticsForm.uniqueVisitors), sessions: Number(analyticsForm.sessions) });
        } else if (createOpen === 'plan') {
          await apiPost(`${BASE}/billing-plans`, { name: planForm.name, description: planForm.description || undefined, priceMonthly: Number(planForm.priceMonthly), priceYearly: Number(planForm.priceYearly) });
        } else if (createOpen === 'subscription') {
          await apiPost(`${BASE}/tenants/${t}/subscriptions`, { planId: subForm.planId, billingInterval: subForm.billingInterval, trialDays: Number(subForm.trialDays) });
        }
      }
      toast.success('Created successfully');
      setCreateOpen(false);
      await load();
      if (selected) await loadChildren(selected.id);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not save record'));
    } finally {
      setCreateBusy(false);
    }
  };

  const childTabs = useMemo(() => [
    { id: 'themes', label: 'Themes', count: themes.length },
    { id: 'email-templates', label: 'Email Templates', count: templates.length },
    { id: 'feature-flags', label: 'Feature Flags', count: flags.length },
    { id: 'users', label: 'Users', count: users.length },
    { id: 'pages', label: 'Custom Pages', count: pages.length },
    { id: 'webhooks', label: 'Webhooks', count: webhooks.length },
    { id: 'analytics', label: 'Analytics', count: analytics.length },
    { id: 'subscription', label: 'Subscription' },
  ], [themes.length, templates.length, flags.length, users.length, pages.length, webhooks.length, analytics.length]);

  const createLabel = createOpen === 'tenant' ? 'Tenant' : humanize(createOpen || 'record').replace(/s$/, '');

  const childEmpty = (text: string, kind: string) => (
    <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-8 text-center">
      <p className="text-sm text-slate-500">{text}</p>
      <Button size="sm" className="mt-3" onClick={() => setCreateOpen(kind as any)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create</Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">White-Label Platform</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Provision branded tenants with custom domains, themes, email templates, feature flags,
            user access, custom pages, webhooks, usage analytics and subscriptions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          <Button size="sm" onClick={() => setCreateOpen('tenant')} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Tenant</Button>
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <div className="space-y-2">
            {tenants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">No tenants yet. Create your first branded tenant.</div>
            ) : tenants.map((t) => (
              <button key={t.id} type="button" onClick={() => { setSelected(t); setDetail(null); }}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${selected?.id === t.id ? 'border-slate-800 bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={t.status} /><Badge value={t.customDomainStatus} /></div>
                <p className="text-sm font-semibold text-slate-900">{t.name}</p>
                <p className="mt-1 text-xs text-slate-500">{t.subdomain}{t.customDomain ? ` · ${t.customDomain}` : ''}</p>
                <p className="mt-1 text-[10px] text-slate-400">{t.userCount} users · {t.apiRequestCount.toLocaleString()} API calls · created {formatDate(t.createdAt)}</p>
              </button>
            ))}
          </div>

          {selected ? (
            <div className="space-y-3">
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Selected tenant</p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">{selected.name}</h2>
                    <p className="mt-1 text-xs text-slate-500">{selected.subdomain} · {humanize(selected.themeMode)} mode · {selected.activeUserCount}/{selected.userCount} active users</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/tenants/${selected.id}/activate`), 'Tenant activated')} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>Activate</Button>
                    <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/tenants/${selected.id}/suspend`), 'Tenant suspended')}>Suspend</Button>
                    <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, async () => {
                      const info = await apiGet(`${BASE}/tenants/${selected.id}/domain/instructions`);
                      setDomainInfo(info);
                    }, 'Instructions loaded')} leftIcon={<Globe className="h-3.5 w-3.5" />}>Domain setup</Button>
                    {selected.customDomain && <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/tenants/${selected.id}/domain/verify`), 'Domain verified')}>Verify domain</Button>}
                  </div>
                </CardContent>
              </Card>

              {domainInfo && <Card><CardHeader className="p-4"><CardTitle className="text-sm">Custom domain instructions</CardTitle></CardHeader><CardContent className="p-4 pt-0"><pre className="overflow-x-auto rounded bg-slate-50 p-3 text-[11px] font-mono text-slate-700">{JSON.stringify(domainInfo, null, 2)}</pre></CardContent></Card>}

              {childLoading ? <Skeleton variant="card" /> : (
                <>
                  <Tabs tabs={childTabs} activeTab={childTab} onChange={(id) => setChildTab(id as ChildTab)} />

                  {childTab === 'themes' && (themes.length === 0 ? childEmpty('No themes configured.', 'theme') : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {themes.map((t) => (
                        <Card key={t.id}><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">{t.name}</CardTitle><Badge value={t.isActive ? 'active' : t.isDefault ? 'verified' : 'draft'} /></div></CardHeader>
                          <CardContent className="p-4 pt-0"><p className="text-xs text-slate-500">{t.description || 'No description'}</p>
                            <div className="mt-3 flex gap-2">
                              <Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, () => apiPut(`${BASE}/tenants/${selected.id}/themes/${t.id}`, { isActive: true }), 'Theme activated')}>Activate</Button>
                              <Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, () => apiDelete(`${BASE}/tenants/${selected.id}/themes/${t.id}`), 'Theme deleted')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ))}

                  {childTab === 'email-templates' && (templates.length === 0 ? childEmpty('No email templates.', 'template') : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {templates.map((t) => (
                        <article key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(t)}><div className="mb-1 flex gap-2"><Badge value={t.type} />{t.isDefault && <Badge value="active" />}</div><p className="text-sm font-semibold text-slate-900">{t.name}</p><p className="mt-1 text-xs text-slate-500">{t.subject}</p></button>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, async () => {
                              const res = await apiPost(`${BASE}/tenants/${selected.id}/email-templates/render`, { templateId: t.id, variables: {} });
                              setRenderResult(typeof res === 'string' ? res : JSON.stringify(res, null, 2));
                            }, 'Template rendered')} leftIcon={<Send className="h-3.5 w-3.5" />}>Render</Button>
                            <Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => void runAction(t.id, () => apiDelete(`${BASE}/tenants/${selected.id}/email-templates/${t.id}`), 'Template deleted')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ))}
                  {renderResult && <Card><CardHeader className="p-4"><CardTitle className="text-sm">Rendered template</CardTitle></CardHeader><CardContent className="p-4 pt-0"><pre className="overflow-x-auto rounded bg-slate-50 p-3 text-[11px] font-mono text-slate-700">{renderResult}</pre></CardContent></Card>}

                  {childTab === 'feature-flags' && (flags.length === 0 ? childEmpty('No feature flags.', 'flag') : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {flags.map((f) => (
                        <article key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(f)}><div className="mb-1 flex gap-2"><Badge value={f.enabled ? 'enabled' : 'disabled'} /><span className="text-[10px] text-slate-400">{humanize(f.scope)}</span></div><p className="font-mono text-sm font-semibold text-slate-900">{f.key}</p><p className="mt-1 text-xs text-slate-500">{f.name || 'No label'} · {f.rolloutPercentage}% rollout</p></button>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" disabled={busyId === f.id} onClick={() => void runAction(f.id, () => apiPut(`${BASE}/tenants/${selected.id}/feature-flags/${f.id}`, { enabled: !f.enabled }), 'Flag toggled')}>{f.enabled ? 'Disable' : 'Enable'}</Button>
                            <Button size="sm" variant="outline" disabled={busyId === f.id} onClick={() => void runAction(f.id, async () => {
                              const res = await apiPost(`${BASE}/tenants/${selected.id}/feature-flags/evaluate`, { key: f.key, userId: '' });
                              setDetail(res);
                            }, 'Flag evaluated')}>Evaluate</Button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ))}

                  {childTab === 'users' && (users.length === 0 ? childEmpty('No tenant users invited.', 'user') : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {users.map((u) => (
                        <article key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div><Badge value={u.status} /><p className="mt-1 text-sm font-semibold text-slate-900">{u.firstName ? `${u.firstName} ${u.lastName ?? ''}`.trim() : u.email}</p><p className="text-xs text-slate-500">{u.email} · {(u.roles ?? []).join(', ') || 'member'}</p></div>
                          <Button size="sm" variant="outline" disabled={busyId === u.id} onClick={() => void runAction(u.id, () => apiDelete(`${BASE}/tenants/${selected.id}/users/${u.id}`), 'User removed')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Remove</Button>
                        </article>
                      ))}
                    </div>
                  ))}

                  {childTab === 'pages' && (pages.length === 0 ? childEmpty('No custom pages.', 'page') : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {pages.map((p) => (
                        <article key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDetail(p)}><div className="mb-1 flex gap-2"><Badge value={p.status} /></div><p className="text-sm font-semibold text-slate-900">{p.name}</p><p className="mt-1 text-xs text-slate-500">/{p.slug} · {p.description || 'No description'}</p></button>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void runAction(p.id, () => apiPost(`${BASE}/tenants/${selected.id}/pages/${p.id}/publish`), 'Page published')}>Publish</Button>
                            <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void runAction(p.id, () => apiPost(`${BASE}/tenants/${selected.id}/pages/${p.id}/unpublish`), 'Page unpublished')}>Unpublish</Button>
                            <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void runAction(p.id, async () => {
                              const res = await apiGet(`${BASE}/tenants/${selected.id}/pages/slug/${p.slug}`); setDetail(res);
                            }, 'Page loaded')}>View</Button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ))}

                  {childTab === 'webhooks' && (webhooks.length === 0 ? childEmpty('No webhooks configured.', 'webhook') : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {webhooks.map((w) => (
                        <article key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div className="min-w-0 flex-1"><div className="mb-1 flex gap-2"><Badge value={w.isActive ? 'active' : 'disabled'} /></div><p className="text-sm font-semibold text-slate-900">{w.name}</p><p className="mt-1 break-all text-xs text-slate-500">{w.url} · {w.events.join(', ')}</p></div>
                          <Button size="sm" variant="outline" disabled={busyId === w.id} onClick={() => void runAction(w.id, () => apiPost(`${BASE}/tenants/${selected.id}/webhooks/trigger`, { event: w.events[0], payload: { test: true } }), 'Webhook triggered')} leftIcon={<Webhook className="h-3.5 w-3.5" />}>Test</Button>
                        </article>
                      ))}
                    </div>
                  ))}

                  {childTab === 'analytics' && (
                    <Card><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">Usage analytics</CardTitle><Button size="sm" variant="outline" onClick={() => setCreateOpen('analytics')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Record</Button></div></CardHeader>
                      <CardContent className="p-4 pt-0">
                        {analytics.length === 0 ? <p className="text-xs text-slate-400">No analytics recorded.</p> : (
                          <div className="space-y-1">{analytics.map((a) => <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-xs last:border-0"><span className="text-slate-500">{formatDate(a.date)}</span><span className="text-slate-700">{a.pageViews} views · {a.uniqueVisitors} visitors · {a.sessions} sessions · {a.bounceRate}% bounce</span></div>)}</div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {childTab === 'subscription' && (
                    <Card><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">Subscription & billing</CardTitle><Button size="sm" variant="outline" onClick={() => setCreateOpen('subscription')} leftIcon={<CreditCard className="h-3.5 w-3.5" />}>New subscription</Button></div></CardHeader>
                      <CardContent className="space-y-2 p-4 pt-0">
                        {subscriptions.length === 0 ? <p className="text-xs text-slate-400">No subscription yet.</p> : subscriptions.map((s) => <div key={s.id} className="flex flex-wrap justify-between gap-2 rounded border border-slate-200 p-3 text-xs"><div><Badge value={s.status} /><span className="ml-2 font-medium text-slate-800">{plans.find((p) => p.id === s.planId)?.name ?? s.planId}</span></div><span className="text-slate-500">{humanize(s.billingInterval)} · through {formatDate(s.currentPeriodEnd)}</span></div>)}
                        <div className="mt-3 flex justify-end"><Button size="sm" variant="outline" onClick={() => setCreateOpen('plan')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Define billing plan</Button></div>
                      </CardContent>
                    </Card>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-center">
              <Server className="h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">Select a tenant to manage</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">Each tenant has its own branding, themes, templates, feature flags, users, pages, webhooks and subscription.</p>
            </div>
          )}
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm" onClick={() => setDetail(null)}>
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between"><h2 className="text-base font-semibold text-slate-900">{detail.name || detail.subject || detail.key || detail.email || 'Details'}</h2><button type="button" onClick={() => setDetail(null)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              {Object.entries(detail).filter(([, v]) => v !== null && typeof v !== 'object').map(([k, v]) => <div key={k} className="flex justify-between gap-2 border-b border-slate-200 py-1 text-xs last:border-0"><span className="text-slate-500">{humanize(k)}</span><span className="max-w-[60%] break-all font-medium text-slate-800">{String(v)}</span></div>)}
            </div>
            {detail.htmlContent && <pre className="mt-3 overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700">{detail.htmlContent}</pre>}
          </div>
        </div>
      )}

      {createOpen && (
        <Dialog title={`New ${createLabel}`} onClose={() => setCreateOpen(false)} onSubmit={() => void submitCreate()} busy={createBusy}>
          {createOpen === 'tenant' && <>
            <Field label="Subdomain"><input className={inputClass} placeholder="acme" value={tenantForm.subdomain} onChange={(e) => setTenantForm({ ...tenantForm, subdomain: e.target.value })} /></Field>
            <Field label="Name"><input className={inputClass} value={tenantForm.name} onChange={(e) => setTenantForm({ ...tenantForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={tenantForm.description} onChange={(e) => setTenantForm({ ...tenantForm, description: e.target.value })} /></Field>
            <Field label="Custom domain"><input className={inputClass} placeholder="app.example.com" value={tenantForm.customDomain} onChange={(e) => setTenantForm({ ...tenantForm, customDomain: e.target.value })} /></Field>
            <Field label="Trial days"><input className={inputClass} type="number" min="0" value={tenantForm.trialDays} onChange={(e) => setTenantForm({ ...tenantForm, trialDays: e.target.value })} /></Field>
          </>}
          {createOpen === 'theme' && <>
            <Field label="Name"><input className={inputClass} value={themeForm.name} onChange={(e) => setThemeForm({ ...themeForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={themeForm.description} onChange={(e) => setThemeForm({ ...themeForm, description: e.target.value })} /></Field>
            <Field label="Colors (JSON)"><textarea className={inputClass + ' h-24 font-mono text-xs'} value={themeForm.colors} onChange={(e) => setThemeForm({ ...themeForm, colors: e.target.value })} /></Field>
          </>}
          {createOpen === 'template' && <>
            <Field label="Name"><input className={inputClass} value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} /></Field>
            <Field label="Type"><select className={inputClass} value={templateForm.type} onChange={(e) => setTemplateForm({ ...templateForm, type: e.target.value })}>{['welcome', 'verify_email', 'reset_password', 'invitation', 'notification', 'invoice', 'receipt', 'marketing', 'custom'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Subject"><input className={inputClass} value={templateForm.subject} onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })} /></Field>
            <Field label="HTML content"><textarea className={inputClass + ' h-28 font-mono text-xs'} value={templateForm.htmlContent} onChange={(e) => setTemplateForm({ ...templateForm, htmlContent: e.target.value })} /></Field>
          </>}
          {createOpen === 'flag' && <>
            <Field label="Key"><input className={inputClass} placeholder="new_checkout" value={flagForm.key} onChange={(e) => setFlagForm({ ...flagForm, key: e.target.value })} /></Field>
            <Field label="Name"><input className={inputClass} value={flagForm.name} onChange={(e) => setFlagForm({ ...flagForm, name: e.target.value })} /></Field>
            <Field label="Scope"><select className={inputClass} value={flagForm.scope} onChange={(e) => setFlagForm({ ...flagForm, scope: e.target.value })}>{['TENANT', 'USER', 'ROLE', 'GLOBAL'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select></Field>
            <Field label="Rollout %"><input className={inputClass} type="number" min="0" max="100" value={flagForm.rolloutPercentage} onChange={(e) => setFlagForm({ ...flagForm, rolloutPercentage: e.target.value })} /></Field>
          </>}
          {createOpen === 'user' && <>
            <Field label="Email"><input className={inputClass} type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></Field>
            <Field label="First name"><input className={inputClass} value={userForm.firstName} onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })} /></Field>
            <Field label="Last name"><input className={inputClass} value={userForm.lastName} onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })} /></Field>
            <Field label="Roles (comma separated)"><input className={inputClass} value={userForm.roles} onChange={(e) => setUserForm({ ...userForm, roles: e.target.value })} /></Field>
          </>}
          {createOpen === 'page' && <>
            <Field label="Name"><input className={inputClass} value={pageForm.name} onChange={(e) => setPageForm({ ...pageForm, name: e.target.value })} /></Field>
            <Field label="Slug"><input className={inputClass} placeholder="about-us" value={pageForm.slug} onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={pageForm.description} onChange={(e) => setPageForm({ ...pageForm, description: e.target.value })} /></Field>
            <Field label="Content (JSON)"><textarea className={inputClass + ' h-28 font-mono text-xs'} value={pageForm.content} onChange={(e) => setPageForm({ ...pageForm, content: e.target.value })} /></Field>
          </>}
          {createOpen === 'webhook' && <>
            <Field label="Name"><input className={inputClass} value={webhookForm.name} onChange={(e) => setWebhookForm({ ...webhookForm, name: e.target.value })} /></Field>
            <Field label="URL"><input className={inputClass} placeholder="https://example.com/hook" value={webhookForm.url} onChange={(e) => setWebhookForm({ ...webhookForm, url: e.target.value })} /></Field>
            <Field label="Events (comma separated)"><input className={inputClass} value={webhookForm.events} onChange={(e) => setWebhookForm({ ...webhookForm, events: e.target.value })} /></Field>
          </>}
          {createOpen === 'analytics' && <>
            <Field label="Date"><input className={inputClass} type="date" value={analyticsForm.date} onChange={(e) => setAnalyticsForm({ ...analyticsForm, date: e.target.value })} /></Field>
            <Field label="Page views"><input className={inputClass} type="number" min="0" value={analyticsForm.pageViews} onChange={(e) => setAnalyticsForm({ ...analyticsForm, pageViews: e.target.value })} /></Field>
            <Field label="Unique visitors"><input className={inputClass} type="number" min="0" value={analyticsForm.uniqueVisitors} onChange={(e) => setAnalyticsForm({ ...analyticsForm, uniqueVisitors: e.target.value })} /></Field>
            <Field label="Sessions"><input className={inputClass} type="number" min="0" value={analyticsForm.sessions} onChange={(e) => setAnalyticsForm({ ...analyticsForm, sessions: e.target.value })} /></Field>
          </>}
          {createOpen === 'plan' && <>
            <Field label="Name"><input className={inputClass} value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} /></Field>
            <Field label="Monthly price"><input className={inputClass} type="number" min="0" step="0.01" value={planForm.priceMonthly} onChange={(e) => setPlanForm({ ...planForm, priceMonthly: e.target.value })} /></Field>
            <Field label="Yearly price"><input className={inputClass} type="number" min="0" step="0.01" value={planForm.priceYearly} onChange={(e) => setPlanForm({ ...planForm, priceYearly: e.target.value })} /></Field>
          </>}
          {createOpen === 'subscription' && <>
            <Field label="Plan"><select className={inputClass} value={subForm.planId} onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}><option value="">Select a plan</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Billing interval"><select className={inputClass} value={subForm.billingInterval} onChange={(e) => setSubForm({ ...subForm, billingInterval: e.target.value })}>{['monthly', 'yearly', 'quarterly', 'weekly'].map((b) => <option key={b} value={b}>{humanize(b)}</option>)}</select></Field>
            <Field label="Trial days"><input className={inputClass} type="number" min="0" value={subForm.trialDays} onChange={(e) => setSubForm({ ...subForm, trialDays: e.target.value })} /></Field>
          </>}
        </Dialog>
      )}

      <p className="text-[11px] text-slate-400">
        Tenant configuration is isolated per organisation. Branding, theming, templates, flags and custom
        pages are applied to the tenant surface; webhooks and analytics expose operational visibility.
      </p>
    </div>
  );
}
