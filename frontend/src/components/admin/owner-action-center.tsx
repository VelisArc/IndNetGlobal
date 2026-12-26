'use client';

import Link from 'next/link';
import { ArrowUpRight, RefreshCw } from 'lucide-react';

export interface OwnerQueue {
  id: string;
  label: string;
  href: string;
  count: number | null;
}

export function OwnerActionCenter({ queues, refreshing, onRefresh }: {
  queues?: OwnerQueue[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="border border-slate-200 bg-white p-4" aria-label="Action center">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Action center</h2>
          <p className="mt-1 text-xs text-slate-500">Pending work available to your platform role.</p>
        </div>
        <button type="button" onClick={onRefresh} disabled={refreshing}
          className="inline-flex items-center gap-1.5 border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 disabled:opacity-60">
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>
      {!queues && <p role="status" className="text-xs text-amber-700">Action queues are unavailable. Refresh to retry.</p>}
      {queues?.length === 0 && <p className="text-xs text-slate-500">No action queues are assigned to this role.</p>}
      {!!queues?.length && (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {queues.map(queue => (
            <Link key={queue.id} href={queue.href}
              className="flex items-center justify-between gap-2 border border-slate-200 p-3 hover:border-blue-300 hover:bg-blue-50/40">
              <span className="text-xs font-medium text-slate-700">{queue.label}</span>
              <span className="flex items-center gap-2 text-sm tabular-nums text-slate-900">
                {queue.count === null ? <span className="text-xs text-amber-700">Unavailable</span> : queue.count}
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
