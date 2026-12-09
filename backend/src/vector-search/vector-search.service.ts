import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { VectorSearchEntity, VectorContentType } from './entities/vector-search.entity';
import { EmbeddingModelEntity, EmbeddingStatus } from './entities/embedding-model.entity';
import { VectorIndexEntity, IndexStatus } from './entities/vector-index.entity';
import { Organization } from '../iam/entities/organization.entity';
import { EmbeddingService } from './services/embedding.service';
import { VectorIndexService } from './services/vector-index.service';
import { SemanticSearchService } from './services/semantic-search.service';
import { HybridSearchService } from './services/hybrid-search.service';
import { QueryRewriteService } from './services/query-rewrite.service';
import { RerankingService } from './services/reranking.service';

export interface IndexDocumentRequest {
  organization_id: string;
  content_type: VectorContentType;
  entity_id: string;
  entity_type: string;
  content: string;
  metadata?: Record<string, any>;
  filters?: Record<string, any>;
  custom_fields?: Record<string, any>;
}

export interface BulkIndexRequest {
  documents: IndexDocumentRequest[];
  batchSize?: number;
}

export interface SearchRequest {
  query: string;
  organization_id: string;
  userId?: string;
  sessionId?: string;
  contentTypes?: VectorContentType[];
  topK?: number;
  similarityThreshold?: number;
  filters?: Record<string, any>;
  searchType?: 'semantic' | 'keyword' | 'hybrid';
  enableReranking?: boolean;
  enableQueryRewrite?: boolean;
  context?: Record<string, any>;
}

export interface SearchResponse {
  results: Array<{
    id: string;
    score: number;
    content: string;
    metadata: Record<string, any>;
    entity_id: string;
    entity_type: string;
    content_type: string;
    highlights?: string[];
    explanation?: string;
  }>;
  query: string;
  rewrittenQuery?: string;
  totalResults: number;
  searchTimeMs: number;
  analyticsId: string;
}

@Injectable()
export class VectorSearchService implements OnModuleInit {
  private readonly logger = new Logger(VectorSearchService.name);

  constructor(
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    @InjectRepository(EmbeddingModelEntity)
    private readonly embeddingModelRepo: Repository<EmbeddingModelEntity>,
    @InjectRepository(VectorIndexEntity)
    private readonly vectorIndexRepo: Repository<VectorIndexEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly configService: ConfigService,
    private readonly embeddingService: EmbeddingService,
    private readonly vectorIndexService: VectorIndexService,
    private readonly semanticSearchService: SemanticSearchService,
    private readonly hybridSearchService: HybridSearchService,
    private readonly queryRewriteService: QueryRewriteService,
    private readonly rerankingService: RerankingService,
  ) {}

  async onModuleInit() {
    try {
      await this.initializeDefaultIndexes();
      this.logger.log('VectorSearchService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async initializeDefaultIndexes() {
    const orgs = await this.orgRepo.find({ where: { status: EmbeddingStatus.ACTIVE } });

    for (const org of orgs) {
      const defaultModel = await this.embeddingModelRepo.findOne({
        where: { organizationId: org.id, isDefault: true, status: EmbeddingStatus.ACTIVE },
      });

      if (!defaultModel) continue;

      for (const contentType of Object.values(VectorContentType)) {
        const existing = await this.vectorIndexRepo.findOne({
          where: { organizationId: org.id, contentType, isDefault: true },
        });

        if (!existing) {
          await this.vectorIndexService.createIndex(org.id, {
            name: `Default ${contentType} Index`,
            contentType,
            embeddingModelId: defaultModel.id,
            isDefault: true,
            filterableFields: ['category', 'brand', 'status', 'tags'],
            sortableFields: ['created_at', 'updated_at', 'price', 'rating'],
          });
        }
      }
    }
  }

  async indexDocument(request: IndexDocumentRequest): Promise<VectorSearchEntity> {
    const embeddingResponse = await this.embeddingService.generateEmbeddings({
      texts: [request.content],
      organizationId: request.organization_id,
    });

    const embedding = embeddingResponse.embeddings[0];

    let vectorDoc = await this.vectorSearchRepo.findOne({
      where: {
        organization_id: request.organization_id,
        entity_id: request.entity_id,
        entity_type: request.entity_type,
        content_type: request.content_type,
      },
    });

    if (vectorDoc) {
      vectorDoc.content = request.content;
      vectorDoc.metadata = request.metadata || {};
      vectorDoc.filters = request.filters || {};
      vectorDoc.embedding = embedding;
      vectorDoc.embedding_model = embeddingResponse.model;
      vectorDoc.embedding_dimension = embedding.length;
      vectorDoc.custom_fields = request.custom_fields || {};
      vectorDoc.last_indexed_at = new Date();
      vectorDoc.is_active = true;
      vectorDoc.is_deleted = false;
    } else {
      vectorDoc = this.vectorSearchRepo.create({
        organization_id: request.organization_id,
        content_type: request.content_type,
        entity_id: request.entity_id,
        entity_type: request.entity_type,
        content: request.content,
        metadata: request.metadata || {},
        filters: request.filters || {},
        embedding,
        embedding_model: embeddingResponse.model,
        embedding_dimension: embedding.length,
        custom_fields: request.custom_fields || {},
        is_active: true,
        is_deleted: false,
        last_indexed_at: new Date(),
      });
    }

    const saved = await this.vectorSearchRepo.save(vectorDoc);

    const defaultIndex = await this.vectorIndexService.getDefaultIndex(
      request.organization_id,
      request.content_type,
    );

    if (defaultIndex && defaultIndex.status === 'ready') {
      await this.vectorIndexService.addVectors(defaultIndex.id, [saved]);
    }

    return saved;
  }

  async bulkIndexDocuments(request: BulkIndexRequest): Promise<VectorSearchEntity[]> {
    const batchSize = request.batchSize || 100;
    const results: VectorSearchEntity[] = [];

    for (let i = 0; i < request.documents.length; i += batchSize) {
      const batch = request.documents.slice(i, i + batchSize);
      const texts = batch.map(d => d.content);

      const embeddingResponse = await this.embeddingService.generateEmbeddings({
        texts,
        organizationId: batch[0].organization_id,
      });

      const vectorDocs: VectorSearchEntity[] = [];

      for (let j = 0; j < batch.length; j++) {
        const doc = batch[j];
        const embedding = embeddingResponse.embeddings[j];

        let vectorDoc = await this.vectorSearchRepo.findOne({
          where: {
            organization_id: doc.organization_id,
            entity_id: doc.entity_id,
            entity_type: doc.entity_type,
            content_type: doc.content_type,
          },
        });

        if (vectorDoc) {
          vectorDoc.content = doc.content;
          vectorDoc.metadata = doc.metadata || {};
          vectorDoc.filters = doc.filters || {};
          vectorDoc.embedding = embedding;
          vectorDoc.embedding_model = embeddingResponse.model;
          vectorDoc.embedding_dimension = embedding.length;
          vectorDoc.custom_fields = doc.custom_fields || {};
          vectorDoc.last_indexed_at = new Date();
          vectorDoc.is_active = true;
          vectorDoc.is_deleted = false;
        } else {
          vectorDoc = this.vectorSearchRepo.create({
            organization_id: doc.organization_id,
            content_type: doc.content_type,
            entity_id: doc.entity_id,
            entity_type: doc.entity_type,
            content: doc.content,
            metadata: doc.metadata || {},
            filters: doc.filters || {},
            embedding,
            embedding_model: embeddingResponse.model,
            embedding_dimension: embedding.length,
            custom_fields: doc.custom_fields || {},
            is_active: true,
            is_deleted: false,
            last_indexed_at: new Date(),
          });
        }

        vectorDocs.push(vectorDoc);
      }

      const saved = await this.vectorSearchRepo.save(vectorDocs);
      results.push(...saved);

      const contentTypes = [...new Set(batch.map(d => d.content_type))];
      for (const content_type of contentTypes) {
        const defaultIndex = await this.vectorIndexService.getDefaultIndex(
          batch[0].organization_id,
          content_type,
        );
        if (defaultIndex && defaultIndex.status === 'ready') {
          const typeDocs = saved.filter(d => d.content_type === content_type);
          await this.vectorIndexService.addVectors(defaultIndex.id, typeDocs);
        }
      }
    }

    return results;
  }

  async deleteDocument(
    organization_id: string,
    entity_id: string,
    entity_type: string,
    content_type: VectorContentType,
  ): Promise<void> {
    const vectorDoc = await this.vectorSearchRepo.findOne({
      where: { organization_id, entity_id, entity_type, content_type },
    });

    if (!vectorDoc) return;

    vectorDoc.is_deleted = true;
    vectorDoc.is_active = false;
    await this.vectorSearchRepo.save(vectorDoc);

    const defaultIndex = await this.vectorIndexService.getDefaultIndex(organization_id, content_type);
    if (defaultIndex && defaultIndex.status === 'ready') {
      await this.vectorIndexService.removeVectors(defaultIndex.id, [vectorDoc.id]);
    }
  }

  async search(request: SearchRequest): Promise<SearchResponse> {
    if (request.searchType === 'hybrid') {
      const hybridResponse = await this.hybridSearchService.search({
        query: request.query,
        organizationId: request.organization_id,
        userId: request.userId,
        sessionId: request.sessionId,
        contentTypes: request.contentTypes,
        topK: request.topK,
        vectorWeight: 0.7,
        keywordWeight: 0.3,
        similarityThreshold: request.similarityThreshold,
        filters: request.filters,
        enableReranking: request.enableReranking,
        context: request.context,
      });

      return {
        results: hybridResponse.results.map(r => ({
          id: r.id,
          score: r.fusedScore,
          content: r.content,
          metadata: r.metadata,
          entity_id: r.entityId,
          entity_type: r.entityType,
          content_type: r.contentType,
          matchedTerms: r.matchedTerms,
          explanation: `Vector: ${r.vectorScore.toFixed(4)}, Keyword: ${r.keywordScore.toFixed(4)}, Fused: ${r.fusedScore.toFixed(4)}`,
        })),
        query: request.query,
        totalResults: hybridResponse.totalResults,
        searchTimeMs: hybridResponse.searchTimeMs,
        analyticsId: '',
      };
    }

    const semanticResponse = await this.semanticSearchService.search({
      query: request.query,
      organizationId: request.organization_id,
      userId: request.userId,
      sessionId: request.sessionId,
      contentTypes: request.contentTypes,
      topK: request.topK,
      similarityThreshold: request.similarityThreshold,
      filters: request.filters,
      enableReranking: request.enableReranking,
      enableQueryRewrite: request.enableQueryRewrite,
      context: request.context,
    });

    return {
      results: semanticResponse.results.map((r) => ({
        id: r.id,
        score: r.score,
        content: r.content,
        metadata: r.metadata,
        entity_id: r.entityId,
        entity_type: r.entityType,
        content_type: r.contentType,
        highlights: r.highlights,
        explanation: r.explanation,
      })),
      query: request.query,
      rewrittenQuery: semanticResponse.rewrittenQuery,
      totalResults: semanticResponse.totalResults,
      searchTimeMs: semanticResponse.searchTimeMs,
      analyticsId: semanticResponse.analyticsId,
    };
  }

  async findSimilar(
    organization_id: string,
    entity_id: string,
    entity_type: string,
    content_type: VectorContentType,
    topK: number = 10,
  ): Promise<SearchResponse> {
    const response = await this.semanticSearchService.findSimilar({
      entityId: entity_id,
      entityType: entity_type,
      organizationId: organization_id,
      contentType: content_type,
      topK,
    });

    return {
      results: response.results.map((r) => ({
        id: r.id,
        score: r.score,
        content: r.content,
        metadata: r.metadata,
        entity_id: r.entityId,
        entity_type: r.entityType,
        content_type: r.contentType,
        highlights: r.highlights,
        explanation: r.explanation,
      })),
      query: response.query,
      totalResults: response.totalResults,
      searchTimeMs: response.searchTimeMs,
      analyticsId: response.analyticsId,
    };
  }

  async getSearchSuggestions(organization_id: string, partialQuery: string, limit: number = 10): Promise<string[]> {
    return this.semanticSearchService.getSearchSuggestions(organization_id, partialQuery, limit);
  }

  async getPopularSearches(organization_id: string, timeRangeHours: number = 24, limit: number = 20) {
    return this.semanticSearchService.getPopularSearches(organization_id, timeRangeHours, limit);
  }

  async recordClick(analyticsId: string, resultIndex: number, resultId: string): Promise<void> {
    return this.semanticSearchService.recordClick(analyticsId, resultIndex, resultId);
  }

  async recordConversion(analyticsId: string): Promise<void> {
    return this.semanticSearchService.recordConversion(analyticsId);
  }

  async recordFeedback(analyticsId: string, feedback: Record<string, any>): Promise<void> {
    return this.semanticSearchService.recordFeedback(analyticsId, feedback);
  }

  async getIndexedCount(organization_id: string, content_type?: VectorContentType): Promise<number> {
    const where: any = { organization_id, is_active: true, is_deleted: false };
    if (content_type) where.content_type = content_type;
    return this.vectorSearchRepo.count({ where });
  }

  async reindexContentType(organization_id: string, content_type: VectorContentType): Promise<void> {
    const defaultIndex = await this.vectorIndexService.getDefaultIndex(organization_id, content_type);
    if (!defaultIndex) throw new Error('No default index for content type');

    await this.vectorIndexService.buildIndex(defaultIndex.id, { forceRebuild: true });
  }

  async healthCheck(): Promise<{
    healthy: boolean;
    models: Array<{ name: string; healthy: boolean; latencyMs?: number }>;
    indexes: Array<{ name: string; status: string; vectorCount: number }>;
  }> {
    const models = await this.embeddingModelRepo.find({ where: { status: EmbeddingStatus.ACTIVE } });
    const modelHealth = await Promise.all(
      models.map(async m => {
        const health = await this.embeddingService.healthCheck(m.id);
        return { name: m.name, ...health };
      }),
    );

    const indexes = await this.vectorIndexRepo.find({ where: { status: IndexStatus.READY } });
    const indexHealth = indexes.map(i => ({
      name: i.name,
      status: i.status,
      vectorCount: i.vectorCount,
    }));

    const allHealthy = modelHealth.every(m => m.healthy);

    return {
      healthy: allHealthy,
      models: modelHealth,
      indexes: indexHealth,
    };
  }
}