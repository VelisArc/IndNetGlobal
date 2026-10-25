'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, Trash2, MapPin, Package, Building2 } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { logger } from '@/lib/logger';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import type { Product } from '@/lib/types';

export default function FavoritesPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [favIds, setFavIds] = useState<string[]>([]);

  const syncFavoritesToServer = async (ids: string[]) => {
    try {
      await apiPost('/private/favorites/sync', { product_ids: ids });
    } catch {
      // Server sync is best-effort; localStorage is fallback
    }
  };

  useEffect(() => {
    const loadFavorites = async () => {
      setLoading(true);
      let localIds: string[] = [];
      try {
        const saved = localStorage.getItem('favorites');
        const parsed = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) localIds = parsed;
      } catch (e) {
        logger.error('Failed to parse favorites from localStorage', e);
      }

      try {
        const serverData = await apiGet<{ product_ids: string[] }>('/private/favorites');
        const serverIds = Array.isArray(serverData?.product_ids)
          ? serverData.product_ids
          : [];
        // Merge guest favourites with the server copy on first login and
        // persist the union so nothing is lost.
        const merged = Array.from(new Set([...serverIds, ...localIds]));
        setFavIds(merged);
        localStorage.setItem('favorites', JSON.stringify(merged));
        if (merged.length !== serverIds.length) {
          await syncFavoritesToServer(merged);
        }
      } catch {
        // Server unavailable: localStorage is the fallback.
        setFavIds(localIds);
      } finally {
        setLoading(false);
      }
    };

    loadFavorites();
  }, []);

  useEffect(() => {
    if (favIds.length === 0) {
      setProducts([]);
      setLoading(false);
      return;
    }

    const fetchFavorites = async () => {
      setLoading(true);
      try {
        const fetchPromises = favIds.map(async (id) => {
          try {
            return await apiGet<Product>(`/public/catalog/products/${id}`);
          } catch {
            return null;
          }
        });

        const results = await Promise.all(fetchPromises);
        const activeProducts = results.filter((p): p is Product => p !== null);

        const activeIds = activeProducts.map((p) => p.id);
        if (activeIds.length !== favIds.length) {
          localStorage.setItem('favorites', JSON.stringify(activeIds));
          syncFavoritesToServer(activeIds);
        }

        setProducts(activeProducts);
      } catch (err) {
        toast.error('Failed to load favorite products');
      } finally {
        setLoading(false);
      }
    };

    fetchFavorites();
  }, [favIds]);

  const removeFavorite = async (productId: string, name: string) => {
    const next = favIds.filter((id) => id !== productId);
    setFavIds(next);
    localStorage.setItem('favorites', JSON.stringify(next));
    await syncFavoritesToServer(next);
    toast.success(`"${name}" removed from favorites`);
  };

  return (
    <div className="space-y-6 pb-6">
      <Toaster position="top-right" richColors />

      {/* Page Header */}
      <div>
        <span className="eyebrow flex items-center gap-1.5"><Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" /> Marketplace</span>
        <h1 className="text-2xl font-bold text-text mt-3">Favorite Products</h1>
        <p className="text-sm text-text-muted mt-1 max-w-2xl">
          Quickly access and manage all the B2B products you have marked as favorites.
        </p>
      </div>

      {loading ? (
        <div className="workspace-product-list grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} padding={false} className="p-0 overflow-hidden rounded-none border border-slate-200 bg-white">
              <div className="aspect-square bg-slate-50 flex items-center justify-center p-4">
                <Skeleton className="w-full h-full rounded-none" />
              </div>
              <div className="p-4 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </Card>
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Heart className="w-12 h-12 text-slate-300" />}
          title="No favorite products yet"
          description="Browse the B2B marketplace and save products to favorites for quick access here."
          action={{
            label: 'Explore Marketplace',
            onClick: () => window.location.href = '/search',
          }}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {products.map((product) => {
            const org = product.organization as any;
            return (
              <Card
                key={product.id}
                hover
                padding={false}
                className="p-0 overflow-hidden h-full rounded-none border border-slate-200 bg-white flex flex-col justify-between relative group"
              >
                <div>
                  {/* Remove button */}
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      removeFavorite(product.id, product.name);
                    }}
                    className="absolute top-2 right-2 z-10 p-2 bg-white/95 hover:bg-red-50 hover:text-red-650 text-slate-500 rounded-full shadow-sm transition-all border border-slate-200"
                    title="Remove from favorites"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <Link href={`/product/${product.id}`}>
                    <div className="aspect-square bg-slate-50 flex items-center justify-center overflow-hidden p-4">
                      {product.images?.[0]?.url ? (
                        <img
                          src={product.images[0].url}
                          alt={product.name}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-slate-300">
                          <Package className="w-8 h-8" />
                          <span className="text-xs">No image</span>
                        </div>
                      )}
                    </div>
                  </Link>

                  <div className="p-4">
                    <Link href={`/product/${product.id}`}>
                      <h3 className="font-bold text-slate-900 text-sm hover:text-primary-600 transition-colors line-clamp-2 min-h-[2.5rem] leading-tight mb-1">
                        {product.name}
                      </h3>
                    </Link>

                    <div className="space-y-1.5 mt-2">
                      {product.brand?.name && (
                        <p className="text-xs text-slate-400 font-medium">Brand: {product.brand.name}</p>
                      )}
                      <p className="text-xs text-primary-700 font-bold flex items-center gap-1 truncate">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {org?.name || 'Unknown Supplier'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-0 border-t border-slate-100 mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50/50">
                  <span className="truncate font-medium">MOQ: {product.moq || product.min_order_quantity || 'N/A'} {product.moq_unit || ''}</span>
                  <span
                    className="flex items-center gap-0.5 shrink-0 truncate max-w-[140px] font-semibold text-slate-600"
                    title={[org?.state, org?.country || product.origin_country].filter(Boolean).join(', ')}
                  >
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {[org?.state, org?.country || product.origin_country].filter(Boolean).join(', ') || 'N/A'}
                    </span>
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
