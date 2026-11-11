'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TriangleAlert,
  Zap,
  ShieldCheck,
  Layers,
  Package,
  MessageSquare,
  Users,
  HardDrive,
  Infinity as InfinityIcon,
  ChevronDown,
  ChevronUp,
  Clock,
  Check,
  Activity,
  Info,
} from 'lucide-react';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Toaster, toast } from 'sonner';
import { AdminPageHeader, StatCard, errorMessage } from '@/components/admin/admin-ui';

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
    return { label: `${num}`, isUnlimited: false, unit: 'MB' };
  }
  if (key.includes('inquir')) {
    return { label: `${num.toLocaleString('en-IN')}`, isUnlimited: false, unit: '/ mo' };
  }
  if (key.includes('product')) {
    return { label: `${num.toLocaleString('en-IN')}`, isUnlimited: false, unit: 'items' };
  }
  if (key.includes('member') || key.includes('team')) {
    return { label: `${num}`, isUnlimited: false, unit: num === 1 ? 'seat' : 'seats' };
  }
  return { label: String(rawVal ?? '0'), isUnlimited: false, unit: '' };
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition-colors focus:border-slate-500 focus:ring-1 focus:ring-slate-500/20';

const emptyForm = {
  id: '',
  name: '',
  price: '0',
  currency: 'INR',
  interval: 'monthly' as 'monthly' | 'yearly',
  features: '',
  selectedPresets: [] as string[],
  max_products: '100',
  max_inquiries: '50',
  max_team_members: '5',
  max_storage_mb: '1024',
  is_active: true,
};

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyJob, setBusyJob] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedFeatures, setExpandedFeatures] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ plans: Plan[] }>('/plans');
      setPlans(data.plans || []);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load plans'));
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFeatures = (planId: string) => {
    setExpandedFeatures((prev) => ({
      ...prev,
      [planId]: !prev[planId],
    }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      selectedPresets: ['browse_suppliers', 'view_profiles', 'advanced_search'],
    });
    setModalOpen(true);
  };

  const openEdit = (plan: Plan) => {
    setEditingId(plan.id);
    const planFeatures = plan.features || [];
    const presets = planFeatures.filter((f) =>
      STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );
    const customList = planFeatures.filter(
      (f) => !STANDARD_FEATURE_PRESETS.some((preset) => preset.id === f),
    );

    setForm({
      id: plan.id,
      name: plan.name,
      price: String(plan.price),
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: customList.join(', '),
      selectedPresets: presets,
      max_products: String(plan.limits?.max_products ?? ''),
      max_inquiries: String(plan.limits?.max_inquiries ?? ''),
      max_team_members: String(plan.limits?.max_team_members ?? ''),
      max_storage_mb: String(plan.limits?.max_storage_mb ?? ''),
      is_active: plan.is_active !== false,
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

    // Merge preset features + custom typed features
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
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to save plan'));
    } finally {
      setSaving(false);
    }
  };

  const deletePlan = async (plan: Plan) => {
    if (!window.confirm(`Are you sure you want to delete custom plan "${plan.name}" (${plan.id})?`)) {
      return;
    }
    try {
      await apiPost(`/admin/plans/${plan.id}/delete`);
      toast.success(`Plan "${plan.name}" deleted`);
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to delete plan'));
    }
  };

  const runJob = async (job: 'dunning' | 'trials') => {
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
    <div className="space-y-6">
      <Toaster position="top-right" richColors />

      {/* Page Header */}
      <AdminPageHeader
        title="Subscription plans"
        description="Configure tier pricing, resource quotas, and platform features for self-serve and custom enterprise organizations."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              disabled={loading}
              leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
              className="!rounded-none border-slate-300 hover:bg-slate-50"
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={openCreate}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="!rounded-none bg-slate-900 text-white hover:bg-slate-800"
            >
              New plan
            </Button>
          </div>
        }
      />

      {/* Stat Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active Plans"
          value={activePlansCount}
          hint={`${plans.length} total registered plans`}
          icon={<Layers className="h-4 w-4 text-emerald-600" />}
          tone="emerald"
        />
        <StatCard
          label="Base System Tiers"
          value={basePlansCount}
          hint="Free, Premium, Enterprise"
          icon={<Zap className="h-4 w-4 text-blue-600" />}
          tone="blue"
        />
        <StatCard
          label="Custom Tiers"
          value={customPlansCount}
          hint={customPlansCount > 0 ? 'Custom database tiers' : 'None created yet'}
          icon={<CreditCard className="h-4 w-4 text-violet-600" />}
          tone="violet"
        />
        <StatCard
          label="Billing Jobs"
          value="Automated"
          hint="Dunning & Trial expiration"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
          tone="amber"
        />
      </div>

      {/* Plan Grid */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="border border-slate-200 bg-white p-6 shadow-none">
              <Skeleton className="h-6 w-32 mb-3" />
              <Skeleton className="h-10 w-24 mb-6" />
              <div className="space-y-2 mb-6">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-2/3" />
              </div>
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const isBase = BASE_PLANS.includes(plan.id);
            const isFree = plan.id === 'free';
            const isPremium = plan.id === 'premium';
            const isEnterprise = plan.id === 'enterprise';
            const isExpanded = !!expandedFeatures[plan.id];
            const features = plan.features || [];
            const displayFeatures = isExpanded ? features : features.slice(0, 5);
            const hasMoreFeatures = features.length > 5;

            // Tier styling
            let borderStyle = 'border-slate-200';
            let headerBg = 'bg-white';
            let tierBadge = <Badge variant="default">Custom</Badge>;
            let tierIcon = <Layers className="h-4 w-4 text-slate-500" />;
            let tagDescription = 'Tailored limits & contract features for specific partner accounts.';

            if (isFree) {
              borderStyle = 'border-slate-300';
              tierBadge = (
                <span className="inline-flex items-center gap-1 border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  Starter Tier
                </span>
              );
              tierIcon = <Zap className="h-4 w-4 text-slate-600" />;
              tagDescription = 'Free onboarding access for verified suppliers and buyer discovery.';
            } else if (isPremium) {
              borderStyle = 'border-blue-500 ring-1 ring-blue-500/20';
              headerBg = 'bg-gradient-to-r from-blue-50/60 to-indigo-50/40';
              tierBadge = (
                <span className="inline-flex items-center gap-1 border border-blue-300 bg-blue-100/90 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                  <Sparkles className="h-2.5 w-2.5" /> Most Popular
                </span>
              );
              tierIcon = <Sparkles className="h-4 w-4 text-blue-600" />;
              tagDescription = 'High-growth suppliers with priority listing, RFQ bidding & analytics.';
            } else if (isEnterprise) {
              borderStyle = 'border-violet-300';
              headerBg = 'bg-gradient-to-r from-violet-50/50 to-slate-50';
              tierBadge = (
                <span className="inline-flex items-center gap-1 border border-violet-300 bg-violet-100/90 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                  Scale & Custom
                </span>
              );
              tierIcon = <ShieldCheck className="h-4 w-4 text-violet-600" />;
              tagDescription = 'Large procurement enterprises, multi-branch teams & custom ERP integrations.';
            }

            // Quotas
            const quotaProducts = formatQuota('max_products', plan.limits?.max_products);
            const quotaInquiries = formatQuota('max_inquiries', plan.limits?.max_inquiries);
            const quotaTeam = formatQuota('max_team_members', plan.limits?.max_team_members);
            const quotaStorage = formatQuota('max_storage_mb', plan.limits?.max_storage_mb);

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between border bg-white shadow-none transition-shadow hover:shadow-md ${borderStyle}`}
              >
                {/* Top Banner for Premium */}
                {isPremium && (
                  <div className="bg-blue-600 py-1 text-center text-[10px] font-black uppercase tracking-wider text-white">
                    Recommended For Sourcing Growth
                  </div>
                )}

                <div className="p-5">
                  {/* Card Header */}
                  <div className={`-mx-5 -mt-5 mb-5 border-b border-slate-100 p-5 ${headerBg}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-black text-slate-900">{plan.name}</h3>
                          {tierBadge}
                          {plan.is_active === false && (
                            <Badge variant="danger">Inactive</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{tagDescription}</p>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-slate-200 bg-white shadow-xs">
                        {tierIcon}
                      </div>
                    </div>

                    {/* Price Header */}
                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="text-xs font-bold text-slate-500">{plan.currency || 'INR'}</span>
                      <span className="text-3xl font-black tracking-tight text-slate-900 tabular-nums">
                        {Number(plan.price || 0).toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        / {plan.interval || 'monthly'}
                      </span>
                    </div>
                  </div>

                  {/* Resource Quotas Box */}
                  <div className="mb-5 border border-slate-200 bg-slate-50/70 p-3">
                    <p className="mb-2.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <span>Resource Entitlements</span>
                      <Info className="h-3 w-3 text-slate-400" />
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {/* Products */}
                      <div className="border border-slate-200 bg-white p-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                          <Package className="h-3 w-3 text-slate-400" />
                          <span>Product Catalog</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span
                            className={`text-sm font-black tabular-nums ${
                              quotaProducts.isUnlimited ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            {quotaProducts.label}
                          </span>
                          {!quotaProducts.isUnlimited && (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {quotaProducts.unit}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Inquiries */}
                      <div className="border border-slate-200 bg-white p-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                          <MessageSquare className="h-3 w-3 text-slate-400" />
                          <span>Inquiries</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span
                            className={`text-sm font-black tabular-nums ${
                              quotaInquiries.isUnlimited ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            {quotaInquiries.label}
                          </span>
                          {!quotaInquiries.isUnlimited && (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {quotaInquiries.unit}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Team Members */}
                      <div className="border border-slate-200 bg-white p-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                          <Users className="h-3 w-3 text-slate-400" />
                          <span>Team Seats</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span
                            className={`text-sm font-black tabular-nums ${
                              quotaTeam.isUnlimited ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            {quotaTeam.label}
                          </span>
                          {!quotaTeam.isUnlimited && (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {quotaTeam.unit}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Storage */}
                      <div className="border border-slate-200 bg-white p-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                          <HardDrive className="h-3 w-3 text-slate-400" />
                          <span>Cloud Storage</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span
                            className={`text-sm font-black tabular-nums ${
                              quotaStorage.isUnlimited ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            {quotaStorage.label}
                          </span>
                          {!quotaStorage.isUnlimited && (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {quotaStorage.unit}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Included Features List */}
                  <div>
                    <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Included Capabilities ({features.length})
                    </p>
                    <ul className="space-y-2">
                      {displayFeatures.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-slate-700">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="leading-tight">{formatFeature(feat)}</span>
                        </li>
                      ))}
                    </ul>

                    {hasMoreFeatures && (
                      <button
                        onClick={() => toggleFeatures(plan.id)}
                        className="mt-3 flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800"
                      >
                        {isExpanded ? (
                          <>
                            Show fewer capabilities <ChevronUp className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            +{features.length - 5} more capabilities <ChevronDown className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Footer Controls for Custom Plans */}
                {!isBase && (
                  <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/50 p-4">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 !rounded-none border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                      onClick={() => openEdit(plan)}
                      leftIcon={<Pencil className="h-3 w-3" />}
                    >
                      Edit Plan
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none border-red-200 bg-white px-3 text-xs font-bold text-red-600 hover:bg-red-50 hover:border-red-300"
                      onClick={() => deletePlan(plan)}
                      leftIcon={<Trash2 className="h-3 w-3" />}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Billing Maintenance Operations Panel */}
      <Card className="!rounded-none border-slate-200 shadow-none">
        <div className="border-b border-slate-100 p-4 sm:flex sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-amber-200 bg-amber-50">
              <Activity className="h-4 w-4 text-amber-700" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Billing & Lifecycle Operations</h3>
              <p className="text-xs text-slate-500">
                Trigger on-demand background sweeps for payment retries, overdue downgrades, and trial expirations.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 sm:mt-0">
            <span className="inline-flex items-center gap-1.5 border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Scheduled Cron Active
            </span>
          </div>
        </div>

        <div className="grid gap-4 p-4 md:grid-cols-2">
          {/* Dunning Job */}
          <div className="flex flex-col justify-between border border-slate-200 bg-slate-50/50 p-4">
            <div>
              <div className="flex items-center gap-2 font-black text-xs text-slate-900">
                <TriangleAlert className="h-4 w-4 text-amber-600" />
                <span>Subscription Dunning Sweep</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                Inspects past-due invoices, attempts webhook/gateway charge retries, sends customer notifications, and auto-downgrades uncollected accounts to the Free tier.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Action: /admin/dunning/run
              </span>
              <Button
                variant="outline"
                size="sm"
                className="!rounded-none border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100"
                isLoading={busyJob === 'dunning'}
                onClick={() => runJob('dunning')}
                leftIcon={<TriangleAlert className="h-3.5 w-3.5 text-amber-600" />}
              >
                Run Dunning
              </Button>
            </div>
          </div>

          {/* Trials Job */}
          <div className="flex flex-col justify-between border border-slate-200 bg-slate-50/50 p-4">
            <div>
              <div className="flex items-center gap-2 font-black text-xs text-slate-900">
                <Clock className="h-4 w-4 text-blue-600" />
                <span>Trial Expiration Sweep</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                Sweeps organizations on active trial subscriptions whose trial end timestamp has elapsed, smoothly transitioning their workspace to the Free base plan.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Action: /admin/trials/expire
              </span>
              <Button
                variant="outline"
                size="sm"
                className="!rounded-none border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100"
                isLoading={busyJob === 'trials'}
                onClick={() => runJob('trials')}
                leftIcon={<RefreshCw className="h-3.5 w-3.5 text-blue-600" />}
              >
                Expire Trials
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Plan Builder Modal (Create / Edit) */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Custom Plan: ${editingId}` : 'Create Custom Subscription Plan'}
        size="lg"
      >
        <div className="space-y-5">
          {/* Section 1: Identity & Pricing */}
          <div>
            <h4 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
              1. Plan Identity & Pricing
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              {!editingId && (
                <label className="text-[11px] font-bold text-slate-700">
                  Plan Slug / ID (Optional)
                  <input
                    className={`${fieldClass} mt-1`}
                    placeholder="e.g. enterprise-gold (auto-generated if empty)"
                    value={form.id || ''}
                    onChange={(event) => setForm({ ...form, id: event.target.value })}
                  />
                </label>
              )}
              <label className="text-[11px] font-bold text-slate-700">
                Plan Display Name *
                <input
                  className={`${fieldClass} mt-1`}
                  placeholder="e.g. Enterprise Silver"
                  value={form.name || ''}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Price Amount *
                <input
                  type="number"
                  min={0}
                  className={`${fieldClass} mt-1 font-mono`}
                  placeholder="e.g. 4999"
                  value={form.price || ''}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Currency
                <select
                  className={`${fieldClass} mt-1`}
                  value={form.currency || 'INR'}
                  onChange={(event) => setForm({ ...form, currency: event.target.value })}
                >
                  <option value="INR">INR (₹ Indian Rupee)</option>
                  <option value="USD">USD ($ US Dollar)</option>
                  <option value="EUR">EUR (€ Euro)</option>
                  <option value="AED">AED (د.إ UAE Dirham)</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-700 sm:col-span-2">
                Billing Cycle Interval
                <select
                  className={`${fieldClass} mt-1`}
                  value={form.interval || 'monthly'}
                  onChange={(event) =>
                    setForm({ ...form, interval: event.target.value as 'monthly' | 'yearly' })
                  }
                >
                  <option value="monthly">Monthly Recurring</option>
                  <option value="yearly">Yearly Contract (Annual)</option>
                </select>
              </label>
            </div>
          </div>

          {/* Section 2: Resource Quotas */}
          <div>
            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                2. Resource Quotas & Limits
              </h4>
              <span className="text-[10px] text-slate-400 font-medium">Use -1 for Unlimited</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Max Products */}
              <div className="border border-slate-200 p-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">Max Products</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_products')}
                    className={`text-[10px] font-bold px-1.5 py-0.5 border ${
                      form.max_products === '-1'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className={`${fieldClass} mt-1.5 font-mono`}
                  value={form.max_products || ''}
                  onChange={(event) => setForm({ ...form, max_products: event.target.value })}
                />
              </div>

              {/* Max Inquiries */}
              <div className="border border-slate-200 p-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">Max Monthly Inquiries</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_inquiries')}
                    className={`text-[10px] font-bold px-1.5 py-0.5 border ${
                      form.max_inquiries === '-1'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className={`${fieldClass} mt-1.5 font-mono`}
                  value={form.max_inquiries || ''}
                  onChange={(event) => setForm({ ...form, max_inquiries: event.target.value })}
                />
              </div>

              {/* Max Team Members */}
              <div className="border border-slate-200 p-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">Team Seats</span>
                  <button
                    type="button"
                    onClick={() => setUnlimitedQuota('max_team_members')}
                    className={`text-[10px] font-bold px-1.5 py-0.5 border ${
                      form.max_team_members === '-1'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    ∞ Unlimited
                  </button>
                </div>
                <input
                  type="number"
                  className={`${fieldClass} mt-1.5 font-mono`}
                  value={form.max_team_members || ''}
                  onChange={(event) => setForm({ ...form, max_team_members: event.target.value })}
                />
              </div>

              {/* Max Storage (MB) */}
              <div className="border border-slate-200 p-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">Storage (MB)</span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {Number(form.max_storage_mb) >= 1024
                      ? `~${(Number(form.max_storage_mb) / 1024).toFixed(1)} GB`
                      : `${form.max_storage_mb || 0} MB`}
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  className={`${fieldClass} mt-1.5 font-mono`}
                  value={form.max_storage_mb || ''}
                  onChange={(event) => setForm({ ...form, max_storage_mb: event.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Section 3: Feature Presets & Capabilities */}
          <div>
            <h4 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
              3. Platform Capabilities & Features
            </h4>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {STANDARD_FEATURE_PRESETS.map((preset) => {
                const selected = form.selectedPresets.includes(preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => togglePreset(preset.id)}
                    className={`flex items-center gap-2 border p-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-blue-500 bg-blue-50/70 text-blue-900 font-bold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center border ${
                        selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="block text-[11px] font-bold text-slate-700">
              Additional Custom Feature Keys (Comma or line separated)
              <textarea
                className={`${fieldClass} mt-1 min-h-[64px]`}
                placeholder="e.g. erp_sap_connector, priority_sla_4h"
                value={form.features || ''}
                onChange={(event) => setForm({ ...form, features: event.target.value })}
              />
            </label>
          </div>

          {/* Active Status */}
          <div className="border-t border-slate-100 pt-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded-none border-slate-300 text-blue-600 focus:ring-0"
                checked={form.is_active !== false}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              />
              <span>Plan is active and discoverable for customer assignment</span>
            </label>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button
            variant="outline"
            size="sm"
            className="!rounded-none border-slate-300"
            onClick={() => setModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className="!rounded-none bg-slate-900 text-white hover:bg-slate-800"
            isLoading={saving}
            onClick={savePlan}
          >
            {editingId ? 'Save changes' : 'Create plan'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
