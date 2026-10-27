'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, Bell, Download, Flag, Gauge, MessageSquare, Radio, ShieldAlert, CreditCard, BarChart3 } from 'lucide-react';
import { AdminPageHeader, AdminSectionCard, ToneChip } from '@/components/admin/admin-ui';

const gaps = [
  { title: 'Chat reports & moderation queue', area: 'Trust and safety', icon: MessageSquare, status: 'Not built', note: 'Encrypted chat message content is not available to administrators. A report workflow can expose reporter context and message metadata without exposing private message bodies.' },
  { title: 'Payment refunds & disputes', area: 'Payments', icon: CreditCard, status: 'Partial', note: 'Transaction monitoring is available. Refund capture and dispute handling are not available in the admin console.' },
  { title: 'Push, SMS & webhook delivery history', area: 'Notifications', icon: Radio, status: 'Not built', note: 'Delivery providers are configured as outbound integrations; delivery attempts, failures and retries are not persisted for monitoring.' },
  { title: 'CSV exports', area: 'Operations', icon: Download, status: 'Not built', note: 'Organization, user and payment records are viewable through paginated tables, with no bulk export action.' },
  { title: 'Feature flag management', area: 'Configuration', icon: Flag, status: 'Not built', note: 'Feature switches are deployment configuration and cannot be changed from the console.' },
  { title: 'Rate limit & abuse dashboard', area: 'Trust and safety', icon: Gauge, status: 'Partial', note: 'Metrics are exposed by the service, but the console does not aggregate limit hits, top clients or abuse trends.' },
  { title: 'Per-company subscription override', area: 'Billing', icon: CreditCard, status: 'Partial', note: 'Plan definitions are managed in admin. Direct per-organization plan changes are not available here.' },
  { title: 'Organization notification broadcast', area: 'Notifications', icon: Bell, status: 'Not built', note: 'Notification services exist, but there is no admin broadcast composer, recipient preview or delivery report.' },
  { title: 'Platform analytics console', area: 'Analytics', icon: BarChart3, status: 'Partial', note: 'Analytics APIs exist but are not assembled into a cross-platform monitoring dashboard.' },
  { title: 'Admin impersonation', area: 'Security', icon: ShieldAlert, status: 'Intentionally excluded', note: 'The console uses audited read-only company and user dossiers. Acting as another account is deliberately not enabled.' },
];

export default function AdminCoveragePage() {
  return (
    <div className="space-y-4">
      <AdminPageHeader title="Admin feature coverage" description="A live register of admin tools that are available, partial or still missing." />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Available', value: 'Organizations, users, customer teams, platform team, product moderation, ecosystem, payments, audit' },
          { label: 'Partial', value: gaps.filter((g) => g.status === 'Partial').length },
          { label: 'Missing', value: gaps.filter((g) => g.status === 'Not built').length },
        ].map((item) => <div key={item.label} className="border border-slate-200 bg-white p-4"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{item.label}</p><p className="mt-1 text-sm font-bold text-slate-900">{item.value}</p></div>)}
      </div>
      <AdminSectionCard title="Missing and partial functions" icon={<Activity className="h-4 w-4" />} tone="blue" count={gaps.length}>
        <div className="grid gap-3 xl:grid-cols-2">
          {gaps.map(({ title, area, icon: Icon, status, note }) => (
            <article key={title} className="border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-600"><Icon className="h-4 w-4" /></span><div><p className="text-sm font-bold text-slate-900">{title}</p><p className="text-[10px] font-semibold text-slate-500">{area}</p></div></div>
                <ToneChip tone={status === 'Not built' ? 'amber' : status === 'Partial' ? 'blue' : 'slate'}>{status}</ToneChip>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-600">{note}</p>
            </article>
          ))}
        </div>
      </AdminSectionCard>
      <p className="text-[10px] text-slate-500">The available admin modules are linked in the sidebar. Open <Link href="/admin/organizations" className="font-bold text-slate-800 underline">organizations</Link>, <Link href="/admin/catalog" className="font-bold text-slate-800 underline">product catalog</Link>, <Link href="/admin/users" className="font-bold text-slate-800 underline">users</Link>, <Link href="/admin/teams" className="font-bold text-slate-800 underline">teams</Link>, <Link href="/admin/ecosystem" className="font-bold text-slate-800 underline">ecosystem</Link> and <Link href="/admin/payments" className="font-bold text-slate-800 underline">payments</Link>.</p>
    </div>
  );
}
