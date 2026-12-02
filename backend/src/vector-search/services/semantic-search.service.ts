import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmbeddingService } from './embedding.service';
import { VectorIndexService, SearchOptions } from './vector-index.service';
import { QueryRewriteService } from './query-rewrite.service';
import { RerankingService } from './reranking.service';
import { VectorSearchEntity, VectorContentType } from '../entities/vector-search.entity';
import { SearchAnalyticsEntity, SearchType, SearchSource } from '../entities/search-analytics.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface SemanticSearchRequest {
  query: string;
  organizationId: string;
  userId?: string;
  sessionId?: string;
  contentTypes?: VectorContentType[];
  topK?: number;
  similarityThreshold?: number;
  filters?: Record<string, any>;
  searchType?: SearchType;
  source?: SearchSource;
  indexId?: string;
  enableReranking?: boolean;
  enableQueryRewrite?: boolean;
  context?: Record<string, any>;
}

export interface SemanticSearchResponse {
  results: SearchResult[];
  query: string;
  rewrittenQuery?: string;
  totalResults: number;
  searchTimeMs: number;
  embeddingTimeMs: number;
  searchLatencyMs: number;
  rerankTimeMs?: number;
  analyticsId: string;
}

export interface SearchResult {
  id: string;
  score: number;
  content: string;
  metadata: Record<string, any>;
  entityId: string;
  entityType: string;
  contentType: string;
  highlights?: string[];
  explanation?: string;
}

export interface SimilaritySearchRequest {
  entityId: string;
  entityType: string;
  organizationId: string;
  contentType: VectorContentType;
  topK?: number;
  similarityThreshold?: number;
  excludeSelf?: boolean;
}

@Injectable()
export class SemanticSearchService {
  private readonly logger = new Logger(SemanticSearchService.name);

  constructor(
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    @InjectRepository(SearchAnalyticsEntity)
    private readonly analyticsRepo: Repository<SearchAnalyticsEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly embeddingService: EmbeddingService,
    private readonly vectorIndexService: VectorIndexService,
    private readonly queryRewriteService: QueryRewriteService,
    private readonly rerankingService: RerankingService,
  ) {}

  async search(request: SemanticSearchRequest): Promise<SemanticSearchResponse> {
    const startTime = Date.now();
    let embeddingTimeMs = 0;
    let searchLatencyMs = 0;
    let rerankTimeMs = 0;
    let rewrittenQuery = request.query;

    try {
      let finalQuery = request.query;
      let searchType = request.searchType || SearchType.SEMANTIC;

      if (request.enableQueryRewrite && this.queryRewriteService) {
        const rewriteStart = Date.now();
        const rewriteResult = await this.queryRewriteService.rewriteQuery(request.query, request.context);
        rewrittenQuery = rewriteResult.rewrittenQuery;
        finalQuery = rewrittenQuery;
        this.logger.debug(`Query rewritten in ${Date.now() - rewriteStart}ms: "${request.query}" -> "${rewrittenQuery}"`);
      }

      const embeddingStart = Date.now();
      const embeddingResponse = await this.embeddingService.generateEmbeddings({
        texts: [finalQuery],
        organizationId: request.organization_id,
        userId: request.userId,
      });
      embeddingTimeMs = Date.now() - embeddingStart;

      const queryVector = embeddingResponse.embeddings[0];

      let indexId = request.indexId;
      if (!indexId && request.contentTypes && request.contentTypes.length > 0) {
        const defaultIndex = await this.vectorIndexService.getDefaultIndex(
          request.organization_id,
          request.contentTypes[0],
        );
        if (defaultIndex) indexId = defaultIndex.id;
      }

      if (!indexId) {
        throw new Error('No search index available for the specified content types');
      }

      const searchStart = Date.now();
      const searchOptions: SearchOptions = {
        indexId,
        queryVector,
        topK: request.topK || 20,
        similarityThreshold: request.similarityThreshold || 0.7,
        filters: request.filters,
      };

      const vectorResults = await this.vectorIndexService.search(searchOptions);
      searchLatencyMs = Date.now() - searchStart;

      let results = vectorResults.map(r => ({
        id: r.id,
        score: r.score,
        content: r.content,
        metadata: r.metadata,
        entityId: r.entityId,
        entityType: r.entityType,
        contentType: r.contentType,
      }));

      if (request.enableReranking && this.rerankingService && results.length > 0) {
        const rerankStart = Date.now();
        results = await this.rerankingService.rerank(request.query, results, request.context);
        rerankTimeMs = Date.now() - rerankStart;
      }

      if (request.contentTypes && request.contentTypes.length > 1) {
        for (const contentType of request.contentTypes.slice(1)) {
          const typeIndex = await this.vectorIndexService.getDefaultIndex(request.organization_id, contentType);
          if (typeIndex) {
            const typeResults = await this.vectorIndexService.search({
              ...searchOptions,
              indexId: typeIndex.id,
            });
            results.push(...typeResults.map(r => ({
              id: r.id,
              score: r.score,
              content: r.content,
              metadata: r.metadata,
              entityId: r.entityId,
              entityType: r.entityType,
              contentType: r.contentType,
            })));
          }
        }
        results.sort((a, b) => b.score - a.score);
        results = results.slice(0, request.topK || 20);
      }

      const searchTimeMs = Date.now() - startTime;

      const analytics = await this.recordAnalytics({
        organizationId: request.organization_id,
        userId: request.userId,
        sessionId: request.sessionId,
        query: request.query,
        searchType,
        source: request.source || SearchSource.UI_SEARCH,
        indexId,
        topK: request.topK || 10,
        similarityThreshold: request.similarityThreshold || 0.7,
        filters: request.filters,
        resultsCount: results.length,
        topScore: results[0]?.score || 0,
        avgScore: results.reduce((sum, r) => sum + r.score, 0) / (results.length || 1),
        latencyMs: searchTimeMs,
        embeddingLatencyMs: embeddingTimeMs,
        searchLatencyMs,
        rerankLatencyMs: rerankTimeMs,
        context: request.context,
        isTestQuery: false,
      });

      return {
        results: results.slice(0, request.topK || 20),
        query: request.query,
        rewrittenQuery: rewrittenQuery !== request.query ? rewrittenQuery : undefined,
        totalResults: results.length,
        searchTimeMs,
        embeddingTimeMs,
        searchLatencyMs,
        rerankTimeMs: rerankTimeMs > 0 ? rerankTimeMs : undefined,
        analyticsId: analytics.id,
      };
    } catch (error) {
      this.logger.error('Semantic search failed:', error);
      throw error;
    }
  }

  async findSimilar(request: SimilaritySearchRequest): Promise<SemanticSearchResponse> {
    const vectorDoc = await this.vectorSearchRepo.findOne({
      where: {
        organizationId: request.organization_id,
        entityId: request.entityId,
        entityType: request.entityType,
        contentType: request.contentType,
        isActive: true,
        isDeleted: false,
      },
    });

    if (!vectorDoc || !vectorDoc.embedding) {
      throw new Error('Source document not found or not indexed');
    }

    const index = await this.vectorIndexService.getDefaultIndex(request.organization_id, request.contentType);
    if (!index) {
      throw new Error('No index available for content type');
    }

    const results = await this.vectorIndexService.search({
      indexId: index.id,
      queryVector: vectorDoc.embedding,
      topK: (request.topK || 10) + (request.excludeSelf ? 1 : 0),
      similarityThreshold: request.similarityThreshold || 0.7,
    });

    let filteredResults = results;
    if (request.excludeSelf) {
      filteredResults = results.filter(r => r.entityId !== request.entityId);
    }

    return {
      results: filteredResults.slice(0, request.topK || 10).map(r => ({
        id: r.id,
        score: r.score,
        content: r.content,
        metadata: r.metadata,
        entityId: r.entityId,
        entityType: r.entityType,
        contentType: r.contentType,
      })),
      query: `Similar to ${request.entityType}:${request.entityId}`,
      totalResults: filteredResults.length,
      searchTimeMs: 0,
      embeddingTimeMs: 0,
      searchLatencyMs: 0,
      analyticsId: '',
    };
  }

  async multiIndexSearch(
    organizationId: string,
    query: string,
    contentTypes: VectorContentType[],
    options: {
      topK?: number;
      similarityThreshold?: number;
      filters?: Record<string, any>;
      userId?: string;
      sessionId?: string;
      source?: SearchSource;
    } = {},
  ): Promise<SemanticSearchResponse> {
    const allResults: SearchResult[] = [];

    for (const contentType of contentTypes) {
      const index = await this.vectorIndexService.getDefaultIndex(organizationId, contentType);
      if (!index) continue;

      const response = await this.search({
        query,
        organizationId,
        userId: options.userId,
        sessionId: options.sessionId,
        contentTypes: [contentType],
        topK: options.topK || 10,
        similarityThreshold: options.similarityThreshold,
        filters: options.filters,
        source: options.source,
        indexId: index.id,
      });

      allResults.push(...response.results);
    }

    allResults.sort((a, b) => b.score - a.score);

    return {
      results: allResults.slice(0, options.topK || 20),
      query,
      totalResults: allResults.length,
      searchTimeMs: 0,
      embeddingTimeMs: 0,
      searchLatencyMs: 0,
      analyticsId: '',
    };
  }

  async getSearchSuggestions(
    organizationId: string,
    partialQuery: string,
    limit: number = 10,
  ): Promise<string[]> {
    const suggestions = await this.analyticsRepo
      .createQueryBuilder('a')
      .select('DISTINCT a.query')
      .where('a.organization_id = :organizationId', { organizationId })
      .andWhere('a.query ILIKE :partial', { partial: `${partialQuery}%` })
      .andWhere('a.hadClick = true')
      .orderBy('a.createdAt', 'DESC')
      .limit(limit)
      .getRawMany();

    return suggestions.map(s => s.query);
  }

  async getPopularSearches(
    organizationId: string,
    timeRangeHours: number = 24,
    limit: number = 20,
  ): Promise<{ query: string; count: number; avgScore: number }[]> {
    const since = new Date(Date.now() - timeRangeHours * 60 * 60 * 1000);

    const results = await this.analyticsRepo
      .createQueryBuilder('a')
      .select('a.query, COUNT(*) as count, AVG(a.topScore) as avgScore')
      .where('a.organization_id = :organizationId', { organizationId })
      .andWhere('a.createdAt >= :since', { since })
      .andWhere('a.isTestQuery = false')
      .groupBy('a.query')
      .orderBy('count', 'DESC')
      .limit(limit)
      .getRawMany();

    return results.map(r => ({
      query: r.query,
      count: parseInt(r.count),
      avgScore: parseFloat(r.avgScore),
    }));
  }

  async recordClick(analyticsId: string, resultIndex: number, resultId: string): Promise<void> {
    await this.analyticsRepo.update(analyticsId, {
      hadClick: true,
      clickedResultIndex: resultIndex,
      clickedResults: () => `COALESCE(clicked_results, '[]'::jsonb) || '${JSON.stringify([resultId])}'::jsonb`,
    });
  }

  async recordConversion(analyticsId: string): Promise<void> {
    await this.analyticsRepo.update(analyticsId, { hadConversion: true });
  }

  async recordFeedback(analyticsId: string, feedback: Record<string, any>): Promise<void> {
    await this.analyticsRepo.update(analyticsId, { userFeedback: feedback });
  }

  private async recordAnalytics(data: Partial<SearchAnalyticsEntity> & {
    organizationId: string;
    query: string;
    searchType: SearchType;
    source: SearchSource;
    topK: number;
    similarityThreshold: number;
    resultsCount: number;
    topScore: number;
    avgScore: number;
    latencyMs: number;
    embeddingLatencyMs: number;
    searchLatencyMs: number;
    rerankLatencyMs: number;
  }): Promise<SearchAnalyticsEntity> {
    const crypto = require('crypto');
    const queryHash = crypto.createHash('sha256').update(data.query).digest('hex').substring(0, 64);

    const analytics = this.analyticsRepo.create({
      ...data,
      queryHash,
    });

    return this.analyticsRepo.save(analytics);
  }
}