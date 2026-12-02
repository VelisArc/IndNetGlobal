import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { VectorIndexEntity, IndexType, IndexStatus, IndexMetric } from '../entities/vector-index.entity';
import { VectorSearchEntity, VectorContentType } from '../entities/vector-search.entity';
import { EmbeddingModelEntity } from '../entities/embedding-model.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface IndexBuildOptions {
  indexId: string;
  batchSize?: number;
  forceRebuild?: boolean;
  filter?: Record<string, any>;
}

export interface SearchOptions {
  indexId: string;
  queryVector: number[];
  topK?: number;
  similarityThreshold?: number;
  filters?: Record<string, any>;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  includeVectors?: boolean;
  sortableFields?: string[];
}

export interface SearchResult {
  id: string;
  score: number;
  content: string;
  metadata: Record<string, any>;
  entityId: string;
  entityType: string;
  contentType: string;
  vector?: number[];
}

export interface IndexStats {
  vectorCount: number;
  indexSizeBytes: number;
  avgSearchTimeMs: number;
  recallAt10: number;
  recallAt100: number;
  lastBuiltAt: Date | null;
}

@Injectable()
export class VectorIndexService implements OnModuleInit {
  private readonly logger = new Logger(VectorIndexService.name);
  private readonly pgvectorExtension = 'vector';

  constructor(
    @InjectRepository(VectorIndexEntity)
    private readonly indexRepo: Repository<VectorIndexEntity>,
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    @InjectRepository(EmbeddingModelEntity)
    private readonly embeddingModelRepo: Repository<EmbeddingModelEntity>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    await this.ensurePgvectorExtension();
    this.logger.log('VectorIndexService initialized');
  }

  private async ensurePgvectorExtension() {
    if (this.dataSource.options.type !== 'postgres') {
      return;
    }
    try {
      await this.dataSource.query(`CREATE EXTENSION IF NOT EXISTS ${this.pgvectorExtension}`);
      this.logger.log('pgvector extension ensured');
    } catch (error) {
      this.logger.warn('Could not create pgvector extension:', error.message);
    }
  }

  async createIndex(
    organizationId: string,
    data: {
      name: string;
      contentType: VectorContentType;
      embeddingModelId: string;
      indexType?: IndexType;
      metric?: IndexMetric;
      config?: Record<string, any>;
      filterableFields?: string[];
      sortableFields?: string[];
      isDefault?: boolean;
    },
  ): Promise<VectorIndexEntity> {
    const embeddingModel = await this.embeddingModelRepo.findOne({
      where: { id: data.embeddingModelId, organizationId },
    });

    if (!embeddingModel) {
      throw new Error('Embedding model not found');
    }

    if (data.isDefault) {
      await this.indexRepo.update(
        { organizationId, contentType: data.contentType, isDefault: true },
        { isDefault: false },
      );
    }

    const index = this.indexRepo.create({
      organizationId,
      embeddingModelId: data.embeddingModelId,
      name: data.name,
      contentType: data.contentType,
      indexType: data.indexType || IndexType.HNSW,
      metric: data.metric || IndexMetric.COSINE,
      m: data.config?.m || 16,
      efConstruction: data.config?.efConstruction || 200,
      efSearch: data.config?.efSearch || 100,
      nlist: data.config?.nlist,
      nprobe: data.config?.nprobe,
      mPq: data.config?.mPq,
      nbBits: data.config?.nbBits,
      config: data.config || {},
      filterableFields: data.filterableFields || [],
      sortableFields: data.sortableFields || [],
      isDefault: data.isDefault || false,
      status: IndexStatus.BUILDING,
    });

    const saved = await this.indexRepo.save(index);
    this.buildIndex(saved.id).catch(err => this.logger.error(`Index build failed for ${saved.id}:`, err));
    return saved;
  }

  async buildIndex(indexId: string, options: Partial<IndexBuildOptions> = {}): Promise<void> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index) throw new Error('Index not found');

    await this.indexRepo.update(indexId, { status: IndexStatus.BUILDING, errorMessage: null });

    const startTime = Date.now();
    try {
      const vectors = await this.getVectorsForIndex(index, options.filter);
      if (vectors.length === 0) {
        await this.indexRepo.update(indexId, {
          status: IndexStatus.READY,
          vectorCount: 0,
          indexSizeBytes: 0,
          buildTimeMs: Date.now() - startTime,
          lastBuiltAt: new Date(),
        });
        return;
      }

      await this.createPgvectorIndex(index, vectors);

      await this.indexRepo.update(indexId, {
        status: IndexStatus.READY,
        vectorCount: vectors.length,
        indexSizeBytes: vectors.length * index.embeddingModel.dimension * 4,
        buildTimeMs: Date.now() - startTime,
        lastBuiltAt: new Date(),
      });

      this.logger.log(`Index ${indexId} built with ${vectors.length} vectors in ${Date.now() - startTime}ms`);
    } catch (error) {
      await this.indexRepo.update(indexId, {
        status: IndexStatus.ERROR,
        errorMessage: error.message,
      });
      throw error;
    }
  }

  private async getVectorsForIndex(
    index: VectorIndexEntity,
    filter?: Record<string, any>,
  ): Promise<VectorSearchEntity[]> {
    const queryBuilder = this.vectorSearchRepo
      .createQueryBuilder('v')
      .where('v.organizationId = :organizationId', { organizationId: index.organizationId })
      .andWhere('v.contentType = :contentType', { contentType: index.contentType })
      .andWhere('v.isActive = true')
      .andWhere('v.isDeleted = false')
      .andWhere('v.embedding IS NOT NULL');

    if (filter) {
      Object.entries(filter).forEach(([key, value]) => {
        queryBuilder.andWhere(`v.metadata->>'${key}' = :${key}`, { [key]: value });
      });
    }

    return queryBuilder.getMany();
  }

  private async createPgvectorIndex(index: VectorIndexEntity, vectors: VectorSearchEntity[]): Promise<void> {
    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    const dimension = index.embeddingModel.dimension;

    await this.dataSource.query(`DROP TABLE IF EXISTS ${tableName}`);

    await this.dataSource.query(`
      CREATE TABLE ${tableName} (
        id UUID PRIMARY KEY,
        entity_id UUID NOT NULL,
        entity_type VARCHAR(100) NOT NULL,
        content TEXT NOT NULL,
        metadata JSONB,
        filters JSONB,
        embedding VECTOR(${dimension}),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    const insertValues = vectors.map(v => 
      `('${v.id}', '${v.entity_id}', '${v.entity_type}', ${this.escapeString(v.content)}, '${JSON.stringify(v.metadata)}', '${JSON.stringify(v.filters)}', '[${v.embedding.join(',')}]'::vector)`
    ).join(',');

    await this.dataSource.query(`INSERT INTO ${tableName} (id, entity_id, entity_type, content, metadata, filters, embedding) VALUES ${insertValues}`);

    if (index.indexType === IndexType.HNSW) {
      await this.dataSource.query(`
        CREATE INDEX ON ${tableName} USING hnsw (embedding vector_cosine_ops)
        WITH (m = ${index.m}, ef_construction = ${index.efConstruction})
      `);
    } else if (index.indexType === IndexType.IVF) {
      await this.dataSource.query(`
        CREATE INDEX ON ${tableName} USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = ${index.nlist || 100})
      `);
    }

    await this.dataSource.query(`ALTER TABLE ${tableName} SET (autovacuum_enabled = true)`);
  }

  private escapeString(str: string): string {
    return `'${str.replace(/'/g, "''")}'`;
  }

  async search(options: SearchOptions): Promise<SearchResult[]> {
    const index = await this.indexRepo.findOne({ where: { id: options.indexId } });
    if (!index || index.status !== IndexStatus.READY) {
      throw new Error('Index not ready');
    }

    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    const topK = options.topK || 10;
    const threshold = options.similarityThreshold || 0.7;
    const vectorStr = `[${options.queryVector.join(',')}]`;

    let query = `
      SELECT 
        id, entity_id, entity_type, content, metadata, 
        1 - (embedding <=> '${vectorStr}'::vector) as score
      FROM ${tableName}
      WHERE 1 - (embedding <=> '${vectorStr}'::vector) >= ${threshold}
    `;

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

    if (options.sortBy && options.sortableFields?.includes(options.sortBy)) {
      query += ` ORDER BY metadata->>'${options.sortBy}' ${options.sortOrder || 'DESC'}`;
    } else {
      query += ` ORDER BY score DESC`;
    }

    query += ` LIMIT ${topK}`;

    const results = await this.dataSource.query(query);

    return results.map((row: any) => ({
      id: row.id,
      score: parseFloat(row.score),
      content: row.content,
      metadata: row.metadata,
      entityId: row.entity_id,
      entityType: row.entity_type,
      contentType: index.contentType,
    }));
  }

  async hybridSearch(
    indexId: string,
    queryVector: number[],
    keywordQuery: string,
    options: {
      topK?: number;
      vectorWeight?: number;
      keywordWeight?: number;
      filters?: Record<string, any>;
    } = {},
  ): Promise<SearchResult[]> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index || index.status !== IndexStatus.READY) {
      throw new Error('Index not ready');
    }

    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    const topK = options.topK || 10;
    const vectorWeight = options.vectorWeight || 0.7;
    const keywordWeight = options.keywordWeight || 0.3;
    const vectorStr = `[${queryVector.join(',')}]`;

    let query = `
      SELECT 
        id, entity_id, entity_type, content, metadata,
        (${vectorWeight} * (1 - (embedding <=> '${vectorStr}'::vector)) + 
         ${keywordWeight} * ts_rank_cd(to_tsvector('english', content), plainto_tsquery('english', $1))) as score
      FROM ${tableName}
    `;

    const params = [keywordQuery];

    if (options.filters) {
      const filterConditions = Object.entries(options.filters).map(([key, value]) => {
        if (Array.isArray(value)) {
          return `metadata->>'${key}' IN (${value.map(v => `'${v}'`).join(',')})`;
        }
        return `metadata->>'${key}' = '${value}'`;
      });
      if (filterConditions.length > 0) {
        query += ` WHERE ${filterConditions.join(' AND ')}`;
      }
    }

    query += ` ORDER BY score DESC LIMIT ${topK}`;

    const results = await this.dataSource.query(query, params);

    return results.map((row: any) => ({
      id: row.id,
      score: parseFloat(row.score),
      content: row.content,
      metadata: row.metadata,
      entityId: row.entity_id,
      entityType: row.entity_type,
      contentType: index.contentType,
    }));
  }

  async addVectors(indexId: string, vectors: VectorSearchEntity[]): Promise<void> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index || index.status !== IndexStatus.READY) {
      throw new Error('Index not ready');
    }

    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    const insertValues = vectors.map(v => 
      `('${v.id}', '${v.entity_id}', '${v.entity_type}', ${this.escapeString(v.content)}, '${JSON.stringify(v.metadata)}', '${JSON.stringify(v.filters)}', '[${v.embedding.join(',')}]'::vector)`
    ).join(',');

    await this.dataSource.query(`
      INSERT INTO ${tableName} (id, entity_id, entity_type, content, metadata, filters, embedding)
      VALUES ${insertValues}
      ON CONFLICT (id) DO UPDATE SET
        entity_id = EXCLUDED.entity_id,
        entity_type = EXCLUDED.entity_type,
        content = EXCLUDED.content,
        metadata = EXCLUDED.metadata,
        filters = EXCLUDED.filters,
        embedding = EXCLUDED.embedding
    `);

    await this.indexRepo.increment({ id: indexId }, 'vectorCount', vectors.length);
  }

  async removeVectors(indexId: string, vectorIds: string[]): Promise<void> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index) throw new Error('Index not found');

    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    const idsStr = vectorIds.map(id => `'${id}'`).join(',');
    await this.dataSource.query(`DELETE FROM ${tableName} WHERE id IN (${idsStr})`);
    await this.indexRepo.decrement({ id: indexId }, 'vectorCount', vectorIds.length);
  }

  async updateVector(indexId: string, vector: VectorSearchEntity): Promise<void> {
    await this.addVectors(indexId, [vector]);
  }

  async getIndexStats(indexId: string): Promise<IndexStats> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index) throw new Error('Index not found');

    return {
      vectorCount: index.vectorCount,
      indexSizeBytes: index.indexSizeBytes,
      avgSearchTimeMs: index.avgSearchTimeMs || 0,
      recallAt10: index.recallAt10 || 0,
      recallAt100: index.recallAt100 || 0,
      lastBuiltAt: index.lastBuiltAt,
    };
  }

  async optimizeIndex(indexId: string): Promise<void> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index || index.status !== IndexStatus.READY) {
      throw new Error('Index not ready');
    }

    await this.indexRepo.update(indexId, { status: IndexStatus.UPDATING });
    const startTime = Date.now();

    try {
      const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
      await this.dataSource.query(`REINDEX TABLE ${tableName}`);
      await this.dataSource.query(`ANALYZE ${tableName}`);

      await this.indexRepo.update(indexId, {
        status: IndexStatus.READY,
        lastOptimizedAt: new Date(),
      });

      this.logger.log(`Index ${indexId} optimized in ${Date.now() - startTime}ms`);
    } catch (error) {
      await this.indexRepo.update(indexId, { status: IndexStatus.ERROR, errorMessage: error.message });
      throw error;
    }
  }

  async deleteIndex(indexId: string): Promise<void> {
    const index = await this.indexRepo.findOne({ where: { id: indexId } });
    if (!index) throw new Error('Index not found');

    const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
    await this.dataSource.query(`DROP TABLE IF EXISTS ${tableName}`);
    await this.indexRepo.update(indexId, { status: IndexStatus.DELETED });
  }

  async listIndexes(organizationId: string, contentType?: string): Promise<VectorIndexEntity[]> {
    const where: any = { organizationId, status: IndexStatus.READY };
    if (contentType) where.contentType = contentType;
    return this.indexRepo.find({ where, order: { isDefault: 'DESC', name: 'ASC' } });
  }

  async getDefaultIndex(organizationId: string, contentType: VectorContentType): Promise<VectorIndexEntity | null> {
    return this.indexRepo.findOne({
      where: { organizationId, contentType, isDefault: true, status: IndexStatus.READY },
    });
  }
}