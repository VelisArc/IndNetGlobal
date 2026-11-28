import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Meilisearch } from 'meilisearch';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';
import { SearchIndex } from '../entities/search-index.entity';

@Injectable()
export class MeilisearchAdapterService implements SearchEngineAdapter, OnModuleInit {
  private readonly logger = new Logger(MeilisearchAdapterService.name);
  private client: Meilisearch;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const host = this.configService.get<string>('MEILISEARCH_HOST') || 'http://localhost:7700';
    const apiKey = this.configService.get<string>('MEILISEARCH_API_KEY');

    this.client = new Meilisearch({ host, apiKey });

    try {
      await this.client.getVersion();
      this.logger.log('Meilisearch connection established');
    } catch (error) {
      this.logger.warn(`Meilisearch connection failed: ${error.message}`);
    }
  }

  async search(index: SearchIndex, request: SearchAdapterRequest): Promise<SearchResult> {
    const startTime = Date.now();

    if (!this.client) {
      throw new Error('Meilisearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      const searchParams = this.buildMeilisearchParams(request);
      const response = await this.client.index(indexName).search(searchParams);

      const hits = response.hits || [];
      const totalHits = response.estimatedTotalHits || 0;

      const facets = this.extractFacets(response.facetDistribution);
      const suggestions = await this.generateSuggestions(indexName, request.q);
      const corrections = this.extractCorrections(response);
      const highlights = this.extractHighlights(hits);

      return {
        hits: hits.map(hit => ({
          id: hit.id,
          score: hit._rankingScore || 1,
          ...hit,
          _formatted: hit._formatted,
        })),
        totalHits,
        tookMs: Date.now() - startTime,
        facets,
        suggestions,
        corrections,
        highlights,
      };
    } catch (error) {
      this.logger.error(`Meilisearch search failed: ${error.message}`);
      throw error;
    }
  }

  async indexDocuments(index: SearchIndex, documents: any[]): Promise<void> {
    if (!this.client) {
      throw new Error('Meilisearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      await this.client.index(indexName).addDocuments(documents, { primaryKey: 'id' });
    } catch (error) {
      this.logger.error(`Meilisearch add documents failed: ${error.message}`);
      throw error;
    }
  }

  async deleteDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    if (!this.client) {
      throw new Error('Meilisearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      await this.client.index(indexName).deleteDocuments(documentIds);
    } catch (error) {
      this.logger.error(`Meilisearch delete documents failed: ${error.message}`);
      throw error;
    }
  }

  async updateSettings(index: SearchIndex, settings: any): Promise<void> {
    if (!this.client) {
      throw new Error('Meilisearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      const indexes = await this.client.getIndexes();
      const exists = indexes.results.some(i => i.uid === indexName);

      if (!exists) {
        await this.client.createIndex(indexName, { primaryKey: 'id' });
      }

      if (settings.searchableAttributes) {
        await this.client.index(indexName).updateSearchableAttributes(settings.searchableAttributes);
      }
      if (settings.filterableAttributes) {
        await this.client.index(indexName).updateFilterableAttributes(settings.filterableAttributes);
      }
      if (settings.sortableAttributes) {
        await this.client.index(indexName).updateSortableAttributes(settings.sortableAttributes);
      }
      if (settings.rankingRules) {
        await this.client.index(indexName).updateRankingRules(settings.rankingRules);
      }
      if (settings.stopWords) {
        await this.client.index(indexName).updateStopWords(settings.stopWords);
      }
      if (settings.synonyms) {
        await this.client.index(indexName).updateSynonyms(settings.synonyms);
      }
      if (settings.typoTolerance) {
        await this.client.index(indexName).updateTypoTolerance(settings.typoTolerance);
      }
      if (settings.pagination) {
        await this.client.index(indexName).updatePagination(settings.pagination);
      }
    } catch (error) {
      this.logger.error(`Meilisearch update settings failed: ${error.message}`);
      throw error;
    }
  }

  async getStats(index: SearchIndex): Promise<any> {
    if (!this.client) {
      return {};
    }

    const indexName = this.getIndexName(index);

    try {
      const stats = await this.client.index(indexName).getStats();
      return {
        documentCount: stats.numberOfDocuments,
        sizeInBytes: 0,
        isIndexing: stats.isIndexing,
      };
    } catch (error) {
      this.logger.error(`Meilisearch get stats failed: ${error.message}`);
      return {};
    }
  }

  async healthCheck(index: SearchIndex): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      await this.client.getVersion();
      return true;
    } catch {
      return false;
    }
  }

  private getIndexName(index: SearchIndex): string {
    return `indnet_${index.organizationId}_${index.name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  private buildMeilisearchParams(request: SearchAdapterRequest): any {
    const params: any = {
      q: request.q || '',
      limit: request.limit || 20,
      offset: ((request.page || 1) - 1) * (request.limit || 20),
    };

    if (request.filters) {
      const filterParts: string[] = [];
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          filterParts.push(`${field}: [${value.map(v => `"${v}"`).join(', ')}]`);
        } else if (typeof value === 'object' && value !== null) {
          // Range filters
          const range = Object.entries(value)
            .map(([op, val]) => this.meilisearchRangeOp(op, val))
            .join(' AND ');
          filterParts.push(`${field} ${range}`);
        } else {
          filterParts.push(`${field} = "${value}"`);
        }
      }
      if (filterParts.length > 0) {
        params.filter = filterParts.join(' AND ');
      }
    }

    if (request.facets) {
      params.facets = Object.keys(request.facets);
    }

    if (request.sort && request.sort.length > 0) {
      params.sort = request.sort.map(s => `${s.field}:${s.order || 'desc'}`);
    }

    if (request.attributesToHighlight) {
      params.attributesToHighlight = request.attributesToHighlight;
    }

    if (request.attributesToRetrieve) {
      params.attributesToRetrieve = request.attributesToRetrieve;
    }

    return params;
  }

  private meilisearchRangeOp(op: string, value: any): string {
    switch (op) {
      case 'gte': return `>= ${value}`;
      case 'lte': return `<= ${value}`;
      case 'gt': return `> ${value}`;
      case 'lt': return `< ${value}`;
      default: return `= ${value}`;
    }
  }

  private extractFacets(facetDistribution: any): Record<string, any> {
    const facets: Record<string, any> = {};
    if (!facetDistribution) return facets;

    for (const [key, value] of Object.entries(facetDistribution)) {
      facets[key] = Object.entries(value as Record<string, number>).map(([val, count]) => ({
        value: val,
        count,
      }));
    }
    return facets;
  }

  private async generateSuggestions(indexName: string, query: string): Promise<string[]> {
    // Meilisearch doesn't have built-in autocomplete, but we can use search with empty query
    if (!query || query.length < 2) return [];

    try {
      const response = await this.client.index(indexName).search(query, {
        limit: 5,
        attributesToRetrieve: ['id', 'name'],
      });
      return response.hits.map((hit: any) => hit.name).filter(Boolean);
    } catch {
      return [];
    }
  }

  private extractCorrections(response: any): Record<string, string> {
    const corrections: Record<string, string> = {};
    if (response.query !== response.processingTimeMs) {
      // Meilisearch doesn't return corrections directly
      // Could implement custom typo tolerance logic
    }
    return corrections;
  }

  private extractHighlights(hits: any[]): Record<string, any> {
    const highlights: Record<string, any> = {};
    for (const hit of hits) {
      if (hit._formatted) {
        highlights[hit.id] = hit._formatted;
      }
    }
    return highlights;
  }
}
