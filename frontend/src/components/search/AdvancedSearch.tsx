'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useInfiniteApiQuery, useApiQuery, useApiMutation, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost } from '@/lib/api';
import {
  SearchIndex,
  SearchQuery,
  SearchResult,
  SearchHit,
  SearchFacetResult,
  SearchFacetBucket,
  SearchSuggestion,
  SavedSearch,
  SearchAutocomplete,
  buildSearchQuery,
  parseSearchResponse,
  getSearchIndex,
  getAllSearchIndices,
} from '@/lib/search/advanced';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Search,
  X,
  Filter,
  SlidersHorizontal,
  Download,
  Save,
  Clock,
  Star,
  Tag,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Eye,
  Edit,
  Trash2,
  Copy,
  Share2,
  ArrowUpDown,
  Loader2,
  Zap,
  Brain,
  LayoutList,
  LayoutGrid,
  Columns,
  Rows,
  Type,
  Image,
  FileText,
  Globe,
  Package,
  Users,
  Building2,
  DollarSign,
  Calendar,
  Truck,
  Award,
  Shield,
  CheckCircle,
  AlertCircle,
  MinusCircle,
  PlusCircle,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';

interface AdvancedSearchProps {
  defaultIndex?: string;
  defaultQuery?: string;
  onResultSelect?: (hit: SearchHit) => void;
  embedded?: boolean;
}

const VIEW_MODES = ['list', 'grid', 'table'] as const;
type ViewMode = typeof VIEW_MODES[number];

export function AdvancedSearch({ defaultIndex = 'products', defaultQuery = '', onResultSelect, embedded = false }: AdvancedSearchProps) {
  const [activeIndex, setActiveIndex] = useState(defaultIndex);
  const [query, setQuery] = useState(defaultQuery);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [rangeFilters, setRangeFilters] = useState<Record<string, { from?: number; to?: number }>>({});
  const [dateFilters, setDateFilters] = useState<Record<string, { from?: string; to?: string }>>({});
  const [selectedFacets, setSelectedFacets] = useState<string[]>([]);
  const [sort, setSort] = useState<string>('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [saveSearchName, setSaveSearchName] = useState('');
  const [autocomplete, setAutocomplete] = useState<SearchAutocomplete | null>(null);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const searchIndex = getSearchIndex(activeIndex);
  const availableIndices = getAllSearchIndices();

  const { data: searchResult, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useInfiniteApiQuery<SearchHit>(
    ['search', activeIndex, query, filters, rangeFilters, dateFilters, sort, selectedFacets],
    '/private/search',
    { q: query, index: activeIndex, filters, rangeFilters, dateFilters, facets: selectedFacets, sort, size },
    { enabled: true, getNextPageParam: (lastPage: any) => lastPage.meta?.hasNext ? lastPage.meta.page + 1 : undefined }
  );

  const { data: suggestions } = useApiQuery<SearchAutocomplete>(
    ['search', 'autocomplete', query],
    '/private/search/autocomplete',
    { q: query, index: activeIndex },
    { enabled: query.length >= 2 }
  );

  const saveSearchMutation = useApiMutation(
    '/private/search/saved',
    'post',
    {
      onSuccess: () => {
        toast.success('Search saved');
        setShowSaveDialog(false);
        setSaveSearchName('');
        loadSavedSearches();
      },
      onError: () => toast.error('Failed to save search'),
    }
  );

  const deleteSavedSearchMutation = useApiMutation(
    '/private/search/saved',
    'delete',
    {
      onSuccess: () => {
        toast.success('Saved search deleted');
        loadSavedSearches();
      },
      onError: () => toast.error('Failed to delete'),
    }
  );

  const loadSavedSearches = async () => {
    try {
      const data = await apiGet<SavedSearch[]>('/private/search/saved');
      setSavedSearches(data);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadSavedSearches();
  }, []);

  useEffect(() => {
    if (suggestions) setAutocomplete(suggestions);
  }, [suggestions]);

  useEffect(() => {
    const saved = localStorage.getItem('indnet_recent_searches');
    if (saved) setRecentSearches(JSON.parse(saved));
  }, []);

  const handleSearch = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    setPage(1);
    refetch();
    if (query && !recentSearches.includes(query)) {
      const updated = [query, ...recentSearches.filter(s => s !== query)].slice(0, 10);
      setRecentSearches(updated);
      localStorage.setItem('indnet_recent_searches', JSON.stringify(updated));
    }
    setShowAutocomplete(false);
  }, [query, recentSearches, refetch]);

  const handleFilterChange = (field: string, value: any) => {
    setFilters(prev => {
      const next = { ...prev };
      if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
        delete next[field];
      } else {
        next[field] = value;
      }
      return next;
    });
    setPage(1);
  };

  const handleRangeFilterChange = (field: string, range: { from?: number; to?: number }) => {
    setRangeFilters(prev => {
      const next = { ...prev };
      if ((range.from === undefined || range.from === null) && (range.to === undefined || range.to === null)) {
        delete next[field];
      } else {
        next[field] = range;
      }
      return next;
    });
    setPage(1);
  };

  const handleDateFilterChange = (field: string, range: { from?: string; to?: string }) => {
    setDateFilters(prev => {
      const next = { ...prev };
      if (!range.from && !range.to) {
        delete next[field];
      } else {
        next[field] = range;
      }
      return next;
    });
    setPage(1);
  };

  const handleFacetToggle = (facet: string, value: string) => {
    const key = `${facet}:${value}`;
    setSelectedFacets(prev => prev.includes(key) ? prev.filter(f => f !== key) : [...prev, key]);
    setPage(1);
  };

  const clearAllFilters = () => {
    setFilters({});
    setRangeFilters({});
    setDateFilters({});
    setSelectedFacets([]);
  };

  const hasActiveFilters = Object.keys(filters).length > 0 || Object.keys(rangeFilters).length > 0 || Object.keys(dateFilters).length > 0 || selectedFacets.length > 0;

  const allHits = searchResult?.pages.flatMap(p => p.data) || [];
  const firstMeta = searchResult?.pages[0]?.meta as any;
  const total = firstMeta?.total || 0;
  const took = firstMeta?.took || 0;

  const facets = (firstMeta?.facets as SearchFacetResult[]) || [];

  if (embedded) {
    return <EmbeddedSearch {...{ query, setQuery, activeIndex, setActiveIndex, handleSearch, searchResult: { hits: allHits, total, took, facets }, isLoading, searchIndex, availableIndices }} />;
  }

  return (
    <div className="h-full flex flex-col bg-white">
      <Toaster position="top-right" />

      {!isLoading && query && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-600">
          <span className="font-medium">"{query}"</span> returned <span className="font-bold">{total.toLocaleString()}</span> results in <span className="font-bold">{took}ms</span>
          {hasActiveFilters && <span className="ml-4">· <Button variant="ghost" size="sm" onClick={clearAllFilters}>Clear {Object.keys(filters).length + Object.keys(rangeFilters).length + Object.keys(dateFilters).length + selectedFacets.length} filters</Button></span>}
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <aside className="w-72 border-r border-slate-200 bg-slate-50 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Filters</h3>
            <Button variant="ghost" size="icon" onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal className="h-4 w-4" /></Button>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-3 space-y-6">
              {searchIndex?.facets.map((facet) => {
                const facetResult = facets.find(f => f.field === facet.field);
                if (!facetResult || !facetResult.buckets.length) return null;

                const isRange = facet.type === 'range';
                const isDateHistogram = facet.type === 'date_histogram';

                return (
                  <div key={facet.field} className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">{facet.label}</label>
                    {isRange ? (
                      <RangeFilter
                        field={facet.field}
                        label={facet.label}
                        ranges={facet.ranges || []}
                        current={rangeFilters[facet.field]}
                        onChange={handleRangeFilterChange}
                      />
                    ) : isDateHistogram ? (
                      <DateHistogramFilter
                        field={facet.field}
                        label={facet.label}
                        buckets={facetResult.buckets}
                        current={dateFilters[facet.field]}
                        onChange={handleDateFilterChange}
                      />
                    ) : (
                      <TermsFilter
                        field={facet.field}
                        label={facet.label}
                        buckets={facetResult.buckets}
                        selected={selectedFacets.filter(f => f.startsWith(`${facet.field}:`)).map(f => f.split(':')[1])}
                        onToggle={handleFacetToggle}
                        size={facet.size}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollArea>

          {hasActiveFilters && (
            <div className="p-3 border-t border-slate-200">
              <Button variant="outline" className="w-full" onClick={clearAllFilters} leftIcon={<X className="h-4 w-4" />}>
                Clear All Filters
              </Button>
            </div>
          )}
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="border-b border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center gap-3">
            <div className="flex-1 relative max-w-xl">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch(e)}
                placeholder={`Search ${searchIndex?.type || 'products'}...`}
                className="pl-10 pr-32 text-base"
                autoFocus
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {autocomplete?.suggestions.slice(0, 5).map((s, i) => (
                  <Badge key={i} variant="outline" className="text-xs cursor-pointer" onClick={() => { setQuery(s.text); handleSearch(); }}>
                    {s.text}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Select value={activeIndex} onValueChange={setActiveIndex} className="w-40">
                <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {availableIndices.map(idx => <SelectItem key={idx.name} value={idx.name}>{idx.type}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={sort} onValueChange={setSort} className="w-48">
                <SelectTrigger className="text-sm"><SelectValue placeholder="Sort by relevance" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Relevance</SelectItem>
                  {searchIndex?.sortOptions.map(opt => <SelectItem key={opt.field} value={`${opt.field}:${opt.defaultDirection}`}>{opt.label}</SelectItem>)}
                </SelectContent>
              </Select>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" leftIcon={<Save className="h-4 w-4" />}>
                    Save Search
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Save Current Search</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setShowSaveDialog(true)}>
                    <Save className="h-4 w-4 mr-2" /> Save as New
                  </DropdownMenuItem>
                  {savedSearches.map(s => (
                    <DropdownMenuItem key={s.id} onClick={() => { /* load saved search */ }}>
                      {s.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="flex border border-slate-200 rounded-lg overflow-hidden">
                {VIEW_MODES.map(mode => (
                  <Button key={mode} variant={viewMode === mode ? 'default' : 'ghost'} size="icon" className="h-8 w-8 rounded-none" onClick={() => setViewMode(mode)}>
                    {mode === 'list' && <LayoutList className="h-4 w-4" />}
                    {mode === 'grid' && <LayoutGrid className="h-4 w-4" />}
                    {mode === 'table' && <Columns className="h-4 w-4" />}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <SearchSkeleton viewMode={viewMode} />
            ) : allHits.length === 0 ? (
              <EmptySearchState query={query} onSearch={handleSearch} />
            ) : (
              <SearchResults
                hits={allHits}
                viewMode={viewMode}
                searchIndex={searchIndex!}
                onSelect={onResultSelect}
                onLoadMore={hasNextPage ? () => fetchNextPage() : undefined}
                isLoadingMore={isFetchingNextPage}
                hasMore={hasNextPage}
              />
            )}
          </div>
        </div>
      </div>

      <SaveSearchDialog open={showSaveDialog} onClose={() => setShowSaveDialog(false)} name={saveSearchName} onNameChange={setSaveSearchName} onSave={() => saveSearchMutation.mutate({ name: saveSearchName, query: buildSearchQuery({ q: query, indices: [activeIndex], filters, rangeFilters, dateFilters, facets: selectedFacets, sort }) })} />
    </div>
  );
}

function EmbeddedSearch({
  query,
  setQuery,
  activeIndex,
  setActiveIndex,
  handleSearch,
  searchResult,
  isLoading,
  searchIndex,
  availableIndices,
}: {
  query: string;
  setQuery: (q: string) => void;
  activeIndex: string;
  setActiveIndex: (i: string) => void;
  handleSearch: () => void;
  searchResult: { hits: SearchHit[]; total: number; took: number; facets: SearchFacetResult[] };
  isLoading: boolean;
  searchIndex: SearchIndex | undefined;
  availableIndices: SearchIndex[];
}) {
  return (
    <div className="h-full flex flex-col">
      <div className="border-b border-slate-200 px-4 py-3 flex items-center gap-3">
        <div className="flex-1 relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()} placeholder={`Search ${searchIndex?.type}...`} className="pl-10" />
        </div>
        <Select value={activeIndex} onValueChange={setActiveIndex} className="w-36">
          <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>{availableIndices.map(idx => <SelectItem key={idx.name} value={idx.name}>{idx.type}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={handleSearch} leftIcon={<Search className="h-4 w-4" />}>Search</Button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? <SearchSkeleton viewMode="list" /> : searchResult.hits.length === 0 ? <p className="text-center text-slate-500 py-8">No results</p> : <SearchResults hits={searchResult.hits} viewMode="list" searchIndex={searchIndex!} />}
      </div>
    </div>
  );
}

function SearchResults({
  hits,
  viewMode,
  searchIndex,
  onSelect,
  onLoadMore,
  isLoadingMore,
  hasMore,
}: {
  hits: SearchHit[];
  viewMode: ViewMode;
  searchIndex: SearchIndex;
  onSelect?: (hit: SearchHit) => void;
  onLoadMore?: () => void;
  isLoadingMore?: boolean;
  hasMore?: boolean;
}) {
  const renderHit = (hit: SearchHit) => {
    const source = hit.source as any;
    const highlights = hit.highlights || {};
    const getHighlight = (field: string) => highlights[field]?.[0] || source[field];

    switch (searchIndex.type) {
      case 'products':
        return (
          <ProductResultHit hit={hit} source={source} getHighlight={getHighlight} onSelect={onSelect} />
        );
      case 'suppliers':
        return (
          <SupplierResultHit hit={hit} source={source} getHighlight={getHighlight} onSelect={onSelect} />
        );
      case 'documents':
        return (
          <DocumentResultHit hit={hit} source={source} getHighlight={getHighlight} onSelect={onSelect} />
        );
      case 'orders':
        return (
          <OrderResultHit hit={hit} source={source} getHighlight={getHighlight} onSelect={onSelect} />
        );
      default:
        return (
          <GenericResultHit hit={hit} source={source} getHighlight={getHighlight} onSelect={onSelect} />
        );
    }
  };

  if (viewMode === 'table') {
    return (
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Result</th>
            <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Score</th>
            {searchIndex.type === 'products' && <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Price</th>}
            {searchIndex.type === 'products' && <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Supplier</th>}
            {searchIndex.type === 'suppliers' && <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Trust Score</th>}
            {searchIndex.type === 'suppliers' && <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Location</th>}
            <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
          </tr>
        </thead>
        <tbody>
          {hits.map((hit) => (
            <tr key={hit.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => onSelect?.(hit)}>
              <td className="px-3 py-3">{renderHit(hit)}</td>
              <td className="px-3 py-3 text-sm font-mono text-slate-500">{hit.score?.toFixed(2) || '-'}</td>
              {searchIndex.type === 'products' && <td className="px-3 py-3 text-sm font-medium">{(hit.source as any).base_price ? `${(hit.source as any).currency || 'INR'} ${(hit.source as any).base_price.toLocaleString()}` : '-'}</td>}
              {searchIndex.type === 'products' && <td className="px-3 py-3 text-sm text-slate-600">{(hit.source as any).organization_name || '-'}</td>}
              {searchIndex.type === 'suppliers' && <td className="px-3 py-3 text-sm font-bold text-emerald-600">{(hit.source as any).trust_score || '-'}</td>}
              {searchIndex.type === 'suppliers' && <td className="px-3 py-3 text-sm text-slate-600">{(hit.source as any).location_city}, {(hit.source as any).location_country}</td>}
              <td className="px-3 py-3 text-right">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onSelect?.(hit); }}><Eye className="h-3.5 w-3.5" /></Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (viewMode === 'grid') {
    return (
      <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {hits.map((hit) => (
          <Card key={hit.id} className="p-4 hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onSelect?.(hit)}>
            {renderHit(hit)}
          </Card>
        ))}
        {hasMore && (
          <Button className="col-span-full" variant="outline" onClick={onLoadMore} isLoading={isLoadingMore} leftIcon={<Loader2 className="h-4 w-4" />}>
            Load More
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3">
      {hits.map((hit) => (
        <Card key={hit.id} className="p-4 hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onSelect?.(hit)}>
          {renderHit(hit)}
        </Card>
      ))}
      {hasMore && (
        <Button className="w-full" variant="outline" onClick={onLoadMore} isLoading={isLoadingMore} leftIcon={<Loader2 className="h-4 w-4" />}>
          Load More
        </Button>
      )}
    </div>
  );
}

function ProductResultHit({ hit, source, getHighlight, onSelect }: { hit: SearchHit; source: any; getHighlight: (field: string) => string; onSelect?: (hit: SearchHit) => void }) {
  return (
    <div className="flex items-start gap-3">
      {source.images?.[0] && (
        <img src={source.images[0].url} alt={source.name} className="h-16 w-16 rounded-lg object-cover border border-slate-200" />
      )}
      <div className="flex-1 min-w-0">
        <h4 className="font-semibold text-slate-900 truncate">{getHighlight('name') || source.name}</h4>
        <p className="text-sm text-slate-500 truncate mt-1">{getHighlight('description') || source.description || 'No description'}</p>
        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
          <Badge variant="outline" className="text-[9px]">{source.category_name || source.category_id}</Badge>
          <Badge variant="outline" className="text-[9px]">{source.brand_name || source.brand_id}</Badge>
          {source.is_featured && <Badge variant="default" className="text-[9px]"><Award className="h-2.5 w-2.5 mr-1" />Featured</Badge>}
        </div>
        <div className="flex items-center gap-3 mt-2 text-sm">
          {source.base_price && <span className="font-bold text-slate-900">{(source.currency || 'INR')} {source.base_price.toLocaleString()}</span>}
          <span className="text-slate-500">MOQ: {source.moq || 1} {source.moq_unit || 'pcs'}</span>
          <span className="text-slate-500">Lead: {source.lead_time_days || '?'} days</span>
        </div>
      </div>
    </div>
  );
}

function SupplierResultHit({ hit, source, getHighlight, onSelect }: { hit: SearchHit; source: any; getHighlight: (field: string) => string; onSelect?: (hit: SearchHit) => void }) {
  return (
    <div className="flex items-start gap-3">
      <div className="h-12 w-12 rounded-full bg-slate-200 flex items-center justify-center text-xl font-bold text-slate-600">
        {source.company_name?.[0]?.toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="font-semibold text-slate-900 truncate">{getHighlight('company_name') || source.company_name}</h4>
        <p className="text-sm text-slate-500 truncate mt-1">{getHighlight('description') || source.description || 'No description'}</p>
        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
          <Badge variant="outline" className="text-[9px]">{source.verification_status}</Badge>
          {source.is_verified && <Badge variant="success" className="text-[9px]"><CheckCircle className="h-2.5 w-2.5 mr-1" />Verified</Badge>}
          {source.is_premium && <Badge variant="default" className="text-[9px]"><Award className="h-2.5 w-2.5 mr-1" />Premium</Badge>}
        </div>
        <div className="flex items-center gap-3 mt-2 text-sm text-slate-500">
          <span><Shield className="h-3.5 w-3.5 mr-1" />Trust: {source.trust_score || 'N/A'}</span>
          <span><Star className="h-3.5 w-3.5 mr-1 fill-yellow-400 text-yellow-400" />{source.rating || 'N/A'}</span>
          <span><Building2 className="h-3.5 w-3.5 mr-1" />{source.location_city}, {source.location_country}</span>
        </div>
      </div>
    </div>
  );
}

function DocumentResultHit({ hit, source, getHighlight, onSelect }: { hit: SearchHit; source: any; getHighlight: (field: string) => string; onSelect?: (hit: SearchHit) => void }) {
  const typeMap: Record<string, { icon: string; color: string }> = {
    contract: { icon: '📄', color: 'bg-blue-500' },
    invoice: { icon: '🧾', color: 'bg-emerald-500' },
    purchase_order: { icon: '📋', color: 'bg-indigo-500' },
    other: { icon: '📎', color: 'bg-slate-400' },
  };
  const typeConfig = typeMap[String(source.type)] || typeMap.other;

  return (
    <div className="flex items-start gap-3">
      <span className="text-2xl">{typeConfig.icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-900 truncate">{getHighlight('title') || source.title}</h4>
          <Badge className={typeConfig.color + ' text-white text-xs'}>{source.type}</Badge>
        </div>
        <p className="text-sm text-slate-500 truncate mt-1">{getHighlight('description') || source.description || 'No description'}</p>
        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-500">
          <span>{source.category}</span>
          <Badge className={source.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : source.status === 'draft' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'}>{source.status}</Badge>
          <span>v{source.version}</span>
          {source.has_ocr && <Badge variant="outline" className="text-[9px]"><Zap className="h-2.5 w-2.5 mr-1" />OCR</Badge>}
        </div>
        <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
          <span>{source.owner_name}</span>
          <span>{format(new Date(source.updated_at), 'MMM d, yyyy')}</span>
        </div>
      </div>
    </div>
  );
}

function OrderResultHit({ hit, source, getHighlight, onSelect }: { hit: SearchHit; source: any; getHighlight: (field: string) => string; onSelect?: (hit: SearchHit) => void }) {
  return (
    <div className="flex items-start gap-3">
      <div className="h-10 w-10 rounded-lg bg-indigo-100 flex items-center justify-center">
        <FileText className="h-5 w-5 text-indigo-600" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-900">PO: {source.po_number}</h4>
          <Badge className={source.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : source.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'}>{source.status}</Badge>
        </div>
        <p className="text-sm text-slate-500 mt-1">{source.supplier_name} → {source.buyer_name}</p>
        <div className="flex items-center gap-3 mt-2 text-sm">
          <span className="font-bold text-slate-900">{(source.currency || 'INR')} {source.total_amount.toLocaleString()}</span>
          <span className="text-slate-500">Delivery: {source.delivery_date ? format(new Date(source.delivery_date), 'MMM d') : 'TBD'}</span>
        </div>
      </div>
    </div>
  );
}

function GenericResultHit({ hit, source, getHighlight, onSelect }: { hit: SearchHit; source: any; getHighlight: (field: string) => string; onSelect?: (hit: SearchHit) => void }) {
  return (
    <div>
      <h4 className="font-semibold text-slate-900">{source.title || source.name || source.company_name || hit.id}</h4>
      <p className="text-sm text-slate-500 mt-1">{source.description || JSON.stringify(source).slice(0, 100)}</p>
    </div>
  );
}

function SearchSkeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'table') {
    return (
      <table className="w-full">
        <thead><tr className="border-b border-slate-200 bg-slate-50"><th className="px-3 py-2">Result</th><th className="px-3 py-2">Score</th><th className="px-3 py-2">Actions</th></tr></thead>
        <tbody>{[1,2,3,4,5].map(i => <tr key={i} className="border-b border-slate-100 animate-pulse"><td className="px-3 py-3"><div className="h-4 w-3/4 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-16 bg-slate-200 rounded"></div></td><td className="px-3 py-3"><div className="h-4 w-8 bg-slate-200 rounded"></div></td></tr>)}</tbody>
      </table>
    );
  }
  return (
    <div className={viewMode === 'grid' ? 'grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3' : 'p-4 space-y-3'}>
      {[1,2,3,4,5,6].map(i => <Card key={i} className={viewMode === 'grid' ? 'h-40' : 'h-24'} animate-pulse />)}
    </div>
  );
}

function EmptySearchState({ query, onSearch }: { query: string; onSearch: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
      <Search className="h-16 w-16 text-slate-300 mb-4" />
      <h3 className="text-lg font-semibold text-slate-900">No results found</h3>
      {query && <p className="text-slate-500 mt-1">No matches for "<span className="font-medium">{query}</span>"</p>}
      <p className="text-slate-500 mt-2">Try different keywords or adjust filters</p>
      <Button className="mt-4" onClick={onSearch} leftIcon={<Search className="h-4 w-4" />}>Search Again</Button>
    </div>
  );
}

function TermsFilter({
  field,
  label,
  buckets,
  selected,
  onToggle,
  size,
}: {
  field: string;
  label: string;
  buckets: SearchFacetBucket[];
  selected: string[];
  onToggle: (facet: string, value: string) => void;
  size?: number;
}) {
  const displayBuckets = buckets.slice(0, size || 20);
  const showMore = buckets.length > (size || 20);

  return (
    <div className="space-y-1">
      {displayBuckets.map((bucket) => (
        <label key={bucket.key} className="flex items-center gap-2 cursor-pointer group">
          <input
            type="checkbox"
            checked={selected.includes(bucket.key)}
            onChange={() => onToggle(field, bucket.key)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-900"
          />
          <span className="text-sm text-slate-700 group-hover:text-slate-900 truncate flex-1">{bucket.key}</span>
          <span className="text-xs text-slate-400 font-mono">{bucket.count.toLocaleString()}</span>
        </label>
      ))}
      {showMore && (
        <Button variant="ghost" size="sm" className="w-full text-left text-xs">Show {buckets.length - (size || 20)} more</Button>
      )}
    </div>
  );
}

function RangeFilter({
  field,
  label,
  ranges,
  current,
  onChange,
}: {
  field: string;
  label: string;
  ranges: { key: string; from?: number; to?: number }[];
  current?: { from?: number; to?: number };
  onChange: (field: string, range: { from?: number; to?: number }) => void;
}) {
  return (
    <div className="space-y-2">
      {ranges.map((range) => (
        <label key={range.key} className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name={`range-${field}`}
            checked={current?.from === range.from && current?.to === range.to}
            onChange={() => onChange(field, { from: range.from, to: range.to })}
            className="h-4 w-4 text-slate-900 focus:ring-2 focus:ring-slate-900"
          />
          <span className="text-sm text-slate-700">{range.key}</span>
        </label>
      ))}
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="radio"
          name={`range-${field}`}
          checked={!current}
          onChange={() => onChange(field, {})}
          className="h-4 w-4 text-slate-900 focus:ring-2 focus:ring-slate-900"
        />
        <span className="text-sm text-slate-700">Any</span>
      </label>
      <div className="grid grid-cols-2 gap-2 pt-2">
        <Input placeholder="Min" type="number" value={current?.from || ''} onChange={(e) => onChange(field, { from: Number(e.target.value) || undefined, to: current?.to })} className="text-sm" />
        <Input placeholder="Max" type="number" value={current?.to || ''} onChange={(e) => onChange(field, { from: current?.from, to: Number(e.target.value) || undefined })} className="text-sm" />
      </div>
    </div>
  );
}

function DateHistogramFilter({
  field,
  label,
  buckets,
  current,
  onChange,
}: {
  field: string;
  label: string;
  buckets: SearchFacetBucket[];
  current?: { from?: string; to?: string };
  onChange: (field: string, range: { from?: string; to?: string }) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Input type="date" value={current?.from || ''} onChange={(e) => onChange(field, { from: e.target.value || undefined, to: current?.to })} className="text-sm" />
        <Input type="date" value={current?.to || ''} onChange={(e) => onChange(field, { from: current?.from, to: e.target.value || undefined })} className="text-sm" />
      </div>
      <div className="h-24 overflow-y-auto border border-slate-200 rounded p-2 space-y-1">
        {buckets.slice(0, 12).map((bucket) => (
          <label key={bucket.key} className="flex items-center gap-2 cursor-pointer text-sm">
            <input type="checkbox" className="h-3.5 w-3.5" />
            <span>{bucket.key}</span>
            <span className="text-slate-400 font-mono ml-auto">{bucket.count}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function SaveSearchDialog({
  open,
  onClose,
  name,
  onNameChange,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  onNameChange: (n: string) => void;
  onSave: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Save Search</DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-4">
          <Input value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Search name" autoFocus />
          <p className="text-sm text-slate-500">This search will be available in your saved searches for quick access.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={onSave} disabled={!name.trim()}>Save Search</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}