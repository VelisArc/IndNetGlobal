'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

const STATUS_STYLES: Record<string, { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'info' }> = {
  active: { label: 'Active', variant: 'success' },
  draft: { label: 'Draft', variant: 'default' },
  pending: { label: 'Pending', variant: 'warning' },
  pending_verification: { label: 'Pending verification', variant: 'warning' },
  verified: { label: 'Verified', variant: 'success' },
  unverified: { label: 'Unverified', variant: 'default' },
  rejected: { label: 'Rejected', variant: 'danger' },
  suspended: { label: 'Suspended', variant: 'danger' },
  blocked: { label: 'Blocked', variant: 'danger' },
  deactivated: { label: 'Deactivated', variant: 'danger' },
  personal: { label: 'Personal', variant: 'info' },
  trial: { label: 'Trial', variant: 'info' },
  past_due: { label: 'Past due', variant: 'warning' },
  cancelled: { label: 'Cancelled', variant: 'danger' },
  expired: { label: 'Expired', variant: 'danger' },
};

export function StatusPill({ status }: { status?: string | null }) {
  const key = (status || 'unknown').toLowerCase();
  const style = STATUS_STYLES[key] || { label: status || 'Unknown', variant: 'default' as const };
  return <Badge variant={style.variant}>{style.label}</Badge>;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = 'bg-slate-900',
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <Card className="!rounded-none border-slate-200 shadow-none" padding={false}>
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
            {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
          </p>
          {hint && <p className="mt-0.5 truncate text-[10px] font-medium text-slate-500">{hint}</p>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center text-white ${accent}`}>{icon}</div>
      </div>
    </Card>
  );
}

export function AdminPageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-xl font-black tracking-tight text-slate-900">{title}</h2>
        {description && <p className="mt-1 text-xs font-medium text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function AdminTableShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto border border-slate-200 bg-white shadow-none">
      {children}
    </div>
  );
}

export function AdminTableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-slate-200 bg-slate-100/80 text-[10px] font-bold uppercase tracking-wider text-slate-600">
        {children}
      </tr>
    </thead>
  );
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function actionTone(action: string): string {
  const value = (action || '').toLowerCase();
  if (value.includes('delete') || value.includes('suspend') || value.includes('block')) return 'text-red-600';
  if (value.includes('create') || value.includes('promote') || value.includes('verify')) return 'text-emerald-700';
  if (value.includes('update') || value.includes('role')) return 'text-amber-700';
  return 'text-slate-600';
}

export function errorMessage(error: any, fallback: string): string {
  const message = error?.response?.data?.message ?? error?.message;
  if (Array.isArray(message)) return message[0] || fallback;
  return typeof message === 'string' && message ? message : fallback;
}
