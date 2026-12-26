'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';

type QueueItem = {
  id: string;
  recipient_user_id: string;
  channel: string;
  status: 'pending' | 'processing' | 'sent' | 'skipped' | 'failed';
  notification_type: string;
  subject: string;
  attempts: number;
  available_at: string;
  created_at: string;
  last_error: string | null;
};

export function NotificationQueuePanel() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = role === 'org_admin' || role === 'workspace_owner';
  const [items, setItems] = useState<QueueItem[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const data = await apiGet<{ items: QueueItem[]; total_pages: number }>(
        '/private/notifications/delivery-queue', { page, limit: 20 },
      );
      setItems(data.items || []);
      setPages(data.total_pages || 1);
    } catch {
      toast.error('Could not load the delivery queue');
    } finally {
      setLoading(false);
    }
  }, [allowed, page]);

  useEffect(() => { void load(); }, [load]);

  const retry = async (id: string) => {
    setRetrying(id);
    try {
      await apiPost(`/private/notifications/delivery-queue/${id}/retry`, {});
      toast.success('Delivery queued for retry');
      await load();
    } catch {
      toast.error('Could not retry this delivery');
    } finally {
      setRetrying(null);
    }
  };

  if (!allowed) return null;
  const statusChip = (status: QueueItem['status']) => {
    const styles: Record<QueueItem['status'], string> = {
      sent: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      pending: 'border-amber-200 bg-amber-50 text-amber-700',
      processing: 'border-blue-200 bg-blue-50 text-blue-700',
      skipped: 'border-slate-200 bg-slate-100 text-slate-600',
      failed: 'border-rose-200 bg-rose-50 text-rose-700',
    };
    return `inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${styles[status] || styles.skipped}`;
  };
  return (
    <section className="space-y-3" aria-label="Workspace delivery queue">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Workspace Delivery Queue</h4>
          <p className="text-xs text-slate-500">Review outbound email delivery status and retry failed jobs.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
      </div>
      {loading && !items.length ? (
        <p className="text-xs text-slate-500">Loading deliveries…</p>
      ) : !items.length ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
          No queued deliveries for this workspace.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0 space-y-1">
                <p className="truncate text-xs font-semibold text-slate-900">{item.subject}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className={statusChip(item.status)}>{item.status}</span>
                  <span>{item.attempts} attempt{item.attempts === 1 ? '' : 's'}</span>
                  <span>·</span>
                  <span>{new Date(item.created_at).toLocaleString()}</span>
                </div>
              </div>
              {item.status === 'failed' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={retrying !== null}
                  onClick={() => void retry(item.id)}
                >
                  Retry
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <button
            type="button"
            className="rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page} of {pages}</span>
          <button
            type="button"
            className="rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
