'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api, { apiErrorMessage } from '@/lib/api';

type Kind = 'product' | 'supplier';
type Saved = { id: string; name: string; query: string; types: Kind[]; created_at: string; alert_enabled: boolean };
type Result = { id: string; type: Kind; title: string; description?: string; metadata?: { publicly_visible?: boolean } };
const kinds: Kind[] = ['product', 'supplier'];

export default function DiscoveryPage() {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<Kind[]>(kinds);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const sequence = useRef(0);

  const loadSaved = useCallback(async () => {
    const response = await api.get<{ searches: Saved[] }>('/private/search/saved');
    setSaved(response.data.searches);
  }, []);
  useEffect(() => { void loadSaved().catch(e => setMessage(apiErrorMessage(e, 'Could not load saved searches'))); }, [loadSaved]);

  async function search(term: string, selected: Kind[]) {
    if (!term.trim() || !selected.length) return;
    const current = ++sequence.current;
    setBusy(true); setMessage('');
    try {
      const response = await api.get<{ results: Result[] }>('/private/search', {
        params: { q: term.trim(), types: selected.join(','), limit: 50 },
      });
      if (current === sequence.current) { setResults(response.data.results); setSearched(true); }
    } catch (e) {
      if (current === sequence.current) { setResults([]); setSearched(false); setMessage(apiErrorMessage(e, 'Search failed')); }
    } finally { if (current === sequence.current) setBusy(false); }
  }
  async function save() {
    if (!query.trim() || !types.length) return;
    try {
      await api.post('/private/search/saved', { name: name.trim() || query.trim().slice(0, 100), query: query.trim(), types });
      await loadSaved(); setName(''); setMessage('Search saved.');
    } catch (e) { setMessage(apiErrorMessage(e, 'Could not save search')); }
  }
  async function remove(id: string) {
    try { await api.delete(`/private/search/saved/${id}`); await loadSaved(); setMessage('Saved search removed.'); }
    catch (e) { setMessage(apiErrorMessage(e, 'Could not remove search')); }
  }
  async function toggleAlert(item: Saved) {
    try {
      await api.patch(`/private/search/saved/${item.id}/alert`, { alert_enabled: !item.alert_enabled });
      await loadSaved(); setMessage(item.alert_enabled ? 'Alert disabled.' : 'Alert enabled. The first check establishes a baseline.');
    } catch (e) { setMessage(apiErrorMessage(e, 'Could not update alert')); }
  }
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('search');
    if (!id) return;
    let active = true;
    void api.get<Saved>(`/private/search/saved/${encodeURIComponent(id)}`).then(({ data }) => {
      if (!active) return;
      setQuery(data.query); setTypes(data.types); void search(data.query, data.types);
    }).catch(e => { if (active) setMessage(apiErrorMessage(e, 'Could not open saved search')); });
    return () => { active = false; };
  }, []);
  return <main className="space-y-5 p-4">
    <header><h1 className="text-2xl font-bold">Workspace discovery</h1>
      <p className="text-sm text-slate-600">Search products and suppliers and keep personal searches for later.</p></header>
    <form className="space-y-3 border border-slate-200 p-4" onSubmit={e => { e.preventDefault(); void search(query, types); }}>
      <label className="block text-sm font-semibold">Search terms
        <input className="mt-1 block w-full border border-slate-300 p-2" value={query} onChange={e => setQuery(e.target.value)} maxLength={500} required />
      </label>
      <fieldset className="flex gap-4"><legend className="text-sm font-semibold">Search in</legend>
        {kinds.map(kind => <label key={kind} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={types.includes(kind)} onChange={e => setTypes(old => e.target.checked ? [...old, kind] : old.filter(t => t !== kind))} />
          {kind === 'product' ? 'Products' : 'Suppliers'}</label>)}
      </fieldset>
      <button className="bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={busy || !types.length}>Search</button>
      <div className="flex flex-wrap items-end gap-2"><label className="text-sm">Saved search name (optional)
        <input className="mt-1 block border border-slate-300 p-2" value={name} maxLength={100} onChange={e => setName(e.target.value)} /></label>
        <button type="button" className="border border-slate-400 px-3 py-2 text-sm disabled:opacity-50" disabled={!query.trim() || !types.length} onClick={() => void save()}>Save search</button>
      </div>
    </form>
    {message && <p role="status" className="text-sm">{message}</p>}
    <section className="space-y-2"><h2 className="text-lg font-semibold">Saved searches</h2>
      {!saved.length && <p className="text-sm text-slate-600">No saved searches yet.</p>}
      {saved.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 p-3">
        <button className="text-left text-sm font-semibold underline" onClick={() => { setQuery(item.query); setTypes(item.types); void search(item.query, item.types); }}>{item.name}</button>
        <div className="flex gap-3 text-sm">
          <button className="underline" aria-pressed={item.alert_enabled} onClick={() => void toggleAlert(item)}>
            {item.alert_enabled ? 'Disable alert' : 'Enable alert'}</button>
          <button className="text-red-700" onClick={() => void remove(item.id)}>Remove</button>
        </div>
      </div>)}
    </section>
    {searched && <section className="space-y-2"><h2 className="text-lg font-semibold">Results</h2>
      {!results.length && <p className="text-sm text-slate-600">No matching results.</p>}
      {results.map(item => <div key={`${item.type}:${item.id}`} className="border border-slate-200 p-3">
        <span className="text-xs uppercase text-slate-500">{item.type}</span>
        {item.metadata?.publicly_visible === false
          ? <Link className="block font-semibold underline" href={item.type === 'product' ? '/workspace/products' : '/workspace/account'}>{item.title} · Workspace</Link>
          : <Link className="block font-semibold underline" href={`/${item.type}/${item.id}`}>{item.title}</Link>}
        {item.description && <p className="text-sm text-slate-600">{item.description}</p>}
      </div>)}
    </section>}
  </main>;
}
