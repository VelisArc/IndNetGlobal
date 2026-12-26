'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Building2,
  CreditCard,
  Inbox,
  MapPin,
  Package,
  RefreshCw,
  Server,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OwnerActionCenter, type OwnerQueue } from '@/components/admin/owner-action-center';
import { useAuthStore } from '@/stores/auth-store';
import { canAccessAdminPath } from '@/lib/admin-access';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatCard,
  StatusPill,
  actionTone,
  formatDate,
  formatDateTime,
} from '@/components/admin/admin-ui';

interface Overview {
  action_center?: OwnerQueue[];
  stats: {
    users: { total: number; active: number; new_last_7d: number };
    organizations: { total: number; active: number; verified: number; personal: number; company: number };
    products: { total: number };
    inquiries: { total: number; pending: number };
    purchase_orders: { total: number };
    geo_listings: { total: number; active: number };
    subscriptions: { active: number; custom_plans: number };
    audit_events_24h: number | null;
  };
  organizations_by_type: Array<{ type: string; count: number }>;
  recent_organizations: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
    verification_status: string;
    city?: string;
    country?: string;
    is_active: boolean;
    member_count: number;
    created_at: string;
  }>;
  recent_activity: Array<{
    id: string;
    action: string;
    resource_type: string;
    resource_id: string;
    organization_name?: string | null;
    created_at: string;
  }>;
  system: { environment: string; uptime_seconds: number; database: string };
}

function uptimeLabel(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export default function AdminOverviewPage() {
  const role = useAuthStore(state => state.user?.role);
  const canReadAudit = canAccessAdminPath(role, '/admin/audit');
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (background = false) => {
    setFailed(false);
    if (background) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await apiGet<Overview>('/private/admin/overview');
      setData(result);
    } catch {
      setFailed(true);
      toast.error('Failed to load platform overview');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!loading && !data && failed) {
    return (
      <div role="alert" className="space-y-3 border border-slate-200 bg-white p-6">
        <p className="text-sm text-slate-700">Platform overview could not be loaded.</p>
        <Button variant="outline" onClick={() => load()}>Retry</Button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
        <Skeleton variant="card" />
      </div>
    );
  }

  const { stats, system } = data;
  const maxType = Math.max(...data.organizations_by_type.map((row) => row.count), 1);

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Platform overview"
        description="Live cross-tenant health of the IndNetGlobal ecosystem."
        action={
          <Button
            variant="outline"
            size="sm"
            isLoading={refreshing}
            onClick={() => load(true)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="!rounded-none"
          >
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Users"
          value={stats.users.total}
          hint={`${stats.users.active} active · ${stats.users.new_last_7d} new this week`}
          icon={<Users className="h-4 w-4" />}
          accent="bg-slate-900"
        />
        <StatCard
          label="Organizations"
          value={stats.organizations.total}
          hint={`${stats.organizations.company} companies · ${stats.organizations.personal} personal`}
          icon={<Building2 className="h-4 w-4" />}
          accent="bg-blue-700"
        />
        <StatCard
          label="Verified orgs"
          value={stats.organizations.verified}
          hint={`${stats.organizations.active} active`}
          icon={<Activity className="h-4 w-4" />}
          accent="bg-emerald-700"
        />
        <StatCard
          label="Active subscriptions"
          value={stats.subscriptions.active}
          hint={`${stats.subscriptions.custom_plans} custom plans`}
          icon={<CreditCard className="h-4 w-4" />}
          accent="bg-violet-700"
        />
        <StatCard
          label="Products"
          value={stats.products.total}
          hint="Catalog listings"
          icon={<Package className="h-4 w-4" />}
          accent="bg-amber-700"
        />
        <StatCard
          label="Inquiries"
          value={stats.inquiries.total}
          hint={`${stats.inquiries.pending} pending`}
          icon={<Inbox className="h-4 w-4" />}
          accent="bg-rose-700"
        />
        <StatCard
          label="Purchase orders"
          value={stats.purchase_orders.total}
          hint="Across all tenants"
          icon={<ShoppingCart className="h-4 w-4" />}
          accent="bg-teal-700"
        />
        <StatCard label="Geo listings" value={stats.geo_listings.total}
          hint={`${stats.geo_listings.active} active`} icon={<MapPin className="h-4 w-4" />}
          accent="bg-slate-700" />
        {canReadAudit && stats.audit_events_24h !== null && <StatCard
          label="Audit events (24h)" value={stats.audit_events_24h}
          hint="Recorded platform activity" icon={<Activity className="h-4 w-4" />}
          accent="bg-slate-700" />}
      </div>

      <OwnerActionCenter queues={data.action_center} refreshing={refreshing} onRefresh={() => void load(true)} />

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Card className="!rounded-none border-slate-200 shadow-none">
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="text-sm">Organizations by type</CardTitle>
            <Link href="/admin/organizations" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900">
              Manage
            </Link>
          </CardHeader>
          {data.organizations_by_type.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No organizations yet.</p>
          ) : (
            <div className="space-y-3">
              {data.organizations_by_type.map((row) => (
                <div key={row.type}>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>{row.type}</span>
                    <span className="tabular-nums text-slate-500">{row.count}</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100">
                    <div
                      className="h-2 bg-slate-800"
                      style={{ width: `${Math.max((row.count / maxType) * 100, 3)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="!rounded-none border-slate-200 shadow-none">
          <CardHeader className="flex items-center gap-2">
            <Server className="h-4 w-4 text-slate-400" />
            <CardTitle className="text-sm">System</CardTitle>
          </CardHeader>
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="font-semibold text-slate-500">Environment</dt>
              <dd className="font-bold uppercase text-slate-900">{system.environment}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="font-semibold text-slate-500">Database</dt>
              <dd className="font-bold uppercase text-slate-900">{system.database}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="font-semibold text-slate-500">API uptime</dt>
              <dd className="font-bold tabular-nums text-slate-900">{uptimeLabel(system.uptime_seconds)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="font-semibold text-slate-500">Health probes</dt>
              <dd className="font-bold text-emerald-700">/healthz · /readyz</dd>
            </div>
          </dl>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="!rounded-none border-slate-200 shadow-none" padding={false}>
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <CardTitle className="text-sm">Newest organizations</CardTitle>
            <Link href="/admin/organizations" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900">
              View all
            </Link>
          </div>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-2.5 pl-4">Organization</th>
                <th className="p-2.5">Type</th>
                <th className="p-2.5">Members</th>
                <th className="p-2.5">Verification</th>
                <th className="p-2.5 pr-4">Created</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_organizations.map((org) => (
                  <tr key={org.id} className="hover:bg-slate-50/60">
                    <td className="p-2.5 pl-4">
                      <p className="font-bold text-slate-900">{org.name}</p>
                      <p className="text-[10px] text-slate-400">{org.city || org.country || 'Location not set'}</p>
                    </td>
                    <td className="p-2.5 text-slate-600">{org.type}</td>
                    <td className="p-2.5 font-semibold tabular-nums text-slate-700">{org.member_count}</td>
                    <td className="p-2.5">
                      <StatusPill status={org.verification_status} />
                    </td>
                    <td className="p-2.5 pr-4 text-slate-500">{formatDate(org.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
        </Card>

        {canReadAudit && <Card className="!rounded-none border-slate-200 shadow-none" padding={false}>
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <CardTitle className="text-sm">Recent platform activity</CardTitle>
            <Link href="/admin/audit" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900">
              Full audit
            </Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {data.recent_activity.map((log) => (
              <li key={log.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className={`truncate text-[11px] font-bold ${actionTone(log.action)}`}>{log.action}</p>
                  <p className="truncate text-[10px] text-slate-400">
                    {log.organization_name || 'Platform'} · {log.resource_type}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] tabular-nums text-slate-400">{formatDateTime(log.created_at)}</span>
              </li>
            ))}
            {data.recent_activity.length === 0 && (
              <li className="p-6 text-center text-xs text-slate-400">No activity recorded yet.</li>
            )}
          </ul>
        </Card>}
      </div>
    </div>
  );
}
