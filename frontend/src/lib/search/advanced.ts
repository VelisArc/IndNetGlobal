'use client';

export interface SearchIndex {
  name: string;
  type: 'products' | 'suppliers' | 'documents' | 'orders' | 'invoices' | 'contracts' | 'users' | 'organizations' | 'categories' | 'brands' | 'locations' | 'all';
  fields: SearchField[];
  facets: SearchFacet[];
  sortOptions: SortOption[];
  defaultSort: string;
}

export interface SearchField {
  name: string;
  label: string;
  type: 'text' | 'keyword' | 'number' | 'date' | 'boolean' | 'geo' | 'nested';
  searchable: boolean;
  filterable: boolean;
  sortable: boolean;
  facetable: boolean;
  weight?: number;
  analyzer?: string;
  synonyms?: string[];
}

export interface SearchFacet {
  field: string;
  label: string;
  type: 'terms' | 'range' | 'date_histogram' | 'geo_distance';
  size?: number;
  interval?: string;
  ranges?: { key: string; from?: number; to?: number }[];
  order?: 'count' | 'key';
}

export interface SortOption {
  field: string;
  label: string;
  defaultDirection: 'asc' | 'desc';
  unmappedType?: string;
}

export interface SearchQuery {
  q?: string;
  indices?: string[];
  filters?: SearchFilter[];
  facets?: string[];
  sort?: string;
  page?: number;
  size?: number;
  highlight?: boolean;
  fuzzy?: boolean;
  minScore?: number;
  trackTotalHits?: boolean;
  searchAfter?: any[];
}

export interface SearchFilter {
  field: string;
  type: 'term' | 'terms' | 'range' | 'exists' | 'missing' | 'bool' | 'geo_distance' | 'wildcard' | 'prefix' | 'regexp';
  value: any;
  boost?: number;
}

export interface SearchResult<T = any> {
  hits: SearchHit<T>[];
  total: number;
  totalRelation: 'eq' | 'gte';
  maxScore: number;
  took: number;
  timedOut: boolean;
  facets: SearchFacetResult[];
  suggestions: SearchSuggestion[];
  aggregations: Record<string, any>;
  scrollId?: string;
}

export interface SearchHit<T = any> {
  index: string;
  id: string;
  score: number;
  source: T;
  highlights?: Record<string, string[]>;
  sort?: any[];
  explanation?: any;
}

export interface SearchFacetResult {
  field: string;
  label: string;
  type: string;
  buckets: SearchFacetBucket[];
  totalCount: number;
  otherCount: number;
  missingCount: number;
}

export interface SearchFacetBucket {
  key: string;
  count: number;
  from?: number;
  to?: number;
  selected?: boolean;
}

export interface SearchSuggestion {
  text: string;
  offset: number;
  length: number;
  options: SearchSuggestionOption[];
}

export interface SearchSuggestionOption {
  text: string;
  score: number;
  freq: number;
  highlighted: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  description?: string;
  query: SearchQuery;
  indices: string[];
  isPublic: boolean;
  ownerId: string;
  ownerName: string;
  tags: string[];
  schedule?: string;
  notifications?: NotificationConfig;
  createdAt: Date;
  updatedAt: Date;
  lastRunAt?: Date;
  runCount: number;
}

export interface NotificationConfig {
  enabled: boolean;
  channels: ('email' | 'in_app' | 'slack' | 'webhook')[];
  frequency: 'immediate' | 'daily' | 'weekly';
  condition?: 'new_results' | 'count_change' | 'threshold';
  threshold?: { field: string; operator: string; value: number };
  recipients: string[];
  template?: string;
}

export interface SearchAnalytics {
  totalSearches: number;
  uniqueUsers: number;
  avgResults: number;
  zeroResultsRate: number;
  topQueries: { query: string; count: number; clickThroughRate: number }[];
  topFilters: { filter: string; count: number }[];
  avgResponseTime: number;
  popularFacets: { facet: string; usage: number }[];
  searchTrend: { date: string; searches: number; users: number }[];
}

export interface SearchAutocomplete {
  query: string;
  suggestions: AutocompleteSuggestion[];
  categories: AutocompleteCategory[];
  recentSearches: string[];
  popularSearches: string[];
}

export interface AutocompleteSuggestion {
  text: string;
  type: 'query' | 'entity' | 'field' | 'filter';
  score: number;
  metadata?: Record<string, any>;
}

export interface AutocompleteCategory {
  name: string;
  count: number;
  suggestions: AutocompleteSuggestion[];
}

export const SEARCH_INDICES: SearchIndex[] = [
  {
    name: 'products',
    type: 'products',
    fields: [
      { name: 'name', label: 'Product Name', type: 'text', searchable: true, filterable: true, sortable: true, facetable: false, weight: 10 },
      { name: 'description', label: 'Description', type: 'text', searchable: true, filterable: false, sortable: false, facetable: false, weight: 5 },
      { name: 'sku', label: 'SKU', type: 'keyword', searchable: true, filterable: true, sortable: true, facetable: false, weight: 8 },
      { name: 'category_id', label: 'Category', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'brand_id', label: 'Brand', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'organization_id', label: 'Organization', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'status', label: 'Status', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'listing_type', label: 'Listing Type', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'base_price', label: 'Base Price', type: 'number', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'currency', label: 'Currency', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'moq', label: 'MOQ', type: 'number', searchable: false, filterable: true, sortable: true, facetable: false },
      { name: 'lead_time_days', label: 'Lead Time (days)', type: 'number', searchable: false, filterable: true, sortable: true, facetable: false },
      { name: 'origin_country', label: 'Origin Country', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'is_featured', label: 'Featured', type: 'boolean', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'created_at', label: 'Created Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'updated_at', label: 'Updated Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'tags', label: 'Tags', type: 'keyword', searchable: true, filterable: true, sortable: false, facetable: true, weight: 3 },
      { name: 'attributes', label: 'Attributes', type: 'nested', searchable: true, filterable: true, sortable: false, facetable: true },
    ],
    facets: [
      { field: 'category_id', label: 'Category', type: 'terms', size: 50 },
      { field: 'brand_id', label: 'Brand', type: 'terms', size: 50 },
      { field: 'organization_id', label: 'Supplier', type: 'terms', size: 50 },
      { field: 'status', label: 'Status', type: 'terms', size: 20 },
      { field: 'listing_type', label: 'Listing Type', type: 'terms', size: 10 },
      { field: 'currency', label: 'Currency', type: 'terms', size: 10 },
      { field: 'origin_country', label: 'Origin Country', type: 'terms', size: 50 },
      { field: 'is_featured', label: 'Featured', type: 'terms', size: 2 },
      { field: 'base_price', label: 'Price Range', type: 'range', ranges: [
        { key: 'Under $10', to: 10 },
        { key: '$10 - $50', from: 10, to: 50 },
        { key: '$50 - $100', from: 50, to: 100 },
        { key: '$100 - $500', from: 100, to: 500 },
        { key: '$500 - $1000', from: 500, to: 1000 },
        { key: 'Over $1000', from: 1000 },
      ]},
      { field: 'lead_time_days', label: 'Lead Time', type: 'range', ranges: [
        { key: 'Same Day', to: 1 },
        { key: '1-3 Days', from: 1, to: 3 },
        { key: '4-7 Days', from: 4, to: 7 },
        { key: '1-2 Weeks', from: 8, to: 14 },
        { key: '2-4 Weeks', from: 15, to: 28 },
        { key: 'Over 4 Weeks', from: 29 },
      ]},
      { field: 'created_at', label: 'Added Recently', type: 'date_histogram', interval: 'month' },
    ],
    sortOptions: [
      { field: '_score', label: 'Relevance', defaultDirection: 'desc' },
      { field: 'name', label: 'Name A-Z', defaultDirection: 'asc' },
      { field: 'name', label: 'Name Z-A', defaultDirection: 'desc' },
      { field: 'base_price', label: 'Price Low to High', defaultDirection: 'asc' },
      { field: 'base_price', label: 'Price High to Low', defaultDirection: 'desc' },
      { field: 'created_at', label: 'Newest First', defaultDirection: 'desc' },
      { field: 'created_at', label: 'Oldest First', defaultDirection: 'asc' },
      { field: 'lead_time_days', label: 'Fastest Delivery', defaultDirection: 'asc' },
      { field: 'is_featured', label: 'Featured First', defaultDirection: 'desc' },
    ],
    defaultSort: '_score',
  },
  {
    name: 'suppliers',
    type: 'suppliers',
    fields: [
      { name: 'company_name', label: 'Company Name', type: 'text', searchable: true, filterable: true, sortable: true, facetable: false, weight: 10 },
      { name: 'description', label: 'Description', type: 'text', searchable: true, filterable: false, sortable: false, facetable: false, weight: 5 },
      { name: 'organization_id', label: 'Organization ID', type: 'keyword', searchable: true, filterable: true, sortable: false, facetable: false, weight: 8 },
      { name: 'trust_score', label: 'Trust Score', type: 'number', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'verification_status', label: 'Verification', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'capabilities', label: 'Capabilities', type: 'keyword', searchable: true, filterable: true, sortable: false, facetable: true },
      { name: 'location_country', label: 'Country', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'location_state', label: 'State/Province', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'location_city', label: 'City', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'certifications', label: 'Certifications', type: 'keyword', searchable: true, filterable: true, sortable: false, facetable: true },
      { name: 'rating', label: 'Rating', type: 'number', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'total_reviews', label: 'Reviews', type: 'number', searchable: false, filterable: true, sortable: true, facetable: false },
      { name: 'is_premium', label: 'Premium', type: 'boolean', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'is_verified', label: 'Verified', type: 'boolean', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'created_at', label: 'Joined Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
    ],
    facets: [
      { field: 'verification_status', label: 'Verification Status', type: 'terms', size: 20 },
      { field: 'location_country', label: 'Country', type: 'terms', size: 50 },
      { field: 'location_state', label: 'State/Province', type: 'terms', size: 50 },
      { field: 'capabilities', label: 'Capabilities', type: 'terms', size: 100 },
      { field: 'certifications', label: 'Certifications', type: 'terms', size: 50 },
      { field: 'is_premium', label: 'Premium', type: 'terms', size: 2 },
      { field: 'is_verified', label: 'Verified', type: 'terms', size: 2 },
      { field: 'trust_score', label: 'Trust Score', type: 'range', ranges: [
        { key: '90+', from: 90 },
        { key: '80-89', from: 80, to: 89 },
        { key: '70-79', from: 70, to: 79 },
        { key: '60-69', from: 60, to: 69 },
        { key: 'Below 60', to: 59 },
      ]},
      { field: 'rating', label: 'Rating', type: 'range', ranges: [
        { key: '5 Stars', from: 4.5 },
        { key: '4+ Stars', from: 4 },
        { key: '3+ Stars', from: 3 },
        { key: 'Below 3', to: 2.9 },
      ]},
    ],
    sortOptions: [
      { field: '_score', label: 'Relevance', defaultDirection: 'desc' },
      { field: 'company_name', label: 'Name A-Z', defaultDirection: 'asc' },
      { field: 'trust_score', label: 'Trust Score High to Low', defaultDirection: 'desc' },
      { field: 'rating', label: 'Rating High to Low', defaultDirection: 'desc' },
      { field: 'total_reviews', label: 'Most Reviewed', defaultDirection: 'desc' },
      { field: 'created_at', label: 'Newest First', defaultDirection: 'desc' },
      { field: 'is_premium', label: 'Premium First', defaultDirection: 'desc' },
      { field: 'is_verified', label: 'Verified First', defaultDirection: 'desc' },
    ],
    defaultSort: '_score',
  },
  {
    name: 'documents',
    type: 'documents',
    fields: [
      { name: 'title', label: 'Title', type: 'text', searchable: true, filterable: true, sortable: true, facetable: false, weight: 10 },
      { name: 'description', label: 'Description', type: 'text', searchable: true, filterable: false, sortable: false, facetable: false, weight: 5 },
      { name: 'type', label: 'Document Type', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'category', label: 'Category', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'status', label: 'Status', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'confidentiality', label: 'Confidentiality', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'owner_id', label: 'Owner', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'department', label: 'Department', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'tags', label: 'Tags', type: 'keyword', searchable: true, filterable: true, sortable: false, facetable: true, weight: 3 },
      { name: 'language', label: 'Language', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'version', label: 'Version', type: 'keyword', searchable: false, filterable: true, sortable: true, facetable: false },
      { name: 'file_size', label: 'File Size', type: 'number', searchable: false, filterable: true, sortable: true, facetable: false },
      { name: 'mime_type', label: 'File Type', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'has_ocr', label: 'Has OCR', type: 'boolean', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'created_at', label: 'Created Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'updated_at', label: 'Updated Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'expires_at', label: 'Expiry Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
    ],
    facets: [
      { field: 'type', label: 'Document Type', type: 'terms', size: 50 },
      { field: 'category', label: 'Category', type: 'terms', size: 50 },
      { field: 'status', label: 'Status', type: 'terms', size: 20 },
      { field: 'confidentiality', label: 'Confidentiality', type: 'terms', size: 10 },
      { field: 'owner_id', label: 'Owner', type: 'terms', size: 50 },
      { field: 'department', label: 'Department', type: 'terms', size: 50 },
      { field: 'tags', label: 'Tags', type: 'terms', size: 100 },
      { field: 'language', label: 'Language', type: 'terms', size: 20 },
      { field: 'mime_type', label: 'File Type', type: 'terms', size: 30 },
      { field: 'has_ocr', label: 'Has OCR', type: 'terms', size: 2 },
      { field: 'created_at', label: 'Date Added', type: 'date_histogram', interval: 'month' },
    ],
    sortOptions: [
      { field: '_score', label: 'Relevance', defaultDirection: 'desc' },
      { field: 'title', label: 'Title A-Z', defaultDirection: 'asc' },
      { field: 'updated_at', label: 'Recently Updated', defaultDirection: 'desc' },
      { field: 'created_at', label: 'Recently Added', defaultDirection: 'desc' },
      { field: 'file_size', label: 'File Size', defaultDirection: 'desc' },
    ],
    defaultSort: '_score',
  },
  {
    name: 'orders',
    type: 'orders',
    fields: [
      { name: 'po_number', label: 'PO Number', type: 'keyword', searchable: true, filterable: true, sortable: true, facetable: false, weight: 10 },
      { name: 'supplier_name', label: 'Supplier', type: 'text', searchable: true, filterable: true, sortable: true, facetable: true, weight: 8 },
      { name: 'buyer_name', label: 'Buyer', type: 'text', searchable: true, filterable: true, sortable: true, facetable: true, weight: 5 },
      { name: 'status', label: 'Status', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'total_amount', label: 'Total Amount', type: 'number', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'currency', label: 'Currency', type: 'keyword', searchable: false, filterable: true, sortable: false, facetable: true },
      { name: 'delivery_date', label: 'Delivery Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'expected_delivery_date', label: 'Expected Delivery', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'created_at', label: 'Order Date', type: 'date', searchable: false, filterable: true, sortable: true, facetable: true },
      { name: 'items', label: 'Items', type: 'nested', searchable: true, filterable: true, sortable: false, facetable: true },
    ],
    facets: [
      { field: 'status', label: 'Status', type: 'terms', size: 20 },
      { field: 'supplier_name', label: 'Supplier', type: 'terms', size: 50 },
      { field: 'buyer_name', label: 'Buyer', type: 'terms', size: 50 },
      { field: 'currency', label: 'Currency', type: 'terms', size: 10 },
      { field: 'total_amount', label: 'Amount Range', type: 'range', ranges: [
        { key: 'Under $1K', to: 1000 },
        { key: '$1K - $10K', from: 1000, to: 10000 },
        { key: '$10K - $50K', from: 10000, to: 50000 },
        { key: '$50K - $100K', from: 50000, to: 100000 },
        { key: 'Over $100K', from: 100000 },
      ]},
      { field: 'delivery_date', label: 'Delivery Period', type: 'date_histogram', interval: 'month' },
    ],
    sortOptions: [
      { field: '_score', label: 'Relevance', defaultDirection: 'desc' },
      { field: 'created_at', label: 'Newest First', defaultDirection: 'desc' },
      { field: 'total_amount', label: 'Amount High to Low', defaultDirection: 'desc' },
      { field: 'delivery_date', label: 'Delivery Soonest', defaultDirection: 'asc' },
      { field: 'po_number', label: 'PO Number', defaultDirection: 'asc' },
    ],
    defaultSort: 'created_at',
  },
];

export function getSearchIndex(name: string): SearchIndex | undefined {
  return SEARCH_INDICES.find(i => i.name === name);
}

export function getAllSearchIndices(): SearchIndex[] {
  return SEARCH_INDICES;
}

export function buildSearchQuery(params: {
  q?: string;
  indices?: string[];
  filters?: Record<string, any>;
  facets?: string[];
  sort?: string;
  page?: number;
  size?: number;
  rangeFilters?: Record<string, { from?: number; to?: number }>;
  dateFilters?: Record<string, { from?: string; to?: string }>;
}): SearchQuery {
  const filters: SearchFilter[] = [];

  if (params.filters) {
    Object.entries(params.filters).forEach(([field, value]) => {
      if (Array.isArray(value)) {
        filters.push({ field, type: 'terms', value });
      } else if (value !== null && value !== undefined && value !== '') {
        filters.push({ field, type: 'term', value });
      }
    });
  }

  if (params.rangeFilters) {
    Object.entries(params.rangeFilters).forEach(([field, range]) => {
      filters.push({
        field,
        type: 'range',
        value: { gte: range.from, lte: range.to },
      });
    });
  }

  if (params.dateFilters) {
    Object.entries(params.dateFilters).forEach(([field, range]) => {
      filters.push({
        field,
        type: 'range',
        value: { gte: range.from, lte: range.to, format: 'strict_date_optional_time' },
      });
    });
  }

  return {
    q: params.q,
    indices: params.indices,
    filters: filters.length > 0 ? filters : undefined,
    facets: params.facets,
    sort: params.sort,
    page: params.page || 1,
    size: params.size || 20,
    highlight: true,
    fuzzy: true,
    minScore: 0.5,
  };
}

export function parseSearchResponse<T>(response: any): SearchResult<T> {
  return {
    hits: response.hits?.hits?.map((hit: any) => ({
      index: hit._index,
      id: hit._id,
      score: hit._score,
      source: hit._source,
      highlights: hit.highlight,
      sort: hit.sort,
    })) || [],
    total: typeof response.hits?.total === 'object' ? response.hits.total.value : response.hits?.total || 0,
    totalRelation: response.hits?.total?.relation || 'eq',
    maxScore: response.hits?.max_score || 0,
    took: response.took || 0,
    timedOut: response.timed_out || false,
    facets: response.aggregations ? Object.entries(response.aggregations).map(([field, agg]: [string, any]) => ({
      field,
      label: field,
      type: 'terms',
      buckets: agg.buckets?.map((b: any) => ({
        key: b.key,
        count: b.doc_count,
      })) || [],
      totalCount: agg.buckets?.reduce((sum: number, b: any) => sum + b.doc_count, 0) || 0,
      otherCount: agg.sum_other_doc_count || 0,
      missingCount: agg.doc_count_error || 0,
    })) || [] : [],
    suggestions: response.suggest ? Object.entries(response.suggest).flatMap(([_, suggestions]: [string, any]) =>
      suggestions.flatMap((s: any) => s.options.map((o: any) => ({
        text: o.text,
        score: o._score,
        freq: o._freq,
        highlighted: o.highlighted || o.text,
      })))
    ) : [],
    aggregations: response.aggregations || {},
    scrollId: response._scroll_id,
  };
}