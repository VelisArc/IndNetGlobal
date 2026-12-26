'use client';

import React, { useEffect, useState } from 'react';
import { TrendingUp, Users, Package, DollarSign, ShoppingCart, Activity, Download, BarChart3 } from 'lucide-react';
import api, { apiGet } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { ProcurementReports } from '@/components/procurement-reports';
import { SpendCube } from '@/components/spend-cube';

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

const COLORS = ['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'];

export default function AnalyticsPage() {
  const [dashboard, setDashboard] = useState<AnalyticsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('year');
  const [currency, setCurrency] = useState('INR');
  const [currencies, setCurrencies] = useState<string[]>(['INR']);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    apiGet<string[]>('/private/analytics/dashboard/currencies').then(setCurrencies).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiGet<AnalyticsDashboard>('/private/analytics/dashboard', { range: dateRange, currency })
      .then(data => { if (active) setDashboard(data); })
      .catch(() => { if (active) { setDashboard(null); toast.error('Failed to load analytics dashboard'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [dateRange, currency]);

  const exportProcurement = async () => {
    try {
      const response = await api.get('/private/analytics/export', {
        params: { type: 'procurement', range: dateRange, currency },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `procurement-${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to export analytics');
    }
  };

  const summary = dashboard?.summary;
  const statCards = [
    { label: 'Procurement Spend', value: summary?.total_procurement_value ?? 0, icon: DollarSign, format: 'currency', desc: 'Spend in selected period' },
    { label: 'Active Suppliers', value: summary?.active_suppliers ?? 0, icon: Users, format: 'number', desc: 'Suppliers with PO activity' },
    { label: 'Open Inquiries', value: summary?.pending_rfqs ?? 0, icon: Package, format: 'number', desc: 'Product requests awaiting seller quotes' },
    { label: 'Approval Rate', value: summary?.approval_rate ?? 0, icon: Activity, format: 'percent', desc: 'Approved requests ratio' },
    { label: 'Total Orders', value: summary?.total_orders ?? 0, icon: ShoppingCart, format: 'number', desc: 'Purchase orders placed' },
    { label: 'Avg Lead Time', value: summary?.avg_lead_time_days ?? 0, icon: TrendingUp, format: 'days', desc: 'PO creation to delivery target' },
  ];

  const formatValue = (value: number, format: string) => {
    if (format === 'currency') return formatMoney(value);
    if (format === 'percent') return `${value}%`;
    if (format === 'days') return `${value} days`;
    return Number(value).toLocaleString();
  };
  const formatMoney = (value: unknown) =>
    `${currency} ${Number(value).toLocaleString('en-IN')}`;

  const orderStatusData = dashboard?.purchase_orders.by_status.map((item) => ({
    name: item.status,
    value: Number(item.count),
    total: Number(item.total || 0),
  })) || [];
  const supplierSpendData = dashboard?.supplier_spend || [];
  const spendTrend = dashboard?.spend_trend || [];
  const savingsTrend = dashboard?.savings_trend || [];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <SpendCube />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Analytics Dashboard</h2>
          <p className="mt-1 text-sm text-text-muted">Live procurement analytics from product inquiries, quotes, approvals and purchase orders.</p>
        </div>
        <div className="flex items-center gap-3">
          <select aria-label="Order currency" value={currency} onChange={event => setCurrency(event.target.value)}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm">
            {currencies.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <select
            value={dateRange}
            onChange={(event) => setDateRange(event.target.value)}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="month">Last 30 Days</option>
            <option value="quarter">Last 90 Days</option>
            <option value="year">Last 12 Months</option>
            <option value="all">All Time</option>
          </select>
          <Button variant="outline" size="sm" onClick={exportProcurement} leftIcon={<Download className="h-4 w-4" />}>Export</Button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => <Skeleton key={item} variant="card" />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statCards.map((stat) => (
            <Card key={stat.label} hover>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-slate-900 text-white">
                  <stat.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text-muted">{stat.label}</p>
                  <p className="mt-0.5 text-2xl font-bold text-text">{formatValue(stat.value, stat.format)}</p>
                  <p className="mt-1 text-xs text-text-muted">{stat.desc}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loading && !dashboard ? (
        <EmptyState icon={<BarChart3 className="h-8 w-8 text-text-light" />} title="Analytics unavailable" description="Refresh once procurement records are available." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Procurement Spend Trend</CardTitle>
              <CardDescription>Monthly purchase order spend and order volume from real PO records.</CardDescription>
            </CardHeader>
            <div className="h-72 px-4 pb-2">
              {spendTrend.length === 0 ? (
                <EmptyState icon={<BarChart3 className="h-8 w-8 text-text-light" />} title="No spend trend yet" description="Accepted quotes and purchase orders will populate this chart." />
              ) : isMounted && (
                <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                  <LineChart data={spendTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} />
                    <Tooltip formatter={(value, name) => [name === 'spend' ? formatMoney(value) : Number(value).toLocaleString(), name]} />
                    <Line type="monotone" dataKey="spend" stroke="#0f172a" strokeWidth={3} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="orders" stroke="#2563eb" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Orders by Status</CardTitle>
              <CardDescription>Operational PO distribution for the selected period.</CardDescription>
            </CardHeader>
            <div className="h-64">
              {orderStatusData.length === 0 ? (
                <EmptyState icon={<ShoppingCart className="h-8 w-8 text-text-light" />} title="No orders" description="PO lifecycle data will appear here." />
              ) : isMounted && (
                <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                  <PieChart>
                    <Pie data={orderStatusData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                      {orderStatusData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Top Supplier Spend</CardTitle>
              <CardDescription>Highest spend suppliers by purchase order total.</CardDescription>
            </CardHeader>
            <div className="h-64">
              {supplierSpendData.length === 0 ? (
                <EmptyState icon={<Users className="h-8 w-8 text-text-light" />} title="No supplier spend" description="Supplier spend starts once POs are created." />
              ) : isMounted && (
                <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                  <BarChart data={supplierSpendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="supplier" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value) => [formatMoney(value), 'Spend']} />
                    <Bar dataKey="spend" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Quote-to-Order Value Trend</CardTitle>
              <CardDescription>Value movement is calculated from seller quote proposals and generated purchase orders.</CardDescription>
            </CardHeader>
            <div className="h-64">
              {savingsTrend.length === 0 ? (
                <EmptyState icon={<TrendingUp className="h-8 w-8 text-text-light" />} title="No quote baseline" description="Seller quotes and accepted purchase orders will create this trend automatically." />
              ) : isMounted && (
                <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                  <BarChart data={savingsTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value) => [formatMoney(value), 'Savings']} />
                    <Bar dataKey="savings" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </div>
      )}
      <ProcurementReports range={dateRange} currency={currency} />
    </div>
  );
}
