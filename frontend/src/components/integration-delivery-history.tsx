'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

type Delivery = {
  id: string; event_id: string; action: string; resource_type: string; resource_id: string;
  occurred_at: string; attempts: number; available_at: string;
  state: 'pending' | 'leased' | 'retrying' | 'failed' | 'acknowledged';
};
type History = { items: Delivery[]; page: number; totalPages: number; total: number };
const states = ['pending', 'leased', 'retrying', 'failed', 'acknowledged'] as const;

export function IntegrationDeliveryHistory({ subscriptionId, onChanged }: {
  subscriptionId: string; onChanged: () => Promise<void>;
}) {
  const [page, setPage] = useState(1);
  const [state, setState] = useState('');
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSelected([]);
    apiGet<History>('/private/integrations/subscriptions/' + subscriptionId + '/deliveries',
      { page, limit: 25, ...(state ? { state } : {}) })
      .then(result => { if (active) setHistory(result); })
      .catch(reason => { if (active) setError(apiErrorMessage(reason, 'Could not load delivery history')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [subscriptionId, page, state, revision]);

  const requeueSelected = async () => {
    if (!selected.length || !window.confirm(`Requeue ${selected.length} failed deliveries? Consumers may receive these events again.`)) return;
    setBusy(true);
    try {
      const result = await apiPost<{ requeued: number }>(
        '/private/integrations/subscriptions/' + subscriptionId + '/requeue', { delivery_ids: selected });
      toast.success(`Requeued ${result.requeued} deliveries`);
      setRevision(n => n + 1);
      await onChanged();
    } catch (reason) {
      toast.error(apiErrorMessage(reason, 'Could not requeue selected deliveries'));
      setRevision(n => n + 1);
    } finally { setBusy(false); }
  };

  return <section className="space-y-3 bg-slate-50 p-3" aria-label="Delivery history">
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Delivery status
        <select className="mt-1 block rounded border p-2" value={state}
          onChange={e => { setState(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {states.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <Button variant="outline" size="sm" onClick={() => setRevision(n => n + 1)}>Refresh</Button>
      {selected.length > 0 && <Button size="sm" disabled={busy} onClick={() => void requeueSelected()}>
        Requeue selected ({selected.length})
      </Button>}
    </div>
    {loading ? <p className="text-sm">Loading deliveries…</p> : error ? <p role="alert" className="text-sm text-red-700">{error}</p> : history && <>
      {!history.items.length && <p className="text-sm">No matching deliveries.</p>}
      <ul className="divide-y">
        {history.items.map(item => <li key={item.id} className="space-y-1 py-2 text-sm">
          <p className="font-medium">
            {item.state === 'failed' && <input type="checkbox" className="mr-2" disabled={busy}
              aria-label={`Select failed delivery ${item.id}`} checked={selected.includes(item.id)}
              onChange={e => setSelected(ids => e.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))} />}
            {item.action} · {item.state} · Attempt {item.attempts}
          </p>
          <p className="break-all text-slate-600">{item.resource_type} {item.resource_id} · Event {item.event_id}</p>
          <p className="text-slate-600">{new Date(item.occurred_at).toLocaleString()}
            {item.state === 'retrying' && ` · Retry after ${new Date(item.available_at).toLocaleString()}`}</p>
        </li>)}
      </ul>
      <div className="flex items-center gap-3 text-sm">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
        <span>Page {page} of {history.totalPages} · {history.total} deliveries</span>
        <Button variant="outline" size="sm" disabled={page >= history.totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
      </div>
    </>}
  </section>;
}
