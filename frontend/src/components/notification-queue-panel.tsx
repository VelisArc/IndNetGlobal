'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
  retryable: boolean;
};

type QueueStatus = QueueItem['status'];
const statuses: QueueStatus[] = ['pending', 'processing', 'sent', 'skipped', 'failed'];

export function NotificationQueuePanel() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = role === 'org_admin' || role === 'workspace_owner';
  const [items, setItems] = useState<QueueItem[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState<QueueStatus | ''>('');
  const [channel, setChannel] = useState<'email' | 'webhook' | ''>('');
  const [summary, setSummary] = useState<Partial<Record<QueueStatus, number>>>({});
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(async () => {
    if (!allowed) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    try {
      const data = await apiGet<{ items: QueueItem[]; total_pages: number; summary: Record<QueueStatus, number> }>(
        '/private/notifications/delivery-queue',
        { page, limit: 20, ...(status ? { status } : {}), ...(channel ? { channel } : {}) },
      );
      if (sequence !== requestSequence.current) return;
      setItems(data.items || []);
      setPages(data.total_pages || 1);
      setSummary(data.summary || {});
    } catch {
      if (sequence === requestSequence.current) toast.error('Could not load the delivery queue');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [allowed, page, status, channel]);

  useEffect(() => {
    void load();
  }, [load]);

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

  const cancel = async (id: string) => {
    if (!window.confirm('Cancel this pending delivery? It will not be sent.')) return;
    setRetrying(id);
    try {
      await apiPost(`/private/notifications/delivery-queue/${id}/cancel`, {});
      toast.success('Pending delivery cancelled');
      await load();
    } catch {
      toast.error('Could not cancel this delivery. It may already be processing.');
      await load();
    } finally {
      setRetrying(null);
    }
  };

  if (!allowed) return null;

  return (
    <section className="mt-6 space-y-3 border-t border-border pt-4" aria-label="Workspace delivery queue">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text">Workspace delivery queue</h3>
          <p className="text-xs text-text-muted">Review email and webhook deliveries and retry eligible failures.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Delivery status summary">
        {statuses.map((value) => (
          <button key={value} type="button" aria-pressed={status === value}
            className="rounded border border-border px-2 py-1 text-xs capitalize text-text"
            onClick={() => { setStatus(status === value ? '' : value); setPage(1); }}>
            {value} {summary[value] ?? 0}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-text-muted">
        Channel
        <select className="rounded border border-border bg-surface px-2 py-1 text-text" value={channel}
          onChange={(event) => { setChannel(event.target.value as typeof channel); setPage(1); }}>
          <option value="">All channels</option>
          <option value="email">Email</option>
          <option value="webhook">Webhook</option>
        </select>
      </label>
      {loading && !items.length ? (
        <p className="text-xs text-text-muted">Loading deliveries…</p>
      ) : !items.length ? (
        <p className="text-xs text-text-muted">No queued deliveries for this workspace.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-text">{item.subject}</p>
                <p className="text-[11px] text-text-muted">
                  {item.channel} · {item.status} · {item.attempts} attempt{item.attempts === 1 ? '' : 's'} ·{' '}
                  {new Date(item.created_at).toLocaleString()}
                </p>
                {item.last_error && <p className="text-[11px] text-text-muted">{item.last_error.replace(/_/g, ' ')}</p>}
              </div>
              {item.status === 'pending' && (
                <Button type="button" size="sm" variant="outline" disabled={retrying !== null}
                  onClick={() => void cancel(item.id)}>
                  Cancel delivery
                </Button>
              )}
              {item.retryable && (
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
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
