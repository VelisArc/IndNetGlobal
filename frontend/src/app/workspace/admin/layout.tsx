'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Clock,
  CreditCard,
  LayoutDashboard,
  MapPin,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Card } from '@/components/ui/card';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

const tabs = [
  { href: '/workspace/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/workspace/admin/organizations', label: 'Organizations', icon: Building2 },
  { href: '/workspace/admin/users', label: 'Users', icon: Users },
  { href: '/workspace/admin/plans', label: 'Plans', icon: CreditCard },
  { href: '/workspace/admin/geo', label: 'Geo hierarchy', icon: MapPin },
  { href: '/workspace/admin/synonyms', label: 'Search synonyms', icon: Search },
  { href: '/workspace/admin/audit', label: 'Audit', icon: Clock },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, hasHydrated } = useAuthStore();

  if (!hasHydrated || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingIndicator />
      </div>
    );
  }

  if (user.role !== 'super_admin') {
    return (
      <Card className="mx-auto max-w-xl !rounded-none border-slate-200 text-center shadow-none">
        <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
        <h2 className="mt-3 text-base font-black text-slate-900">Platform administrator access required</h2>
        <p className="mt-1 text-xs text-slate-500">
          This console is restricted to super admins. If your account was just promoted, sign out and sign in
          again so the new role is included in your session token.
        </p>
        <Link
          href="/workspace"
          className="mt-4 inline-flex items-center justify-center border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Back to workspace
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="border border-slate-800 bg-slate-900 p-4 text-white">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          Platform control plane
        </div>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Admin Console</h1>
        <p className="mt-1 text-xs text-slate-400">
          Platform-wide organisations, identities, plans, geography and shared search configuration.
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto border border-slate-200 bg-white p-1">
        {tabs.map((tab) => {
          const active =
            tab.href === '/workspace/admin'
              ? pathname === '/workspace/admin'
              : pathname.startsWith(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex shrink-0 items-center gap-1.5 px-3 py-2 text-[11px] font-bold transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Link>
          );
        })}
      </div>

      {children}
    </div>
  );
}
