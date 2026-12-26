'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Point = { lat: number; lng: number };
type Stop = Point & { listing_id: string; title: string; location_name: string };
type Eligible = Point & { id: string; title: string; location_name: string };
type Snapshot = { origin: Point; return_to_origin: boolean; stops: Stop[]; distance_km: number; original_distance_km: number };
type Plan = { id: string; name: string; status: string; version: number; snapshot: Snapshot; updated_at: string };
type Page<T> = { items: T[]; page: number; pages: number; total: number };
type Event = { kind: string; plan_version: number; created_at: string };

function requestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export function GeoRoutePlanner() {
  const [stops, setStops] = useState<Eligible[]>([]);
  const [stopPage, setStopPage] = useState(1);
  const [stopPages, setStopPages] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Eligible[]>([]);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [roundTrip, setRoundTrip] = useState(true);
  const [preview, setPreview] = useState<Snapshot | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planPage, setPlanPage] = useState(1);
  const [planPages, setPlanPages] = useState(1);
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [events, setEvents] = useState<Event[]>([]);
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    apiGet<Page<Eligible>>('/geo/route-plans/stops', { page: stopPage, q: query })
      .then((r) => { if (live) { setStops(r.items); setStopPages(Math.max(1, r.pages)); } })
      .catch((e) => { if (live) setError(apiErrorMessage(e, 'Could not load route stops.')); });
    return () => { live = false; };
  }, [stopPage, query]);
  useEffect(() => {
    let live = true;
    apiGet<Page<Plan>>('/geo/route-plans', { page: planPage, status })
      .then((r) => { if (live) { setPlans(r.items); setPlanPages(Math.max(1, r.pages)); } })
      .catch((e) => { if (live) setError(apiErrorMessage(e, 'Could not load route plans.')); });
    return () => { live = false; };
  }, [planPage, status, refresh]);

  function changed() { setPreview(null); setRequest(''); setNotice(''); }
  function reset() {
    setEditing(null); setSelected([]); setName(''); setLat(''); setLng('');
    setRoundTrip(true); setPreview(null); setRequest(''); setEvents([]);
  }
  function toggle(stop: Eligible) {
    if (selected.some((s) => s.id === stop.id)) setSelected(selected.filter((s) => s.id !== stop.id));
    else if (selected.length < 12) setSelected([...selected, stop]);
    else { setError('Select at most 12 stops.'); return; }
    changed();
  }
  function move(index: number, direction: number) {
    const next = [...selected], target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSelected(next); changed();
  }
  function payload() {
    const latitude = Number(lat), longitude = Number(lng);
    if (!lat.trim() || !lng.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Enter valid origin coordinates.');
    if (selected.length < 2) throw new Error('Select at least two stops.');
    return { origin: { lat: latitude, lng: longitude }, listing_ids: selected.map((s) => s.id), return_to_origin: roundTrip };
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(apiErrorMessage(e, e instanceof Error ? e.message : 'Route operation failed.')); }
    finally { setBusy(false); }
  }
  function open(plan: Plan) {
    void run(async () => {
      const detail = await apiGet<{ plan: Plan; events: Event[] }>('/geo/route-plans/' + plan.id);
      const p = detail.plan, s = p.snapshot;
      setEditing(p); setName(p.name); setLat(String(s.origin.lat)); setLng(String(s.origin.lng));
      setRoundTrip(s.return_to_origin); setSelected(s.stops.map((t) => ({ ...t, id: t.listing_id })));
      setPreview(s); setEvents(detail.events); setRequest('');
    });
  }
  function save() {
    void run(async () => {
      const input = payload();
      if (!name.trim()) throw new Error('Enter a route name.');
      if (editing?.status === 'archived') throw new Error('Archived routes are read-only.');
      if (editing) await apiPut<Plan>('/geo/route-plans/' + editing.id, { ...input, name, version: editing.version });
      else {
        const id = request || requestId();
        setRequest(id);
        await apiPost<Plan>('/geo/route-plans', { ...input, name, client_request_id: id });
      }
      reset(); setNotice('Route saved.'); setStatus('active'); setPlanPage(1);
      setRefresh((n) => n + 1);
    });
  }
  function archive() {
    if (!editing || !window.confirm('Archive this saved route?')) return;
    void run(async () => {
      await apiPost('/geo/route-plans/' + editing.id + '/archive', { version: editing.version });
      reset(); setNotice('Route archived.'); setRefresh((n) => n + 1);
    });
  }
  const readOnly = editing?.status === 'archived';
  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
    <div><h2 className="text-lg font-semibold text-slate-900">Route planner</h2>
      <p className="text-sm text-slate-600">Plan visits to active workspace listings. Distances use straight lines between coordinates and do not include roads or travel time.</p></div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
    <fieldset disabled={busy || readOnly} className="space-y-3">
      <legend className="text-sm font-semibold">{editing ? 'Route details' : 'New route'}</legend>
      <label className="block text-sm">Route name<Input value={name} maxLength={160} onChange={(e) => { setName(e.target.value); changed(); }} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Origin latitude<Input type="number" step="any" min={-90} max={90} value={lat} onChange={(e) => { setLat(e.target.value); changed(); }} /></label>
        <label className="text-sm">Origin longitude<Input type="number" step="any" min={-180} max={180} value={lng} onChange={(e) => { setLng(e.target.value); changed(); }} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={roundTrip} onChange={(e) => { setRoundTrip(e.target.checked); changed(); }} />Return to origin</label>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); setQuery(search.trim()); setStopPage(1); }} className="flex gap-2">
        <Input aria-label="Search eligible listings" placeholder="Search active listings" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit">Search</Button>
      </form>
      <div className="max-h-48 space-y-1 overflow-auto">
        {stops.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={selected.some((t) => t.id === s.id)} onChange={() => toggle(s)} />
          {s.title} · {s.location_name}</label>)}
        {!stops.length && <p className="text-sm text-slate-500">No eligible listings found.</p>}
      </div>
      <div className="flex items-center gap-2 text-sm"><Button type="button" disabled={stopPage <= 1} onClick={() => setStopPage(stopPage - 1)}>Previous</Button>
        {stopPage} / {stopPages}<Button type="button" disabled={stopPage >= stopPages} onClick={() => setStopPage(stopPage + 1)}>Next</Button></div>
      <p className="text-sm font-semibold">Selected stops ({selected.length}/12)</p>
      <ol className="space-y-1">
        {selected.map((s, i) => <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{i + 1}. {s.title}</span>
          <button type="button" disabled={!i} onClick={() => move(i, -1)}>Up</button>
          <button type="button" disabled={i === selected.length - 1} onClick={() => move(i, 1)}>Down</button>
          <button type="button" onClick={() => toggle(s)}>Remove</button></li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void run(async () => setPreview(await apiPost<Snapshot>('/geo/route-plans/preview', payload())))}>Optimize preview</Button>
        <Button type="button" onClick={save}>{editing ? 'Save changes' : 'Save route'}</Button>
      </div>
    </fieldset>
    {preview && <div className="rounded-lg bg-slate-50 p-3 text-sm">
      <p className="font-semibold">Optimized distance {preview.distance_km} km · Input order {preview.original_distance_km} km</p>
      <ol>{preview.stops.map((s, i) => <li key={s.listing_id}>{i + 1}. {s.title} · {s.location_name}</li>)}</ol>
    </div>}
    {editing && <div className="flex gap-2">
      <Button type="button" disabled={busy} onClick={reset}>New route</Button>
      {!readOnly && <Button type="button" disabled={busy} onClick={archive}>Archive route</Button>}
      <span className="self-center text-sm">Version {editing.version} · {editing.status}</span>
    </div>}
    {events.length > 0 && <details className="text-sm"><summary>Route history</summary>
      {events.map((e) => <p key={e.plan_version}>v{e.plan_version} · {e.kind} · {new Date(e.created_at).toLocaleString()}</p>)}</details>}
    <div className="space-y-2 border-t pt-3">
      <div className="flex items-center gap-3"><h3 className="font-semibold">Saved routes</h3>
        <select value={status} onChange={(e) => { setStatus(e.target.value as 'active' | 'archived'); setPlanPage(1); }}>
          <option value="active">Active</option><option value="archived">Archived</option>
        </select></div>
      {plans.map((p) => <button type="button" key={p.id} disabled={busy} onClick={() => open(p)}
        className="block text-left text-sm text-blue-700">{p.name} · {p.snapshot.distance_km} km · v{p.version}</button>)}
      {!plans.length && <p className="text-sm text-slate-500">No saved routes in this view.</p>}
      <div className="flex items-center gap-2 text-sm">
        <Button type="button" disabled={planPage <= 1 || busy} onClick={() => setPlanPage(planPage - 1)}>Previous</Button>
        {planPage} / {planPages}<Button type="button" disabled={planPage >= planPages || busy} onClick={() => setPlanPage(planPage + 1)}>Next</Button>
      </div>
    </div>
  </section>;
}
