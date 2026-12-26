'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  Coins,
  Download,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import api, { apiGet } from '@/lib/api';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WorkspaceReports } from '@/components/workspace-reports';
import { SpendCube } from '@/components/spend-cube';
import { QuoteVariance } from '@/components/quote-variance';

interface AnalyticsSummary {
  total_procurement_value: number;
  active_suppliers: number;
  pending_rfqs?: number;
  approval_rate: number;
  total_orders: number;
  avg_lead_time_days: number;
}

interface AnalyticsDashboard {
  range: string;
  currency: string;
  generated_at: string;
  summary: AnalyticsSummary;
  purchase_orders: { by_status: Array<{ status: string; count: number; total: number }> };
  rfqs?: { by_status: Array<{ status: string; count: number }> };
  quotes: { by_status: Array<{ status: string; count: number; total: number }> };
  approvals: { by_status: Array<{ status: string; count: number }> };
  spend_trend: Array<{ month: string; spend: number; orders: number }>;
  supplier_spend: Array<{ supplier: string; spend: number; orders: number }>;
  savings_trend: Array<{ month: string; savings: number; spend: number }>;
}

const CHART_COLORS = ['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'];
const RANGE_OPTIONS = [
  { value: 'month', label: 'Last 30 days' },
  { value: 'quarter', label: 'Last 90 days' },
  { value: 'year', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

export default function AnalyticsPage() {
  const [dashboard, setDashboard] = useState<AnalyticsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dateRange, setDateRange] = useState('year');
  const [currency, setCurrency] = useState('INR');
  const [currencies, setCurrencies] = useState<string[]>(['INR']);
  const [exporting, setExporting] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const dashboardReqSeq = React.useRef(0);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    apiGet<string[]>('/private/analytics/dashboard/currencies')
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length) setCurrencies(rows);
      })
      .catch(() => {
        if (active) toast.error('Could not load available currencies');
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchDashboard = useCallback(async () => {
    const seq = ++dashboardReqSeq.current;
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiGet<AnalyticsDashboard>('/private/analytics/dashboard', {
        range: dateRange,
        currency,
      });
      if (seq !== dashboardReqSeq.current) return;
      setDashboard(data);
    } catch (err: any) {
      if (seq !== dashboardReqSeq.current) return;
      setDashboard(null);
      const message =
        typeof err?.response?.data?.message === 'string'
          ? err.response.data.message
          : 'Could not load live procurement analytics right now.';
      setLoadError(message);
    } finally {
      if (seq === dashboardReqSeq.current) setLoading(false);
    }
  }, [dateRange, currency]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const exportProcurement = async () => {
    setExporting(true);
    try {
      const response = await api.get('/private/analytics/export', {
        params: { type: 'procurement', range: dateRange, currency },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `procurement-${currency}-${dateRange}-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      toast.success('Procurement analytics CSV downloaded');
    } catch {
      toast.error('Failed to export analytics');
    } finally {
      setExporting(false);
    }
  };

  const formatMoney = (value: unknown) =>
    `${currency} ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  const summary = dashboard?.summary;
  const statCards = [
    {
      label: 'Procurement Spend',
      value: formatMoney(summary?.total_procurement_value ?? 0),
      icon: currency === 'INR' ? IndianRupee : Coins,
      accent: 'bg-slate-900 text-white',
      desc: 'Total purchase orders in period',
    },
    {
      label: 'Active Suppliers',
      value: Number(summary?.active_suppliers ?? 0).toLocaleString('en-IN'),
      icon: Users,
      accent: 'bg-blue-50 text-blue-700 border border-blue-100',
      desc: 'Suppliers with PO activity',
    },
    {
      label: 'Open Inquiries',
      value: Number(summary?.pending_rfqs ?? 0).toLocaleString('en-IN'),
      icon: Package,
      accent: 'bg-indigo-50 text-indigo-700 border border-indigo-100',
      desc: 'Requests awaiting seller quotes',
    },
    {
      label: 'Approval Rate',
      value: `${summary?.approval_rate ?? 0}%`,
      icon: Activity,
      accent: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
      desc: 'Approved requests ratio',
    },
    {
      label: 'Total Orders',
      value: Number(summary?.total_orders ?? 0).toLocaleString('en-IN'),
      icon: ShoppingCart,
      accent: 'bg-amber-50 text-amber-700 border border-amber-100',
      desc: 'Purchase orders placed',
    },
    {
      label: 'Avg Lead Time',
      value: `${summary?.avg_lead_time_days ?? 0} days`,
      icon: TrendingUp,
      accent: 'bg-violet-50 text-violet-700 border border-violet-100',
      desc: 'PO creation to delivery target',
    },
  ];

  const orderStatusData =
    dashboard?.purchase_orders.by_status.map((item) => ({
      name: item.status.replaceAll('_', ' '),
      value: Number(item.count),
      total: Number(item.total || 0),
    })) || [];
  const supplierSpendData = dashboard?.supplier_spend || [];
  const spendTrend = dashboard?.spend_trend || [];
  const savingsTrend = dashboard?.savings_trend || [];
  const totalStatusCount = orderStatusData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="space-y-6 pb-8">
      <Toaster position="top-right" />

      {/* Page Header & Global Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <BarChart3 className="h-4.5 w-4.5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Analytics Dashboard
              </h1>
              {dashboard?.generated_at && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live · {new Date(dashboard.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-slate-500">
              Procurement metrics across product inquiries, quotes, approvals, and purchase orders. Values stay separated by currency.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Coins className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Order currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs font-semibold text-slate-800 outline-none transition focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900/10"
              >
                {currencies.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex items-center">
              <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Date range"
                value={dateRange}
                onChange={(event) => setDateRange(event.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs font-semibold text-slate-800 outline-none transition focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900/10"
              >
                {RANGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchDashboard()}
              disabled={loading}
              leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
              className="h-9 rounded-lg border-slate-200 text-xs font-semibold"
            >
              Refresh
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => void exportProcurement()}
              disabled={exporting || loading}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              className="h-9 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {exporting ? 'Exporting…' : 'Export CSV'}
            </Button>
          </div>
        </div>
      </div>

      {/* Inline error banner when API fails */}
      {!loading && loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="text-sm font-semibold">Unable to load dashboard metrics</p>
              <p className="mt-0.5 text-xs text-rose-700">{loadError}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchDashboard()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="shrink-0 rounded-lg border-rose-300 bg-white text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            Retry
          </Button>
        </div>
      )}

      {/* KPI Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <Skeleton key={item} variant="card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {statCards.map((stat) => (
            <Card
              key={stat.label}
              className="rounded-xl border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {stat.label}
                  </p>
                  <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {loadError ? '—' : stat.value}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">{stat.desc}</p>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${stat.accent}`}
                >
                  <stat.icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Trend & Breakdown Charts */}
      {!loading && !dashboard ? (
        <Card className="rounded-xl border-slate-200 bg-white p-6">
          <EmptyState
            icon={<BarChart3 className="h-8 w-8 text-slate-400" />}
            title="Dashboard charts unavailable"
            description="Metrics could not be fetched for this period. Try refreshing or checking a different date range."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="rounded-xl border-slate-200 bg-white p-5 lg:col-span-2">
            <CardHeader className="mb-4 flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Procurement Spend Trend
                </CardTitle>
                <CardDescription>
                  Monthly purchase order value ({currency}) and order volume.
                </CardDescription>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {spendTrend.length} {spendTrend.length === 1 ? 'month' : 'months'}
              </span>
            </CardHeader>
            <div className="h-72">
              {spendTrend.length === 0 ? (
                <EmptyState
                  icon={<BarChart3 className="h-8 w-8 text-slate-300" />}
                  title="No spend trend yet"
                  description="Accepted quotes and purchase orders will populate this chart automatically."
                />
              ) : (
                isMounted && (
                  <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                    <AreaChart data={spendTrend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563eb" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                        formatter={(value, name) => [
                          name === 'spend' ? formatMoney(value) : Number(value).toLocaleString('en-IN'),
                          name === 'spend' ? 'Spend' : 'Orders',
                        ]}
                      />
                      <Area type="monotone" dataKey="spend" stroke="#2563eb" strokeWidth={2.5} fill="url(#spendGradient)" activeDot={{ r: 5 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                )
              )}
            </div>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white p-5">
            <CardHeader className="mb-4 border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">
                Orders by Status
              </CardTitle>
              <CardDescription>
                Operational purchase order distribution ({totalStatusCount} total).
              </CardDescription>
            </CardHeader>
            <div className="h-64">
              {orderStatusData.length === 0 ? (
                <EmptyState
                  icon={<ShoppingCart className="h-8 w-8 text-slate-300" />}
                  title="No orders in this period"
                  description="Purchase order lifecycle counts will appear here."
                />
              ) : (
                isMounted && (
                  <ResponsiveContainer width="99%" height="100%" minHeight={240}>
                    <PieChart>
                      <Pie
                        data={orderStatusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                        dataKey="value"
                        label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                      >
                        {orderStatusData.map((_, index) => (
                          <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                        formatter={(value, _name, item) => [
                          `${Number(value)} orders (${formatMoney(item?.payload?.total)})`,
                          item?.payload?.name,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )
              )}
            </div>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white p-5">
            <CardHeader className="mb-4 border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">
                Top Supplier Spend
              </CardTitle>
              <CardDescription>
                Highest spend suppliers by purchase order total ({currency}).
              </CardDescription>
            </CardHeader>
            <div className="h-64">
              {supplierSpendData.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-8 w-8 text-slate-300" />}
                  title="No supplier spend yet"
                  description="Supplier rankings appear once purchase orders are created."
                />
              ) : (
                isMounted && (
                  <ResponsiveContainer width="99%" height="100%" minHeight={240}>
                    <BarChart data={supplierSpendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="supplier" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                        formatter={(value) => [formatMoney(value), 'Spend']}
                      />
                      <Bar dataKey="spend" fill="#0f172a" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )
              )}
            </div>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white p-5 lg:col-span-2">
            <CardHeader className="mb-4 border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">
                Quote-to-Order Savings Trend
              </CardTitle>
              <CardDescription>
                Estimated savings calculated from matched seller quotes vs issued purchase orders ({currency}).
              </CardDescription>
            </CardHeader>
            <div className="h-64">
              {savingsTrend.length === 0 ? (
                <EmptyState
                  icon={<TrendingUp className="h-8 w-8 text-slate-300" />}
                  title="No quote baseline yet"
                  description="Seller quotes linked to purchase orders generate this trend automatically."
                />
              ) : (
                isMounted && (
                  <ResponsiveContainer width="99%" height="100%" minHeight={240}>
                    <BarChart data={savingsTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                        formatter={(value) => [formatMoney(value), 'Savings']}
                      />
                      <Bar dataKey="savings" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Multi-dimensional Spend Analysis */}
      <SpendCube />
      <QuoteVariance />

      {/* Saved Report Snapshots */}
      <WorkspaceReports range={dateRange} currency={currency} />
    </div>
  );
}
