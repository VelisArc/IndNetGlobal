'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Heart, MapPin, Package, Search } from 'lucide-react';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { useFavorites } from '@/stores/favorites-store';
import { Toaster, toast } from 'sonner';
import type { Product } from '@/lib/types';

export function FavoriteProductsSection() {
  const favorites = useFavorites();
  const { ids, ready } = favorites;
  const [products, setProducts] = useState<Product[]>([]);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setLoading(true);
    Promise.all(ids.map(async id => {
      try { return { id, product: await apiGet<Product>(`/public/catalog/products/${encodeURIComponent(id)}`) }; }
      catch { return { id, product: null }; }
    })).then(rows => {
      if (!live) return;
      setProducts(rows.flatMap(row => row.product ? [row.product] : []));
      setUnavailable(rows.filter(row => !row.product).map(row => row.id));
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [ids, ready]);

  async function removeFavorite(id: string, name: string) {
    try {
      await favorites.toggle(id);
      toast.success(`"${name}" removed from favorites`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove favorite'));
    }
  }

  const filtered = products.filter(product => {
    const org = product.organization as { name?: string } | undefined;
    return `${product.name} ${org?.name || ''} ${product.brand?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase());
  });

  return <section id="favorite-products" className="intelligence-panel scroll-mt-20 space-y-3 border border-slate-200 bg-white p-3">
    <Toaster position="top-right" richColors />
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900"><Heart className="h-4 w-4 text-blue-700" /> Favorite Products</h2>
        <p className="mt-0.5 text-sm text-slate-600">Products saved to your account for quick access.</p>
      </div>
      <Link href="/search" className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Explore marketplace</Link>
    </header>
    {favorites.status === 'error' ? <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      Could not load account favorites. <button className="font-semibold underline" onClick={() => void favorites.retry()}>Try again</button>
    </p> : !ready || loading ? <p role="status" className="p-3 text-sm text-slate-600">Loading favorites...</p>
      : !ids.length ? <div className="border border-slate-200 bg-white px-4 py-8 text-center">
        <Heart className="mx-auto mb-2 h-6 w-6 text-slate-400" />
        <h2 className="font-semibold text-slate-900">No favorite products yet</h2>
        <p className="mt-1 text-sm text-slate-600">Save products from their detail pages to see them here.</p>
      </div> : <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">Saved products <span className="ml-1 text-slate-500">({ids.length})</span></h2>
          <label className="flex items-center gap-2 border border-slate-300 bg-white px-2.5 text-slate-500">
            <Search className="h-4 w-4" /><span className="sr-only">Filter favorites</span>
            <input className="w-44 bg-transparent py-1.5 text-sm text-slate-900 outline-none" placeholder="Filter favorites..." value={query} onChange={e => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {filtered.map(product => {
            const org = product.organization as { name?: string; state?: string; country?: string } | undefined;
            return <article key={product.id} className="group relative flex min-w-0 flex-col overflow-hidden border border-slate-200 bg-white hover:border-blue-300">
              <Link href={`/product/${product.id}`} className="flex h-32 items-center justify-center overflow-hidden bg-slate-50 sm:h-40">
                {product.images?.[0]?.url ? <img src={product.images[0].url} alt={product.name} className="h-full w-full object-contain" /> : <Package className="h-8 w-8 text-slate-400" />}
              </Link>
              <button type="button" disabled={favorites.saving} aria-label={`Remove ${product.name} from favorites`} title="Remove favorite" className="absolute right-2 top-2 rounded-full border border-slate-200 bg-white p-1.5 text-red-600 shadow-sm hover:bg-red-50 disabled:opacity-50" onClick={() => void removeFavorite(product.id, product.name)}><Heart className="h-4 w-4 fill-current" /></button>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <Link href={`/product/${product.id}`} className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-blue-700">{product.name}</Link>
                <p className="flex items-center gap-1 text-xs font-medium text-blue-700"><Building2 className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{org?.name || 'Supplier unavailable'}</span></p>
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <span>MOQ: {product.moq || product.min_order_quantity || 'N/A'} {product.moq_unit || ''}</span>
                  <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{[org?.state, org?.country || product.origin_country].filter(Boolean).join(', ') || 'N/A'}</span>
                </div>
              </div>
            </article>;
          })}
          {unavailable.map(id => <article key={id} className="border border-slate-200 p-3 text-sm">
            <p className="font-semibold">Product unavailable</p><p className="text-xs text-slate-600">This item remains saved.</p>
            <button className="mt-2 text-xs font-semibold text-red-700" disabled={favorites.saving} onClick={() => void removeFavorite(id, 'Product')}>Remove</button>
          </article>)}
        </div>
        {!filtered.length && !unavailable.length && <p className="p-3 text-sm text-slate-600">No favorites match your filter.</p>}
      </section>}
  </section>;
}
