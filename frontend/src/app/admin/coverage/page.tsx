'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, Bell, Download, Flag, Gauge, MessageSquare, Radio, ShieldAlert, CreditCard, BarChart3 } from 'lucide-react';
import { AdminPageHeader, AdminSectionCard, ToneChip } from '@/components/admin/admin-ui';

const gaps = [
  { title: 'Chat reports & moderation queue', area: 'Trust and safety', icon: MessageSquare, status: 'Available', note: 'Partners can report a conversation from the chat header; reports persist in the database with reporter/reported organisation, reason and optional details. /admin/chat-moderation resolves, dismisses and reopens reports with an audit trail. Message content stays encrypted by design.' },
  { title: 'Payment refunds & disputes', area: 'Payments', icon: CreditCard, status: 'Available', note: 'Admin refunds validate the remaining refundable balance, then call the payment provider when the original payment matches a captured gateway order (Razorpay refund API). Other payments are recorded as manual ledger entries. Every refund is a linked ledger row with provider reference and audit trail; failed provider calls abort before any ledger write.' },
  { title: 'Push, SMS & webhook delivery history', area: 'Notifications', icon: Radio, status: 'Available', note: 'Every outbound attempt across in-app, email, SMS and push is persisted with status (sent/failed/skipped), provider, recipient and error reason, and listed in /admin/monitoring.' },
  { title: 'CSV exports', area: 'Operations', icon: Download, status: 'Partial', note: 'Ecosystem connections, payment transactions, organizations and users export every page that matches the active filters. Team and audit-log exports are not wired into the console yet (the audit API export is available).' },
  { title: 'Feature flag management', area: 'Configuration', icon: Flag, status: 'Available', note: 'The /admin/features switchboard persists flags in the platform database. Enforced flags gate matching API routes (registration, email verification, direct messaging, RFQs, geo search, AI assistant, maintenance mode); advisory flags document planned behaviour.' },
  { title: 'Rate limit & abuse dashboard', area: 'Trust and safety', icon: Gauge, status: 'Available', note: 'Throttled-request counts, failed sign-ins, open abuse flags and recent security events are shown in /admin/monitoring. Counters are per process and reset on restart.' },
  { title: 'Per-company subscription override', area: 'Billing', icon: CreditCard, status: 'Partial', note: 'The API exists (POST /private/admin/organizations/:id/subscription-override) and is audited, but the console has no per-company override form yet; plans are edited from /admin/plans.' },
  { title: 'Organization notification broadcast', area: 'Notifications', icon: Bell, status: 'Partial', note: 'Composer at /admin/broadcasts resolves the real audience and dispatches in-app notifications (and email when SMTP is configured). Broadcast history is in memory and resets on deploy.' },
  { title: 'Platform analytics console', area: 'Analytics', icon: BarChart3, status: 'Available', note: 'Cross-platform analytics at /admin/analytics reports non-cancelled GMV, real quotation counts, purchase-order funnel and tenant mix.' },
  { title: 'Admin impersonation', area: 'Security', icon: ShieldAlert, status: 'Intentionally excluded', note: 'The console uses audited read-only company and user dossiers. Acting as another account is deliberately not enabled.' },
];

export default function AdminCoveragePage() {
  const availableCount = gaps.filter((g) => g.status === 'Available').length;
  const partialCount = gaps.filter((g) => g.status === 'Partial').length;
  const missingCount = gaps.filter((g) => g.status === 'Not built').length;

  return (
    <div className="space-y-4">
      <AdminPageHeader title="Admin feature coverage" description="A live register of admin tools that are available, partial or intentionally excluded." />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-4">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Available Modules</p>
          <p className="mt-1 text-sm font-bold text-emerald-700">{availableCount} of {gaps.length} Operational</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Partial</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{partialCount}</p>
        </div>
        <div className="border border-slate-200 bg-white p-4">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Missing</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{missingCount}</p>
        </div>
      </div>
      <AdminSectionCard title="Platform Capabilities & Functions Register" icon={<Activity className="h-4 w-4" />} tone="blue" count={gaps.length}>
        <div className="grid gap-3 xl:grid-cols-2">
          {gaps.map(({ title, area, icon: Icon, status, note }) => (
            <article key={title} className="border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-600"><Icon className="h-4 w-4" /></span><div><p className="text-sm font-bold text-slate-900">{title}</p><p className="text-[10px] font-semibold text-slate-500">{area}</p></div></div>
                <ToneChip tone={status === 'Available' ? 'emerald' : status === 'Not built' ? 'amber' : status === 'Partial' ? 'blue' : 'slate'}>{status}</ToneChip>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-600">{note}</p>
            </article>
          ))}
        </div>
      </AdminSectionCard>
      <p className="text-[10px] text-slate-500">The available admin modules are linked in the sidebar. Open <Link href="/admin/organizations" className="font-bold text-slate-800 underline">organizations</Link>, <Link href="/admin/analytics" className="font-bold text-slate-800 underline">analytics</Link>, <Link href="/admin/features" className="font-bold text-slate-800 underline">features</Link>, <Link href="/admin/broadcasts" className="font-bold text-slate-800 underline">broadcasts</Link>, <Link href="/admin/chat-moderation" className="font-bold text-slate-800 underline">chat moderation</Link>, <Link href="/admin/ecosystem" className="font-bold text-slate-800 underline">ecosystem</Link> and <Link href="/admin/payments" className="font-bold text-slate-800 underline">payments</Link>.</p>
    </div>
  );
}
