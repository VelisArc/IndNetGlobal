import {
  Injectable,
  Logger,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Embedding, EmbeddingSourceType, EmbeddingModel, EmbeddingBatchRequest, SemanticSearchRequest, EmbeddingSearchResult } from '../entities/embedding.entity';
import * as crypto from 'crypto';

interface EmbeddingProvider {
  name: string;
  generateEmbeddings(texts: string[], model: EmbeddingModel): Promise<number[][]>;
  getDimensions(model: EmbeddingModel): number;
  estimateCost(tokens: number, model: EmbeddingModel): number;
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private providers: Map<string, EmbeddingProvider> = new Map();
  private defaultModel = EmbeddingModel.TEXT_EMBEDDING_3_SMALL;
  private batchSize = 100;

  constructor(
    @InjectRepository(Embedding)
    private readonly embeddingRepo: Repository<Embedding>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    // OpenAI Provider
    this.providers.set('openai', {
      name: 'openai',
      async generateEmbeddings(texts: string[], model: EmbeddingModel) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error('OPENAI_API_KEY not configured');

        const response = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            input: texts,
            model: model,
            encoding_format: 'float',
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
        }

        const data = await response.json();
        return data.data.map((item: any) => item.embedding);
      },
      getDimensions(model: EmbeddingModel) {
        const dims: Record<EmbeddingModel, number> = {
          [EmbeddingModel.TEXT_EMBEDDING_3_SMALL]: 1536,
          [EmbeddingModel.TEXT_EMBEDDING_3_LARGE]: 3072,
          [EmbeddingModel.TEXT_EMBEDDING_ADA_002]: 1536,
          [EmbeddingModel.VOYAGE_3]: 1024,
          [EmbeddingModel.VOYAGE_3_LARGE]: 1024,
          [EmbeddingModel.COHERE_EMBED_V3]: 1024,
          [EmbeddingModel.BGE_LARGE_EN_V1_5]: 1024,
          [EmbeddingModel.E5_LARGE_V2]: 1024,
          [EmbeddingModel.INSTRUCTOR_XL]: 768,
          [EmbeddingModel.GTE_LARGE]: 1024,
          [EmbeddingModel.CUSTOM]: 1536,
        };
        return dims[model] || 1536;
      },
      estimateCost(tokens: number, model: EmbeddingModel) {
        const rates: Record<EmbeddingModel, number> = {
          [EmbeddingModel.TEXT_EMBEDDING_3_SMALL]: 0.00002 / 1000,
          [EmbeddingModel.TEXT_EMBEDDING_3_LARGE]: 0.00013 / 1000,
          [EmbeddingModel.TEXT_EMBEDDING_ADA_002]: 0.0001 / 1000,
          [EmbeddingModel.VOYAGE_3]: 0.0001 / 1000,
          [EmbeddingModel.VOYAGE_3_LARGE]: 0.0001 / 1000,
          [EmbeddingModel.COHERE_EMBED_V3]: 0.0001 / 1000,
          [EmbeddingModel.BGE_LARGE_EN_V1_5]: 0,
          [EmbeddingModel.E5_LARGE_V2]: 0,
          [EmbeddingModel.INSTRUCTOR_XL]: 0,
          [EmbeddingModel.GTE_LARGE]: 0,
          [EmbeddingModel.CUSTOM]: 0,
        };
        return tokens * (rates[model] || 0);
      },
    });

    // Local/On-premise provider (using sentence-transformers via API)
    this.providers.set('local', {
      name: 'local',
      async generateEmbeddings(texts: string[], model: EmbeddingModel) {
        const endpoint = process.env.LOCAL_EMBEDDING_ENDPOINT || 'http://localhost:8000/embed';
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texts, model }),
        });
        if (!response.ok) throw new Error(`Local embedding service error: ${response.statusText}`);
        const data = await response.json();
        return data.embeddings;
      },
      getDimensions(model: EmbeddingModel) {
        return 1024; // Default for local models
      },
      estimateCost() { return 0; },
    });
  }

  private getProvider(name: string): EmbeddingProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new ServiceUnavailableException(`Embedding provider '${name}' not available`);
    }
    return provider;
  }

  private computeContentHash(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  private normalizeVector(vector: number[]): number[] {
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    if (magnitude === 0) return vector;
    return vector.map(val => val / magnitude);
  }

  async generateEmbeddings(
    organizationId: string,
    request: EmbeddingBatchRequest,
  ): Promise<Embedding[]> {
    const model = request.model || this.defaultModel;
    const providerName = this.config.get('EMBEDDING_PROVIDER') || 'openai';
    const provider = this.getProvider(providerName);

    const results: Embedding[] = [];

    // Process in batches
    for (let i = 0; i < request.items.length; i += this.batchSize) {
      const batch = request.items.slice(i, i + this.batchSize);
      const texts = batch.map(item => item.content);

      try {
        const vectors = await provider.generateEmbeddings(texts, model);
        const dimensions = provider.getDimensions(model);

        for (let j = 0; j < batch.length; j++) {
          const item = batch[j];
          const vector = vectors[j];
          const normalizedVector = this.normalizeVector(vector);
          const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
          const contentHash = this.computeContentHash(item.content);

          // Check if embedding already exists
          const existing = await this.embeddingRepo.findOne({
            where: {
              organization_id: organizationId,
              source_type: request.source_type,
              source_id: item.source_id,
              model,
            },
          });

          const embedding = existing || this.embeddingRepo.create({
            organization_id: organizationId,
            source_type: request.source_type,
            source_id: item.source_id,
            model,
            dimensions,
          });

          embedding.content_hash = contentHash;
          embedding.content_preview = item.content.slice(0, 500);
          embedding.metadata = item.metadata || {};
          embedding.vector = normalizedVector;
          embedding.magnitude = magnitude;

          const saved = await this.embeddingRepo.save(embedding);
          results.push(saved);
        }
      } catch (error) {
        this.logger.error(`Failed to generate embeddings for batch: ${error.message}`);
        throw new ServiceUnavailableException('Failed to generate embeddings');
      }
    }

    return results;
  }

  async semanticSearch(request: SemanticSearchRequest): Promise<EmbeddingSearchResult[]> {
    const model = request.model || this.defaultModel;
    const providerName = this.config.get('EMBEDDING_PROVIDER') || 'openai';
    const provider = this.getProvider(providerName);
    const limit = request.limit || 10;
    const threshold = request.threshold || 0.7;

    // Generate query embedding
    const queryVectors = await provider.generateEmbeddings([request.query], model);
    const queryVector = this.normalizeVector(queryVectors[0]);

    // Build search query
    const qb = this.embeddingRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: request.organization_id })
      .andWhere('e.model = :model', { model });

    if (request.source_types && request.source_types.length > 0) {
      qb.andWhere('e.source_type IN (:...sourceTypes)', { sourceTypes: request.source_types });
    }

    if (request.filters) {
      // Add metadata filters
      for (const [key, value] of Object.entries(request.filters)) {
        qb.andWhere(`e.metadata->>'${key}' = :${key}`, { [key]: value });
      }
    }

    // Get candidate embeddings (we'll filter by similarity in memory for now)
    // For production, use pgvector or a vector database
    const candidates = await qb
      .limit(limit * 10) // Get more candidates for filtering
      .getMany();

    // Compute cosine similarity
    const results: EmbeddingSearchResult[] = candidates
      .map(embedding => {
        const similarity = this.cosineSimilarity(queryVector, embedding.vector);
        return { embedding, similarity, distance: 1 - similarity };
      })
      .filter(r => r.similarity >= threshold)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);

    return results;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  async getEmbedding(organizationId: string, sourceType: EmbeddingSourceType, sourceId: string, model?: EmbeddingModel): Promise<Embedding | null> {
    const qb = this.embeddingRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: organizationId })
      .andWhere('e.source_type = :sourceType', { sourceType })
      .andWhere('e.source_id = :sourceId', { sourceId });

    if (model) {
      qb.andWhere('e.model = :model', { model });
    }

    return qb.getOne();
  }

  async deleteEmbeddings(organizationId: string, sourceType: EmbeddingSourceType, sourceIds: string[]): Promise<number> {
    const result = await this.embeddingRepo
      .createQueryBuilder()
      .delete()
      .where('organization_id = :orgId', { orgId: organizationId })
      .andWhere('source_type = :sourceType', { sourceType })
      .andWhere('source_id IN (:...sourceIds)', { sourceIds })
      .execute();

    return result.affected || 0;
  }

  async getEmbeddingStats(organizationId: string): Promise<{
    total: number;
    by_model: Record<string, number>;
    by_source_type: Record<string, number>;
    total_dimensions: number;
    estimated_storage_mb: number;
  }> {
    const embeddings = await this.embeddingRepo
      .createQueryBuilder('e')
      .select('e.model', 'model')
      .addSelect('e.source_type', 'source_type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('SUM(e.dimensions)', 'total_dimensions')
      .where('e.organization_id = :orgId', { orgId: organizationId })
      .groupBy('e.model, e.source_type')
      .getRawMany();

    const byModel: Record<string, number> = {};
    const bySourceType: Record<string, number> = {};
    let total = 0;
    let totalDimensions = 0;

    for (const row of embeddings) {
      const count = Number(row.count);
      byModel[row.model] = (byModel[row.model] || 0) + count;
      bySourceType[row.source_type] = (bySourceType[row.source_type] || 0) + count;
      total += count;
      totalDimensions += Number(row.total_dimensions || 0);
    }

    // Estimate storage: 4 bytes per float32 * dimensions * count
    const estimatedStorageMb = (totalDimensions * 4) / (1024 * 1024);

    return {
      total,
      by_model: byModel,
      by_source_type: bySourceType,
      total_dimensions: totalDimensions,
      estimated_storage_mb: Math.round(estimatedStorageMb * 100) / 100,
    };
  }

  async reembedSource(
    organizationId: string,
    sourceType: EmbeddingSourceType,
    sourceId: string,
    content: string,
    metadata?: Record<string, any>,
    model?: EmbeddingModel,
  ): Promise<Embedding> {
    const embeddings = await this.generateEmbeddings(organizationId, {
      organization_id: organizationId,
      source_type: sourceType,
      items: [{ source_id: sourceId, content, metadata }],
      model,
    });
    return embeddings[0];
  }
}