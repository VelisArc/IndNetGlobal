'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

type Integration = { id: string; carrier: string; created_at: string; revoked_at: string | null };

export function CarrierIntegrations() {
  const [items, setItems] = useState<Integration[]>([]);
  const [carrier, setCarrier] = useState('');
  const [credential, setCredential] = useState('');
  const [error, setError] = useState('');
  const [allowed, setAllowed] = useState(true);
  const [busy, setBusy] = useState(false);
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
    {items.map(item => <div key={item.id} className="flex items-center justify-between gap-3 border-t border-border pt-3">
      <div><p className="font-medium">{item.carrier}</p><p className="text-xs text-text-muted">
        {item.revoked_at ? 'Revoked' : 'Active'} · {new Date(item.created_at).toLocaleDateString()}</p></div>
      {!item.revoked_at && <Button variant="outline" disabled={busy} onClick={() => revoke(item.id)}>Revoke</Button>}
    </div>)}
  </Card>;
}
