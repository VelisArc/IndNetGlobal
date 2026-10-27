'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle, Clock, Crown, Inbox, KeyRound, MapPin, MessageSquare, Package, ShieldCheck, ShoppingCart, Users } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { logger } from '@/lib/logger';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/stores/auth-store';

interface ActivityItem {
  id: string;
  type: string;
  description: string;
  time: string;
  link?: string;
  status?: string;
}

interface WorkspaceApiKeyPolicy {
  version: string;
  title: string;
  rules: Array<{ id: string; title: string; detail: string; enforcement: string }>;
}

const hasPaidSubscription = (subscription: any) =>
  subscription?.plan &&
  subscription.plan !== 'free' &&
  Number(subscription.billing?.amount || 0) > 0 &&
  Boolean(
    subscription.billing?.purchased_at ||
      subscription.billing?.last_payment?.paid_at,
  ) &&
  Boolean(
    subscription.billing?.current_period_end ||
      subscription.billing?.paid_until ||
      subscription.end_date ||
      subscription.billing?.next_billing_date,
  );

export default function WorkspaceOverviewPage() {
  const { user } = useAuthStore();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [plan, setPlan] = useState('free');
  const [loading, setLoading] = useState(true);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [apiKeyPolicy, setApiKeyPolicy] = useState<WorkspaceApiKeyPolicy | null>(null);

  const [config, setConfig] = useState({
    refresh: 10,
    limit: 5
  });

  const loadConfig = () => {
    if (typeof window !== 'undefined') {
      setConfig({
        refresh: Number(localStorage.getItem('indnet_overview_refresh') || 10),
        limit: Number(localStorage.getItem('indnet_overview_limit') || 5),
      });
    }
  };

  useEffect(() => {
    loadConfig();
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset || ['overviewRefresh', 'overviewLimit'].includes(customEvent.detail?.key)) {
        loadConfig();
      }
    };
    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  useEffect(() => {
    let active = true;
    apiGet<{ usage_policy?: WorkspaceApiKeyPolicy }>('/private/api-keys/templates')
      .then((result) => { if (active) setApiKeyPolicy(result.usage_policy || null); })
      .catch(() => { if (active) setApiKeyPolicy(null); });
    return () => { active = false; };
  }, []);

  const fetchAll = async () => {
    try {
      const [blueprints, approvals, orders, inquiries, quotes, sub, audit, connections] = await Promise.allSettled([
        apiGet<any[]>('/private/procurement/blueprints'),
        apiGet<any[]>('/private/procurement/approvals'),
        apiGet<any[]>('/private/procurement/purchase-orders'),
        apiGet<any>('/inquiries?as=buyer'),
        apiGet<any[]>('/private/procurement/quotes'),
        apiGet<any>('/subscription'),
        apiGet<any>('/private/audit/logs?limit=20'),
        apiGet<any[]>('/private/iam/connections'),
      ]);

      const acceptedConnectionsCount = connections.status === 'fulfilled' && Array.isArray(connections.value)
        ? connections.value.filter((c: any) => c.status === 'accepted').length
        : 0;

      setCounts({
        blueprints: blueprints.status === 'fulfilled' && Array.isArray(blueprints.value) ? blueprints.value.length : 0,
        suppliers: acceptedConnectionsCount,
        approvals: approvals.status === 'fulfilled' && Array.isArray(approvals.value) ? approvals.value.filter((a: any) => a.status === 'pending').length : 0,
        orders: orders.status === 'fulfilled' && Array.isArray(orders.value) ? orders.value.length : 0,
        quotes: quotes.status === 'fulfilled' && Array.isArray(quotes.value) ? quotes.value.length : 0,
        inquiries: inquiries.status === 'fulfilled' && Array.isArray(inquiries.value) ? inquiries.value.length : 0,
      });

      if (sub.status === 'fulfilled') {
        setPlan(hasPaidSubscription(sub.value) ? sub.value.plan : 'free');
      }
      if (audit.status === 'fulfilled' && audit.value && Array.isArray(audit.value.logs)) {
        setActivity(audit.value.logs.map((a: any) => ({
          id: a.id,
          type: a.action || 'update',
          description: `${a.action || 'Updated'} ${a.resource_type || 'item'}`,
          time: a.created_at,
          link: a.resource_id ? `/workspace/${a.resource_type || ''}` : undefined,
          status: a.status,
        })));
      }
    } catch (err) {
      logger.error('Error fetching dashboard overview metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, Math.max(3000, config.refresh * 1000));
    return () => clearInterval(interval);
  }, [config.refresh]);

  const quickActions = [
    { href: '/workspace/products', label: 'Products & BOM', icon: Package },
    { href: '/workspace/suppliers', label: 'Suppliers', icon: Users },
    { href: '/workspace/inquiries', label: 'Inquiries', icon: Inbox },
    { href: '/workspace/quotes', label: 'Quotes', icon: MessageSquare },
    { href: '/workspace/orders', label: 'Purchase Orders', icon: ShoppingCart },
    { href: '/workspace/geo', label: 'Geo Commerce', icon: MapPin },
  ];

  const statCards = [
    { label: 'Inquiries', value: counts.inquiries || 0, icon: Inbox },
    { label: 'Quotes', value: counts.quotes || 0, icon: MessageSquare },
    { label: 'Blueprints', value: counts.blueprints || 0, icon: Package },
    { label: 'Pending Approvals', value: counts.approvals || 0, icon: CheckCircle },
    { label: 'Purchase Orders', value: counts.orders || 0, icon: ShoppingCart },
    { label: 'Active Suppliers', value: counts.suppliers || 0, icon: Users },
  ];

  const getActivityTone = (type: string) => {
    if (type.includes('create') || type.includes('upload')) return 'bg-slate-900';
    if (type.includes('approve')) return 'bg-slate-900';
    if (type.includes('reject') || type.includes('delete')) return 'bg-red-600';
    return 'bg-slate-400';
  };

  return (
    <div className="space-y-6 pb-6">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 p-6 rounded-none shadow-none text-slate-900 relative overflow-hidden">
        <div className="relative z-10">
          <h2 className="text-2xl font-black tracking-tight text-slate-900">Welcome back, {user?.first_name || 'User'}</h2>
          <p className="mt-1 text-sm text-slate-500 font-medium">Your private procurement workspace overview is updated and ready.</p>
        </div>
        <div className="relative z-10 shrink-0">
          {plan === 'free' ? (
            <Link href="/workspace/subscriptions" prefetch={false}>
              <Button size="sm" className="font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-none shadow-none" leftIcon={<Crown className="w-4 h-4 text-amber-500 fill-amber-500" />}>
                Upgrade to Premium
              </Button>
            </Link>
          ) : (
            <Badge variant="success" size="md" className="bg-slate-100 text-slate-800 border border-slate-300 px-3 py-1 font-bold rounded-none">
              <Crown className="w-3.5 h-3.5 mr-1 text-slate-600 fill-slate-600" /> Premium Active
            </Badge>
          )}
        </div>
      </section>

      <section className="border border-slate-200 bg-white p-5" aria-labelledby="workspace-api-policy-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-800"><KeyRound className="h-5 w-5" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h3 id="workspace-api-policy-title" className="text-sm font-bold text-slate-900">{apiKeyPolicy?.title || 'Workspace API key policy'}</h3>{apiKeyPolicy && <span className="border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{apiKeyPolicy.version}</span>}</div>
              <p className="mt-1 text-xs text-slate-500">Keys are limited to your workspace and current role. Keep each integration on the minimum permissions it needs.</p>
            </div>
          </div>
          <Link href="/workspace/api-keys" className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-slate-900 hover:underline">Review policy and manage keys <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        {apiKeyPolicy ? <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{apiKeyPolicy.rules.map((rule) => <li key={rule.id} className="flex items-start gap-2 border border-slate-100 bg-slate-50 p-3"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><div><p className="text-xs font-bold text-slate-800">{rule.title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{rule.detail}</p></div></li>)}</ul> : <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">Read the workspace API key policy before creating a key. New key creation requires policy acknowledgment.</p>}
      </section>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="h-[84px] flex items-center justify-between border border-slate-200 bg-white rounded-none shadow-none">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-none" />
                <div className="space-y-2">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-5 w-8" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statCards.map((stat) => (
            <Card key={stat.label} className="hover:border-slate-400 transition-all duration-150 relative overflow-hidden group border border-slate-200 bg-white rounded-none shadow-none p-5">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-none bg-slate-50 border border-slate-200 text-slate-900">
                  <stat.icon className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{stat.label}</p>
                  <p className="text-2xl font-black text-slate-900 mt-0.5 tracking-tight">{stat.value}</p>
                </div>
              </div>
            </Card>
          ))}
        </section>
      )}

      <section className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
        <div className="bg-white rounded-none p-5 border border-slate-200 shadow-none">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-4">Quick Actions</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {quickActions.map((action) => (
              <Link key={action.href} href={action.href}>
                <div className="group flex items-center gap-3.5 rounded-none border border-slate-200 bg-white p-4 transition-all duration-150 hover:border-slate-900 hover:bg-slate-50/50 cursor-pointer">
                  <div className="flex h-10 w-10 items-center justify-center rounded-none bg-slate-50 border border-slate-200 text-slate-500 group-hover:bg-slate-900 group-hover:text-white transition-colors duration-150">
                    <action.icon className="h-5 w-5" />
                  </div>
                  <span className="text-sm font-bold text-slate-900 group-hover:text-slate-900 transition-colors">{action.label}</span>
                  <ArrowRight className="h-4 w-4 ml-auto text-slate-400 transition-all duration-150 group-hover:text-slate-900 group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-none p-5 border border-slate-200 shadow-none">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">Recent Activity</h3>
            <Link href="/workspace/audit" className="text-xs text-slate-900 hover:border-b hover:border-slate-900 font-bold tracking-tight">View All</Link>
          </div>
          
          {activity.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500 bg-slate-50 rounded-none border border-dashed border-slate-200">
              <Clock className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              <p className="font-bold text-slate-700">No recent activity</p>
              <p className="text-xs mt-0.5 text-slate-400">Activity logs appear as actions are performed.</p>
            </div>
          ) : (
            <div className="relative border-l-2 border-slate-200 pl-4 ml-2 space-y-5 py-1">
              {activity.slice(0, config.limit).map((a) => (
                <div key={a.id} className="relative group/item">
                  {/* Square status bullet */}
                  <span className={`absolute -left-[21.5px] top-1.5 h-3.5 w-3.5 rounded-none border-2 border-white ring-2 ring-transparent ${getActivityTone(a.type)} transition-all duration-150 group-hover/item:scale-105`} />
                  
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 group-hover/item:text-slate-950 transition-colors duration-150">
                      {a.description}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 text-[11px] font-semibold text-slate-400">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {new Date(a.time).toLocaleDateString()} {new Date(a.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
