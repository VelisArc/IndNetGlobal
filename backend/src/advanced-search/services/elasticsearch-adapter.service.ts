import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@elastic/elasticsearch';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';
import { SearchIndex } from '../entities/search-index.entity';

@Injectable()
export class ElasticsearchAdapterService implements SearchEngineAdapter, OnModuleInit {
  private readonly logger = new Logger(ElasticsearchAdapterService.name);
  private client: Client;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const node = this.configService.get<string>('ELASTICSEARCH_NODE') || 'http://localhost:9200';
    const username = this.configService.get<string>('ELASTICSEARCH_USERNAME');
    const password = this.configService.get<string>('ELASTICSEARCH_PASSWORD');

    this.client = new Client({
      node,
      auth: username && password ? { username, password } : undefined,
      maxRetries: 3,
      requestTimeout: 30000,
    });

    try {
      await this.client.ping();
      this.logger.log('Elasticsearch connection established');
    } catch (error) {
      this.logger.warn(`Elasticsearch connection failed: ${error.message}`);
    }
  }

  async search(index: SearchIndex, request: SearchAdapterRequest): Promise<SearchResult> {
    const startTime = Date.now();

    if (!this.client) {
      throw new Error('Elasticsearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      const query = this.buildElasticsearchQuery(request);
      const response = await this.client.search({
        index: indexName,
        body: query,
        size: request.limit || 20,
        from: ((request.page || 1) - 1) * (request.limit || 20),
      });

      const hits = response.hits?.hits || [];
      const totalHits = typeof response.hits?.total === 'number'
        ? response.hits.total
        : response.hits?.total?.value || 0;

      const facets = this.extractFacets(response.aggregations);
      const suggestions = await this.generateSuggestions(indexName, request.q);
      const corrections = this.extractCorrections(response);
      const highlights = this.extractHighlights(hits);

      return {
        hits: hits.map(hit => ({
          id: hit._id,
          score: hit._score,
          ...(hit._source as Record<string, any> || {}),
          highlights: hit.highlight,
        })),
        totalHits,
        tookMs: Date.now() - startTime,
        facets,
        suggestions,
        corrections,
        highlights,
      };
    } catch (error) {
      this.logger.error(`Elasticsearch search failed: ${error.message}`);
      throw error;
    }
  }

  async indexDocuments(index: SearchIndex, documents: any[]): Promise<void> {
    if (!this.client) {
      throw new Error('Elasticsearch client not initialized');
    }

    const indexName = this.getIndexName(index);
    const body = documents.flatMap(doc => [
      { index: { _index: indexName, _id: doc.id } },
      doc,
    ]);

    try {
      const response = await this.client.bulk({ body, refresh: true });
      if (response.errors) {
        this.logger.error('Bulk indexing errors:', JSON.stringify(response.items.filter(i => i.index?.error), null, 2));
      }
    } catch (error) {
      this.logger.error(`Elasticsearch bulk index failed: ${error.message}`);
      throw error;
    }
  }

  async deleteDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    if (!this.client) {
      throw new Error('Elasticsearch client not initialized');
    }

    const indexName = this.getIndexName(index);
    const body = documentIds.flatMap(id => [
      { delete: { _index: indexName, _id: id } },
    ]);

    try {
      await this.client.bulk({ body, refresh: true });
    } catch (error) {
      this.logger.error(`Elasticsearch bulk delete failed: ${error.message}`);
      throw error;
    }
  }

  async updateSettings(index: SearchIndex, settings: any): Promise<void> {
    if (!this.client) {
      throw new Error('Elasticsearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      const exists = await this.client.indices.exists({ index: indexName });
      if (!exists) {
        await this.client.indices.create({
          index: indexName,
          body: {
            settings: settings.index || {},
            mappings: settings.mappings || this.getDefaultMappings(index),
          },
        } as any);
      } else {
        await this.client.indices.putSettings({
          index: indexName,
          body: settings.index || {},
        });
      }
    } catch (error) {
      this.logger.error(`Elasticsearch update settings failed: ${error.message}`);
      throw error;
    }
  }

  async getStats(index: SearchIndex): Promise<any> {
    if (!this.client) {
      return {};
    }

    const indexName = this.getIndexName(index);

    try {
      const stats = await this.client.indices.stats({ index: indexName });
      const count = await this.client.count({ index: indexName });

      return {
        documentCount: count.count,
        sizeInBytes: stats.indices?.[indexName]?.total?.store?.size_in_bytes || 0,
        shards: stats.indices?.[indexName]?.shards || {},
      };
    } catch (error) {
      this.logger.error(`Elasticsearch get stats failed: ${error.message}`);
      return {};
    }
  }

  async healthCheck(index: SearchIndex): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      await this.client.ping();
      return true;
    } catch {
      return false;
    }
  }

  private getIndexName(index: SearchIndex): string {
    return `indnet_${index.organizationId}_${index.name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  private buildElasticsearchQuery(request: SearchAdapterRequest): any {
    const must: any[] = [];
    const filter: any[] = [];
    const should: any[] = [];

    // Main query
    if (request.q) {
      if (request.type === 'semantic' && request.vector) {
        must.push({
          script_score: {
            query: { match_all: {} },
            script: {
              source: "cosineSimilarity(params.query_vector, 'embedding') + 1.0",
              params: { query_vector: request.vector },
            },
          },
        });
      } else {
        must.push({
          multi_match: {
            query: request.q,
            fields: request.searchFields || ['name^3', 'description^2', 'content', 'tags'],
            type: 'best_fields',
            fuzziness: 'AUTO',
            operator: 'or',
          },
        });
      }
    } else {
      must.push({ match_all: {} });
    }

    // Filters
    if (request.filters) {
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          filter.push({ terms: { [field]: value } });
        } else if (typeof value === 'object' && value !== null) {
          // Range filters
          filter.push({ range: { [field]: value } });
        } else {
          filter.push({ term: { [field]: value } });
        }
      }
    }

    // Facets
    const aggs: any = {};
    if (request.facets) {
      for (const [field, config] of Object.entries(request.facets)) {
        aggs[field] = {
          terms: { field: `${field}.keyword`, size: config.size || 20 },
          aggs: config.subFacets || {},
        };
      }
    }

    // Sorting
    const sort: any[] = [];
    if (request.sort && request.sort.length > 0) {
      for (const s of request.sort) {
        sort.push({ [s.field]: { order: s.order || 'desc' } });
      }
    } else if (request.q) {
      sort.push({ _score: 'desc' });
    }

    return {
      query: {
        bool: {
          must: must.length > 0 ? must : [{ match_all: {} }],
          filter,
          should,
          minimum_should_match: should.length > 0 ? 1 : 0,
        },
      },
      aggs: Object.keys(aggs).length > 0 ? aggs : undefined,
      sort: sort.length > 0 ? sort : undefined,
      highlight: request.highlight ? {
        fields: {
          '*': { fragment_size: 150, number_of_fragments: 3 },
        },
        pre_tags: ['<mark>'],
        post_tags: ['</mark>'],
      } : undefined,
      suggest: request.q ? {
        text: request.q,
        suggestions: {
          phrase: {
            field: 'suggest',
            size: 5,
            gram_size: 3,
            direct_generator: [{
              field: 'suggest',
              suggest_mode: 'always',
              min_word_length: 2,
            }],
          },
        },
      } : undefined,
    };
  }

  private extractFacets(aggregations: any): Record<string, any> {
    const facets: Record<string, any> = {};
    if (!aggregations) return facets;

    for (const [key, value] of Object.entries(aggregations)) {
      if (value && typeof value === 'object' && 'buckets' in value) {
        facets[key] = (value as any).buckets.map((bucket: any) => ({
          value: bucket.key,
          count: bucket.doc_count,
          subFacets: this.extractFacets(bucket),
        }));
      }
    }
    return facets;
  }

  private async generateSuggestions(indexName: string, query: string): Promise<string[]> {
    if (!query || query.length < 2) return [];

    try {
      const response = await this.client.search({
        index: indexName,
        body: {
          suggest: {
            text: query,
            suggestions: {
              phrase: {
                field: 'suggest',
                size: 5,
                gram_size: 3,
                direct_generator: [{
                  field: 'suggest',
                  suggest_mode: 'always',
                  min_word_length: 2,
                }],
              },
            },
          },
        },
      } as any);

      const suggestions: any = (response as any).suggest?.suggestions?.[0]?.options;
      return (Array.isArray(suggestions) ? suggestions : suggestions ? [suggestions] : []).map((option: any) => option.text);
    } catch {
      return [];
    }
  }

  private extractCorrections(response: any): Record<string, string> {
    const corrections: Record<string, string> = {};
    if ((response as any).suggest?.suggestions) {
      for (const suggestion of (response as any).suggest.suggestions) {
        if (suggestion.options.length > 0 && suggestion.options[0].text !== suggestion.text) {
          corrections[suggestion.text] = suggestion.options[0].text;
        }
      }
    }
    return corrections;
  }

  private extractHighlights(hits: any[]): Record<string, any> {
    const highlights: Record<string, any> = {};
    for (const hit of hits) {
      if (hit.highlight) {
        highlights[hit._id] = hit.highlight;
      }
    }
    return highlights;
  }

  private getDefaultMappings(index: SearchIndex): any {
    return {
      properties: {
        id: { type: 'keyword' },
        name: { type: 'text', analyzer: 'standard', fields: { keyword: { type: 'keyword' } } },
        description: { type: 'text', analyzer: 'standard' },
        content: { type: 'text', analyzer: 'standard' },
        tags: { type: 'keyword' },
        category: { type: 'keyword' },
        createdAt: { type: 'date' },
        updatedAt: { type: 'date' },
        suggest: { type: 'completion', analyzer: 'simple' },
        embedding: { type: 'dense_vector', dims: 384, index: true, similarity: 'cosine' },
      },
    };
  }
}
