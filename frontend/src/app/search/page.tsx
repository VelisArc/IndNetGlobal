'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Search as SearchIcon, MapPin, BadgeCheck, Package } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Toaster, toast } from 'sonner';
import type { Product, Category } from '@/lib/types';
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS } from '@/lib/catalog-options';
import { getFullImageUrl } from '@/lib/utils';

function flattenCategories(items: Category[]): Category[] {
  return items.flatMap((item) => [item, ...(item.children ? flattenCategories(item.children) : [])]);
}

// Helper: dynamic price formatting based on product currency
const formatProductPrice = (price: number | string, currency: string = 'INR') => {
  const symbols: Record<string, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    AED: 'AED ',
    JPY: '¥',
    CNY: '¥',
    CAD: 'CA$',
    AUD: 'A$',
    SGD: 'S$',
  };
  const symbol = symbols[currency.toUpperCase()] || `${currency} `;
  const formattedPrice = Number(price || 0).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formattedPrice}`;
};

// TODO: Add SEO metadata via next/head or metadata export
export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const type = 'products';
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState({ category: '', origin_country: '', min_price: '', max_price: '', company: '', sort_by: '', sort_order: '', currency: '' });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadRef = useRef(true);

  const executeSearch = useCallback(async (searchQuery?: string) => {
    setLoading(true);
    try {
      const q = searchQuery ?? query;
      const params: any = { q, limit: 20, page };
      if (filters.category) params.categoryId = filters.category;
      if (filters.origin_country) params.country = filters.origin_country;
      if (filters.currency) params.currency = filters.currency;
      if (filters.min_price) params.minPrice = filters.min_price;
      if (filters.max_price) params.maxPrice = filters.max_price;
      if (filters.company) params.companyName = filters.company;
      if (filters.sort_by) { params.sortBy = filters.sort_by; params.sortOrder = (filters.sort_order || 'ASC').toUpperCase(); }
      const data = await apiGet<{ products: Product[]; total: number; page: number; totalPages: number }>('/public/catalog/products', params);
      setProducts(data.products ?? []);
      setTotalPages(data.totalPages ?? 1);
    } catch { toast.error('Search failed'); }
    finally { setLoading(false); }
  }, [query, page, filters]);

  // Debounced search when query changes (300ms idle)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query && page === 1) { executeSearch(); return; } // initial load
    debounceRef.current = setTimeout(() => { executeSearch(); }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  // Immediate search on filter/page changes (skip initial mount to avoid double-fetch)
  useEffect(() => {
    if (initialLoadRef.current) { initialLoadRef.current = false; return; }
    executeSearch();
  }, [page, filters]);

  useEffect(() => { setPage(1); }, [query]);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiGet<Category[]>('/public/catalog/categories/tree');
        const flattened = Array.isArray(data) ? flattenCategories(data) : [];
        const unique: Category[] = [];
        const seen = new Set<string>();
        for (const c of flattened) {
          const nameLower = c.name.trim().toLowerCase();
          if (!seen.has(nameLower)) {
            seen.add(nameLower);
            unique.push(c);
          }
        }
        setCategories(unique);
      }
      catch { setCategories([]); }
    })();
  }, []);

  const resetFilters = () => { setFilters({ category: '', origin_country: '', min_price: '', max_price: '', company: '', sort_by: '', sort_order: '', currency: '' }); setQuery(''); };

  /* Helper: build location string from org data */
  const getLocation = (product: Product) => {
    const org = product.organization as any;
    const parts = [org?.city, org?.state, org?.country || product.origin_country].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'N/A';
  };

    return (
    <div className="sidebar-copy min-h-screen bg-surface-muted">
      <Toaster position="top-right" />
      <PublicHeader />
      <div className="page-shell py-3 sm:py-4">
        <div className="flex gap-4 sm:gap-5">
          {/* ─── Sidebar Filters ─── */}
          <aside className="hidden lg:block w-56 xl:w-60 shrink-0">
            <div className="sticky top-20 bg-white border border-slate-200 p-3.5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="sidebar-section-label">Filters</h2>
                <button onClick={resetFilters} className="text-[10px] font-medium text-primary-600 hover:text-primary-700">Reset</button>
              </div>
              <div className="space-y-3.5">
                {categories.length > 0 && (
                  <div>
                    <label className="block sidebar-item-text text-[11px] mb-1">Category</label>
                    <select value={filters.category} onChange={(e) => setFilters(f => ({ ...f, category: e.target.value }))}
                      className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                      <option value="">All Categories</option>
                      {categories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                    </select>
                  </div>
                )}
                {type === 'products' && (
                  <>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Company</label>
                      <input
                        type="text"
                        value={filters.company}
                        onChange={(e) => setFilters(f => ({ ...f, company: e.target.value }))}
                        placeholder="Company name..."
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Origin</label>
                      <select value={filters.origin_country} onChange={(e) => setFilters(f => ({ ...f, origin_country: e.target.value }))}
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                        <option value="">All Countries</option>
                        {COUNTRY_OPTIONS.map((country) => <option key={country.value} value={country.value}>{country.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Currency</label>
                      <select value={filters.currency} onChange={(e) => setFilters(f => ({ ...f, currency: e.target.value }))}
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                        <option value="">All Currencies</option>
                        {CURRENCY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Price Range</label>
                      <div className="flex gap-1.5">
                        <input type="number" value={filters.min_price} onChange={(e) => setFilters(f => ({ ...f, min_price: e.target.value }))}
                          placeholder="Min" className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500" />
                        <input type="number" value={filters.max_price} onChange={(e) => setFilters(f => ({ ...f, max_price: e.target.value }))}
                          placeholder="Max" className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500" />
                      </div>
                    </div>
                  </>
                )}
                <div>
                  <label className="block sidebar-item-text text-[11px] mb-1">Sort By</label>
                  <select value={filters.sort_by} onChange={(e) => setFilters(f => ({ ...f, sort_by: e.target.value }))}
                    className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                    <option value="">Relevance</option>
                    {type === 'products' && <option value="price">Price</option>}
                    <option value="rating">Rating</option>
                    <option value="name">Name</option>
                  </select>
                </div>
              </div>
            </div>
          </aside>

          {/* ─── Main Content ─── */}
          <div className="flex-1 min-w-0">
            {/* Search Bar */}
            <div className="flex gap-2 mb-4">
              <div className="flex-1">
                <Input placeholder="Search products, suppliers, categories..." value={query}
                  onChange={(e) => setQuery(e.target.value)} leftIcon={<SearchIcon className="w-4 h-4" />}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (debounceRef.current) clearTimeout(debounceRef.current);
                      executeSearch();
                    }
                  }} />
              </div>
              <Button onClick={() => {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                executeSearch();
              }} isLoading={loading}>Search</Button>
            </div>

            {/* Results header */}
            <div className="flex items-center justify-between mb-3">
              <p className="sidebar-item-text text-xs">
                {loading ? 'Searching...' : `${products.length} product${products.length !== 1 ? 's' : ''} found`}
              </p>
            </div>

            {/* ─── Loading Skeleton ─── */}
            {loading ? (
              <div className="workspace-product-list grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-2 sm:gap-2.5">
                {Array.from({ length: 14 }).map((_, i) => (
                  <div key={i} className="bg-white border border-slate-200 overflow-hidden">
                    <div className="aspect-[4/3] bg-slate-50 p-3">
                      <Skeleton className="w-full h-full" />
                    </div>
                    <div className="p-2 space-y-1.5">
                      <Skeleton className="h-2.5 w-4/5" />
                      <Skeleton className="h-2.5 w-1/2" />
                      <Skeleton className="h-2 w-2/3" />
                    </div>
                  </div>
                ))}
              </div>

            /* ─── Empty State ─── */
            ) : products.length === 0 ? (
              <EmptyState icon={<SearchIcon className="w-8 h-8 text-text-light" />} title="No products found"
                description="Try adjusting your search or filters"
                action={{ label: 'Clear Search', onClick: resetFilters }} />

            /* ─── Grid View ─── */
            ) : (
              <div className="workspace-product-list grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-2 sm:gap-2.5">
                {products.map((product) => {
                  const org = product.organization as any;
                  return (
                    <Link key={product.id} href={`/product/${product.id}`} className="group">
                      <div className="bg-white border border-slate-200 overflow-hidden h-full flex flex-col transition-all duration-150 hover:shadow-lg hover:border-slate-900 hover:-translate-y-0.5">

                        {/* ── Product Image ── */}
                        <div className="aspect-[4/3] bg-gradient-to-br from-slate-50 to-white flex items-center justify-center overflow-hidden relative border-b border-slate-100">
                          {product.images?.[0]?.url ? (
                            <img
                              src={product.images[0].url}
                              alt={product.name}
                              className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <Package className="w-8 h-8 text-slate-200" />
                          )}
                        </div>

                        {/* ── Product Info ── */}
                        <div className="p-2 sm:p-2.5 flex-1 flex flex-col gap-1">
                          {/* Title */}
                          <h3
                            className="text-[11px] sm:text-xs font-medium text-slate-700 leading-snug line-clamp-2 group-hover:text-slate-900 transition-colors"
                            title={product.name}
                          >
                            {product.name}
                          </h3>

                          {/* Price */}
                          {product.base_price ? (
                            <p className="sidebar-item-strong text-[11px] sm:text-xs leading-none mt-0.5">
                              {formatProductPrice(product.base_price, product.currency)}
                              <span className="sidebar-muted text-[9px]"> /{product.moq_unit || 'pc'}</span>
                            </p>
                          ) : (
                            <p className="text-[10px] font-medium text-amber-600 mt-0.5">Get Quote</p>
                          )}

                          {/* MOQ chip */}
                          <span className="inline-flex self-start sidebar-item-text text-[8px] sm:text-[9px] bg-slate-50 border border-slate-100 px-1 py-px leading-tight mt-0.5">
                            MOQ: {product.moq || product.min_order_quantity || '—'} {product.moq_unit || ''}
                          </span>
                        </div>

                        {/* ── Supplier Footer ── */}
                        <div className="px-2 sm:px-2.5 pb-2 sm:pb-2.5 mt-auto">
                          <div className="border-t border-slate-100 pt-1.5 flex items-center gap-1.5">
                            {/* Supplier logo or initial fallback */}
                            <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                              {org?.logo_url ? (
                                <img src={org.logo_url} alt={org?.name || 'Supplier'} className="w-full h-full object-cover" />
                              ) : (
                                <img src="/logo.png" alt="IndNetGlobal" className="w-5 h-5 object-contain" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-0.5">
                                <span className="sidebar-item-text text-[9px] sm:text-[10px] truncate leading-tight">
                                  {org?.name || 'Supplier'}
                                </span>
                                {org?.verification_status === 'verified' && (
                                  <BadgeCheck className="w-3 h-3 text-blue-500 shrink-0" />
                                )}
                              </div>
                              <div className="flex items-center gap-0.5 sidebar-muted text-[9px] leading-tight">
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{getLocation(product)}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-6">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </div>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
