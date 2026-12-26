'use client';

import { useEffect, useState } from 'react';
import { Clock, TrendingUp } from 'lucide-react';
import { apiGet } from '@/lib/api';

type SearchEntry = { query: string; count?: number };

export function DiscoverySearchInsights({ revision, onSearch }: {
  revision: number;
  onSearch: (query: string) => void;
}) {
  const [recent, setRecent] = useState<SearchEntry[]>([]);
  const [popular, setPopular] = useState<SearchEntry[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.allSettled([
      apiGet<{ searches: SearchEntry[] }>('/private/search/recent', { limit: 8 }),
      apiGet<{ searches: SearchEntry[] }>('/private/search/popular', { limit: 8 }),
    ]).then(([r, p]) => {
      if (!live) return;
      const unique = r.status === 'fulfilled' ? [...new Map(r.value.searches.map(x => [x.query.toLowerCase(), x])).values()] : [];
      setRecent(unique);
      setPopular(p.status === 'fulfilled' ? p.value.searches : []);
      setFailed(r.status === 'rejected' && p.status === 'rejected');
    });
    return () => { live = false; };
  }, [revision]);
  if (failed) return <p className="text-xs text-slate-500">Search history is temporarily unavailable.</p>;
  return <div className="grid gap-3 md:grid-cols-2">
    {[
      { title: 'Recent searches', icon: Clock, items: recent },
      { title: 'Popular in your workspace', icon: TrendingUp, items: popular },
    ].map(({ title, icon: Icon, items }) => <section key={title} className="intelligence-panel intelligence-insight border border-slate-200 bg-white p-3">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Icon className="h-4 w-4 text-blue-700" />{title}</h2>
      {items.length ? <div className="flex flex-wrap gap-1.5">{items.map(item =>
        <button key={item.query} type="button" onClick={() => onSearch(item.query)} className="border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 hover:border-blue-300 hover:text-blue-700">
          {item.query}{item.count != null && <span className="ml-1 text-slate-500">({item.count})</span>}
        </button>)}</div> : <p className="text-xs text-slate-500">No searches yet.</p>}
    </section>)}
  </div>;
}
