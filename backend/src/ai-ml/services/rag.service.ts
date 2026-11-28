import {
  Injectable,
  Logger,
  BadRequestException,
  ServiceUnavailableException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { RAGChunk, ChunkStatus, ChunkSourceType, RAGCollectionConfig, RAGIngestionRequest, RAGSearchRequest, RAGSearchResult } from '../entities/rag-chunk.entity';
import { EmbeddingService } from './embedding.service';
import { LLMService } from './llm.service';
import { EmbeddingModel, EmbeddingSourceType } from '../entities/embedding.entity';
import { MessageRole } from '../entities/llm-conversation.entity';
import * as crypto from 'crypto';

interface TextSplitter {
  splitText(text: string, chunkSize: number, chunkOverlap: number): string[];
}

function toEmbeddingSourceType(sourceType: ChunkSourceType): EmbeddingSourceType {
  return sourceType as unknown as EmbeddingSourceType;
}

@Injectable()
export class RAGService {
  private readonly logger = new Logger(RAGService.name);
  private readonly defaultChunkSize = 1000;
  private readonly defaultChunkOverlap = 200;
  private collections: Map<string, RAGCollectionConfig> = new Map();

  constructor(
    @InjectRepository(RAGChunk)
    private readonly chunkRepo: Repository<RAGChunk>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly embeddingService: EmbeddingService,
    private readonly llmService: LLMService,
  ) {}

  private getTextSplitter(): TextSplitter {
    return {
      splitText(text: string, chunkSize: number, chunkOverlap: number): string[] {
        const chunks: string[] = [];
        let start = 0;
        const length = text.length;

        while (start < length) {
          let end = Math.min(start + chunkSize, length);

          // Try to break at sentence boundary
          if (end < length) {
            const lastPeriod = text.lastIndexOf('. ', end);
            const lastNewline = text.lastIndexOf('\n', end);
            const breakPoint = Math.max(lastPeriod, lastNewline);
            if (breakPoint > start + chunkSize * 0.5) {
              end = breakPoint + 1;
            }
          }

          chunks.push(text.slice(start, end).trim());
          start = end - chunkOverlap;
          if (start < 0) start = 0;
        }

        return chunks.filter(c => c.length > 0);
      },
    };
  }

  async createCollection(config: RAGCollectionConfig): Promise<RAGCollectionConfig> {
    const collectionName = config.name.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const fullConfig: RAGCollectionConfig = {
      name: collectionName,
      description: config.description,
      organization_id: config.organization_id,
      chunk_size: config.chunk_size || this.defaultChunkSize,
      chunk_overlap: config.chunk_overlap || this.defaultChunkOverlap,
      embedding_model: config.embedding_model || 'text-embedding-3-small',
      enabled: config.enabled !== false,
    };

    this.collections.set(`${config.organization_id}:${collectionName}`, fullConfig);
    return fullConfig;
  }

  async getCollection(organizationId: string, collectionName: string): Promise<RAGCollectionConfig | null> {
    return this.collections.get(`${organizationId}:${collectionName}`) || null;
  }

  async listCollections(organizationId: string): Promise<RAGCollectionConfig[]> {
    const prefix = `${organizationId}:`;
    return Array.from(this.collections.entries())
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value);
  }

  async deleteCollection(organizationId: string, collectionName: string): Promise<void> {
    const key = `${organizationId}:${collectionName}`;
    this.collections.delete(key);

    // Delete all chunks in this collection
    await this.chunkRepo
      .createQueryBuilder()
      .delete()
      .where('organization_id = :orgId', { orgId: organizationId })
      .andWhere('collection_name = :name', { name: collectionName })
      .execute();
  }

  async ingestDocument(request: RAGIngestionRequest): Promise<RAGChunk[]> {
    const collection = await this.getCollection(request.organization_id, request.collection_name);
    if (!collection) {
      throw new NotFoundException(`Collection '${request.collection_name}' not found`);
    }

    if (!collection.enabled) {
      throw new BadRequestException(`Collection '${request.collection_name}' is disabled`);
    }

    const splitter = this.getTextSplitter();
    const chunks = splitter.splitText(
      request.content,
      collection.chunk_size,
      collection.chunk_overlap,
    );

    const results: RAGChunk[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkContent = chunks[i];
      const tokenCount = this.estimateTokens(chunkContent);

      const chunk = this.chunkRepo.create({
        organization_id: request.organization_id,
        collection_name: request.collection_name,
        source_type: request.source_type,
        source_id: request.source_id,
        source_url: request.source_url,
        chunk_index: i,
        total_chunks: chunks.length,
        content: chunkContent,
        token_count: tokenCount,
        character_count: chunkContent.length,
        metadata: request.metadata || {},
        status: ChunkStatus.PENDING,
      });

      const saved = await this.chunkRepo.save(chunk);
      results.push(saved);
    }

    // Process embeddings asynchronously
    this.processChunksEmbeddings(request.organization_id, request.collection_name, results.map(r => r.id))
      .catch(err => this.logger.error(`Failed to process embeddings: ${err.message}`));

    return results;
  }

  private async processChunksEmbeddings(
    organizationId: string,
    collectionName: string,
    chunkIds: string[],
  ): Promise<void> {
    const chunks = await this.chunkRepo.findByIds(chunkIds);
    const collection = await this.getCollection(organizationId, collectionName);
    if (!collection) return;

    const texts = chunks.map(c => c.content);
    const sourceType = chunks[0]?.source_type || ChunkSourceType.CUSTOM;

    try {
      await this.embeddingService.generateEmbeddings(organizationId, {
        organization_id: organizationId,
        source_type: toEmbeddingSourceType(sourceType),
        items: chunks.map(c => ({
          source_id: c.id,
          content: c.content,
          metadata: { ...c.metadata, chunk_index: c.chunk_index, collection_name: collectionName },
        })),
        model: collection.embedding_model as any,
      });

      // Update chunk status
      for (const chunk of chunks) {
        chunk.status = ChunkStatus.COMPLETED;
        chunk.processed_at = new Date();
        await this.chunkRepo.save(chunk);
      }
    } catch (error) {
      this.logger.error(`Embedding generation failed for collection ${collectionName}: ${error.message}`);
      for (const chunk of chunks) {
        chunk.status = ChunkStatus.FAILED;
        chunk.error_message = error.message;
        await this.chunkRepo.save(chunk);
      }
    }
  }

  async search(request: RAGSearchRequest): Promise<RAGSearchResult[]> {
    const collection = await this.getCollection(request.organization_id, request.collection_name);
    if (!collection) {
      throw new NotFoundException(`Collection '${request.collection_name}' not found`);
    }

    const topK = request.top_k || 5;
    const threshold = request.threshold || 0.7;

    // Use embedding service for semantic search
    const embeddingResults = await this.embeddingService.semanticSearch({
      organization_id: request.organization_id,
      query: request.query,
      source_types: [toEmbeddingSourceType(request.source_type || ChunkSourceType.CUSTOM)],
      model: collection.embedding_model as any,
      limit: topK * 3, // Get more for filtering
      threshold: 0, // We'll filter by our threshold
      filters: { collection_name: request.collection_name, ...request.filters },
    });

    // Filter by collection and threshold
    const results: RAGSearchResult[] = embeddingResults
      .filter(r => r.embedding.metadata?.collection_name === request.collection_name)
      .filter(r => r.similarity >= threshold)
      .slice(0, topK)
      .map(r => ({
        chunk: r.embedding as unknown as RAGChunk,
        score: r.similarity,
        content: r.embedding.content_preview || '',
        metadata: r.embedding.metadata,
      }));

    return results;
  }

  async generateAnswer(
    organizationId: string,
    collectionName: string,
    query: string,
    options: {
      top_k?: number;
      threshold?: number;
      temperature?: number;
      max_tokens?: number;
      system_prompt?: string;
      include_citations?: boolean;
    } = {},
  ): Promise<{
    answer: string;
    citations: Array<{ chunk_id: string; content: string; score: number }>;
    usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  }> {
    const searchResults = await this.search({
      organization_id: organizationId,
      collection_name: collectionName,
      query,
      top_k: options.top_k || 5,
      threshold: options.threshold || 0.7,
    });

    if (searchResults.length === 0) {
      return {
        answer: 'I could not find relevant information to answer your question.',
        citations: [],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      };
    }

    // Build context from search results
    const context = searchResults
      .map((r, i) => `[${i + 1}] ${r.content}`)
      .join('\n\n');

    const systemPrompt = options.system_prompt || `You are a helpful assistant. Answer the question using only the provided context. If the context doesn't contain enough information, say so. ${options.include_citations ? 'Cite sources using [1], [2], etc.' : ''}`;

    const response = await this.llmService.chatCompletion({
      organization_id: organizationId,
      user_id: 'system', // Will be overridden by actual user in controller
      messages: [
        { role: MessageRole.SYSTEM, content: systemPrompt },
        { role: MessageRole.USER, content: `Context:\n${context}\n\nQuestion: ${query}` },
      ],
      temperature: options.temperature ?? 0.3,
      max_tokens: options.max_tokens ?? 1000,
    });

    const citations = searchResults.map((r, i) => ({
      chunk_id: r.chunk.id,
      content: r.content.slice(0, 200),
      score: r.score,
    }));

    return {
      answer: response.message.content,
      citations,
      usage: response.usage,
    };
  }

  async deleteDocument(organizationId: string, collectionName: string, sourceId: string): Promise<number> {
    const result = await this.chunkRepo
      .createQueryBuilder()
      .delete()
      .where('organization_id = :orgId', { orgId: organizationId })
      .andWhere('collection_name = :name', { name: collectionName })
      .andWhere('source_id = :sourceId', { sourceId })
      .execute();

    // Also delete embeddings
    await this.embeddingService.deleteEmbeddings(organizationId, toEmbeddingSourceType(ChunkSourceType.CUSTOM), [sourceId]);

    return result.affected || 0;
  }

  async getCollectionStats(organizationId: string, collectionName: string): Promise<{
    total_chunks: number;
    total_tokens: number;
    completed_chunks: number;
    pending_chunks: number;
    failed_chunks: number;
    by_source_type: Record<string, number>;
    estimated_storage_mb: number;
  }> {
    const chunks = await this.chunkRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId })
      .andWhere('c.collection_name = :name', { name: collectionName })
      .getMany();

    const stats = {
      total_chunks: chunks.length,
      total_tokens: 0,
      completed_chunks: 0,
      pending_chunks: 0,
      failed_chunks: 0,
      by_source_type: {} as Record<string, number>,
      estimated_storage_mb: 0,
    };

    for (const chunk of chunks) {
      stats.total_tokens += chunk.token_count;
      stats.by_source_type[chunk.source_type] = (stats.by_source_type[chunk.source_type] || 0) + 1;

      switch (chunk.status) {
        case ChunkStatus.COMPLETED:
          stats.completed_chunks++;
          break;
        case ChunkStatus.PENDING:
        case ChunkStatus.PROCESSING:
          stats.pending_chunks++;
          break;
        case ChunkStatus.FAILED:
          stats.failed_chunks++;
          break;
      }
    }

    // Estimate storage: content + metadata + embeddings
    stats.estimated_storage_mb = Math.round((stats.total_tokens * 4 + chunks.reduce((sum, c) => sum + c.character_count, 0)) / (1024 * 1024) * 100) / 100;

    return stats;
  }

  async reindexCollection(organizationId: string, collectionName: string): Promise<{ reindexed: number; failed: number }> {
    const collection = await this.getCollection(organizationId, collectionName);
    if (!collection) {
      throw new NotFoundException(`Collection '${collectionName}' not found`);
    }

    const chunks = await this.chunkRepo.find({
      where: { organization_id: organizationId, collection_name: collectionName },
    });

    let reindexed = 0;
    let failed = 0;

    for (const chunk of chunks) {
      try {
        chunk.status = ChunkStatus.PROCESSING;
        await this.chunkRepo.save(chunk);

        await this.embeddingService.generateEmbeddings(organizationId, {
          organization_id: organizationId,
          source_type: toEmbeddingSourceType(chunk.source_type),
          items: [{
            source_id: chunk.id,
            content: chunk.content,
            metadata: chunk.metadata,
          }],
          model: collection.embedding_model as any,
        });

        chunk.status = ChunkStatus.COMPLETED;
        chunk.processed_at = new Date();
        await this.chunkRepo.save(chunk);
        reindexed++;
      } catch (error) {
        chunk.status = ChunkStatus.FAILED;
        chunk.error_message = error.message;
        await this.chunkRepo.save(chunk);
        failed++;
      }
    }

    return { reindexed, failed };
  }

  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token for English
    return Math.ceil(text.length / 4);
  }

  async hybridSearch(
    organizationId: string,
    collectionName: string,
    query: string,
    options: {
      top_k?: number;
      semantic_weight?: number;
      keyword_weight?: number;
      filters?: Record<string, any>;
    } = {},
  ): Promise<RAGSearchResult[]> {
    // Semantic search
    const semanticResults = await this.search({
      organization_id: organizationId,
      collection_name: collectionName,
      query,
      top_k: (options.top_k || 10) * 2,
      threshold: 0,
      filters: options.filters,
    });

    // Keyword search (simple text matching)
    const keywordResults = await this.chunkRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId })
      .andWhere('c.collection_name = :name', { name: collectionName })
      .andWhere('c.content ILIKE :query', { query: `%${query}%` })
      .andWhere('c.status = :status', { status: ChunkStatus.COMPLETED })
      .limit(options.top_k || 10)
      .getMany();

    // Combine and score
    const semanticWeight = options.semantic_weight ?? 0.7;
    const keywordWeight = options.keyword_weight ?? 0.3;

    const combined = new Map<string, { chunk: RAGChunk; semanticScore: number; keywordScore: number }>();

    for (const r of semanticResults) {
      combined.set(r.chunk.id, { chunk: r.chunk, semanticScore: r.score, keywordScore: 0 });
    }

    for (const chunk of keywordResults) {
      const existing = combined.get(chunk.id);
      if (existing) {
        existing.keywordScore = 1.0;
      } else {
        combined.set(chunk.id, { chunk, semanticScore: 0, keywordScore: 1.0 });
      }
    }

    const results = Array.from(combined.values())
      .map(item => ({
        chunk: item.chunk,
        score: item.semanticScore * semanticWeight + item.keywordScore * keywordWeight,
        content: item.chunk.content.slice(0, 500),
        metadata: item.chunk.metadata,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, options.top_k || 10);

    return results;
  }
}
