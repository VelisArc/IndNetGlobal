export interface SearchResult {
  hits: any[];
  totalHits: number;
  tookMs: number;
  facets: Record<string, any>;
  suggestions: string[];
  corrections: Record<string, string>;
  highlights: Record<string, any>;
}

export interface SearchEngineAdapter {
  search(index: SearchIndexEntity, request: SearchAdapterRequest): Promise<SearchResult>;
  indexDocuments(index: SearchIndexEntity, documents: any[]): Promise<void>;
  deleteDocuments(index: SearchIndexEntity, documentIds: string[]): Promise<void>;
  updateSettings(index: SearchIndexEntity, settings: any): Promise<void>;
  getStats(index: SearchIndexEntity): Promise<any>;
  healthCheck(index: SearchIndexEntity): Promise<boolean>;
}

export type SearchIndex = SearchIndexEntity;

export interface SearchAdapterRequest {
  q: string;
  type?: 'keyword' | 'semantic' | 'hybrid' | string;
  vector?: number[];
  filters?: Record<string, any>;
  facets?: Record<string, { size?: number; subFacets?: Record<string, any> }>;
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>;
  page?: number;
  limit?: number;
  highlight?: boolean;
  searchFields?: string[];
  attributesToHighlight?: string[];
  attributesToRetrieve?: string[];
  useCache?: boolean;
  indexId?: string;
  typoTolerance?: boolean;
  context?: Record<string, any>;
}

import type { SearchIndex as SearchIndexEntity } from '../entities/search-index.entity';
