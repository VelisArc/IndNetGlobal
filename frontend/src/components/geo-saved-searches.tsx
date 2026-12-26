'use client';

import { useEffect, useState } from 'react';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type GeoDirectoryFilters = { q: string; listingType: string; purpose: string; minPrice: string; maxPrice: string };
type Saved = { id: string; name: string; filters: Record<string, string | number>; alert_enabled: boolean;
  consecutive_failures?: number; last_attempt_at?: string | null };

export function GeoSavedSearches({ filters, onApply }: { filters: GeoDirectoryFilters; onApply: (filters: GeoDirectoryFilters) => void }) {
  const { user } = useAuthStore();
  const [items, setItems] = useState<Saved[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) { setItems([]); return; }
    let live = true;
    apiGet<Saved[]>('/geo/saved-searches').then(data => {
      if (!live) return;
      setItems(data);
      const id = new URLSearchParams(window.location.search).get('search');
      const selected = data.find(item => item.id === id);
      if (selected) apply(selected);
    }).catch(e => { if (live) setMessage(apiErrorMessage(e, 'Could not load saved searches')); });
    return () => { live = false; };
  // Reload only when the signed-in user changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  function apply(item: Saved) {
    const f = item.filters;
    onApply({ q: String(f.search || f.q || ''), listingType: String(f.listingType || ''),
      purpose: String(f.purpose || ''), minPrice: String(f.minPrice ?? ''), maxPrice: String(f.maxPrice ?? '') });
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); } catch (e) { setMessage(apiErrorMessage(e, 'Could not update saved search')); }
    finally { setBusy(false); }
  }
  if (!user) return null;
  return <section className="space-y-3 rounded-xl border border-border p-4">
    <h3 className="font-semibold">Saved searches</h3>
    <form className="flex flex-wrap gap-2" onSubmit={e => {
      e.preventDefault(); void run(async () => {
        const saved = await apiPost<Saved>('/geo/saved-searches', { name, filters: { search: filters.q,
          listingType: filters.listingType, purpose: filters.purpose, minPrice: filters.minPrice, maxPrice: filters.maxPrice } });
        setItems(old => [saved, ...old]); setName(''); setMessage('Search saved.');
      });
    }}>
      <Input aria-label="Search name" placeholder="Name for current search" value={name} onChange={e => setName(e.target.value)} required maxLength={200} />
      <Button type="submit" disabled={busy || !name.trim()}>Save current search</Button>
    </form>
    {items.map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 text-sm">
      <Button variant="outline" size="sm" disabled={busy} onClick={() => apply(item)}>{item.name}</Button>
      <label className="flex items-center gap-1"><input type="checkbox" checked={item.alert_enabled} disabled={busy} onChange={e => {
        const enabled = e.target.checked; void run(async () => {
          const updated = await apiPut<Saved>('/geo/saved-searches/' + item.id, { alert_enabled: enabled });
          setItems(old => old.map(x => x.id === item.id ? updated : x));
        });
      }} /> In-app alerts</label>
      {!!item.consecutive_failures && item.alert_enabled && <>
        <span className="text-amber-700">Alert check failed {item.consecutive_failures} time(s)</span>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => {
          const updated = await apiPost<Saved>('/geo/saved-searches/' + item.id + '/retry');
          setItems(old => old.map(x => x.id === item.id ? updated : x));
        })}>Prioritize retry</Button>
      </>}
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => {
        await apiDelete('/geo/saved-searches/' + item.id); setItems(old => old.filter(x => x.id !== item.id));
      })}>Delete</Button>
    </div>)}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
