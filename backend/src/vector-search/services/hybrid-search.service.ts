import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { VectorIndexService, SearchResult } from './vector-index.service';
import { EmbeddingService } from './embedding.service';
import { SemanticSearchService, SemanticSearchRequest } from './semantic-search.service';
import { VectorSearchEntity, VectorContentType } from '../entities/vector-search.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface HybridSearchRequest {
  query: string;
  organizationId: string;
  userId?: string;
  sessionId?: string;
  contentTypes?: VectorContentType[];
  topK?: number;
  vectorWeight?: number;
  keywordWeight?: number;
  similarityThreshold?: number;
  filters?: Record<string, any>;
  enableReranking?: boolean;
  context?: Record<string, any>;
}

export interface HybridSearchResponse {
  results: HybridSearchResult[];
  query: string;
  totalResults: number;
  searchTimeMs: number;
  vectorSearchTimeMs: number;
  keywordSearchTimeMs: number;
  fusionTimeMs: number;
}

export interface HybridSearchResult extends SearchResult {
  vectorScore: number;
  keywordScore: number;
  fusedScore: number;
  matchedTerms: string[];
}

export interface KeywordSearchOptions {
  query: string;
  organizationId: string;
  contentTypes: VectorContentType[];
  topK: number;
  filters?: Record<string, any>;
}

@Injectable()
export class HybridSearchService {
  private readonly logger = new Logger(HybridSearchService.name);

  constructor(
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly dataSource: DataSource,
    private readonly vectorIndexService: VectorIndexService,
    private readonly embeddingService: EmbeddingService,
    private readonly semanticSearchService: SemanticSearchService,
  ) {}

  async search(request: HybridSearchRequest): Promise<HybridSearchResponse> {
    const startTime = Date.now();
    const vectorWeight = request.vectorWeight ?? 0.7;
    const keywordWeight = request.keywordWeight ?? 0.3;

    const vectorStart = Date.now();
    const semanticRequest: SemanticSearchRequest = {
      query: request.query,
      organizationId: request.organizationId,
      userId: request.userId,
      sessionId: request.sessionId,
      contentTypes: request.contentTypes,
      topK: request.topK || 20,
      similarityThreshold: request.similarityThreshold,
      filters: request.filters,
      enableReranking: false,
      context: request.context,
    };

    const semanticResponse = await this.semanticSearchService.search(semanticRequest);
    const vectorSearchTimeMs = Date.now() - vectorStart;

    const keywordStart = Date.now();
    const keywordResults = await this.keywordSearch({
      query: request.query,
      organizationId: request.organizationId,
      contentTypes: request.contentTypes || [VectorContentType.PRODUCT, VectorContentType.DOCUMENT],
      topK: request.topK || 20,
      filters: request.filters,
    });
    const keywordSearchTimeMs = Date.now() - keywordStart;

    const fusionStart = Date.now();
    const fusedResults = this.fuseResults(
      semanticResponse.results,
      keywordResults,
      vectorWeight,
      keywordWeight,
    );
    const fusionTimeMs = Date.now() - fusionStart;

    const searchTimeMs = Date.now() - startTime;

    return {
      results: fusedResults.slice(0, request.topK || 20),
      query: request.query,
      totalResults: fusedResults.length,
      searchTimeMs,
      vectorSearchTimeMs,
      keywordSearchTimeMs,
      fusionTimeMs,
    };
  }

  private async keywordSearch(options: KeywordSearchOptions): Promise<HybridSearchResult[]> {
    const results: HybridSearchResult[] = [];

    for (const contentType of options.contentTypes) {
      const tableName = this.getTableName(contentType);
      if (!tableName) continue;

      let query = `
        SELECT 
          id, entity_id, entity_type, content, metadata,
          ts_rank_cd(to_tsvector('english', content), plainto_tsquery('english', $1)) as score
        FROM ${tableName}
        WHERE to_tsvector('english', content) @@ plainto_tsquery('english', $1)
      `;

      const params = [options.query];

      if (options.filters) {
        const filterConditions = Object.entries(options.filters).map(([key, value]) => {
          if (Array.isArray(value)) {
            return `metadata->>'${key}' IN (${value.map(v => `'${v}'`).join(',')})`;
          }
          return `metadata->>'${key}' = '${value}'`;
        });
        if (filterConditions.length > 0) {
          query += ` AND ${filterConditions.join(' AND ')}`;
        }
      }

      query += ` ORDER BY score DESC LIMIT ${options.topK}`;

      const rows = await this.dataSource.query(query, params);

      for (const row of rows) {
        const matchedTerms = this.extractMatchedTerms(row.content, options.query);
        results.push({
          id: row.id,
          score: parseFloat(row.score),
          vectorScore: 0,
          keywordScore: parseFloat(row.score),
          fusedScore: 0,
          content: row.content,
          metadata: row.metadata,
          entityId: row.entity_id,
          entityType: row.entity_type,
          contentType,
          matchedTerms,
        });
      }
    }

    return results;
  }

  private getTableName(contentType: VectorContentType): string | null {
    const tableMap: Record<VectorContentType, string> = {
      [VectorContentType.PRODUCT]: 'products',
      [VectorContentType.DOCUMENT]: 'documents',
      [VectorContentType.KNOWLEDGE_BASE]: 'knowledge_base_articles',
      [VectorContentType.CHAT_MESSAGE]: 'chat_messages',
      [VectorContentType.SUPPLIER_PROFILE]: 'supplier_profiles',
      [VectorContentType.CATALOG_ITEM]: 'catalog_items',
      [VectorContentType.WORKFLOW_DEFINITION]: 'workflow_definitions',
      [VectorContentType.CONTRACT]: 'contracts',
      [VectorContentType.RFQ]: 'rfqs',
      [VectorContentType.PURCHASE_ORDER]: 'purchase_orders',
      [VectorContentType.INVENTORY_ITEM]: 'inventory_items',
      [VectorContentType.SHIPMENT]: 'shipments',
      [VectorContentType.QUALITY_REPORT]: 'quality_reports',
      [VectorContentType.COMPLIANCE_DOC]: 'compliance_documents',
      [VectorContentType.FINANCIAL_DOC]: 'financial_documents',
      [VectorContentType.CUSTOM]: 'custom_documents',
    };
    return tableMap[contentType] || null;
  }

  private extractMatchedTerms(content: string, query: string): string[] {
    const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
    const contentLower = content.toLowerCase();
    return queryTerms.filter(term => contentLower.includes(term));
  }

  private fuseResults(
    vectorResults: SearchResult[],
    keywordResults: HybridSearchResult[],
    vectorWeight: number,
    keywordWeight: number,
  ): HybridSearchResult[] {
    const resultMap = new Map<string, HybridSearchResult>();

    for (const result of vectorResults) {
      const key = `${result.entityType}:${result.entityId}`;
      resultMap.set(key, {
        ...result,
        vectorScore: result.score,
        keywordScore: 0,
        fusedScore: result.score * vectorWeight,
        matchedTerms: [],
      });
    }

    for (const result of keywordResults) {
      const key = `${result.entityType}:${result.entityId}`;
      const existing = resultMap.get(key);
      if (existing) {
        existing.keywordScore = result.keywordScore;
        existing.fusedScore = existing.vectorScore * vectorWeight + result.keywordScore * keywordWeight;
        existing.matchedTerms = [...new Set([...existing.matchedTerms, ...result.matchedTerms])];
      } else {
        resultMap.set(key, {
          ...result,
          vectorScore: 0,
          fusedScore: result.keywordScore * keywordWeight,
        });
      }
    }

    return Array.from(resultMap.values())
      .sort((a, b) => b.fusedScore - a.fusedScore);
  }

  async reciprocalRankFusion(
    vectorResults: SearchResult[],
    keywordResults: HybridSearchResult[],
    k: number = 60,
  ): Promise<HybridSearchResult[]> {
    const resultMap = new Map<string, HybridSearchResult>();

    vectorResults.forEach((result, index) => {
      const key = `${result.entityType}:${result.entityId}`;
      resultMap.set(key, {
        ...result,
        vectorScore: result.score,
        keywordScore: 0,
        fusedScore: 1 / (k + index + 1),
        matchedTerms: [],
      });
    });

    keywordResults.forEach((result, index) => {
      const key = `${result.entityType}:${result.entityId}`;
      const existing = resultMap.get(key);
      const rrfScore = 1 / (k + index + 1);
      if (existing) {
        existing.keywordScore = result.keywordScore;
        existing.fusedScore += rrfScore;
        existing.matchedTerms = [...new Set([...existing.matchedTerms, ...result.matchedTerms])];
      } else {
        resultMap.set(key, {
          ...result,
          vectorScore: 0,
          fusedScore: rrfScore,
        });
      }
    });

    return Array.from(resultMap.values())
      .sort((a, b) => b.fusedScore - a.fusedScore);
  }

  async multiStageSearch(
    request: HybridSearchRequest,
    stages: {
      stage: 'vector' | 'keyword' | 'hybrid';
      topK: number;
      weight?: number;
    }[],
  ): Promise<HybridSearchResponse> {
    let candidateResults: HybridSearchResult[] = [];

    for (const stage of stages) {
      if (stage.stage === 'vector') {
        const response = await this.semanticSearchService.search({
          ...request,
          topK: stage.topK,
          enableReranking: false,
        });
        candidateResults = response.results.map(r => ({
          ...r,
          vectorScore: r.score,
          keywordScore: 0,
          fusedScore: r.score * (stage.weight || 1),
          matchedTerms: [],
        }));
      } else if (stage.stage === 'keyword') {
        const keywordResults = await this.keywordSearch({
          query: request.query,
          organizationId: request.organizationId,
          contentTypes: request.contentTypes || [VectorContentType.PRODUCT, VectorContentType.DOCUMENT],
          topK: stage.topK,
          filters: request.filters,
        });
        candidateResults = this.mergeCandidates(candidateResults, keywordResults, stage.weight || 1, 'keyword');
      } else if (stage.stage === 'hybrid') {
        const hybridResponse = await this.search({
          ...request,
          topK: stage.topK,
        });
        candidateResults = this.mergeCandidates(candidateResults, hybridResponse.results, stage.weight || 1, 'hybrid');
      }
    }

    return {
      results: candidateResults.slice(0, request.topK || 20),
      query: request.query,
      totalResults: candidateResults.length,
      searchTimeMs: 0,
      vectorSearchTimeMs: 0,
      keywordSearchTimeMs: 0,
      fusionTimeMs: 0,
    };
  }

  private mergeCandidates(
    existing: HybridSearchResult[],
    newResults: HybridSearchResult[],
    weight: number,
    source: 'keyword' | 'hybrid',
  ): HybridSearchResult[] {
    const resultMap = new Map<string, HybridSearchResult>();

    for (const result of existing) {
      const key = `${result.entityType}:${result.entityId}`;
      resultMap.set(key, { ...result });
    }

    for (const result of newResults) {
      const key = `${result.entityType}:${result.entityId}`;
      const existingResult = resultMap.get(key);
      if (existingResult) {
        if (source === 'keyword') {
          existingResult.keywordScore = Math.max(existingResult.keywordScore, result.keywordScore);
        }
        existingResult.fusedScore += result.fusedScore * weight;
        existingResult.matchedTerms = [...new Set([...existingResult.matchedTerms, ...result.matchedTerms])];
      } else {
        resultMap.set(key, { ...result, fusedScore: result.fusedScore * weight });
      }
    }

    return Array.from(resultMap.values()).sort((a, b) => b.fusedScore - a.fusedScore);
  }
}