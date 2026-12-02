'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgePercent,
  Copy,
  Pause,
  Play,
  Plus,
  Receipt,
  Ticket,
  Timer,
  Trash2,
  Wand2,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type DiscountType = 'percent' | 'amount';
type ScopeType = 'all' | 'category' | 'products';

interface Coupon {
  id: string;
  code: string;
  name: string;
  description: string;
  discount_type: DiscountType;
  value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  usage_limit_total: number | null;
  usage_limit_per_org: number | null;
  redemption_count: number;
  scope_type: ScopeType;
  scope_values: string[];
  valid_from: string;
  valid_until: string | null;
  status: string;
  version: number;
}

interface Redemption {
  id: string;
  coupon_id: string;
  coupon_code: string | null;
  coupon_name: string | null;
  organization_id: string;
  redeemed_by_user_id: string | null;
  reference_type: string;
  reference_id: string | null;
  order_amount: number;
  discount_amount: number;
  currency: string;
  note: string | null;
  created_at: string;
}

interface PromotionsSummary {
  active_coupons: number;
  total_coupons: number;
  redemptions_30d: number;
  total_discount_30d: number;
  top_coupons: Array<{ id: string; code: string; name: string; count: number }>;
  expired_soon: Array<{
    id: string;
    code: string;
    name: string;
    valid_until: string | null;
  }>;
}

interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; total_pages: number };
}

interface ValidationResult {
  valid: boolean;
  reason?: string;
  discount_amount: number;
  final_amount: number;
}

interface CouponFormState {
  name: string;
  code: string;
  description: string;
  discount_type: DiscountType;
  value: string;
  max_discount_amount: string;
  min_order_amount: string;
  usage_limit_total: string;
  usage_limit_per_org: string;
  scope_type: ScopeType;
  scope_values: string;
  valid_from: string;
  valid_until: string;
  status: 'draft' | 'active';
}

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const formatMoney = (value: number): string => money.format(Number(value || 0));

const DISCOUNT_TYPES: Array<{ value: DiscountType; label: string }> = [
  { value: 'percent', label: 'Percentage (%)' },
  { value: 'amount', label: 'Flat amount (INR)' },
];

const SCOPE_TYPES: Array<{ value: ScopeType; label: string }> = [
  { value: 'all', label: 'All products' },
  { value: 'category', label: 'Specific categories' },
  { value: 'products', label: 'Specific products' },
];

const STATUS_OPTIONS: Array<{ value: 'draft' | 'active'; label: string }> = [
  { value: 'active', label: 'Active (usable immediately)' },
  { value: 'draft', label: 'Draft (not yet usable)' },
];

const today = (): string => new Date().toISOString().slice(0, 10);

const emptyForm = (): CouponFormState => ({
  name: '',
  code: '',
  description: '',
  discount_type: 'percent',
  value: '',
  max_discount_amount: '',
  min_order_amount: '0',
  usage_limit_total: '',
  usage_limit_per_org: '1',
  scope_type: 'all',
  scope_values: '',
  valid_from: today(),
  valid_until: '',
  status: 'active',
});

const formFromCoupon = (coupon: Coupon): CouponFormState => ({
  name: coupon.name || '',
  code: coupon.code || '',
  description: coupon.description || '',
  discount_type: coupon.discount_type || 'percent',
  value: coupon.value == null ? '' : String(coupon.value),
  max_discount_amount:
    coupon.max_discount_amount == null ? '' : String(coupon.max_discount_amount),
  min_order_amount: String(coupon.min_order_amount ?? 0),
  usage_limit_total:
    coupon.usage_limit_total == null ? '' : String(coupon.usage_limit_total),
  usage_limit_per_org: String(coupon.usage_limit_per_org ?? 1),
  scope_type: coupon.scope_type || 'all',
  scope_values: (coupon.scope_values || []).join(', '),
  valid_from: coupon.valid_from ? coupon.valid_from.slice(0, 10) : today(),
  valid_until: coupon.valid_until ? coupon.valid_until.slice(0, 10) : '',
  status: coupon.status === 'draft' ? 'draft' : 'active',
});

const discountSummary = (coupon: Coupon): string => {
  if (coupon.discount_type === 'percent') {
    const cap =
      coupon.max_discount_amount == null
        ? ''
        : ` (max ${formatMoney(coupon.max_discount_amount)})`;
    return `${coupon.value}% off${cap}`;
  }
  return `${formatMoney(coupon.value)} off`;
};

const validityLabel = (coupon: Coupon): string => {
  const from = coupon.valid_from ? coupon.valid_from.slice(0, 10) : '—';
  const until = coupon.valid_until ? coupon.valid_until.slice(0, 10) : 'Open';
  return `${from} → ${until}`;
};

const asPaginated = <T,>(value: unknown, fallback: T[] = []): Paginated<T> => {
  const raw = value as Paginated<T> | T[] | null | undefined;
  if (Array.isArray(raw)) {
    return {
      data: raw,
      meta: { total: raw.length, page: 1, limit: raw.length || 1, total_pages: 1 },
    };
  }
  if (raw && Array.isArray(raw.data)) {
    return {
      data: raw.data,
      meta: raw.meta ?? { total: raw.data.length, page: 1, limit: 20, total_pages: 1 },
    };
  }
  return { data: fallback, meta: { total: 0, page: 1, limit: 20, total_pages: 1 } };
};

export default function PromotionsPage() {
  const [summary, setSummary] = useState<PromotionsSummary | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'coupons' | 'redemptions' | 'validate'>('coupons');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<Coupon | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CouponFormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [tryCode, setTryCode] = useState('');
  const [tryAmount, setTryAmount] = useState('');
  const [tryCategory, setTryCategory] = useState('');
  const [checking, setChecking] = useState(false);
  const [tryResult, setTryResult] = useState<ValidationResult | null>(null);

  const fetchAll = async () => {
    const [sumRes, couponRes, redemptionRes] = await Promise.allSettled([
      apiGet<PromotionsSummary>('/private/promotions/summary'),
      apiGet<Paginated<Coupon>>('/private/promotions/coupons', {
        status: statusFilter || undefined,
        q: search.trim() || undefined,
        limit: 100,
      }),
      apiGet<Paginated<Redemption>>('/private/promotions/redemptions', {
        limit: 100,
      }),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (couponRes.status === 'fulfilled') {
      setCoupons(asPaginated<Coupon>(couponRes.value).data);
    }
    if (redemptionRes.status === 'fulfilled') {
      setRedemptions(asPaginated<Redemption>(redemptionRes.value).data);
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEdit = (coupon: Coupon) => {
    setEditing(coupon);
    setForm(formFromCoupon(coupon));
    setFormOpen(true);
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        discount_type: form.discount_type,
        value: Number(form.value),
        min_order_amount: Number(form.min_order_amount || 0),
        scope_type: form.scope_type,
        scope_values:
          form.scope_type === 'all'
            ? []
            : form.scope_values
                .split(',')
                .map((v) => v.trim())
                .filter(Boolean),
        valid_from: form.valid_from || undefined,
        valid_until: form.valid_until || null,
        ...(form.discount_type === 'percent' && form.max_discount_amount.trim()
          ? { max_discount_amount: Number(form.max_discount_amount) }
          : {}),
        ...(form.usage_limit_total.trim()
          ? { usage_limit_total: Number(form.usage_limit_total) }
          : {}),
        ...(form.usage_limit_per_org.trim()
          ? { usage_limit_per_org: Number(form.usage_limit_per_org) }
          : {}),
      };
      if (editing) {
        await apiPatch<Coupon>(
          `/private/promotions/coupons/${editing.id}`,
          payload,
        );
        toast.success(`Coupon ${editing.code} updated`);
      } else {
        await apiPost<Coupon>('/private/promotions/coupons', {
          ...payload,
          ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
          status: form.status,
        });
        toast.success('Coupon created');
      }
      setFormOpen(false);
      setEditing(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Could not save the coupon',
      );
    } finally {
      setSaving(false);
    }
  };

  const setCouponStatus = async (coupon: Coupon, status: string) => {
    try {
      await apiPost<Coupon>(`/private/promotions/coupons/${coupon.id}/status`, {
        status,
      });
      toast.success(`Coupon ${coupon.code} → ${status}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Status change failed');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied ${code}`);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  const runValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setTryResult(null);
    try {
      const result = await apiPost<ValidationResult>(
        '/private/promotions/coupons/validate',
        {
          code: tryCode.trim().toUpperCase(),
          amount: Number(tryAmount),
          category: tryCategory.trim() || undefined,
        },
      );
      setTryResult(result);
      if (!result.valid) toast.error(result.reason || 'Coupon not usable');
      else toast.success('Coupon applied');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not validate the code');
    } finally {
      setChecking(false);
    }
  };

  const isPercent = form.discount_type === 'percent';
  const scoped = form.scope_type !== 'all';

  const topRows = useMemo(
    () => (summary?.top_coupons || []).filter((row) => row.count > 0),
    [summary],
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Promotions, Coupons & Discounts</h2>
          <p className="mt-1 text-sm text-text-muted">
            Percentage and flat-amount discount codes with validity windows, category/product
            scope, usage caps, and an auditable redemption ledger.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
            New Coupon
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Card className="rounded-none p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Active Coupons</p>
            <p className="mt-1 text-2xl font-bold text-success-700">
              {summary.active_coupons || 0}
            </p>
            <p className="mt-1 text-xs text-text-muted">of {summary.total_coupons || 0} total</p>
          </Card>
          <Card className="rounded-none p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Total Coupons</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.total_coupons || 0}</p>
            <p className="mt-1 text-xs text-text-muted">
              {topRows.length ? `${topRows.length} redeemed at least once` : 'none redeemed yet'}
            </p>
          </Card>
          <Card className="rounded-none p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Redemptions (30d)</p>
            <p className="mt-1 text-2xl font-bold text-primary-700">{summary.redemptions_30d || 0}</p>
          </Card>
          <Card className="rounded-none p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Discount Given (30d)</p>
            <p className="mt-1 text-2xl font-bold text-text">
              {formatMoney(summary.total_discount_30d || 0)}
            </p>
          </Card>
          <Card className="rounded-none p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Expiring ≤ 7 days</p>
            <p className="mt-1 text-2xl font-bold text-danger-600">
              {summary.expired_soon?.length || 0}
            </p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('coupons')}
            className={`flex items-center gap-2 rounded-none px-4 py-2 text-sm font-medium transition ${
              tab === 'coupons' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Ticket className="h-4 w-4" /> Coupons ({coupons.length})
          </button>
          <button
            onClick={() => setTab('redemptions')}
            className={`flex items-center gap-2 rounded-none px-4 py-2 text-sm font-medium transition ${
              tab === 'redemptions' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Receipt className="h-4 w-4" /> Redemptions ({redemptions.length})
          </button>
          <button
            onClick={() => setTab('validate')}
            className={`flex items-center gap-2 rounded-none px-4 py-2 text-sm font-medium transition ${
              tab === 'validate' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Wand2 className="h-4 w-4" /> Try a code
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            aria-label="Filter coupons by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'draft', label: 'Draft' },
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'expired', label: 'Expired' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
          <Input
            aria-label="Search coupons by code or name"
            placeholder="Search code or name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="rounded-none">
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'coupons' ? (
        coupons.length === 0 ? (
          <EmptyState
            icon={<Ticket className="h-8 w-8 text-text-light" />}
            title="No coupons yet"
            description="Create a percentage or flat-amount coupon, scope it to categories or products, and set usage caps per organisation."
            action={{ label: 'New Coupon', onClick: openCreate }}
          />
        ) : (
          <Card padding={false} className="overflow-x-auto rounded-none">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3 text-right">Min. order</th>
                  <th className="px-4 py-3 text-right">Usage</th>
                  <th className="px-4 py-3">Validity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr key={coupon.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary-700">
                          {coupon.code}
                        </span>
                        <button
                          type="button"
                          aria-label={`Copy coupon code ${coupon.code}`}
                          title={`Copy ${coupon.code}`}
                          onClick={() => void copyCode(coupon.code)}
                          className="text-text-muted hover:text-text"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-text">{coupon.name}</p>
                      <p className="text-xs text-text-muted capitalize">
                        {coupon.scope_type === 'all'
                          ? 'All products'
                          : `${coupon.scope_type}: ${(coupon.scope_values || []).join(', ')}`}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <BadgePercent className="mr-1 inline h-3.5 w-3.5 text-text-muted" />
                      <span>{discountSummary(coupon)}</span>
                    </td>
                    <td className="px-4 py-3 text-right">{formatMoney(coupon.min_order_amount || 0)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {coupon.redemption_count || 0}
                      {' / '}
                      {coupon.usage_limit_total == null ? '∞' : coupon.usage_limit_total}
                    </td>
                    <td className="px-4 py-3 text-xs text-text-muted">{validityLabel(coupon)}</td>
                    <td className="px-4 py-3">{getStatusBadge(coupon.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {coupon.status === 'draft' && (
                          <Button size="sm" variant="outline" onClick={() => void setCouponStatus(coupon, 'active')} leftIcon={<Play className="h-3 w-3" />}>
                            Activate
                          </Button>
                        )}
                        {coupon.status === 'active' && (
                          <Button size="sm" variant="outline" onClick={() => void setCouponStatus(coupon, 'paused')} leftIcon={<Pause className="h-3 w-3" />}>
                            Pause
                          </Button>
                        )}
                        {coupon.status === 'paused' && (
                          <Button size="sm" variant="outline" onClick={() => void setCouponStatus(coupon, 'active')} leftIcon={<Play className="h-3 w-3" />}>
                            Activate
                          </Button>
                        )}
                        {['draft', 'active', 'paused'].includes(coupon.status) && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => openEdit(coupon)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => void setCouponStatus(coupon, 'archived')} leftIcon={<Trash2 className="h-3 w-3" />}>
                              Archive
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'redemptions' ? (
        redemptions.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-8 w-8 text-text-light" />}
            title="No redemptions yet"
            description="Every validated redemption is written to this ledger and feeds the usage caps and discount summaries."
          />
        ) : (
          <Card padding={false} className="overflow-x-auto rounded-none">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Coupon</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Order amount</th>
                  <th className="px-4 py-3 text-right">Discount</th>
                  <th className="px-4 py-3 text-right">Final</th>
                  <th className="px-4 py-3">Organisation</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {redemptions.map((row) => (
                  <tr key={row.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {row.coupon_code || row.coupon_id}
                    </td>
                    <td className="px-4 py-3 text-xs text-text-muted">
                      <span className="capitalize">{row.reference_type.replace(/_/g, ' ')}</span>
                      {row.reference_id ? ` · ${row.reference_id}` : ''}
                      {row.note ? ` — ${row.note}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right">{formatMoney(row.order_amount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-success-700">
                      −{formatMoney(row.discount_amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(Number(row.order_amount || 0) - Number(row.discount_amount || 0))}
                    </td>
                    <td className="px-4 py-3 text-xs text-text-muted">{row.organization_id}</td>
                    <td className="px-4 py-3 text-xs text-text-muted">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-none p-5">
            <h3 className="text-sm font-bold uppercase text-text-muted">Discount calculator</h3>
            <p className="mt-1 text-xs text-text-muted">
              Dry-run a code against an order value without writing a redemption.
            </p>
            <form onSubmit={runValidation} className="mt-4 space-y-3">
              <Input
                label="Coupon code"
                required
                value={tryCode}
                onChange={(e) => setTryCode(e.target.value.toUpperCase())}
                placeholder="SAVE10"
                className="font-mono"
              />
              <Input
                label="Order amount (INR)"
                type="number"
                min={0}
                step="0.01"
                required
                value={tryAmount}
                onChange={(e) => setTryAmount(e.target.value)}
                placeholder="25000"
              />
              <Input
                label="Category (optional)"
                value={tryCategory}
                onChange={(e) => setTryCategory(e.target.value)}
                placeholder="fasteners"
                helperText="Needed only when the coupon is scoped to categories."
              />
              <div className="flex justify-end">
                <Button type="submit" isLoading={checking} leftIcon={<Timer className="h-4 w-4" />}>
                  Validate code
                </Button>
              </div>
            </form>
          </Card>

          <Card className="rounded-none p-5">
            <h3 className="text-sm font-bold uppercase text-text-muted">Result</h3>
            {tryResult ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2">
                  {tryResult.valid ? (
                    <Badge variant="success">Valid</Badge>
                  ) : (
                    <Badge variant="danger">Not usable</Badge>
                  )}
                  {tryResult.reason && (
                    <p className="text-sm text-text-muted">{tryResult.reason}</p>
                  )}
                </div>
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-none border border-border bg-surface-muted p-3">
                    <dt className="text-xs uppercase text-text-muted">Discount</dt>
                    <dd className="mt-1 text-lg font-bold text-success-700">
                      {formatMoney(tryResult.discount_amount)}
                    </dd>
                  </div>
                  <div className="rounded-none border border-border bg-surface-muted p-3">
                    <dt className="text-xs uppercase text-text-muted">Final amount</dt>
                    <dd className="mt-1 text-lg font-bold text-text">
                      {formatMoney(tryResult.final_amount)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <EmptyState
                icon={<Wand2 className="h-8 w-8 text-text-light" />}
                title="No calculation yet"
                description="Enter a code and an order amount to see the discount, the reason a code was refused, and the final payable amount."
              />
            )}
          </Card>
        </div>
      )}

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit coupon · ${editing.code}` : 'Create coupon'}
        size="lg"
      >
        <form onSubmit={submitForm} className="space-y-4">
          <Input
            label="Coupon name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Monsoon 10% off"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code (optional)"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="Leave blank to auto-generate"
              helperText="4–24 uppercase letters and digits, unique per workspace."
            />
            <Select
              label="Discount type"
              value={form.discount_type}
              options={DISCOUNT_TYPES}
              onChange={(e) =>
                setForm({ ...form, discount_type: e.target.value as DiscountType })
              }
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={isPercent ? 'Discount percent (1–90)' : 'Discount amount (INR)'}
              type="number"
              min={0}
              step="0.01"
              required
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
            />
            <Input
              label="Maximum discount (INR, optional)"
              type="number"
              min={0}
              step="0.01"
              disabled={!isPercent}
              value={form.max_discount_amount}
              onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })}
              helperText={isPercent ? 'Cap for percentage coupons only.' : 'Only applies to percentage coupons.'}
            />
            <Input
              label="Minimum order amount (INR)"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.min_order_amount}
              onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
            />
            <Select
              label="Applies to"
              value={form.scope_type}
              options={SCOPE_TYPES}
              onChange={(e) => setForm({ ...form, scope_type: e.target.value as ScopeType })}
            />
          </div>
          {scoped && (
            <Input
              label={
                form.scope_type === 'category' ? 'Categories (comma separated)' : 'Product IDs (comma separated)'
              }
              required
              value={form.scope_values}
              onChange={(e) => setForm({ ...form, scope_values: e.target.value })}
              placeholder={form.scope_type === 'category' ? 'fasteners, bearings' : 'prod_001, prod_002'}
              helperText="A redemption must match this list for the code to apply."
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Valid from"
              type="date"
              value={form.valid_from}
              onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
            />
            <Input
              label="Valid until (optional)"
              type="date"
              value={form.valid_until}
              onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
              helperText="Leave blank for an open-ended window."
            />
            <Input
              label="Total redemption limit (optional)"
              type="number"
              min={1}
              value={form.usage_limit_total}
              onChange={(e) => setForm({ ...form, usage_limit_total: e.target.value })}
            />
            <Input
              label="Redemptions per organisation"
              type="number"
              min={1}
              value={form.usage_limit_per_org}
              onChange={(e) => setForm({ ...form, usage_limit_per_org: e.target.value })}
            />
          </div>
          {!editing && (
            <Select
              label="Initial status"
              value={form.status}
              options={STATUS_OPTIONS}
              onChange={(e) =>
                setForm({ ...form, status: e.target.value as 'draft' | 'active' })
              }
            />
          )}
          <Textarea
            label="Description (optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {editing ? 'Save coupon' : 'Create coupon'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}