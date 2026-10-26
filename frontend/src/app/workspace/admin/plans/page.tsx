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
} from 'lucide-react';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Toaster, toast } from 'sonner';
import { AdminPageHeader, errorMessage } from '@/components/admin/admin-ui';

interface Plan {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: 'monthly' | 'yearly';
  features: string[];
  limits: Record<string, any>;
  is_active: boolean;
}

const BASE_PLANS = ['free', 'premium', 'enterprise'];

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const emptyForm = {
  id: '',
  name: '',
  price: '0',
  currency: 'INR',
  interval: 'monthly' as 'monthly' | 'yearly',
  features: '',
  max_products: '100',
  max_inquiries: '50',
  max_team_members: '10',
  max_storage_mb: '1024',
};

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyJob, setBusyJob] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any>>(emptyForm);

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

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setModalOpen(true);
  };

  const openEdit = (plan: Plan) => {
    setEditingId(plan.id);
    setForm({
      id: plan.id,
      name: plan.name,
      price: String(plan.price),
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: (plan.features || []).join(', '),
      max_products: String(plan.limits?.max_products ?? ''),
      max_inquiries: String(plan.limits?.max_inquiries ?? ''),
      max_team_members: String(plan.limits?.max_team_members ?? ''),
      max_storage_mb: String(plan.limits?.max_storage_mb ?? ''),
      // Preserve the current state; otherwise every edit silently reactivates
      // a plan that an administrator had deliberately disabled.
      is_active: plan.is_active !== false,
    });
    setModalOpen(true);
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
    for (const key of ['max_products', 'max_inquiries', 'max_team_members', 'max_storage_mb']) {
      const value = Number(form[key]);
      if (Number.isFinite(value) && value >= 0) limits[key] = value;
    }
    const payload = {
      name: String(form.name).trim(),
      price,
      currency: form.currency || 'INR',
      interval: form.interval === 'yearly' ? 'yearly' : 'monthly',
      features: String(form.features || '')
        .split(/[\n,]/)
        .map((value) => value.trim())
        .filter(Boolean),
      limits,
      is_active: form.is_active !== false,
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiPut(`/admin/plans/${editingId}`, payload);
        toast.success('Plan updated');
      } else {
        await apiPost('/admin/plans', {
          ...payload,
          ...(String(form.id || '').trim() ? { id: String(form.id).trim() } : {}),
        });
        toast.success('Plan created');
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
    if (!window.confirm(`Delete the custom plan “${plan.name}”? Existing subscriptions keep their stored limits.`)) {
      return;
    }
    try {
      await apiPost(`/admin/plans/${plan.id}/delete`);
      toast.success('Plan deleted');
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to delete plan'));
    }
  };

  const runJob = async (job: 'dunning' | 'trials') => {
    setBusyJob(job);
    try {
      const result = await apiPost<any>(job === 'dunning' ? '/admin/dunning/run' : '/admin/trials/expire');
      if (job === 'dunning') {
        toast.success(`Dunning complete: ${result.retried} retried, ${result.downgraded} downgraded`);
      } else {
        toast.success(`Expired ${result.expired_count} trial subscription(s)`);
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Job failed'));
    } finally {
      setBusyJob(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Subscription plans"
        description="Base plans are code-defined; custom plans persist in the database."
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={openCreate}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              New plan
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const isBase = BASE_PLANS.includes(plan.id);
            return (
              <Card key={plan.id} className="!rounded-none border-slate-200 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-black text-slate-900">{plan.name}</h3>
                      {isBase ? (
                        <Badge variant="info">Base</Badge>
                      ) : (
                        <Badge variant="primary">Custom</Badge>
                      )}
                      {plan.is_active === false && <Badge variant="danger">Inactive</Badge>}
                    </div>
                    <p className="mt-1 text-lg font-black tabular-nums text-slate-900">
                      {plan.currency || 'INR'} {Number(plan.price || 0).toLocaleString('en-IN')}
                      <span className="ml-1 text-[10px] font-semibold text-slate-400">/ {plan.interval}</span>
                    </p>
                  </div>
                  <CreditCard className="h-5 w-5 text-slate-300" />
                </div>

                <ul className="mt-3 space-y-1">
                  {(plan.features || []).slice(0, 6).map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                      {feature}
                    </li>
                  ))}
                  {(plan.features || []).length > 6 && (
                    <li className="text-[10px] font-semibold text-slate-400">
                      +{plan.features.length - 6} more
                    </li>
                  )}
                </ul>

                <dl className="mt-3 grid grid-cols-2 gap-1 border-t border-slate-100 pt-2 text-[10px]">
                  {Object.entries(plan.limits || {}).slice(0, 4).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-1">
                      <dt className="truncate text-slate-400">{key.replace('max_', '')}</dt>
                      <dd className="font-bold tabular-nums text-slate-700">{String(value)}</dd>
                    </div>
                  ))}
                </dl>

                {!isBase && (
                  <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 !rounded-none !py-1 !text-[10px]"
                      onClick={() => openEdit(plan)}
                      leftIcon={<Pencil className="h-3 w-3" />}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 !rounded-none !border-red-200 !py-1 !text-[10px] !text-red-600 hover:!bg-red-50"
                      onClick={() => deletePlan(plan)}
                      leftIcon={<Trash2 className="h-3 w-3" />}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card className="!rounded-none border-slate-200 shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-black text-slate-900">
              <Sparkles className="h-4 w-4 text-amber-600" /> Billing maintenance jobs
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run these manually; production scheduling can call the same endpoints.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="!rounded-none"
              isLoading={busyJob === 'dunning'}
              onClick={() => runJob('dunning')}
              leftIcon={<TriangleAlert className="h-3.5 w-3.5" />}
            >
              Run dunning
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="!rounded-none"
              isLoading={busyJob === 'trials'}
              onClick={() => runJob('trials')}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Expire trials
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit plan ${editingId}` : 'Create custom plan'}
        size="lg"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {!editingId && (
            <label className="text-[11px] font-bold text-slate-600">
              Plan id (optional)
              <input
                className={`${fieldClass} mt-1`}
                placeholder="auto-generated"
                value={form.id || ''}
                onChange={(event) => setForm({ ...form, id: event.target.value })}
              />
            </label>
          )}
          <label className="text-[11px] font-bold text-slate-600">
            Name
            <input
              className={`${fieldClass} mt-1`}
              value={form.name || ''}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Price
            <input
              type="number"
              min={0}
              className={`${fieldClass} mt-1`}
              value={form.price || ''}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Currency
            <select
              className={`${fieldClass} mt-1`}
              value={form.currency || 'INR'}
              onChange={(event) => setForm({ ...form, currency: event.target.value })}
            >
              <option value="INR">INR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="AED">AED</option>
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Billing interval
            <select
              className={`${fieldClass} mt-1`}
              value={form.interval || 'monthly'}
              onChange={(event) => setForm({ ...form, interval: event.target.value as 'monthly' | 'yearly' })}
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600 sm:col-span-2">
            Features (comma or newline separated)
            <textarea
              className={`${fieldClass} mt-1 min-h-[76px]`}
              value={form.features || ''}
              onChange={(event) => setForm({ ...form, features: event.target.value })}
            />
          </label>
          {[
            ['max_products', 'Max products'],
            ['max_inquiries', 'Max inquiries'],
            ['max_team_members', 'Max team members'],
            ['max_storage_mb', 'Max storage (MB)'],
          ].map(([key, label]) => (
            <label key={key} className="text-[11px] font-bold text-slate-600">
              {label}
              <input
                type="number"
                min={0}
                className={`${fieldClass} mt-1`}
                value={form[key] || ''}
                onChange={(event) => setForm({ ...form, [key]: event.target.value })}
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.is_active !== false}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
            Plan is active and selectable by organizations
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" className="!rounded-none" isLoading={saving} onClick={savePlan}>
            {editingId ? 'Save changes' : 'Create plan'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
