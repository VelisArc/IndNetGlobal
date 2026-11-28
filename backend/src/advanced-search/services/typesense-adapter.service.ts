import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as TypesenseClient } from 'typesense';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';
import { SearchIndex } from '../entities/search-index.entity';

@Injectable()
export class TypesenseAdapterService implements SearchEngineAdapter, OnModuleInit {
  private readonly logger = new Logger(TypesenseAdapterService.name);
  private client: TypesenseClient;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const host = this.configService.get<string>('TYPESENSE_HOST') || 'localhost';
    const port = this.configService.get<string>('TYPESENSE_PORT') || '8108';
    const protocol = this.configService.get<string>('TYPESENSE_PROTOCOL') || 'http';
    const apiKey = this.configService.get<string>('TYPESENSE_API_KEY');

    if (!apiKey?.trim()) {
      this.logger.warn('Typesense is disabled; set TYPESENSE_API_KEY to enable it');
      return;
    }

    this.client = new TypesenseClient({
      nodes: [{ host, port: parseInt(port), protocol }],
      apiKey,
      connectionTimeoutSeconds: 10,
    });

    try {
      await this.client.health.retrieve();
      this.logger.log('Typesense connection established');
    } catch (error) {
      this.logger.warn(`Typesense connection failed: ${error.message}`);
    }
  }

  async search(index: SearchIndex, request: SearchAdapterRequest): Promise<SearchResult> {
    const startTime = Date.now();

    if (!this.client) {
      throw new ServiceUnavailableException('Typesense is not configured');
    }

    const collectionName = this.getCollectionName(index);

    try {
      const searchParams = this.buildTypesenseParams(request);
      const response = await this.client.collections(collectionName).documents().search(searchParams);

      const hits = response.hits || [];
      const totalHits = response.found || 0;

      const facets = this.extractFacets(response.facet_counts);
      const suggestions = await this.generateSuggestions(collectionName, request.q);
      const corrections = this.extractCorrections(response);
      const highlights = this.extractHighlights(hits);

      return {
        hits: hits.map(hit => ({
          id: (hit.document as Record<string, any>).id,
          score: hit.text_match || 1,
          ...hit.document,
          _highlights: hit.highlights,
        })),
        totalHits,
        tookMs: Date.now() - startTime,
        facets,
        suggestions,
        corrections,
        highlights,
      };
    } catch (error) {
      this.logger.error(`Typesense search failed: ${error.message}`);
      throw error;
    }
  }

  async indexDocuments(index: SearchIndex, documents: any[]): Promise<void> {
    if (!this.client) {
      throw new ServiceUnavailableException('Typesense is not configured');
    }

    const collectionName = this.getCollectionName(index);

    try {
      await this.client.collections(collectionName).documents().import(documents, { action: 'upsert' });
    } catch (error) {
      this.logger.error(`Typesense import documents failed: ${error.message}`);
      throw error;
    }
  }

  async deleteDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    if (!this.client) {
      throw new ServiceUnavailableException('Typesense is not configured');
    }

    const collectionName = this.getCollectionName(index);

    try {
      for (const id of documentIds) {
        await this.client.collections(collectionName).documents(id).delete();
      }
    } catch (error) {
      this.logger.error(`Typesense delete documents failed: ${error.message}`);
      throw error;
    }
  }

  async updateSettings(index: SearchIndex, settings: any): Promise<void> {
    if (!this.client) {
      throw new ServiceUnavailableException('Typesense is not configured');
    }

    const collectionName = this.getCollectionName(index);

    try {
      const collections = await this.client.collections().retrieve();
      const exists = collections.some(c => c.name === collectionName);

      if (!exists) {
        await this.client.collections().create(this.getDefaultSchema(index));
      }

      // Typesense settings are mostly defined at collection creation
      // Some can be updated via collection update
      if (settings.defaultSortingField) {
        // Would need to recreate collection with new schema
      }
    } catch (error) {
      this.logger.error(`Typesense update settings failed: ${error.message}`);
      throw error;
    }
  }

  async getStats(index: SearchIndex): Promise<any> {
    if (!this.client) {
      return {};
    }

    const collectionName = this.getCollectionName(index);

    try {
      const collection = await this.client.collections(collectionName).retrieve();
      return {
        documentCount: collection.num_documents,
        sizeInBytes: 0,
      };
    } catch (error) {
      this.logger.error(`Typesense get stats failed: ${error.message}`);
      return {};
    }
  }

  async healthCheck(index: SearchIndex): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      await this.client.health.retrieve();
      return true;
    } catch {
      return false;
    }
  }

  private getCollectionName(index: SearchIndex): string {
    return `indnet_${index.organizationId}_${index.name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  private buildTypesenseParams(request: SearchAdapterRequest): any {
    const params: any = {
      q: request.q || '*',
      query_by: request.searchFields?.join(',') || 'name,description,content,tags',
      per_page: request.limit || 20,
      page: request.page || 1,
    };

    if (request.filters) {
      const filterParts: string[] = [];
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          filterParts.push(`${field}:=[${value.map(v => `"${v}"`).join(',')}]`);
        } else if (typeof value === 'object' && value !== null) {
          const range = Object.entries(value)
            .map(([op, val]) => `${field}${this.typesenseRangeOp(op)}${val}`)
            .join(' && ');
          filterParts.push(range);
        } else {
          filterParts.push(`${field}:=${value}`);
        }
      }
      if (filterParts.length > 0) {
        params.filter_by = filterParts.join(' && ');
      }
    }

    if (request.facets) {
      params.facet_by = Object.keys(request.facets).join(',');
      params.max_facet_values = 20;
    }

    if (request.sort && request.sort.length > 0) {
      params.sort_by = request.sort.map(s => `${s.field}:${s.order || 'desc'}`).join(',');
    }

    if (request.highlight) {
      params.highlight_full_fields = request.attributesToHighlight?.join(',') || 'name,description,content';
      params.highlight_start_tag = '<mark>';
      params.highlight_end_tag = '</mark>';
    }

    if (request.typoTolerance !== undefined) {
      params.typo_tokens_threshold = request.typoTolerance ? 1 : 0;
    }

    if (request.vector) {
      params.vector_query = `embedding:(${request.vector.join(',')}, k: ${request.limit || 10})`;
    }

    return params;
  }

  private typesenseRangeOp(op: string): string {
    switch (op) {
      case 'gte': return ':>=';
      case 'lte': return ':<=';
      case 'gt': return ':>';
      case 'lt': return ':<';
      default: return ':';
    }
  }

  private extractFacets(facetCounts: any[]): Record<string, any> {
    const facets: Record<string, any> = {};
    if (!facetCounts) return facets;

    for (const facet of facetCounts) {
      facets[facet.field_name] = facet.counts.map((count: any) => ({
        value: count.value,
        count: count.count,
      }));
    }
    return facets;
  }

  private async generateSuggestions(collectionName: string, query: string): Promise<string[]> {
    if (!query || query.length < 2) return [];

    try {
      const response = await this.client.collections(collectionName).documents().search({
        q: query,
        query_by: 'name',
        per_page: 5,
        facet_by: 'name',
      });
      return response.facet_counts?.[0]?.counts?.map((c: any) => c.value).filter(Boolean) || [];
    } catch {
      return [];
    }
  }

  private extractCorrections(response: any): Record<string, string> {
    // Typesense doesn't return corrections directly
    return {};
  }

  private extractHighlights(hits: any[]): Record<string, any> {
    const highlights: Record<string, any> = {};
    for (const hit of hits) {
      if (hit.highlights) {
        highlights[hit.document.id] = hit.highlights.reduce((acc: any, h: any) => {
          acc[h.field] = h.snippet;
          return acc;
        }, {});
      }
    }
    return highlights;
  }

  private getDefaultSchema(index: SearchIndex): any {
    return {
      name: this.getCollectionName(index),
      fields: [
        { name: 'id', type: 'string', facet: false },
        { name: 'name', type: 'string', facet: true },
        { name: 'description', type: 'string', facet: false },
        { name: 'content', type: 'string', facet: false },
        { name: 'tags', type: 'string[]', facet: true },
        { name: 'category', type: 'string', facet: true },
        { name: 'createdAt', type: 'int64', facet: true },
        { name: 'updatedAt', type: 'int64', facet: true },
        { name: 'embedding', type: 'float[]', num_dim: 384, embed: false },
      ],
      default_sorting_field: 'createdAt',
    };
  }
}
