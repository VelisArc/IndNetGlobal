'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Search as SearchIcon, MapPin, BadgeCheck, Package, Building2, Star, SlidersHorizontal } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Toaster, toast } from 'sonner';
import type { Product, Category, SupplierProfile } from '@/lib/types';
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS } from '@/lib/catalog-options';
import { formatProductPrice } from '@/lib/utils';
import { EntityKindBadge } from '@/components/entity-kind-badge';
import { companyProfileHref, displayEntityName } from '@/lib/entity';

function flattenCategories(items: Category[]): Category[] {
  return items.flatMap((item) => [item, ...(item.children ? flattenCategories(item.children) : [])]);
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchType, setSearchType] = useState<'products' | 'suppliers'>('products');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState({ category: '', listing_type: '', origin_country: '', min_price: '', max_price: '', company: '', sort_by: '', sort_order: '', currency: '' });

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadRef = useRef(true);
  const pageFirstRunRef = useRef(true);
  const filterFirstRunRef = useRef(true);
  const skipPageSearchRef = useRef(false);
  const searchSeqRef = useRef(0);
  const urlParamsAppliedRef = useRef(false);
  const skipInitialQuerySearchRef = useRef(false);
  const pendingCategoryRef = useRef<string | null>(null);
  const suggestionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionSeqRef = useRef(0);
  // Set while applying a suggestion so the input change does not immediately
  // re-open the dropdown with the same term.
  const suppressedTermRef = useRef<string | null>(null);

  // Deep links: `/search?q=<term>`, `/search?type=suppliers` and
  // `/search?category=<name>` (used by the public category hub and the WebSite
  // SearchAction schema). Apply once, then let the normal effects search.
  useEffect(() => {
    if (typeof window === 'undefined' || urlParamsAppliedRef.current) return;
    urlParamsAppliedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const category = params.get('category');
    if (category) pendingCategoryRef.current = category;
    const term = (params.get('q') || params.get('query') || '').trim();
    const supplierView = params.get('type') === 'suppliers';
    if (term) {
      skipInitialQuerySearchRef.current = true;
      setQuery(term);
    }
    if (supplierView) {
      skipInitialQuerySearchRef.current = true;
      setSearchType('suppliers');
      setPage(1);
    }
    if (term || supplierView) {
      void executeSearch(term || undefined, supplierView ? 'suppliers' : 'products', 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const executeSearch = useCallback(async (searchQuery?: string, overrideType?: 'products' | 'suppliers', overridePage?: number) => {
    const seq = ++searchSeqRef.current;
    setLoading(true);
    const activeType = overrideType ?? searchType;
    const activePage = overridePage ?? (overrideType ? 1 : page);
    try {
      const q = searchQuery ?? query;
      if (activeType === 'suppliers') {
        const params: any = {
          q,
          page: activePage,
          limit: 20,
          sort_by: filters.sort_by || 'rating',
          sort_order: (filters.sort_order || 'DESC').toUpperCase(),
        };
        if (filters.origin_country) {
          params.location = filters.origin_country;
        }
        if (filters.category) {
          params.category = filters.category;
        }
        const data = await apiGet<{ suppliers: SupplierProfile[]; total: number; totalPages: number }>('/public/suppliers', params);
        if (seq !== searchSeqRef.current) return;
        setSuppliers(data.suppliers ?? []);
        setTotalPages(data.totalPages ?? 1);
      } else {
        const params: any = { q, limit: 20, page: activePage };
        if (filters.category) params.categoryId = filters.category;
        if (filters.listing_type) params.listing_type = filters.listing_type;
        if (filters.origin_country) params.country = filters.origin_country;
        if (filters.currency) params.currency = filters.currency;
        if (filters.min_price) params.minPrice = filters.min_price;
        if (filters.max_price) params.maxPrice = filters.max_price;
        if (filters.company) params.companyName = filters.company;
        if (filters.sort_by) { params.sortBy = filters.sort_by; params.sortOrder = (filters.sort_order || 'ASC').toUpperCase(); }
        const data = await apiGet<{ products: Product[]; total: number; page: number; totalPages: number }>('/public/catalog/products', params);
        if (seq !== searchSeqRef.current) return;
        setProducts(data.products ?? []);
        setTotalPages(data.totalPages ?? 1);
      }
    } catch {
      if (seq === searchSeqRef.current) {
        toast.error(activeType === 'suppliers' ? 'Supplier search failed' : 'Search failed');
      }
    }
    finally { if (seq === searchSeqRef.current) setLoading(false); }
  }, [query, page, filters, searchType]);

  const switchSearchType = (next: 'products' | 'suppliers') => {
    if (next === searchType) return;
    setSearchType(next);
    if (page !== 1) {
      skipPageSearchRef.current = true;
      setPage(1);
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    void executeSearch(query, next, 1);
  };

  // Debounced search when the query changes (300ms idle).
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      // A deep link already performed the initial request (e.g. suppliers).
      if (skipInitialQuerySearchRef.current) {
        skipInitialQuerySearchRef.current = false;
        return;
      }
      // Initial catalogue/supplier load on mount.
      void executeSearch();
      return;
    }
    if (page !== 1) {
      // Reset paging without triggering a duplicate request from the page
      // effect; the debounced search below uses page 1 explicitly.
      skipPageSearchRef.current = true;
      setPage(1);
    }
    const trimmed = query.trim();
    if (!trimmed) {
      void executeSearch(undefined, undefined, 1);
      return;
    }
    debounceRef.current = setTimeout(() => {
      void executeSearch(undefined, undefined, 1);
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Immediate search on page changes.
  useEffect(() => {
    if (pageFirstRunRef.current) { pageFirstRunRef.current = false; return; }
    if (skipPageSearchRef.current) { skipPageSearchRef.current = false; return; }
    void executeSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // Immediate search on filter changes (resets to page 1 first).
  useEffect(() => {
    if (filterFirstRunRef.current) { filterFirstRunRef.current = false; return; }
    if (page !== 1) { setPage(1); return; }
    void executeSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  // Debounced catalogue autocomplete (public endpoint, no auth required).
  useEffect(() => {
    if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
    const term = query.trim();
    if (term.length < 2) {
      suggestionSeqRef.current += 1;
      setSuggestions([]);
      setShowSuggestions(false);
      setActiveSuggestion(-1);
      return;
    }
    if (suppressedTermRef.current !== null) {
      const suppressed = suppressedTermRef.current;
      suppressedTermRef.current = null;
      if (term === suppressed) {
        setSuggestions([]);
        setShowSuggestions(false);
        return;
      }
    }
    const seq = ++suggestionSeqRef.current;
    suggestionTimerRef.current = setTimeout(async () => {
      try {
        const data = await apiGet<{ suggestions: string[] }>('/public/search/autocomplete', {
          q: term,
          limit: 8,
        });
        if (seq !== suggestionSeqRef.current) return;
        const list = Array.isArray(data?.suggestions)
          ? data.suggestions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : [];
        setSuggestions(list);
        setActiveSuggestion(-1);
        setShowSuggestions(list.length > 0);
      } catch {
        if (seq === suggestionSeqRef.current) {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      }
    }, 200);
    return () => { if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current); };
  }, [query]);

  const selectSuggestion = (value: string) => {
    suppressedTermRef.current = value.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setQuery(value);
    setShowSuggestions(false);
    setActiveSuggestion(-1);
    // The query-change effect performs the debounced search.
  };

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

  // Resolve a `?category=<name>` deep link to the category id once the tree is
  // loaded. The links come from the public category hub and previously landed
  // on an unfiltered catalogue.
  useEffect(() => {
    const pending = pendingCategoryRef.current;
    if (!pending || categories.length === 0) return;
    pendingCategoryRef.current = null;
    const needle = pending.trim().toLowerCase();
    const match = categories.find(
      (item) =>
        item.name?.trim().toLowerCase() === needle ||
        (item as any).slug?.trim().toLowerCase() === needle,
    );
    if (match) {
      setFilters((current) =>
        current.category === match.id ? current : { ...current, category: match.id },
      );
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('category');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    }
  }, [categories]);

  const resetFilters = () => { setFilters({ category: '', listing_type: '', origin_country: '', min_price: '', max_price: '', company: '', sort_by: '', sort_order: '', currency: '' }); setQuery(''); };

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
        <div className="mb-3 lg:hidden">
          <button
            type="button"
            aria-controls="marketplace-search-filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            className="inline-flex min-h-10 items-center gap-2 border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {filtersOpen ? 'Hide filters' : 'Filters'}
          </button>
        </div>
        <div className="flex flex-col gap-4 sm:gap-5 lg:flex-row">
          {/* ─── Sidebar Filters ─── */}
          <aside id="marketplace-search-filters" className={`${filtersOpen ? 'block' : 'hidden'} w-full shrink-0 lg:block lg:w-56 xl:w-60`}>
            <div className="bg-white border border-slate-200 p-3.5 lg:sticky lg:top-20">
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
                <div>
                  <label className="block sidebar-item-text text-[11px] mb-1">Country / Region</label>
                  <select value={filters.origin_country} onChange={(e) => setFilters(f => ({ ...f, origin_country: e.target.value }))}
                    className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                    <option value="">All Countries</option>
                    {COUNTRY_OPTIONS.map((country) => <option key={country.value} value={country.value}>{country.label}</option>)}
                  </select>
                </div>
                {searchType === 'products' && (
                  <>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Listing type</label>
                      <select value={filters.listing_type} onChange={(e) => setFilters(f => ({ ...f, listing_type: e.target.value }))}
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                        <option value="">Products &amp; services</option>
                        <option value="product">Products only</option>
                        <option value="service">Services only</option>
                      </select>
                    </div>
                    <div>
                      <label className="block sidebar-item-text text-[11px] mb-1">Company</label>
                      <input
                        type="text"
                        value={filters.company}
                        onChange={(e) => setFilters(f => ({ ...f, company: e.target.value }))}
                        placeholder="Company name..."
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
                      />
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
                          placeholder="Min" className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-primary-500" />
                        <input type="number" value={filters.max_price} onChange={(e) => setFilters(f => ({ ...f, max_price: e.target.value }))}
                          placeholder="Max" className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-primary-500" />
                      </div>
                    </div>
                  </>
                )}
                <div>
                  <label className="block sidebar-item-text text-[11px] mb-1">Sort By</label>
                  <select value={filters.sort_by} onChange={(e) => setFilters(f => ({ ...f, sort_by: e.target.value }))}
                    className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white text-slate-700 outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                    <option value="">Relevance</option>
                    {searchType === 'products' && <option value="price">Price</option>}
                    <option value="rating">Rating</option>
                    <option value="name">Name</option>
                  </select>
                </div>
              </div>
            </div>
          </aside>

          {/* ─── Main Content ─── */}
          <div className="flex-1 min-w-0">
            {/* Type switcher */}
            <div className="inline-flex border border-slate-200 bg-white mb-3">
              {(['products', 'suppliers'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => switchSearchType(mode)}
                  className={`px-4 py-1.5 text-xs font-medium capitalize transition-colors ${
                    searchType === mode
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Search Bar */}
            <div className="flex gap-2 mb-4">
              <div className="flex-1">
                <div className="relative">
                  <Input placeholder="Search products" value={query}
                    onChange={(e) => setQuery(e.target.value)} leftIcon={<SearchIcon className="w-4 h-4" />}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showSuggestions && suggestions.length > 0}
                    onFocus={() => { if (suggestions.length > 0) setShowSuggestions(true); }}
                    onBlur={() => {
                      // Delay so a click on a suggestion still registers.
                      setTimeout(() => setShowSuggestions(false), 120);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && suggestions.length > 0) {
                        e.preventDefault();
                        setShowSuggestions(true);
                        setActiveSuggestion((i) => (i + 1) % suggestions.length);
                        return;
                      }
                      if (e.key === 'ArrowUp' && suggestions.length > 0) {
                        e.preventDefault();
                        setActiveSuggestion((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                        return;
                      }
                      if (e.key === 'Escape') {
                        setShowSuggestions(false);
                        setActiveSuggestion(-1);
                        return;
                      }
                      if (e.key === 'Enter') {
                        if (showSuggestions && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
                          e.preventDefault();
                          selectSuggestion(suggestions[activeSuggestion]);
                          return;
                        }
                        if (debounceRef.current) clearTimeout(debounceRef.current);
                        setShowSuggestions(false);
                        executeSearch();
                      }
                    }} />
                  {showSuggestions && suggestions.length > 0 && (
                    <ul
                      role="listbox"
                      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto border border-slate-200 bg-white py-1 shadow-lg"
                    >
                      {suggestions.map((suggestion, index) => (
                        <li key={suggestion} role="option" aria-selected={index === activeSuggestion}>
                          <button
                            type="button"
                            // Keep focus on the input so onClick fires before blur hides the list.
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => selectSuggestion(suggestion)}
                            onMouseEnter={() => setActiveSuggestion(index)}
                            className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${
                              index === activeSuggestion ? 'bg-slate-100 text-slate-900' : 'text-slate-700'
                            }`}
                          >
                            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{suggestion}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <Button onClick={() => {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                executeSearch();
              }} isLoading={loading}>Search</Button>
            </div>

            {/* Results header */}
            <div className="flex items-center justify-between mb-3">
              <p className="sidebar-item-text text-xs">
                {loading ? 'Searching...' : searchType === 'suppliers'
                  ? `${suppliers.length} supplier${suppliers.length !== 1 ? 's' : ''} found`
                  : `${products.length} product${products.length !== 1 ? 's' : ''} found`}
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

            /* ─── Supplier Results ─── */
            ) : searchType === 'suppliers' ? (
              suppliers.length === 0 ? (
                <EmptyState icon={<Building2 className="w-8 h-8 text-text-light" />} title="No suppliers found"
                  description="Try a company name, product or location"
                  action={{ label: 'Clear Search', onClick: resetFilters }} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {suppliers.map((supplier) => {
                    const anySupplier = supplier as any;
                    const org = anySupplier.organization || {};
                    const location = [org.city, org.state, org.country].filter(Boolean).join(', ');
                    const verification = supplier.verification_status || org.verification_status;
                    const certCount = Array.isArray(anySupplier.certifications)
                      ? anySupplier.certifications.length
                      : 0;
                    return (
                      <Link key={supplier.id} href={companyProfileHref(supplier.org_id) || '#'} target="_blank" rel="noopener noreferrer" className="group">
                        <div className="bg-white border border-slate-200 p-4 h-full flex flex-col transition-all duration-150 hover:shadow-lg hover:border-slate-900">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                              {anySupplier.logo_url ? (
                                <img src={anySupplier.logo_url} alt={supplier.company_name} className="w-full h-full object-cover" />
                              ) : (
                                <Building2 className="w-6 h-6 text-slate-300" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-semibold text-slate-800 truncate group-hover:text-slate-950">
                                {displayEntityName(supplier.company_name, 'Company')}
                              </h3>
                              <div className="mt-1">
                                <EntityKindBadge kind="company" />
                              </div>
                              <div className="flex items-center gap-1 mt-1 text-[11px] text-slate-500">
                                {verification === 'verified' && <BadgeCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                                {location && (
                                  <>
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{location}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          {supplier.description && (
                            <p className="mt-3 text-xs text-slate-600 line-clamp-2">{supplier.description}</p>
                          )}
                          <div className="mt-auto pt-3 flex items-center justify-between border-t border-slate-100 text-[11px] text-slate-500">
                            <span className="flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                              {Number(anySupplier.rating || 0).toFixed(1)} rating
                            </span>
                            <span>{certCount} certification{certCount === 1 ? '' : 's'}</span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )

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
                          {product.listing_type === 'service' ? (
                            <span className="inline-flex self-start border border-slate-300 bg-slate-50 px-1 py-px text-[8px] font-medium text-slate-600">
                              Service
                            </span>
                          ) : null}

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
                                <img src="/brand-logo-256.png" alt="IndNetGlobal" className="w-5 h-5 object-contain" />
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
