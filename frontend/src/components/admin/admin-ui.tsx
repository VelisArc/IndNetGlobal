'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

/**
 * Soft color tones used across the workspace (blue/emerald/amber chips on
 * white). The admin console now speaks the exact same visual language.
 */
export const TONES: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function toneFor(key?: string | null): string {
  const value = (key || '').toLowerCase();
  if (value.includes('verif') || value.includes('active') || value.includes('accept') || value.includes('complet') || value.includes('deliver')) return 'emerald';
  if (value.includes('pend') || value.includes('partial') || value.includes('trial') || value.includes('warn')) return 'amber';
  if (value.includes('block') || value.includes('reject') || value.includes('suspend') || value.includes('fail') || value.includes('cancel') || value.includes('expire') || value.includes('deactiv') || value.includes('delet') || value.includes('lost')) return 'rose';
  if (value.includes('in_transit') || value.includes('customs') || value.includes('incoming')) return 'sky';
  if (value.includes('outgoing') || value.includes('premium') || value.includes('enterprise')) return 'violet';
  if (value.includes('supplier') || value.includes('manufacturer')) return 'blue';
  if (value.includes('buyer')) return 'indigo';
  return 'slate';
}

export function ToneChip({
  tone,
  children,
  className = '',
}: {
  tone?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 !rounded-none border px-2 py-0.5 text-[10px] font-bold ${TONES[tone || 'slate'] || TONES.slate} ${className}`}
    >
      {children}
    </span>
  );
}

export function IconTile({
  tone = 'blue',
  children,
  size = 'md',
}: {
  tone?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md';
}) {
  const dimension = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  return (
    <div
      className={`flex ${dimension} shrink-0 items-center justify-center !rounded-none border ${TONES[tone] || TONES.blue}`}
    >
      {children}
    </div>
  );
}

export function AdminSectionCard({
  title,
  icon,
  tone = 'blue',
  count,
  action,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  tone?: string;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="!rounded-none border-slate-200 shadow-none" padding={false}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <IconTile tone={tone} size="sm">
            {icon}
          </IconTile>
          <h3 className="truncate text-sm font-bold text-slate-900">
            {title}
            {typeof count === 'number' && (
              <span className="ml-2 text-[10px] font-black text-slate-400 tabular-nums">
                {count.toLocaleString('en-IN')}
              </span>
            )}
          </h3>
        </div>
        {action}
      </div>
      <div className="px-4 py-3">{children}</div>
    </Card>
  );
}

export function formatMoney(value?: number | string | null, currency = 'INR'): string {
  const amount = Number(value ?? 0);
  if (Number.isNaN(amount)) return '—';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
}

export function Def({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="border border-slate-200 bg-white p-3">
      <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-1 truncate text-xs font-semibold text-slate-800">{value || '—'}</div>
    </div>
  );
}

export function SimpleTable({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: React.ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="py-4 text-center text-[11px] font-medium text-slate-400 italic">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[11px]">
        <thead>
          <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
            {columns.map((c) => (
              <th key={c} className="whitespace-nowrap px-2 py-2 first:pl-0 last:pr-0">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => (
            <tr key={index} className="hover:bg-slate-50/60">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="whitespace-nowrap px-2 py-2 first:pl-0 last:pr-0">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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
  deleted: { label: 'Deleted (Retained)', variant: 'danger' },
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
  tone,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ReactNode;
  accent?: string;
  tone?: string;
}) {
  const chipClass = tone
    ? `flex h-10 w-10 shrink-0 items-center justify-center !rounded-none border ${TONES[tone] || TONES.blue}`
    : `flex h-9 w-9 shrink-0 items-center justify-center text-white ${accent}`;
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
        <div className={chipClass}>{icon}</div>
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
        <h2 className="text-2xl font-bold text-text">{title}</h2>
        {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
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
  const normalized = Array.isArray(message)
    ? message.filter(Boolean).join(', ')
    : typeof message === 'string' && message
      ? message
      : fallback;
  const status = error?.response?.status;
  const requestId =
    error?.response?.data?.requestId || error?.response?.headers?.['x-request-id'];
  const diagnostics = [status ? `HTTP ${status}` : null, requestId ? `Request ID ${requestId}` : null].filter(Boolean);
  return diagnostics.length ? `${normalized} (${diagnostics.join(' · ')})` : normalized;
}
