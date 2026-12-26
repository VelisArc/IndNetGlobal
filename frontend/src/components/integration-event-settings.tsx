'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiGet, apiPatch, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { IntegrationDeliveryHistory } from './integration-delivery-history';

type Subscription = { id: string; api_key_id: string; key_name: string | null; topic: string; enabled: boolean; pending: number; dead_lettered: number; oldest_pending: string | null };
type Configuration = {
  subscriptions: Subscription[];
  topics: Array<{ topic: string; scope: string }>;
  keys: Array<{ id: string; name: string; scopes: string[] }>;
  truncated: boolean;
  subscriptionPage: { page: number; total: number; totalPages: number };
  keyPage: { page: number; total: number; totalPages: number };
};

export function IntegrationEventSettings() {
  const [config, setConfig] = useState<Configuration | null>(null);
  const [key, setKey] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [historyId, setHistoryId] = useState('');
  const [page, setPage] = useState(1);
  const [keyPage, setKeyPage] = useState(1);
  const [loadError, setLoadError] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => {
    const sequence = ++request.current;
    setLoadError('');
    try {
      const result = await apiGet<Configuration>('/private/integrations/subscriptions', { page, key_page: keyPage });
      if (sequence === request.current) setConfig(result);
    } catch (error) {
      if (sequence === request.current) setLoadError(apiErrorMessage(error, 'Could not load event subscriptions'));
    }
  }, [page, keyPage]);
  useEffect(() => { void load(); }, [load]);
  const subscribe = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!key || !topic) return;
    setBusy(true);
    try {
      await apiPost('/private/integrations/subscriptions', { api_key_id: key, topic });
      toast.success('Event subscription saved');
      if (page === 1) await load();
      else { setHistoryId(''); setPage(1); }
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not save subscription')); }
    finally { setBusy(false); }
  };
  const toggle = async (sub: Subscription) => {
    setBusy(true);
    try {
      await apiPatch('/private/integrations/subscriptions/' + sub.id, { enabled: !sub.enabled });
      await load();
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not change subscription')); }
    finally { setBusy(false); }
  };
  const requeue = async (sub: Subscription) => {
    if (!window.confirm('Requeue up to 1,000 failed deliveries? Consumers may receive an event again.')) return;
    setBusy(true);
    try {
      const result = await apiPost<{ requeued: number }>('/private/integrations/subscriptions/' + sub.id + '/requeue', {});
      toast.success(`Requeued ${result.requeued} deliveries`);
      await load();
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not requeue deliveries')); }
    finally { setBusy(false); }
  };
  const eligibleTopics = config?.topics.filter(t => config.keys.find(k => k.id === key)?.scopes.includes(t.scope)) || [];
  return <section className="space-y-3 border border-slate-200 bg-white p-5">
    <h2 className="text-lg font-semibold">Business event subscriptions</h2>
    <p className="text-sm text-slate-600">Connect an API key to event topics for ERP and warehouse polling. Paused topics do not capture new events.</p>
    {loadError && <div role="alert" className="text-sm text-red-700">{loadError} <Button variant="outline" size="sm" onClick={() => void load()}>Retry</Button></div>}
    {!config ? !loadError && <p className="text-sm">Loading subscriptions…</p> : <>
      <form className="flex flex-wrap items-end gap-3" onSubmit={subscribe}>
        <label className="text-sm">Integration key
          <select className="mt-1 block rounded border p-2" value={key} onChange={e => { setKey(e.target.value); setTopic(''); }}>
            <option value="">Select key</option>
            {config.keys.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Topic
          <select className="mt-1 block rounded border p-2" value={topic} onChange={e => setTopic(e.target.value)}>
            <option value="">Select topic</option>
            {eligibleTopics.map(t => <option key={t.topic} value={t.topic}>{t.topic}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={busy || !key || !topic}>Subscribe</Button>
      </form>
      {config.keyPage.totalPages > 1 && <div className="flex items-center gap-2 text-sm">
        <Button variant="outline" size="sm" disabled={keyPage <= 1 || busy}
          onClick={() => { setKey(''); setTopic(''); setKeyPage(p => p - 1); }}>Previous keys</Button>
        <span>Key page {keyPage} of {config.keyPage.totalPages}</span>
        <Button variant="outline" size="sm" disabled={keyPage >= config.keyPage.totalPages || busy}
          onClick={() => { setKey(''); setTopic(''); setKeyPage(p => p + 1); }}>Next keys</Button>
      </div>}
      {!config.keys.length && <p className="text-sm text-slate-600">Create a workspace key with the Business event consumer template first.</p>}
      <div className="divide-y">
        {config.subscriptions.map(sub => <div key={sub.id} className="py-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{sub.key_name || sub.api_key_id} · {sub.topic} · {sub.enabled ? 'Active' : 'Paused'} · {sub.pending} pending
            {sub.dead_lettered > 0 && ` · ${sub.dead_lettered} failed`}
            {sub.oldest_pending && ` · Oldest ${new Date(sub.oldest_pending).toLocaleString()}`}</span>
          {sub.dead_lettered > 0 && <Button variant="outline" size="sm" disabled={busy} onClick={() => void requeue(sub)}>Requeue</Button>}
          <Button variant="outline" size="sm" aria-expanded={historyId === sub.id}
            onClick={() => setHistoryId(historyId === sub.id ? '' : sub.id)}>History</Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void toggle(sub)}>{sub.enabled ? 'Pause' : 'Resume'}</Button>
          </div>
          {historyId === sub.id && <IntegrationDeliveryHistory key={sub.id} subscriptionId={sub.id} onChanged={load} />}
        </div>)}
      </div>
      {config.subscriptionPage.totalPages > 1 && <div className="flex items-center gap-2 text-sm">
        <Button variant="outline" size="sm" disabled={page <= 1 || busy}
          onClick={() => { setHistoryId(''); setPage(p => p - 1); }}>Previous subscriptions</Button>
        <span>Subscription page {page} of {config.subscriptionPage.totalPages}</span>
        <Button variant="outline" size="sm" disabled={page >= config.subscriptionPage.totalPages || busy}
          onClick={() => { setHistoryId(''); setPage(p => p + 1); }}>Next subscriptions</Button>
      </div>}
    </>}
  </section>;
}
