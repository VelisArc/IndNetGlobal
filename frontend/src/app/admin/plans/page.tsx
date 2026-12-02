'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  HardDrive,
  Infinity as InfinityIcon,
  Layers,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  Users,
  Zap,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
} from '@/components/admin/admin-ui';
import { Toaster, toast } from 'sonner';

interface Plan {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: 'monthly' | 'yearly';
  features: string[];
  limits: Record<string, any>;
  is_active: boolean;
  contact_only?: boolean;
}

const BASE_PLANS = ['free', 'premium', 'enterprise'];

const FEATURE_LABELS: Record<string, string> = {
  browse_suppliers: 'Browse verified suppliers',
  view_profiles: 'Company profiles & contact details',
  send_3_inquiries_per_month: '3 sourcing inquiries per month',
  basic_search: 'Marketplace search & categories',
  unlimited_inquiries: 'Unlimited sourcing inquiries',
  advanced_search: 'Advanced search, filters & saved views',
  priority_listing: 'Priority marketplace listing',
  verified_badge: 'Verified supplier badge',
  analytics_dashboard: 'Sourcing analytics dashboard',
  team_members_5: 'Up to 5 team members',
  team_members_unlimited: 'Unlimited team members & branches',
  export_data: 'CSV exports for records & reports',
  api_access: 'Workspace API keys & integrations',
  custom_branding: 'Custom branding & buyer portal',
  dedicated_support: 'Dedicated onboarding & account manager',
};

const STANDARD_FEATURE_PRESETS = [
  { id: 'browse_suppliers', label: 'Browse verified suppliers' },
  { id: 'view_profiles', label: 'Company profiles & contact details' },
  { id: 'unlimited_inquiries', label: 'Unlimited sourcing inquiries' },
  { id: 'advanced_search', label: 'Advanced search & filters' },
  { id: 'priority_listing', label: 'Priority marketplace listing' },
  { id: 'verified_badge', label: 'Verified supplier badge' },
  { id: 'analytics_dashboard', label: 'Analytics dashboard' },
  { id: 'export_data', label: 'CSV exports for records' },
  { id: 'api_access', label: 'API access & webhooks' },
  { id: 'custom_branding', label: 'Custom branding & portal' },
  { id: 'dedicated_support', label: 'Dedicated support & SLA' },
];

function formatFeature(key: string): string {
  if (FEATURE_LABELS[key]) return FEATURE_LABELS[key];
  return key
    .replace(/^max_/, '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatQuota(key: string, rawVal: any): { label: string; isUnlimited: boolean; unit: string } {
  const num = Number(rawVal);
  if (num === -1) {
    return { label: 'Unlimited', isUnlimited: true, unit: '∞' };
  }
  if (key.includes('storage')) {
    if (num >= 1024) {
      const gb = Math.round((num / 1024) * 10) / 10;
      return { label: `${gb}`, isUnlimited: false, unit: 'GB' };
    }
    return { label: `${num || 0}`, isUnlimited: false, unit: 'MB' };
  }
  return { label: `${num || 0}`, isUnlimited: false, unit: '' };
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // True when the console fell back to the public catalogue because the
  // authenticated admin endpoint was unavailable. Mutations are then hidden:
  // they would fail anyway, and showing them implied admin capability.
  const [readOnly, setReadOnly] = useState(false);
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [expandedFeatures, setExpandedFeatures] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyJob, setBusyJob] = useState<'dunning' | 'trials' | null>(null);

  const [form, setForm] = useState<{
    id?: string;
    name: string;
    price: string | number;
    currency: string;
    interval: 'monthly' | 'yearly';
    features: string;
    selectedPresets: string[];
    max_products: string;
    max_inquiries: string;
    max_team_members: string;
    max_storage_mb: string;
    is_active: boolean;
  }>({
    name: '',
    price: 0,
    currency: 'INR',
    interval: 'monthly',
    features: '',
    selectedPresets: [],
    max_products: '10',
    max_inquiries: '3',
    max_team_members: '1',
    max_storage_mb: '100',
    is_active: true,
  });

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      let list: Plan[] = [];
      try {
        const data = await apiGet<any>('/admin/plans');
        list = Array.isArray(data) ? data : data?.plans ?? [];
        setReadOnly(false);
      } catch {
        const pub = await apiGet<any>('/plans');
        list = Array.isArray(pub) ? pub : pub?.plans ?? [];
        setReadOnly(true);
      }
      setPlans(list);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load subscription plans'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFeatures = (planId: string) => {
    setExpandedFeatures((prev) => ({ ...prev, [planId]: !prev[planId] }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({
      id: '',
      name: '',
      price: 2999,
      currency: 'INR',
      interval: 'monthly',
      features: '',
      selectedPresets: [
        'browse_suppliers',
        'view_profiles',
        'unlimited_inquiries',
        'advanced_search',
        'priority_listing',
        'verified_badge',
      ],
      max_products: '100',
      max_inquiries: '-1',
      max_team_members: '5',
      max_storage_mb: '5000',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (plan: Plan) => {
    setEditingId(plan.id);
    const existingFeatures = Array.isArray(plan.features) ? plan.features : [];
    const matchedPresets = existingFeatures.filter((f) =>
      STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );
    const customFeatures = existingFeatures.filter(
      (f) => !STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );

    setForm({
      id: plan.id,
      name: plan.name || '',
      price: plan.price ?? 0,
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: customFeatures.join('\n'),
      selectedPresets: matchedPresets,
      max_products: String(plan.limits?.max_products ?? 10),
      max_inquiries: String(plan.limits?.max_inquiries ?? 3),
      max_team_members: String(plan.limits?.max_team_members ?? 1),
      max_storage_mb: String(plan.limits?.max_storage_mb ?? 100),
      is_active: plan.is_active !== false,
    });
    setModalOpen(true);
  };

  /** Base plans are fixed server-side; duplicating is the supported path. */
  const openDuplicate = (plan: Plan) => {
    setEditingId(null);
    const existingFeatures = Array.isArray(plan.features) ? plan.features : [];
    const matchedPresets = existingFeatures.filter((f) =>
      STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );
    const customFeatures = existingFeatures.filter(
      (f) => !STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );

    setForm({
      id: '',
      name: `${plan.name || 'Plan'} Copy`,
      price: plan.price ?? 0,
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: customFeatures.join('\n'),
      selectedPresets: matchedPresets,
      max_products: String(plan.limits?.max_products ?? 10),
      max_inquiries: String(plan.limits?.max_inquiries ?? 3),
      max_team_members: String(plan.limits?.max_team_members ?? 1),
      max_storage_mb: String(plan.limits?.max_storage_mb ?? 100),
      is_active: true,
    });
    setModalOpen(true);
  };

  const togglePreset = (presetId: string) => {
    setForm((prev) => {
      const exists = prev.selectedPresets.includes(presetId);
      return {
        ...prev,
        selectedPresets: exists
          ? prev.selectedPresets.filter((id) => id !== presetId)
          : [...prev.selectedPresets, presetId],
      };
    });
  };

  const setUnlimitedQuota = (field: 'max_products' | 'max_inquiries' | 'max_team_members') => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field] === '-1' ? '100' : '-1',
    }));
  };

  const savePlan = async () => {
    if (readOnly) {
      toast.error('Admin plan management is unavailable for your session. Showing the public catalogue in read-only mode.');
      return;
    }
    if (!String(form.name || '').trim()) {
      toast.error('Plan name is required');
      return;
    }
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      toast.error('Price must be a non-negative number');
      return;
    }

    const limits: Record<string, number> = {};
    for (const key of ['max_products', 'max_inquiries', 'max_team_members', 'max_storage_mb'] as const) {
      const value = Number(form[key]);
      if (Number.isFinite(value)) limits[key] = value;
    }

    const customFeatures = String(form.features || '')
      .split(/[\n,]/)
      .map((value) => value.trim())
      .filter(Boolean);
    const combinedFeatures = Array.from(new Set([...form.selectedPresets, ...customFeatures]));

    const payload = {
      name: String(form.name).trim(),
      price,
      currency: form.currency || 'INR',
      interval: form.interval === 'yearly' ? 'yearly' : 'monthly',
      features: combinedFeatures,
      limits,
      is_active: form.is_active !== false,
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiPut(`/admin/plans/${editingId}`, payload);
        toast.success(`Plan "${payload.name}" updated successfully`);
      } else {
        await apiPost('/admin/plans', {
          ...payload,
          ...(String(form.id || '').trim() ? { id: String(form.id).trim() } : {}),
        });
        toast.success(`Plan "${payload.name}" created successfully`);
      }
      setModalOpen(false);
      void load();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to save plan'));
    } finally {
      setSaving(false);
    }
  };

  const deletePlan = async (plan: Plan) => {
    if (readOnly) {
      toast.error('Admin plan management is unavailable for your session.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete custom plan "${plan.name}" (${plan.id})?`)) {
      return;
    }
    try {
      await apiPost(`/admin/plans/${plan.id}/delete`);
      toast.success(`Plan "${plan.name}" deleted`);
      void load();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to delete plan'));
    }
  };

  const runJob = async (job: 'dunning' | 'trials') => {
    if (readOnly) {
      toast.error('Admin billing jobs are unavailable for your session.');
      return;
    }
    setBusyJob(job);
    try {
      const result = await apiPost<any>(
        job === 'dunning' ? '/admin/dunning/run' : '/admin/trials/expire',
      );
      if (job === 'dunning') {
        toast.success(
          `Dunning complete: ${result.retried ?? 0} retried, ${result.downgraded ?? 0} downgraded`,
        );
      } else {
        toast.success(`Expired ${result.expired_count ?? 0} trial subscription(s)`);
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Job failed'));
    } finally {
      setBusyJob(null);
    }
  };

  const activePlansCount = plans.filter((p) => p.is_active !== false).length;
  const basePlansCount = plans.filter((p) => BASE_PLANS.includes(p.id)).length;
  const customPlansCount = plans.filter((p) => !BASE_PLANS.includes(p.id)).length;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      {/* Header matching Verifications page */}
      <AdminPageHeader
        title="Subscription plans"
        description="Configure tier pricing, resource quotas, and platform features for self-serve and enterprise organizations."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load(true)}
              isLoading={refreshing}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none border-slate-300 text-xs"
            >
              Refresh
            </Button>
            {!readOnly && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreate}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                className="!rounded-none bg-slate-900 text-xs text-white hover:bg-slate-800"
              >
                New plan
              </Button>
            )}
          </div>
        }
      />

      {readOnly && (
        <div className="flex items-start gap-2 border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-bold">Read-only catalogue.</span> The authenticated plan-management endpoint is unavailable for this session, so the public plan list is shown. Plan changes and billing jobs are disabled; sign in with a platform owner, admin or finance role to manage plans.
          </p>
        </div>
      )}

      {/* High-density KPI Grid matching Verifications page */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Active Plans</p>
            <Layers className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{activePlansCount}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">{plans.length} total registered plans</p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Base System Tiers</p>
            <Zap className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{basePlansCount}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">Free, Premium, Enterprise</p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Custom Tiers</p>
            <CreditCard className="h-3.5 w-3.5 text-violet-600" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{customPlansCount}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {customPlansCount > 0 ? `${customPlansCount} custom contract tiers` : 'None created yet'}
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Billing Sweeps</p>
            <Clock className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900">Automated</p>
          <p className="mt-0.5 text-[10px] text-slate-400">Nightly dunning &amp; trial expiration</p>
        </div>
      </div>

      {/* View Switcher Tabs matching Verifications page */}
      <div className="flex border-b border-slate-200 bg-white px-2">
        <button
          type="button"
          onClick={() => setView('table')}
          className={`border-b-2 px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors ${
            view === 'table'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          High-Density Table View
        </button>
        <button
          type="button"
          onClick={() => setView('cards')}
          className={`border-b-2 px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors ${
            view === 'cards'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Tier Cards View
        </button>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} variant="card" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="No subscription plans found"
          description="Click New Plan to create your first pricing tier or run database seeds."
        />
      ) : view === 'table' ? (
        /* High-Density Corporate Table matching Verifications */
        <AdminTableShell>
          <AdminTableHead>
            <th className="p-3 text-left">Plan / Tier</th>
            <th className="p-3 text-left">Pricing</th>
            <th className="p-3 text-left">Quotas &amp; Limits</th>
            <th className="p-3 text-left">Entitlements</th>
            <th className="p-3 text-left">Status</th>
            <th className="p-3 text-right">Actions</th>
          </AdminTableHead>
          <tbody className="divide-y divide-slate-100">
            {plans.map((plan) => {
              const isBase = BASE_PLANS.includes(plan.id);
              const quotaProducts = formatQuota('max_products', plan.limits?.max_products);
              const quotaInquiries = formatQuota('max_inquiries', plan.limits?.max_inquiries);
              const quotaTeam = formatQuota('max_team_members', plan.limits?.max_team_members);
              const quotaStorage = formatQuota('max_storage_mb', plan.limits?.max_storage_mb);
              const featuresCount = Array.isArray(plan.features) ? plan.features.length : 0;

              return (
                <tr key={plan.id} className="hover:bg-slate-50/60 transition-colors text-[11px]">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{plan.name}</span>
                      {isBase ? (
                        <span className="border border-slate-200 bg-slate-100 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-slate-600">
                          Base Tier
                        </span>
                      ) : (
                        <span className="border border-violet-200 bg-violet-50 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                          Custom
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-400">ID: {plan.id}</p>
                  </td>

                  <td className="p-3">
                    {plan.price === 0 ? (
                      <span className="font-bold text-slate-900">Free (₹0)</span>
                    ) : (
                      <div>
                        <span className="font-bold tabular-nums text-slate-900">
                          {plan.currency === 'INR' ? '₹' : plan.currency}{' '}
                          {plan.price.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-500 font-normal"> / {plan.interval}</span>
                      </div>
                    )}
                  </td>

                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-700">
                        {quotaProducts.label} products
                      </span>
                      <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-700">
                        {quotaInquiries.label} inquiries
                      </span>
                      <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-700">
                        {quotaTeam.label} seats
                      </span>
                      <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-700">
                        {quotaStorage.label} {quotaStorage.unit}
                      </span>
                    </div>
                  </td>

                  <td className="p-3">
                    <span className="font-semibold text-slate-700">{featuresCount} features enabled</span>
                    <p className="mt-0.5 max-w-xs truncate text-[10px] text-slate-400">
                      {plan.features?.slice(0, 3).map(formatFeature).join(', ')}
                      {featuresCount > 3 ? ` +${featuresCount - 3} more` : ''}
                    </p>
                  </td>

                  <td className="p-3">
                    <StatusPill status={plan.is_active !== false ? 'active' : 'deactivated'} />
                  </td>

                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {readOnly ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Read-only</span>
                      ) : isBase ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDuplicate(plan)}
                          className="!rounded-none border-slate-300 text-[10px] font-bold h-7 px-2"
                          leftIcon={<Plus className="h-3 w-3" />}
                        >
                          Duplicate
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(plan)}
                          className="!rounded-none border-slate-300 text-[10px] font-bold h-7 px-2"
                          leftIcon={<Pencil className="h-3 w-3" />}
                        >
                          Edit
                        </Button>
                      )}
                      {!readOnly && !isBase && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => deletePlan(plan)}
                          className="!rounded-none border-red-200 text-[10px] font-bold h-7 px-2 text-red-600 hover:bg-red-50 hover:border-red-300"
                          leftIcon={<Trash2 className="h-3 w-3" />}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminTableShell>
      ) : (
        /* Crisp Clean Cards View */
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const isBase = BASE_PLANS.includes(plan.id);
            const isFree = plan.id === 'free';
            const isPremium = plan.id === 'premium';
            const isEnterprise = plan.id === 'enterprise';
            const isExpanded = !!expandedFeatures[plan.id];
            const features = plan.features || [];
            const displayFeatures = isExpanded ? features : features.slice(0, 5);
            const hasMoreFeatures = features.length > 5;

            const quotaProducts = formatQuota('max_products', plan.limits?.max_products);
            const quotaInquiries = formatQuota('max_inquiries', plan.limits?.max_inquiries);
            const quotaTeam = formatQuota('max_team_members', plan.limits?.max_team_members);
            const quotaStorage = formatQuota('max_storage_mb', plan.limits?.max_storage_mb);

            return (
              <div
                key={plan.id}
                className="flex flex-col justify-between border border-slate-200 bg-white p-4 shadow-none"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm">{plan.name}</h3>
                        {isBase ? (
                          <span className="border border-slate-200 bg-slate-100 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-slate-600">
                            Base
                          </span>
                        ) : (
                          <span className="border border-violet-200 bg-violet-50 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-violet-700">
                            Custom
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">ID: {plan.id}</p>
                    </div>
                    <StatusPill status={plan.is_active !== false ? 'active' : 'deactivated'} />
                  </div>

                  {/* Pricing Display */}
                  <div className="my-3 pb-3 border-b border-slate-100">
                    {plan.price === 0 ? (
                      <div className="text-xl font-black text-slate-900">Free</div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black tabular-nums text-slate-900">
                          {plan.currency === 'INR' ? '₹' : plan.currency}{' '}
                          {plan.price.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-slate-500 font-medium">/{plan.interval}</span>
                      </div>
                    )}
                  </div>

                  {/* Quotas Matrix */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] mb-4">
                    <div className="border border-slate-100 bg-slate-50 p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Products</p>
                      <p className="font-bold text-slate-800">{quotaProducts.label} {quotaProducts.unit}</p>
                    </div>
                    <div className="border border-slate-100 bg-slate-50 p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Inquiries</p>
                      <p className="font-bold text-slate-800">{quotaInquiries.label} {quotaInquiries.unit}</p>
                    </div>
                    <div className="border border-slate-100 bg-slate-50 p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Seats</p>
                      <p className="font-bold text-slate-800">{quotaTeam.label} {quotaTeam.unit}</p>
                    </div>
                    <div className="border border-slate-100 bg-slate-50 p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Storage</p>
                      <p className="font-bold text-slate-800">{quotaStorage.label} {quotaStorage.unit}</p>
                    </div>
                  </div>

                  {/* Features */}
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Included Capabilities ({features.length})
                    </p>
                    {displayFeatures.map((feat) => (
                      <div key={feat} className="flex items-center gap-1.5 text-xs text-slate-700">
                        <Check className="h-3 w-3 text-emerald-600 shrink-0" />
                        <span className="truncate">{formatFeature(feat)}</span>
                      </div>
                    ))}
                    {hasMoreFeatures && (
                      <button
                        onClick={() => toggleFeatures(plan.id)}
                        className="mt-2 text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-0.5"
                      >
                        {isExpanded ? 'Show fewer' : `+${features.length - 5} more capabilities`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-mono">
                    {plan.interval === 'yearly' ? 'Annual contract' : 'Monthly recurring'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {readOnly ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Read-only</span>
                    ) : isBase ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openDuplicate(plan)}
                        className="!rounded-none border-slate-300 text-[10px] font-bold h-7 px-2"
                        leftIcon={<Plus className="h-3 w-3" />}
                      >
                        Duplicate
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(plan)}
                        className="!rounded-none border-slate-300 text-[10px] font-bold h-7 px-2"
                        leftIcon={<Pencil className="h-3 w-3" />}
                      >
                        Edit
                      </Button>
                    )}
                    {!readOnly && !isBase && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => deletePlan(plan)}
                        className="!rounded-none border-red-200 text-[10px] font-bold h-7 px-2 text-red-600 hover:bg-red-50 hover:border-red-300"
                        leftIcon={<Trash2 className="h-3 w-3" />}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Billing Maintenance Operations Panel */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Billing &amp; Lifecycle Operations</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Trigger automated sweeps for invoice dunning, failed charge retries, and trial expirations.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Automated Cron Ready
          </span>
        </div>

        <div className="grid gap-3 p-4 md:grid-cols-2">
          <div className="flex flex-col justify-between border border-slate-200 bg-slate-50/50 p-3">
            <div>
              <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                <TriangleAlert className="h-3.5 w-3.5 text-amber-600" />
                <span>Subscription Dunning Sweep</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                Inspects past-due invoices, attempts webhook/gateway retries, and downgrades uncollected accounts to the Free tier.
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between">
              <span className="font-mono text-[9px] text-slate-400">Endpoint: /admin/dunning/run</span>
              <Button
                variant="outline"
                size="sm"
                className="!rounded-none border-slate-300 bg-white text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                isLoading={busyJob === 'dunning'}
                disabled={readOnly}
                onClick={() => runJob('dunning')}
                leftIcon={<TriangleAlert className="h-3.5 w-3.5 text-amber-600" />}
              >
                Run Dunning
              </Button>
            </div>
          </div>

          <div className="flex flex-col justify-between border border-slate-200 bg-slate-50/50 p-3">
            <div>
              <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                <span>Trial Expiration Sweep</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                Sweeps organizations on active trial subscriptions whose trial end timestamp has elapsed, smoothly transitioning their workspace.
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between">
              <span className="font-mono text-[9px] text-slate-400">Endpoint: /admin/trials/expire</span>
              <Button
                variant="outline"
                size="sm"
                className="!rounded-none border-slate-300 bg-white text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                isLoading={busyJob === 'trials'}
                disabled={readOnly}
                onClick={() => runJob('trials')}
                leftIcon={<RefreshCw className="h-3.5 w-3.5 text-blue-600" />}
              >
                Expire Trials
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Plan Builder Modal (Clean Verifications styling) */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Plan: ${editingId}` : 'Create Subscription Plan'}
        size="lg"
      >
        <div className="space-y-4 text-xs">
          {/* Identity & Pricing */}
          <div className="border border-slate-200 bg-white p-3">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
              Plan Identity &amp; Pricing
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              {!editingId && (
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                    Plan Slug / ID (Optional)
                  </label>
                  <input
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:ring-0 font-mono"
                    placeholder="e.g. enterprise-gold"
                    value={form.id || ''}
                    onChange={(event) => setForm({ ...form, id: event.target.value })}
                  />
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                  Plan Display Name *
                </label>
                <input
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:ring-0"
                  placeholder="e.g. Enterprise Silver"
                  value={form.name || ''}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                  Price Amount *
                </label>
                <input
                  type="number"
                  min={0}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:ring-0 font-mono"
                  placeholder="e.g. 2999"
                  value={form.price || ''}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                  Currency
                </label>
                <select
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:ring-0"
                  value={form.currency || 'INR'}
                  onChange={(event) => setForm({ ...form, currency: event.target.value })}
                >
                  <option value="INR">INR (₹ Indian Rupee)</option>
                  <option value="USD">USD ($ US Dollar)</option>
                  <option value="EUR">EUR (€ Euro)</option>
                  <option value="AED">AED (د.إ UAE Dirham)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                  Billing Cycle Interval
                </label>
                <select
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:ring-0"
                  value={form.interval || 'monthly'}
                  onChange={(event) =>
                    setForm({ ...form, interval: event.target.value as 'monthly' | 'yearly' })
                  }
                >
                  <option value="monthly">Monthly Recurring</option>
                  <option value="yearly">Yearly Contract (Annual)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quotas */}
          <div className="border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1 mb-2">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Resource Quotas &amp; Limits
              </h4>
              <span className="text-[9px] text-slate-400 font-mono">Use -1 for Unlimited</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="border border-slate-100 bg-slate-50 p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-600">Max Products</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_products')}
                    className={`text-[9px] font-bold px-1.5 py-0.5 border ${
                      form.max_products === '-1'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className="w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-slate-900 font-mono"
                  value={form.max_products || ''}
                  onChange={(event) => setForm({ ...form, max_products: event.target.value })}
                />
              </div>

              <div className="border border-slate-100 bg-slate-50 p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-600">Max Inquiries</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_inquiries')}
                    className={`text-[9px] font-bold px-1.5 py-0.5 border ${
                      form.max_inquiries === '-1'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className="w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-slate-900 font-mono"
                  value={form.max_inquiries || ''}
                  onChange={(event) => setForm({ ...form, max_inquiries: event.target.value })}
                />
              </div>

              <div className="border border-slate-100 bg-slate-50 p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-600">Max Team Seats</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_team_members')}
                    className={`text-[9px] font-bold px-1.5 py-0.5 border ${
                      form.max_team_members === '-1'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className="w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-slate-900 font-mono"
                  value={form.max_team_members || ''}
                  onChange={(event) => setForm({ ...form, max_team_members: event.target.value })}
                />
              </div>

              <div className="border border-slate-100 bg-slate-50 p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-600">Cloud Storage (MB)</span>
                  <span className="text-[9px] text-slate-400 font-mono">5000 MB = 5 GB</span>
                </div>
                <input
                  type="number"
                  className="w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-slate-900 font-mono"
                  value={form.max_storage_mb || ''}
                  onChange={(event) => setForm({ ...form, max_storage_mb: event.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Standard Presets */}
          <div className="border border-slate-200 bg-white p-3">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
              Included Standard Entitlements
            </h4>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {STANDARD_FEATURE_PRESETS.map((preset) => {
                const checked = form.selectedPresets.includes(preset.id);
                return (
                  <label
                    key={preset.id}
                    className={`flex items-center gap-2 p-1.5 border cursor-pointer transition-colors ${
                      checked
                        ? 'border-slate-900 bg-slate-50 text-slate-900 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePreset(preset.id)}
                      className="h-3.5 w-3.5 rounded-none border-slate-300 text-slate-900 focus:ring-0"
                    />
                    <span className="text-[11px] truncate">{preset.label}</span>
                  </label>
                );
              })}
            </div>

            <div className="mt-3">
              <label className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block mb-1">
                Custom Feature Keys (one per line)
              </label>
              <textarea
                rows={2}
                className="w-full border border-slate-300 bg-white p-2 text-xs text-slate-900 outline-none focus:border-slate-900 font-mono"
                placeholder="dedicated_account_manager&#10;custom_sla_4h"
                value={form.features}
                onChange={(event) => setForm({ ...form, features: event.target.value })}
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                className="h-3.5 w-3.5 rounded-none border-slate-300 text-slate-900 focus:ring-0"
              />
              <span className="text-xs font-semibold text-slate-700">Tier is Active for Subscriptions</span>
            </label>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="!rounded-none border-slate-300 text-xs"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="!rounded-none bg-slate-900 text-white hover:bg-slate-800 text-xs"
                isLoading={saving}
                onClick={savePlan}
              >
                {editingId ? 'Save Changes' : 'Create Plan'}
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
