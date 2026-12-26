'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, Bookmark, Boxes, Building2, Compass, Loader2, Search, Trash2, ArrowUpRight } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';

type Kind = 'product' | 'supplier';
type Saved = { id: string; name: string; query: string; types: Kind[]; created_at: string; alert_enabled: boolean };
type Result = { id: string; type: Kind; title: string; description?: string; metadata?: { publicly_visible?: boolean } };
const kinds: Kind[] = ['product', 'supplier'];
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100';
const action = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50';

export default function DiscoveryPage() {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<Kind[]>(kinds);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedLoading, setSavedLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sequence = useRef(0);

  const loadSaved = useCallback(async () => {
    const response = await api.get<{ searches: Saved[] }>('/private/search/saved');
    setSaved(response.data.searches);
  }, []);
  useEffect(() => {
    void loadSaved().catch(e => setError(apiErrorMessage(e, 'Could not load saved searches')))
      .finally(() => setSavedLoading(false));
  }, [loadSaved]);

  const search = useCallback(async (term: string, selected: Kind[]) => {
    if (!term.trim() || !selected.length) return;
    const current = ++sequence.current;
    setBusy(true); setMessage(''); setError('');
    try {
      const response = await api.get<{ results: Result[] }>('/private/search', {
        params: { q: term.trim(), types: selected.join(','), limit: 50 },
      });
      if (current === sequence.current) { setResults(response.data.results); setSearched(true); }
    } catch (e) {
      if (current === sequence.current) { setResults([]); setSearched(false); setError(apiErrorMessage(e, 'Search failed')); }
    } finally { if (current === sequence.current) setBusy(false); }
  }, []);
  async function save() {
    if (!query.trim() || !types.length) return;
    setSaving(true); setError(''); setMessage('');
    try {
      await api.post('/private/search/saved', { name: name.trim() || query.trim().slice(0, 100), query: query.trim(), types });
      await loadSaved(); setName(''); setMessage('Search saved.');
    } catch (e) { setError(apiErrorMessage(e, 'Could not save search')); }
    finally { setSaving(false); }
  }
  async function remove(id: string) {
    setError(''); setMessage('');
    try { await api.delete('/private/search/saved/' + id); await loadSaved(); setMessage('Saved search removed.'); }
    catch (e) { setError(apiErrorMessage(e, 'Could not remove search')); }
  }
  async function toggleAlert(item: Saved) {
    setError(''); setMessage('');
    try {
      await api.patch('/private/search/saved/' + item.id + '/alert', { alert_enabled: !item.alert_enabled });
      await loadSaved(); setMessage(item.alert_enabled ? 'Alert disabled.' : 'Alert enabled. The first check establishes a baseline.');
    } catch (e) { setError(apiErrorMessage(e, 'Could not update alert')); }
  }
  function openSaved(item: Saved) {
    setQuery(item.query); setTypes(item.types); void search(item.query, item.types);
  }
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('search');
    if (!id) return;
    let active = true;
    void api.get<Saved>('/private/search/saved/' + encodeURIComponent(id)).then(({ data }) => {
      if (!active) return;
      setQuery(data.query); setTypes(data.types); void search(data.query, data.types);
    }).catch(e => { if (active) setError(apiErrorMessage(e, 'Could not open saved search')); });
    return () => { active = false; };
  }, [search]);

  return <main className="mx-auto max-w-7xl space-y-6 pb-8">
    <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-5 py-7 text-white shadow-lg sm:px-8 sm:py-9">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(37,99,235,0.42),transparent_55%)]" />
      <div className="relative">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-300/25 bg-blue-400/10 px-3 py-1 text-xs font-semibold tracking-wide text-blue-200">
          <Compass className="h-4 w-4" /> Workspace discovery
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Discover products and suppliers</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">Search your workspace and the marketplace, then save useful searches and enable alerts.</p>
        <form className="mt-6 space-y-4" onSubmit={e => { e.preventDefault(); void search(query, types); }}>
          <div className="flex flex-col gap-2 rounded-xl bg-white p-2 shadow-md sm:flex-row">
            <label className="flex min-w-0 flex-1 items-center gap-3 px-3 text-slate-500">
              <Search className="h-5 w-5 shrink-0" />
              <span className="sr-only">Search terms</span>
              <input className="min-w-0 flex-1 bg-transparent py-2 text-base text-slate-900 outline-none placeholder:text-slate-400" placeholder="Search by product, supplier or keyword" value={query} onChange={e => setQuery(e.target.value)} maxLength={500} required />
            </label>
            <button className={action + ' bg-blue-600 text-white hover:bg-blue-700'} disabled={busy || !types.length}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
            </button>
          </div>
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="sr-only">Search in</legend>
            <span aria-hidden="true" className="mr-1 text-xs font-medium text-slate-300">Search in</span>
            {kinds.map(kind => {
              const Icon = kind === 'product' ? Boxes : Building2;
              return <label key={kind} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white">
                <input className="h-4 w-4 accent-blue-500" type="checkbox" checked={types.includes(kind)} onChange={e => {
                  const checked = e.target.checked;
                  setTypes(old => checked ? [...old, kind] : old.filter(t => t !== kind));
                }} />
                <Icon className="h-4 w-4 text-blue-200" />{kind === 'product' ? 'Products' : 'Suppliers'}
              </label>;
            })}
          </fieldset>
        </form>
      </div>
    </section>

    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

    {searched && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">Search results</h2>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{results.length} results</span>
      </div>
      {!results.length ? <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
        <Search className="mx-auto mb-2 h-6 w-6 text-slate-400" />
        <p className="font-semibold text-slate-800">No matching results</p>
        <p className="mt-1 text-sm text-slate-600">Try a different keyword or change the search categories.</p>
      </div> : <div className="grid gap-3 md:grid-cols-2">
        {results.map(item => {
          const Icon = item.type === 'product' ? Boxes : Building2;
          const href = item.metadata?.publicly_visible === false
            ? item.type === 'product' ? '/workspace/products' : '/workspace/account'
            : '/' + item.type + '/' + item.id;
          return <Link key={item.type + ':' + item.id} href={href} className="group flex items-start gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-blue-600">
            <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><Icon className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.type}</p>
              <h3 className="mt-1 font-semibold text-slate-900 group-hover:text-blue-700">{item.title}</h3>
              {item.description && <p className="mt-1 line-clamp-3 text-sm text-slate-600">{item.description}</p>}
            </div><ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
          </Link>;
        })}
      </div>}
    </section>}

    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700"><Bookmark className="h-5 w-5" /></span>
        <div><h2 className="text-xl font-bold text-slate-900">Saved searches</h2>
          <p className="mt-1 text-sm text-slate-600">Keep searches handy and manage alerts for new matches.</p></div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="text-sm font-semibold text-slate-900">Save current search</h3>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-semibold text-slate-600">Search name (optional)
            <input className={field + ' mt-1 font-normal'} placeholder={query.trim().slice(0, 100) || 'Enter search terms above first'} value={name} maxLength={100} onChange={e => setName(e.target.value)} />
          </label>
          <button type="button" className={action + ' bg-slate-900 text-white hover:bg-slate-800'} disabled={saving || !query.trim() || !types.length} onClick={() => void save()}>
            <Bookmark className="h-4 w-4" /> {saving ? 'Saving…' : 'Save search'}
          </button>
        </div>
      </div>
      {savedLoading ? <p role="status" className="text-sm text-slate-600">Loading saved searches…</p>
        : !saved.length ? <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
          <Bookmark className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          <p className="font-semibold text-slate-800">No saved searches yet</p>
          <p className="mt-1 text-sm text-slate-600">Enter a keyword above and save it to revisit it later.</p>
        </div> : <div className="space-y-2">
          {saved.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
            <button className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-blue-600" onClick={() => openSaved(item)}>
              <span className="block font-semibold text-blue-700 hover:underline">{item.name}</span>
              <span className="mt-1 block text-xs text-slate-600">{item.query} · {item.types.map(t => t === 'product' ? 'Products' : 'Suppliers').join(', ')}</span>
            </button>
            <div className="flex flex-wrap gap-2">
              <button className={action + ' border border-slate-200 text-slate-700 hover:bg-slate-50'} aria-pressed={item.alert_enabled} onClick={() => void toggleAlert(item)}>
                {item.alert_enabled ? <Bell className="h-4 w-4 text-blue-600" /> : <BellOff className="h-4 w-4" />} {item.alert_enabled ? 'Alert on' : 'Enable alert'}
              </button>
              <button className={action + ' border border-slate-200 text-red-700 hover:bg-red-50'} onClick={() => void remove(item.id)} aria-label={'Remove ' + item.name}><Trash2 className="h-4 w-4" /> Remove</button>
            </div>
          </article>)}
        </div>}
    </section>
  </main>;
}
