'use client';

import { useEffect, useState } from 'react';
import { MapPin, Search, Send, ShieldCheck } from 'lucide-react';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { GeoSavedSearches, type GeoDirectoryFilters } from '@/components/geo-saved-searches';
import { InquiryForm, type Listing } from '@/components/geo-listing-directory';
import type { OpenLayersLocation } from '@/components/openlayers-map';

type LocatedListing = Listing & {
  geo_entity?: { id: string; name: string; type: string; center_lat?: number | null; center_lng?: number | null };
};
const empty: GeoDirectoryFilters = { q: '', listingType: '', purpose: '', minPrice: '', maxPrice: '' };
const field = 'w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900';
const listingTypes = ['land', 'building', 'warehouse', 'factory', 'farm'];
const purposes = ['sale', 'lease', 'rent', 'lease_to_own'];

export function GeoLocationExplorer({ onLocationsChange, selectedId, onSelect }: {
  onLocationsChange: (locations: OpenLayersLocation[]) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [draft, setDraft] = useState(empty);
  const [filters, setFilters] = useState(empty);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<LocatedListing[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enquiring, setEnquiring] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    apiGet<{ listings: LocatedListing[]; total: number }>('/geo/listings', {
      q: filters.q || undefined, listingType: filters.listingType || undefined,
      purpose: filters.purpose || undefined, minPrice: filters.minPrice || undefined,
      maxPrice: filters.maxPrice || undefined, page, limit: 12,
    }).then(data => {
      if (!live) return;
      setRows(data.listings); setTotal(data.total);
      const pins: OpenLayersLocation[] = data.listings.flatMap(row => {
        const lat = row.geo_entity?.center_lat;
        const lng = row.geo_entity?.center_lng;
        if (lat == null || lng == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return [];
        return [{ id: 'listing-' + row.id, title: row.title, type: row.listing_type,
          region: row.geo_entity?.name || '', coordinates: [Number(lng), Number(lat)] as [number, number],
          markerKind: 'searched' as const, status: 'Active' }];
      });
      onLocationsChange(pins);
    }).catch(e => {
      if (live) { setError(apiErrorMessage(e, 'Could not load location listings')); setRows([]); setTotal(0); onLocationsChange([]); }
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [filters, page, revision, onLocationsChange]);

  function apply(next: GeoDirectoryFilters) {
    setDraft(next); setFilters({ ...next }); setPage(1); setEnquiring(''); setNotice('');
  }
  function showOnMap(row: LocatedListing) {
    onSelect('listing-' + row.id);
    document.getElementById('geo-map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  return <section id="location-explorer" className="intelligence-panel scroll-mt-20 space-y-3 border border-slate-200 bg-white p-3">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="text-lg font-bold text-slate-900">Location listings</h2>
        <p className="text-sm text-slate-600">Explore active properties, view mapped locations and contact listing owners.</p></div>
      <button className="border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={() => setRevision(n => n + 1)}>Refresh</button>
    </header>
    <form className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6" onSubmit={e => { e.preventDefault(); apply(draft); }}>
      <label className="text-xs font-semibold xl:col-span-2">Keyword
        <input className={field} placeholder="Title, description or location" value={draft.q} maxLength={200} onChange={e => setDraft({ ...draft, q: e.target.value })} />
      </label>
      <label className="text-xs font-semibold">Listing type
        <select className={field} value={draft.listingType} onChange={e => setDraft({ ...draft, listingType: e.target.value })}>
          <option value="">All types</option>{listingTypes.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold">Purpose
        <select className={field} value={draft.purpose} onChange={e => setDraft({ ...draft, purpose: e.target.value })}>
          <option value="">All purposes</option>{purposes.map(t => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold">Min price<input className={field} type="number" min="0" value={draft.minPrice} onChange={e => setDraft({ ...draft, minPrice: e.target.value })} /></label>
      <label className="text-xs font-semibold">Max price<input className={field} type="number" min={draft.minPrice || '0'} value={draft.maxPrice} onChange={e => setDraft({ ...draft, maxPrice: e.target.value })} /></label>
      <div className="flex gap-2 sm:col-span-2 xl:col-span-6">
        <button className="inline-flex items-center gap-1.5 bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white" type="submit"><Search className="h-4 w-4" /> Search listings</button>
        <button className="border border-slate-300 px-3 py-1.5 text-sm" type="button" onClick={() => apply(empty)}>Clear</button>
      </div>
    </form>
    <details className="text-sm"><summary className="cursor-pointer font-semibold text-blue-700">Saved searches and alerts</summary>
      <div className="mt-2"><GeoSavedSearches filters={filters} onApply={apply} /></div>
    </details>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    {loading ? <p role="status" className="text-sm text-slate-600">Loading listings...</p>
      : !rows.length ? <p className="border border-dashed border-slate-300 p-4 text-sm text-slate-600">No matching location listings.</p>
      : <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{rows.map(row => {
        const mapped = row.geo_entity?.center_lat != null && row.geo_entity?.center_lng != null;
        const selected = selectedId === 'listing-' + row.id;
        return <article id={'listing-' + row.id} key={row.id} className={`scroll-mt-20 space-y-2 border p-3 ${selected ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200'}`}>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600"><span className="font-semibold text-blue-700">{row.listing_type}</span><span>{row.purpose.replaceAll('_', ' ')}</span>
            {row.is_verified && <span className="inline-flex items-center gap-1 text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" /> Verified</span>}</div>
          <h3 className="font-semibold text-slate-900">{row.title}</h3>
          <p className="flex items-center gap-1 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5" />{row.geo_entity?.name || 'Location unavailable'}</p>
          {row.description && <p className="line-clamp-3 text-sm text-slate-600">{row.description}</p>}
          {row.price != null && <p className="text-sm font-semibold">{row.currency || 'INR'} {row.price}</p>}
          <div className="flex flex-wrap gap-2">
            <button disabled={!mapped} className="border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-50" onClick={() => showOnMap(row)}>View on map</button>
            <button className="inline-flex items-center gap-1 bg-blue-700 px-2 py-1 text-xs font-semibold text-white" onClick={() => setEnquiring(enquiring === row.id ? '' : row.id)}><Send className="h-3.5 w-3.5" /> Enquire</button>
          </div>
          {enquiring === row.id && <InquiryForm listing={row} onDone={submitted => { setEnquiring(''); if (submitted) setNotice('Your enquiry was submitted.'); }} />}
        </article>;
      })}</div>}
    <div className="flex items-center gap-3 text-sm">
      <button className="border border-slate-300 px-2 py-1 disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>Previous</button>
      <span>Page {page} of {Math.max(1, Math.ceil(total / 12))}</span>
      <button className="border border-slate-300 px-2 py-1 disabled:opacity-40" disabled={page * 12 >= total || loading} onClick={() => setPage(p => p + 1)}>Next</button>
    </div>
  </section>;
}
