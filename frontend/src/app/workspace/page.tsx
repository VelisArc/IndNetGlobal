'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, ArrowRight, Bell, Building2, CheckCircle, Clock, Crown, Inbox, MapPin, MessageSquare, Package, ShoppingCart, Users, User } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { logger } from '@/lib/logger';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/stores/auth-store';
import { useAccountKind } from '@/components/account-kind-provider';
import { EmailVerificationBanner } from '@/components/email-verification-banner';
import { OperationsOverview } from '@/components/operations-overview';
import { SellerOnboardingNotice } from '@/components/seller-onboarding-notice';

interface ActivityItem {
  id: string;
  type: string;
  description: string;
  time: string;
  link?: string;
  status?: string;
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
  const { isPersonal, isLoading: accountKindLoading } = useAccountKind();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [plan, setPlan] = useState('free');
  const [loading, setLoading] = useState(true);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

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

  const fetchAll = async () => {
    try {
      // Personal accounts have no procurement data yet; only ask for what they
      // can actually see instead of polling company endpoints every cycle.
      if (isPersonal) {
        const [inquiries, sub] = await Promise.allSettled([
          apiGet<any>('/inquiries?as=buyer'),
          apiGet<any>('/subscription'),
        ]);
        setCounts({
          inquiries: inquiries.status === 'fulfilled' && Array.isArray(inquiries.value) ? inquiries.value.length : 0,
        });
        if (sub.status === 'fulfilled') {
          setPlan(hasPaidSubscription(sub.value) ? sub.value.plan : 'free');
        }
        setActivity([]);
        return;
      }

      const role = String(user?.role || '').toLowerCase();
      const canReadProcurement = ['owner', 'workspace_owner', 'org_admin', 'super_admin', 'procurement_manager', 'approver'].includes(role);
      const canReadAudit = ['owner', 'workspace_owner', 'org_admin', 'super_admin'].includes(role);
      const canReadConnections = ['owner', 'workspace_owner', 'org_admin', 'super_admin', 'procurement_manager', 'approver'].includes(role);
      const empty = Promise.resolve([] as any[]);

      const [blueprints, approvals, orders, inquiries, quotes, sub, audit, connections] = await Promise.allSettled([
        canReadProcurement ? apiGet<any[]>('/private/procurement/blueprints', undefined, { silentStatuses: [403] }) : empty,
        canReadProcurement ? apiGet<any[]>('/private/procurement/approvals', undefined, { silentStatuses: [403] }) : empty,
        canReadProcurement ? apiGet<any[]>('/private/procurement/purchase-orders', undefined, { silentStatuses: [403] }) : empty,
        apiGet<any>('/inquiries?as=buyer'),
        canReadProcurement ? apiGet<any[]>('/private/procurement/quotes', undefined, { silentStatuses: [403] }) : empty,
        apiGet<any>('/subscription'),
        canReadAudit ? apiGet<any>('/private/audit/logs?limit=20', undefined, { silentStatuses: [403] }) : Promise.resolve({ logs: [] }),
        canReadConnections ? apiGet<any[]>('/private/iam/connections', undefined, { silentStatuses: [403] }) : empty,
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
    if (accountKindLoading) return;
    fetchAll();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchAll();
    }, Math.max(5000, config.refresh * 1000));
    const onVisibility = () => {
      if (!document.hidden) void fetchAll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [config.refresh, accountKindLoading, isPersonal, user?.role]);

  const companyQuickActions = [
    { href: '/workspace/products', label: 'Products & BOM', icon: Package },
    { href: '/workspace/suppliers', label: 'Suppliers', icon: Users },
    { href: '/workspace/inquiries', label: 'Inquiries', icon: Inbox },
    { href: '/workspace/quotes', label: 'Quotes', icon: MessageSquare },
    { href: '/workspace/orders', label: 'Purchase Orders', icon: ShoppingCart },
    { href: '/workspace/geo', label: 'Geo Commerce', icon: MapPin },
  ];

  const personalQuickActions = [
    { href: '/search', label: 'Find Products', icon: Package },
    { href: '/workspace/inquiries', label: 'Product Inquiries', icon: Inbox },
    { href: '/workspace/connections', label: 'Product Ecosystem', icon: ArrowLeftRight },
    { href: '/workspace/chat', label: 'Messages', icon: MessageSquare },
    { href: '/workspace/geo', label: 'Find Locations', icon: MapPin },
    { href: '/workspace/notifications', label: 'Notifications', icon: Bell },
    { href: '/workspace/account', label: 'Account Profile', icon: User },
  ];

  const quickActions = isPersonal ? personalQuickActions : companyQuickActions;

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
      <EmailVerificationBanner />
      <SellerOnboardingNotice
        userId={user?.id}
        isPersonal={isPersonal}
        isAccountKindLoading={accountKindLoading}
      />
      {!accountKindLoading && !isPersonal && <OperationsOverview />}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 p-6 rounded-none shadow-none text-slate-900 relative overflow-hidden">
        <div className="relative z-10">
          <h2 className="text-2xl font-black tracking-tight text-slate-900">Welcome back, {user?.first_name || 'User'}</h2>
          <p className="mt-1 text-sm text-slate-500 font-medium">
            {isPersonal
              ? 'Discover products, follow your inquiries and talk to partners. Register your company when you are ready for procurement.'
              : 'Your private procurement workspace overview is updated and ready.'}
          </p>
        </div>
        <div className="relative z-10 shrink-0">
          {isPersonal ? (
            <Link href="/workspace/account?tab=business&next=listing" prefetch={false}>
              <Button size="sm" className="font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-none shadow-none" leftIcon={<Building2 className="w-4 h-4" />}>
                Register your company
              </Button>
            </Link>
          ) : plan === 'free' ? (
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

      {!isPersonal && (loading ? (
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
      ))}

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

        {isPersonal ? (
          <div className="bg-white rounded-none p-5 border border-slate-200 shadow-none">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-4">Company workspace</h3>
            <p className="text-sm text-slate-600">
              Register your company to unlock the modules that run day-to-day trade.
            </p>
            <ul className="mt-4 space-y-2.5">
              {['Products & BOM', 'Supplier Network', 'Quotes, orders & payments', 'Inventory & shipments', 'Analytics & audit'].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <CheckCircle className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/workspace/account?tab=business&next=listing"
              prefetch={false}
              className="mt-5 inline-flex items-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
            >
              Complete company registration
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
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
        )}
      </section>
    </div>
  );
}
