import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as OpenSearchClient } from '@opensearch-project/opensearch';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';
import { SearchIndex } from '../entities/search-index.entity';

@Injectable()
export class OpenSearchAdapterService implements SearchEngineAdapter, OnModuleInit {
  private readonly logger = new Logger(OpenSearchAdapterService.name);
  private client: OpenSearchClient;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const node = this.configService.get<string>('OPENSEARCH_NODE') || 'https://localhost:9200';
    const username = this.configService.get<string>('OPENSEARCH_USERNAME');
    const password = this.configService.get<string>('OPENSEARCH_PASSWORD');
    const caCert = this.configService.get<string>('OPENSEARCH_CA_CERT');

    const config: any = {
      node,
      maxRetries: 3,
      requestTimeout: 30000,
    };

    if (username && password) {
      config.auth = { username, password };
    }

    if (caCert) {
      config.ssl = { ca: caCert, rejectUnauthorized: false };
    }

    this.client = new OpenSearchClient(config);

    try {
      await this.client.ping();
      this.logger.log('OpenSearch connection established');
    } catch (error) {
      this.logger.warn(`OpenSearch connection failed: ${error.message}`);
    }
  }

  async search(index: SearchIndex, request: SearchAdapterRequest): Promise<SearchResult> {
    const startTime = Date.now();

    if (!this.client) {
      throw new Error('OpenSearch client not initialized');
    }

    const indexName = this.getIndexName(index);

    try {
      const query = this.buildOpenSearchQuery(request);
      const response = await this.client.search({
        index: indexName,
        body: query,
        size: request.limit || 20,
        from: ((request.page || 1) - 1) * (request.limit || 20),
      });

      const hits = response.body.hits?.hits || [];
      const totalHits = typeof response.body.hits?.total === 'number'
        ? response.body.hits.total
        : response.body.hits?.total?.value || 0;

      const facets = this.extractFacets(response.body.aggregations);
      const suggestions = await this.generateSuggestions(indexName, request.q);
      const corrections = this.extractCorrections(response.body);
      const highlights = this.extractHighlights(hits);

      return {
        hits: hits.map(hit => ({
          id: hit._id,
          score: hit._score,
          ...hit._source,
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
      this.logger.error(`OpenSearch search failed: ${error.message}`);
      throw error;
    }
  }

  async indexDocuments(index: SearchIndex, documents: any[]): Promise<void> {
    if (!this.client) {
      throw new Error('OpenSearch client not initialized');
    }

    const indexName = this.getIndexName(index);
    const body = documents.flatMap(doc => [
      { index: { _index: indexName, _id: doc.id } },
      doc,
    ]);

    try {
      const response = await this.client.bulk({ body, refresh: true });
      if (response.body.errors) {
        this.logger.error('Bulk indexing errors:', JSON.stringify(response.body.items.filter((i: any) => i.index?.error), null, 2));
      }
    } catch (error) {
      this.logger.error(`OpenSearch bulk index failed: ${error.message}`);
      throw error;
    }
  }

  async deleteDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    if (!this.client) {
      throw new Error('OpenSearch client not initialized');
    }

    const indexName = this.getIndexName(index);
    const body = documentIds.flatMap(id => [
      { delete: { _index: indexName, _id: id } },
    ]);

    try {
      await this.client.bulk({ body, refresh: true });
    } catch (error) {
      this.logger.error(`OpenSearch bulk delete failed: ${error.message}`);
      throw error;
    }
  }

  async updateSettings(index: SearchIndex, settings: any): Promise<void> {
    if (!this.client) {
      throw new Error('OpenSearch client not initialized');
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
        });
      } else {
        await this.client.indices.putSettings({
          index: indexName,
          body: settings.index || {},
        });
      }
    } catch (error) {
      this.logger.error(`OpenSearch update settings failed: ${error.message}`);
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
        documentCount: count.body.count,
        sizeInBytes: stats.body.indices?.[indexName]?.total?.store?.size_in_bytes || 0,
        shards: stats.body.indices?.[indexName]?.shards || {},
      };
    } catch (error) {
      this.logger.error(`OpenSearch get stats failed: ${error.message}`);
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

  private buildOpenSearchQuery(request: SearchAdapterRequest): any {
    const must: any[] = [];
    const filter: any[] = [];
    const should: any[] = [];

    if (request.q) {
      if (request.type === 'semantic' && request.vector) {
        must.push({
          knn: {
            embedding: {
              vector: request.vector,
              k: request.limit || 10,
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

    if (request.filters) {
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          filter.push({ terms: { [field]: value } });
        } else if (typeof value === 'object' && value !== null) {
          filter.push({ range: { [field]: value } });
        } else {
          filter.push({ term: { [field]: value } });
        }
      }
    }

    const aggs: any = {};
    if (request.facets) {
      for (const [field, config] of Object.entries(request.facets)) {
        aggs[field] = {
          terms: { field: `${field}.keyword`, size: config.size || 20 },
          aggs: config.subFacets || {},
        };
      }
    }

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

      const suggestions: any = (response as any).body?.suggest?.suggestions?.[0]?.options;
      return (Array.isArray(suggestions) ? suggestions : suggestions ? [suggestions] : []).map((option: any) => option.text);
    } catch {
      return [];
    }
  }

  private extractCorrections(response: any): Record<string, string> {
    const corrections: Record<string, string> = {};
    if (response.suggest?.suggestions) {
      for (const suggestion of (response as any).suggest.suggestions) {
        const options = Array.isArray(suggestion.options) ? suggestion.options : suggestion.options ? [suggestion.options] : [];
        if (options.length > 0 && options[0].text !== suggestion.text) {
          corrections[suggestion.text] = options[0].text;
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
        embedding: { type: 'knn_vector', dimension: 384, method: { name: 'hnsw', space_type: 'cosinesimil', engine: 'nmslib' } },
      },
    };
  }
}
