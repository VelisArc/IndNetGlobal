'use client';

import React, { useEffect, useState } from 'react';
import { TrendingUp, Users, Package, DollarSign, ShoppingCart, Activity, Download, BarChart3, FileSpreadsheet, Trash2, Clock } from 'lucide-react';
import api, { apiDelete, apiGet, apiPost } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';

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
  const [health, setHealth] = useState<any>(null);
  const [otd, setOtd] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [reportType, setReportType] = useState('procurement');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('year');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const loadDashboard = async (range = dateRange) => {
    setLoading(true);
    try {
      const [data, supplyHealth, otdData, savedReports] = await Promise.all([
        apiGet<AnalyticsDashboard>('/private/analytics/dashboard', { range }),
        apiGet<any>('/private/analytics/supply-chain-health').catch(() => null),
        apiGet<any>('/private/analytics/on-time-delivery').catch(() => null),
        apiGet<any[]>('/private/analytics/reports').catch(() => []),
      ]);
      setDashboard(data);
      if (supplyHealth) setHealth(supplyHealth);
      if (otdData) setOtd(otdData);
      if (Array.isArray(savedReports)) setReports(savedReports);
    } catch {
      toast.error('Failed to load analytics dashboard');
    } finally {
      setLoading(false);
    }
  };

  const generateSnapshot = async () => {
    setGeneratingReport(true);
    try {
      await apiPost(`/private/analytics/reports/generate?type=${encodeURIComponent(reportType)}`, {
        parameters: { range: dateRange },
      });
      toast.success('Analytics snapshot generated');
      const savedReports = await apiGet<any[]>('/private/analytics/reports').catch(() => []);
      if (Array.isArray(savedReports)) setReports(savedReports);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to generate report');
    } finally {
      setGeneratingReport(false);
    }
  };

  const deleteSnapshot = async (id: string) => {
    try {
      await apiDelete(`/private/analytics/reports/${id}`);
      setReports((prev) => prev.filter((r) => r.id !== id));
      toast.success('Report deleted');
    } catch {
      toast.error('Could not delete report');
    }
  };

  useEffect(() => {
    loadDashboard(dateRange);
  }, [dateRange]);

  const exportProcurement = async () => {
    try {
      const response = await api.get('/private/analytics/export', {
        params: { type: 'procurement' },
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
    if (format === 'currency') return `INR ${Number(value).toLocaleString()}`;
    if (format === 'percent') return `${value}%`;
    if (format === 'days') return `${value} days`;
    return Number(value).toLocaleString();
  };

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
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Analytics Dashboard</h2>
          <p className="mt-1 text-sm text-text-muted">Live procurement analytics from product inquiries, quotes, approvals and purchase orders.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={dateRange}
            onChange={(event) => setDateRange(event.target.value)}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="month">Last 30 Days</option>
            <option value="quarter">Last Quarter</option>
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

      {!loading && health && (
        <Card className="p-5">
          <CardHeader className="px-0 pt-0">
            <CardTitle>Supply-Chain Health &amp; Working Capital</CardTitle>
            <CardDescription>Live cross-module telemetry across inbound receiving, supplier return recovery, inventory valuation and open payables.</CardDescription>
          </CardHeader>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-text-muted">Inbound Pipeline</p>
              <p className="mt-1 text-xl font-bold text-text">{health.inbound?.open_plans ?? 0} open plans</p>
              <p className="mt-1 text-xs text-text-muted">
                {health.inbound?.overdue_plans ?? 0} overdue · {Number(health.inbound?.outstanding_units ?? 0).toLocaleString()} units pending
              </p>
            </div>
            <div className="rounded-lg border border-border bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-text-muted">Return Recovery</p>
              <p className="mt-1 text-xl font-bold text-text">{health.returns?.awaiting_recovery ?? 0} awaiting supplier</p>
              <p className="mt-1 text-xs text-text-muted">
                {health.returns?.disputed_recovery ?? 0} disputed · INR {Number(health.returns?.credited_total ?? 0).toLocaleString()} credited
              </p>
            </div>
            <div className="rounded-lg border border-border bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-text-muted">Inventory Valuation</p>
              <p className="mt-1 text-xl font-bold text-text">INR {Number(health.inventory?.total_on_hand_value ?? 0).toLocaleString()}</p>
              <p className="mt-1 text-xs text-text-muted">
                {health.inventory?.low_stock_items ?? 0} low stock · INR {Number(health.inbound?.landed_costs_allocated ?? 0).toLocaleString()} landed
              </p>
            </div>
            <div className="rounded-lg border border-border bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-text-muted">Open Payables</p>
              <p className="mt-1 text-xl font-bold text-text">INR {Number(health.financial?.outstanding_balance ?? 0).toLocaleString()}</p>
              <p className="mt-1 text-xs text-text-muted">
                {health.financial?.open_invoices ?? 0} open · {health.financial?.overdue_invoices ?? 0} overdue · {health.financial?.credit_notes_issued ?? 0} credits
              </p>
            </div>
          </div>
        </Card>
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
                    <Tooltip formatter={(value, name) => [name === 'spend' ? `INR ${Number(value).toLocaleString()}` : Number(value).toLocaleString(), name]} />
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
                    <Tooltip formatter={(value) => [`INR ${Number(value).toLocaleString()}`, 'Spend']} />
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
                    <Tooltip formatter={(value) => [`INR ${Number(value).toLocaleString()}`, 'Savings']} />
                    <Bar dataKey="savings" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-2 p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-text">
                  <FileSpreadsheet className="h-4 w-4 text-primary-600" />
                  Saved Intelligence Snapshots {otd?.on_time_rate !== undefined ? `· On-Time Delivery ${otd.on_time_rate}%` : ''}
                </h3>
                <p className="text-xs text-text-muted">Generate and archive point-in-time procurement, inventory, financial, and supplier scorecards.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="rounded-lg border border-border bg-white px-3 py-1.5 text-sm text-text"
                >
                  <option value="procurement">Procurement Spend</option>
                  <option value="supplier_performance">Supplier Performance</option>
                  <option value="inventory">Inventory Valuation</option>
                  <option value="financial">Financial &amp; AP</option>
                </select>
                <Button size="sm" isLoading={generatingReport} onClick={() => void generateSnapshot()}>
                  Generate snapshot
                </Button>
              </div>
            </div>

            {reports.length === 0 ? (
              <p className="text-xs text-text-muted">No saved snapshots yet. Generate one above to archive a report.</p>
            ) : (
              <div className="space-y-2">
                {reports.slice(0, 8).map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-text">{r.name || r.type}</p>
                      <p className="flex items-center gap-1 text-text-muted">
                        <Clock className="h-3 w-3" /> {new Date(r.created_at).toLocaleString()} · Type: {r.type}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => void deleteSnapshot(r.id)} leftIcon={<Trash2 className="h-3.5 w-3.5 text-danger-500" />}>
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
