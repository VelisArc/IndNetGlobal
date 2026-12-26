'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

type Integration = { id: string; carrier: string; created_at: string; revoked_at: string | null; expires_at: string | null };
type CarrierEvent = { id: string; event_id: string; shipment_id: string; status: string; outcome: string; created_at: string };

export function CarrierIntegrations() {
  const [items, setItems] = useState<Integration[]>([]);
  const [carrier, setCarrier] = useState('');
  const [credential, setCredential] = useState('');
  const [error, setError] = useState('');
  const [allowed, setAllowed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [eventIntegration, setEventIntegration] = useState('');
  const [events, setEvents] = useState<CarrierEvent[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const load = async () => {
    const rows = await apiGet<Integration[]>('/private/shipment-carrier-integrations');
    setItems(rows);
  };
  useEffect(() => {
    load().catch((err: any) => {
      if (err?.response?.status === 403) setAllowed(false);
      else setError('Unable to load carrier integrations.');
    });
  }, []);
  const create = async () => {
    if (busy || !carrier.trim()) return;
    setBusy(true); setError(''); setCredential('');
    try {
      const result = await apiPost<{ credential: string }>('/private/shipment-carrier-integrations', { carrier: carrier.trim() });
      setCredential(result.credential); setCarrier('');
      await load();
    } catch (err) { setError(apiErrorMessage(err, 'Unable to create carrier integration.')); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    if (busy || !window.confirm('Revoke this carrier credential?')) return;
    setBusy(true); setError('');
    try {
      await apiPost(`/private/shipment-carrier-integrations/${id}/revoke`);
      setCredential(''); await load();
    } catch (err) { setError(apiErrorMessage(err, 'Unable to revoke carrier integration.')); }
    finally { setBusy(false); }
  };
  const rotate = async (id: string) => {
    if (busy || !window.confirm('Issue a replacement and expire the old credential in 24 hours?')) return;
    setBusy(true); setError(''); setCredential('');
    try {
      const result = await apiPost<{ credential: string }>(`/private/shipment-carrier-integrations/${id}/rotate`, { grace_hours: 24 });
      setCredential(result.credential); await load();
    } catch (err) { setError(apiErrorMessage(err, 'Unable to rotate carrier credential.')); }
    finally { setBusy(false); }
  };
  const showEvents = async (id: string, page = 1) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await apiGet<{ items: CarrierEvent[]; next_page: number | null }>(
        `/private/shipment-carrier-integrations/${id}/events?page=${page}`,
      );
      setEventIntegration(id); setEvents(current => page === 1 ? result.items : [...current, ...result.items]);
      setNextPage(result.next_page);
    } catch (err) { setError(apiErrorMessage(err, 'Unable to load carrier events.')); }
    finally { setBusy(false); }
  };
  if (!allowed) return null;
  return <Card className="space-y-4 p-5">
    <div><h3 className="font-semibold">Carrier integrations</h3>
      <p className="text-sm text-text-muted">Issue a credential for a carrier to submit shipment updates. The carrier name must match the shipment exactly.</p></div>
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void create(); }}>
      <input aria-label="Carrier name" className="rounded-lg border border-border px-3 py-2 text-sm"
        value={carrier} maxLength={100} onChange={event => setCarrier(event.target.value)} placeholder="Carrier name" required />
      <Button type="submit" disabled={busy || !carrier.trim()}>Issue credential</Button>
    </form>
    {credential && <div className="space-y-2 rounded-lg border border-amber-400 p-3">
      <p className="text-sm">Copy this credential into the carrier’s secure configuration. It is shown once.</p>
      <code className="block break-all text-sm">{credential}</code>
      <Button variant="outline" onClick={() => setCredential('')}>Dismiss</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {items.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <div><p className="font-medium">{item.carrier}</p><p className="text-xs text-text-muted">
        {item.revoked_at ? 'Revoked' : item.expires_at ? `Expires ${new Date(item.expires_at).toLocaleString()}` : 'Active'} · {new Date(item.created_at).toLocaleDateString()}</p></div>
      <div className="flex gap-2">
        <Button variant="outline" disabled={busy} onClick={() => eventIntegration === item.id
          ? setEventIntegration('') : showEvents(item.id)}>{eventIntegration === item.id ? 'Hide events' : 'Events'}</Button>
        {!item.revoked_at && <Button variant="outline" disabled={busy} onClick={() => revoke(item.id)}>Revoke</Button>}
        {!item.revoked_at && !item.expires_at && <Button variant="outline" disabled={busy} onClick={() => rotate(item.id)}>Rotate</Button>}
      </div>
      {eventIntegration === item.id && <div className="w-full space-y-2">
        {events.length === 0 && <p className="text-sm text-text-muted">No events received.</p>}
        {events.map(event => <p key={event.id} className="text-xs text-text-muted">
          {event.event_id} · {event.status} · {event.outcome} · {new Date(event.created_at).toLocaleString()}
        </p>)}
        {nextPage !== null && <Button variant="outline" disabled={busy} onClick={() => showEvents(item.id, nextPage)}>Load more</Button>}
      </div>}
    </div>)}
  </Card>;
}
