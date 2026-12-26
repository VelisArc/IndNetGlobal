'use client';

import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  Check,
  Flag,
  Layers,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import {
  AdminPageHeader,
  StatCard,
  ToneChip,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface FeatureFlag {
  key: string;
  label: string;
  description: string;
  category: string;
  enabled: boolean;
  enforced: boolean;
  updated_at: string;
  updated_by?: string | null;
}

export default function AdminFeatureFlagsPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<FeatureFlag[]>('/private/admin/feature-flags');
      setFlags(data || []);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load feature flags'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFlag = async (flag: FeatureFlag) => {
    if (readOnly) return;
    setBusyKey(flag.key);
    const nextVal = !flag.enabled;
    try {
      await apiPatch(`/private/admin/feature-flags/${flag.key}`, { enabled: nextVal });
      setFlags((prev) =>
        prev.map((f) => (f.key === flag.key ? { ...f, enabled: nextVal, updated_at: new Date().toISOString() } : f))
      );
      toast.success(`${flag.label} ${nextVal ? 'enabled' : 'disabled'}`);
    } catch (err) {
      if (!axios.isCancel(err)) toast.error(errorMessage(err, 'Failed to update feature flag'));
    } finally {
      setBusyKey(null);
    }
  };

  const [confirmReset, setConfirmReset] = useState(false);

  const handleReset = () => {
    setConfirmReset(true);
  };

  const performReset = async () => {
    setConfirmReset(false);
    setResetting(true);
    try {
      const data = await apiPost<FeatureFlag[]>('/private/admin/feature-flags/reset');
      setFlags(data || []);
      toast.success('Feature flags reset to platform defaults');
    } catch (err) {
      if (!axios.isCancel(err)) toast.error(errorMessage(err, 'Failed to reset feature flags'));
    } finally {
      setResetting(false);
    }
  };

  const categories = ['All', ...Array.from(new Set(flags.map((f) => f.category)))];

  const filteredFlags = flags.filter((f) => {
    const matchesCategory = selectedCategory === 'All' || f.category === selectedCategory;
    const matchesSearch =
      !search.trim() ||
      f.label.toLowerCase().includes(search.toLowerCase()) ||
      f.description.toLowerCase().includes(search.toLowerCase()) ||
      f.key.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const activeCount = flags.filter((f) => f.enabled).length;
  const maintenanceFlag = flags.find((f) => f.key === 'maintenance_mode');

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <ConfirmationDialog
        isOpen={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void performReset()}
        title="Reset all feature flags?"
        message="Every flag returns to its platform default. Modules that are currently switched on or off will change immediately for all tenants."
        confirmLabel="Reset flags"
        variant="warning"
      />

      <AdminPageHeader
        title="Feature Flag Management"
        description="Live platform switches persisted in the database. Enforced flags gate the matching API routes immediately; advisory flags document intent only."
        action={
          <div className="flex items-center gap-2">
            {!readOnly && (
              <Button
                size="sm"
                variant="outline"
                className="!rounded-none text-slate-700"
                isLoading={resetting}
                onClick={handleReset}
              >
                <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset Defaults
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none"
              onClick={() => void load()}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      <div className="border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-medium text-blue-900">
        Switches are stored in the platform database and cached for up to 15 seconds per instance.
        Enforced flags change API behaviour immediately; advisory flags are descriptive only.
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total Feature Flags"
          value={flags.length}
          hint="Managed switches"
          tone="blue"
          icon={<Flag className="h-5 w-5" />}
        />
        <StatCard
          label="Active Flags"
          value={activeCount}
          hint={`${flags.length ? Math.round((activeCount / flags.length) * 100) : 0}% enabled`}
          tone="emerald"
          icon={<Check className="h-5 w-5" />}
        />
        <StatCard
          label="Inactive / Locked"
          value={flags.length - activeCount}
          hint="Restricted features"
          tone="slate"
          icon={<Power className="h-5 w-5" />}
        />
        <StatCard
          label="Maintenance Mode"
          value={maintenanceFlag?.enabled ? 'ACTIVE' : 'Normal'}
          hint={maintenanceFlag?.enabled ? 'Workspaces restricted' : 'All systems normal'}
          tone={maintenanceFlag?.enabled ? 'rose' : 'emerald'}
          icon={<ShieldAlert className="h-5 w-5" />}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white font-bold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px]">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className="w-full border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
            placeholder="Search flags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Flags List */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" className="h-20" />
          ))}
        </div>
      ) : filteredFlags.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-8 w-8 text-slate-300" />}
          title="No feature flags found"
          description="Try selecting another category or clearing your search filter."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredFlags.map((flag) => {
            const isBusy = busyKey === flag.key;
            return (
              <div
                key={flag.key}
                className={`border p-4 transition-colors ${
                  flag.enabled
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{flag.label}</h4>
                      <ToneChip tone="blue" className="text-[9px] py-0">
                        {flag.category}
                      </ToneChip>
                      <ToneChip
                        tone={flag.enforced ? 'emerald' : 'slate'}
                        className="text-[9px] py-0"
                      >
                        {flag.enforced ? 'Enforced' : 'Advisory'}
                      </ToneChip>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{flag.description}</p>
                    <div className="pt-1 text-[10px] text-slate-400 font-mono">
                      Key: <span>{flag.key}</span> · Updated: {formatDate(flag.updated_at)}
                    </div>
                  </div>

                  {/* Switch button */}
                  <button
                    disabled={readOnly || isBusy}
                    onClick={() => toggleFlag(flag)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center transition-colors focus:outline-none disabled:opacity-50 ${
                      flag.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                    title={flag.enabled ? 'Click to disable' : 'Click to enable'}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform bg-white transition-transform ${
                        flag.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
