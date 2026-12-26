'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, Bookmark, Boxes, Building2, Compass, Heart, Loader2, Search, Trash2, ArrowUpRight } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { FavoriteProductsSection } from '@/components/favorite-products-section';
import { useFavorites } from '@/stores/favorites-store';
import { DiscoverySearchInsights } from '@/components/discovery-search-insights';

type Kind = 'product' | 'supplier';
type Saved = { id: string; name: string; query: string; types: Kind[]; created_at: string; alert_enabled: boolean;
  last_checked_at: string | null; last_attempt_at: string | null; consecutive_failures: number };
type Result = { id: string; type: Kind; title: string; description?: string; metadata?: { publicly_visible?: boolean } };
const kinds: Kind[] = ['product', 'supplier'];
const field = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-100';
const action = 'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50';

export default function DiscoveryPage() {
  const favorites = useFavorites();
  const [view, setView] = useState<'discovery' | 'favorites'>('discovery');
  useEffect(() => {
    const syncView = () => setView(window.location.hash === '#favorite-products' ? 'favorites' : 'discovery');
    syncView();
    window.addEventListener('hashchange', syncView);
    return () => window.removeEventListener('hashchange', syncView);
  }, []);
  function changeView(next: 'discovery' | 'favorites') {
    setView(next);
    if (next === 'favorites') window.location.hash = 'favorite-products';
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [types, setTypes] = useState<Kind[]>(kinds);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [savedPage, setSavedPage] = useState(1);
  const [savedTotal, setSavedTotal] = useState(0);
  const savedSequence = useRef(0);
  const [results, setResults] = useState<Result[]>([]);
  const [searched, setSearched] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [resultKind, setResultKind] = useState<'all' | Kind>('all');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedLoading, setSavedLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sequence = useRef(0);

  useEffect(() => {
    setSuggestions([]);
    if (!searchFocused || query.trim().length < 2) return;
    let live = true;
    const timer = window.setTimeout(() => {
      void api.get<{ suggestions: string[] }>('/private/search/autocomplete', {
        params: { prefix: query.trim(), limit: 6 },
      }).then(({ data }) => { if (live) setSuggestions(data.suggestions); }).catch(() => {});
    }, 300);
    return () => { live = false; window.clearTimeout(timer); };
  }, [query, searchFocused]);

  const loadSaved = useCallback(async (page = 1) => {
    const current = ++savedSequence.current;
    setSavedLoading(true);
    try {
      const fetchPage = (p: number) => api.get<{ searches: Saved[]; total: number }>('/private/search/saved', {
        params: { page: p, limit: 25 },
      });
      let response = await fetchPage(page);
      const lastPage = Math.max(1, Math.ceil(response.data.total / 25));
      if (page > lastPage) { page = lastPage; response = await fetchPage(page); }
      if (current === savedSequence.current) {
        setSaved(response.data.searches); setSavedTotal(response.data.total); setSavedPage(page);
      }
    } finally { if (current === savedSequence.current) setSavedLoading(false); }
  }, []);
  useEffect(() => {
    void loadSaved().catch(e => setError(apiErrorMessage(e, 'Could not load saved searches')));
  }, [loadSaved]);

  const search = useCallback(async (term: string, selected: Kind[]) => {
    if (!term.trim() || !selected.length) return;
    setSearchFocused(false);
    const current = ++sequence.current;
    setBusy(true); setMessage(''); setError('');
    try {
      const response = await api.get<{ results: Result[] }>('/private/search', {
        params: { q: term.trim(), types: selected.join(','), limit: 50 },
      });
      if (current === sequence.current) {
        setResults(response.data.results); setSearched(true); setResultKind('all');
        setHistoryRevision(n => n + 1);
      }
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
    try { await api.delete('/private/search/saved/' + id); await loadSaved(savedPage); setMessage('Saved search removed.'); }
    catch (e) { setError(apiErrorMessage(e, 'Could not remove search')); }
  }
  async function toggleAlert(item: Saved) {
    setError(''); setMessage('');
    try {
      await api.patch('/private/search/saved/' + item.id + '/alert', { alert_enabled: !item.alert_enabled });
      await loadSaved(savedPage); setMessage(item.alert_enabled ? 'Alert disabled.' : 'Alert enabled. The first check establishes a baseline.');
    } catch (e) { setError(apiErrorMessage(e, 'Could not update alert')); }
  }

  async function retryAlert(item: Saved) {
    try {
      await api.post('/private/search/saved/' + item.id + '/retry');
      await loadSaved(savedPage);
      setMessage('Alert prioritized for the next worker check.');
    } catch { setMessage('Could not prioritize the alert.'); }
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

  return <main className="intelligence-workspace discovery-workspace space-y-4 pb-5">
    <header className="intelligence-heading flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-3">
      <div>
        <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-blue-700"><Compass className="h-3.5 w-3.5" /> Workspace discovery</div>
        <h1 className="text-xl font-bold text-slate-900">Discover products and suppliers</h1>
        <p className="mt-0.5 text-sm text-slate-600">Search the marketplace and manage your saved items.</p>
      </div>
      <nav aria-label="Discovery views" className="intelligence-nav flex flex-wrap items-center gap-1 border border-slate-200 bg-white p-1">
        <button type="button" aria-pressed={view === 'discovery'} onClick={() => changeView('discovery')} className={action + (view === 'discovery' ? ' bg-blue-700 text-white' : ' text-slate-600 hover:bg-slate-50')}><Search className="h-4 w-4" /> Discovery</button>
        <button type="button" aria-pressed={view === 'favorites'} onClick={() => changeView('favorites')} className={action + (view === 'favorites' ? ' bg-blue-700 text-white' : ' text-slate-700 hover:bg-slate-50')}><Heart className="h-4 w-4" /> Favorites {favorites.ready && <span className="tabular-nums">({favorites.ids.length})</span>}</button>
        <Link href="/workspace/geo" className={action + ' text-blue-700 hover:bg-blue-50'}><Compass className="h-4 w-4" /> Location intelligence</Link>
      </nav>
    </header>
    <div hidden={view !== 'discovery'} className="space-y-4">
    <section className="intelligence-panel intelligence-search border border-slate-200 bg-white p-3">
      <form className="space-y-3" onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSearchFocused(false);
      }} onSubmit={e => { e.preventDefault(); void search(query, types); }}>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex min-w-0 flex-1 items-center gap-2 border border-slate-300 bg-white px-2.5 text-slate-500 focus-within:border-blue-500">
            <Search className="h-4 w-4 shrink-0" /><span className="sr-only">Search terms</span>
            <input className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder="Search by product, supplier or keyword" value={query} onChange={e => setQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)} maxLength={500} required />
          </label>
          <button className={action + ' bg-blue-700 text-white hover:bg-blue-800'} disabled={busy || !types.length}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
          </button>
        </div>
        {searchFocused && suggestions.length > 0 && <div aria-label="Search suggestions" className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">Suggestions</span>
          {suggestions.map(term => <button key={term} type="button" onMouseDown={e => e.preventDefault()}
            onClick={() => {
              setQuery(term);
              if (!types.length) setTypes(kinds);
              void search(term, types.length ? types : kinds);
            }}
            className="border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-blue-700">{term}</button>)}
        </div>}
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Search in</legend>
          <span aria-hidden="true" className="mr-1 text-xs font-medium text-slate-600">Search in</span>
          {kinds.map(kind => {
            const Icon = kind === 'product' ? Boxes : Building2;
            return <label key={kind} className="inline-flex cursor-pointer items-center gap-1.5 border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700">
              <input className="h-3.5 w-3.5 accent-blue-600" type="checkbox" checked={types.includes(kind)} onChange={e => {
                const checked = e.target.checked;
                setTypes(old => checked ? [...old, kind] : old.filter(t => t !== kind));
              }} />
              <Icon className="h-3.5 w-3.5 text-slate-500" />{kind === 'product' ? 'Products' : 'Suppliers'}
            </label>;
          })}
        </fieldset>
      </form>
    </section>

    <DiscoverySearchInsights revision={historyRevision} onSearch={term => {
      setQuery(term); void search(term, types.length ? types : kinds);
      if (!types.length) setTypes(kinds);
    }} />
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

    {searched && <section className="border border-slate-200 bg-white p-3">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">Search results</h2>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{results.length} results</span>
      </div>
      <div aria-label="Filter results" className="mb-3 flex flex-wrap gap-1">
        {(['all', ...kinds] as const).map(kind => <button key={kind} type="button" aria-pressed={resultKind === kind}
          onClick={() => setResultKind(kind)} className={action + (resultKind === kind ? ' bg-blue-700 text-white' : ' border border-slate-200 text-slate-700 hover:bg-slate-50')}>
          {kind === 'all' ? 'All' : kind === 'product' ? 'Products' : 'Suppliers'}
        </button>)}
      </div>
      {!results.length ? <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
        <Search className="mx-auto mb-2 h-6 w-6 text-slate-400" />
        <p className="font-semibold text-slate-800">No matching results</p>
        <p className="mt-1 text-sm text-slate-600">Try a different keyword or change the search categories.</p>
      </div> : <div className="grid gap-3 md:grid-cols-2">
        {!results.some(item => resultKind === 'all' || item.type === resultKind) &&
          <p className="text-sm text-slate-600">No results in this category.</p>}
        {results.filter(item => resultKind === 'all' || item.type === resultKind).map(item => {
          const Icon = item.type === 'product' ? Boxes : Building2;
          const organizationId = (item.metadata as { organization_id?: string } | undefined)?.organization_id;
          const href = item.metadata?.publicly_visible === false
            ? item.type === 'product' ? '/workspace/products' : '/workspace/account'
            : item.type === 'supplier' && organizationId
              ? '/supplier/' + encodeURIComponent(organizationId)
              : '/' + item.type + '/' + item.id;
          return <article key={item.type + ':' + item.id} className="flex items-start gap-3 border border-slate-200 p-2.5">
            <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><Icon className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.type}</p>
              <Link href={href} className="mt-1 block font-semibold text-slate-900 hover:text-blue-700">{item.title}</Link>
              {item.description && <p className="mt-1 line-clamp-3 text-sm text-slate-600">{item.description}</p>}
            </div>
            {item.type === 'product' && item.metadata?.publicly_visible !== false &&
              <button type="button" disabled={!favorites.ready || favorites.saving} aria-label="Toggle favorite"
                aria-pressed={favorites.ids.includes(item.id)} className="rounded border border-slate-200 p-1.5 text-red-600 disabled:opacity-50"
                onClick={() => void favorites.toggle(item.id).then(added => setMessage(added ? 'Product added to Favorites.' : 'Product removed from Favorites.'))
                  .catch(e => setError(apiErrorMessage(e, 'Could not update favorite')))}>
                <Heart className={`h-4 w-4 ${favorites.ids.includes(item.id) ? 'fill-current' : ''}`} />
              </button>}
            <Link href={href} aria-label={'Open ' + item.title} className="text-slate-400"><ArrowUpRight className="h-4 w-4" /></Link>
          </article>;
        })}
      </div>}
    </section>}

    <section className="intelligence-panel intelligence-saved space-y-4 border border-slate-200 bg-white p-3">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700"><Bookmark className="h-5 w-5" /></span>
        <div><h2 className="text-base font-bold text-slate-900">Saved searches</h2>
          <p className="mt-1 text-sm text-slate-600">Keep searches handy and manage alerts for new matches.</p></div>
      </div>
      <div className="intelligence-save-form border border-slate-200 bg-slate-50 p-3">
        <h3 className="text-sm font-semibold text-slate-900">Save current search</h3>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-semibold text-slate-600">Search name (optional)
            <input className={field + ' mt-1 font-normal'} placeholder={query.trim().slice(0, 100) || 'Enter search terms above first'} value={name} maxLength={100} onChange={e => setName(e.target.value)} />
          </label>
          <button type="button" className={action + ' bg-blue-700 text-white hover:bg-blue-800'} disabled={saving || !query.trim() || !types.length} onClick={() => void save()}>
            <Bookmark className="h-4 w-4" /> {saving ? 'Saving...' : 'Save search'}
          </button>
        </div>
      </div>
      {savedLoading ? <p role="status" className="text-sm text-slate-600">Loading saved searches...</p>
        : !saved.length ? <div className="border border-dashed border-slate-300 p-4 text-center">
          <Bookmark className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          <p className="font-semibold text-slate-800">No saved searches yet</p>
          <p className="mt-1 text-sm text-slate-600">Enter a keyword above and save it to revisit it later.</p>
        </div> : <div className="space-y-2">
          {saved.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 p-2.5">
            <button className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-blue-600" onClick={() => openSaved(item)}>
              <span className="block font-semibold text-blue-700 hover:underline">{item.name}</span>
              <span className="mt-1 block text-xs text-slate-600">{item.query} / {item.types.map(t => t === 'product' ? 'Products' : 'Suppliers').join(', ')}</span>
            </button>
            <div className="flex flex-wrap gap-2">
              <button className={action + ' border border-slate-200 text-slate-700 hover:bg-slate-50'} aria-pressed={item.alert_enabled} onClick={() => void toggleAlert(item)}>
                {item.alert_enabled ? <Bell className="h-4 w-4 text-blue-600" /> : <BellOff className="h-4 w-4" />} {item.alert_enabled ? 'Alert on' : 'Enable alert'}
              </button>
              {item.alert_enabled && item.consecutive_failures > 0 && <span className="text-xs text-amber-700">
                Alert check failed ({item.consecutive_failures}){' '}
                <button type="button" className="underline" onClick={() => void retryAlert(item)}>Retry</button>
              </span>}
              <button className={action + ' border border-slate-200 text-red-700 hover:bg-red-50'} onClick={() => void remove(item.id)} aria-label={'Remove ' + item.name}><Trash2 className="h-4 w-4" /> Remove</button>
            </div>
          </article>)}
        </div>}
      {savedTotal > 25 && <nav aria-label="Saved search pages" className="flex items-center gap-3 text-sm">
        <button className={action + ' border border-slate-200'} disabled={savedLoading || savedPage <= 1}
          onClick={() => void loadSaved(savedPage - 1).catch(e => setError(apiErrorMessage(e, 'Could not load saved searches')))}>Previous</button>
        <span>Page {savedPage} of {Math.ceil(savedTotal / 25)}</span>
        <button className={action + ' border border-slate-200'} disabled={savedLoading || savedPage * 25 >= savedTotal}
          onClick={() => void loadSaved(savedPage + 1).catch(e => setError(apiErrorMessage(e, 'Could not load saved searches')))}>Next</button>
      </nav>}
    </section>
    </div>
    {view === 'favorites' && <FavoriteProductsSection />}
  </main>;
}
