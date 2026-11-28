import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { AgentMemory, MemoryType, MemoryScope, VersionEntry } from './entities/agent-memory.entity';
import { Agent } from './entities/agent.entity';
import { EmbeddingService } from '../ai-ml/services/embedding.service';
import { EmbeddingModel, EmbeddingSourceType } from '../ai-ml/entities/embedding.entity';
import * as crypto from 'crypto';

export interface MemoryStoreParams {
  agentId: string;
  type: MemoryType;
  scope: MemoryScope;
  key: string;
  value: any;
  importance?: number;
  confidence?: number;
  metadata?: any;
  tags?: string[];
  ttl?: number;
  associations?: Association[];
}

export interface Association {
  targetKey: string;
  type: 'causal' | 'temporal' | 'semantic' | 'hierarchical' | 'associative' | 'contrastive' | 'custom';
  strength: number;
  direction: 'bidirectional' | 'unidirectional';
  metadata?: Record<string, any>;
}

export interface MemoryRetrieveParams {
  agentId: string;
  query: string;
  type?: MemoryType;
  scope?: MemoryScope;
  limit?: number;
  threshold?: number;
  filters?: MemoryFilter[];
  includeEmbeddings?: boolean;
  useSemanticSearch?: boolean;
}

export interface MemoryFilter {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'regex';
  value: any;
}

export interface MemorySearchResult {
  memories: AgentMemory[];
  totalCount: number;
  relevanceScores: number[];
  queryEmbedding?: number[];
}

export interface MemoryConsolidationParams {
  agentId: string;
  types?: MemoryType[];
  minImportance?: number;
  maxAge?: number;
  strategy?: 'importance' | 'recency' | 'frequency' | 'custom';
}

export interface MemoryConsolidationResult {
  consolidatedCount: number;
  promotedCount: number;
  archivedCount: number;
  deletedCount: number;
  newConnections: number;
  insights: ConsolidationInsight[];
}

export interface ConsolidationInsight {
  pattern: string;
  frequency: number;
  confidence: number;
  action: 'promote' | 'archive' | 'delete' | 'merge' | 'split' | 'tag';
  affectedMemories: string[];
}

export interface MemoryStats {
  totalMemories: number;
  byType: Record<string, number>;
  byScope: Record<string, number>;
  avgImportance: number;
  avgConfidence: number;
  totalSize: number;
  oldestMemory: Date;
  newestMemory: Date;
  accessFrequency: number;
}

export interface Association {
  targetKey: string;
  type: 'causal' | 'temporal' | 'semantic' | 'hierarchical' | 'associative' | 'contrastive' | 'custom';
  strength: number;
  direction: 'bidirectional' | 'unidirectional';
  metadata?: Record<string, any>;
}

@Injectable()
export class AgentMemoryService implements OnModuleInit {
  private readonly logger = new Logger(AgentMemoryService.name);
  private embeddingCache: Map<string, number[]> = new Map();
  private consolidationInterval: NodeJS.Timeout;

  constructor(
    @InjectRepository(AgentMemory)
    private readonly memoryRepository: Repository<AgentMemory>,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<any>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly embeddingService: EmbeddingService,
  ) {}

  async onModuleInit() {
    this.startConsolidationScheduler();
    this.logger.log('Agent Memory Service initialized');
  }

  // ============ MEMORY STORAGE ============

  async store(params: MemoryStoreParams): Promise<AgentMemory> {
    const agent = await this.agentRepository.findOne({ where: { id: params.agentId } });
    if (!agent) throw new Error('Agent not found');

    // Generate embedding for semantic search
    let embedding: number[] | undefined;
    if (params.type !== MemoryType.PROCEDURAL && params.type !== MemoryType.SENSORY) {
      embedding = await this.generateEmbedding(JSON.stringify(params.value) ?? String(params.value), params.agentId);
    }

    // Check for existing memory with same key
    let memory = await this.memoryRepository.findOne({
      where: {
        agentId: params.agentId,
        type: params.type,
        scope: params.scope,
        key: params.key,
      },
    });

    const now = new Date();
    const expiresAt = params.ttl ? new Date(Date.now() + params.ttl * 1000) : null;

    if (memory) {
      // Update existing memory
      const versionEntry: VersionEntry = {
        version: (memory.versionHistory?.length || 0) + 1,
        value: memory.value,
        timestamp: new Date(),
        changeType: 'update',
        reason: 'Memory updated',
        author: 'system',
      };

      memory.value = params.value;
      memory.importance = params.importance?.toString() || '0.5';
      memory.confidence = params.confidence?.toString() || '1.0';
      memory.embedding = embedding;
      memory.metadata = { ...memory.metadata, ...params.metadata };
      memory.tags = params.tags || memory.tags;
      memory.associations = params.associations || memory.associations;
      memory.accessCount = 0;
      memory.lastAccessedAt = now;
      memory.expiresAt = expiresAt;
      memory.persistent = !params.ttl;
      memory.versionHistory = [...(memory.versionHistory || []), versionEntry].slice(-50);
    } else {
      memory = this.memoryRepository.create({
        id: crypto.randomUUID(),
        agentId: params.agentId,
        type: params.type,
        scope: params.scope,
        key: params.key,
        value: params.value,
        embedding,
        importance: params.importance?.toString() || '0.5',
        confidence: params.confidence?.toString() || '1.0',
        metadata: params.metadata || {},
        tags: params.tags || [],
        associations: params.associations || [],
        accessCount: 0,
        lastAccessedAt: now,
        expiresAt,
        persistent: !params.ttl,
        versionHistory: [{
          version: 1,
          value: params.value,
          timestamp: now,
          changeType: 'create',
          reason: 'Memory created',
          author: 'system',
        } as VersionEntry],
      });
    }

    const saved = await this.memoryRepository.save(memory);
    this.eventEmitter.emit('memory.stored', { memoryId: saved.id, agentId: params.agentId });
    return saved;
  }

  async storeBatch(params: MemoryStoreParams[]): Promise<AgentMemory[]> {
    const memories = params.map(p => this.store(p));
    return Promise.all(memories);
  }

  // ============ MEMORY RETRIEVAL ============

  async retrieve(params: MemoryRetrieveParams): Promise<MemorySearchResult> {
    const { agentId, query, type, scope, limit = 50, threshold = 0.7, filters = [], includeEmbeddings = false, useSemanticSearch = true } = params;

    let memories: AgentMemory[] = [];
    let relevanceScores: number[] = [];
    let queryEmbedding: number[] | undefined;

    if (useSemanticSearch && query) {
      // Semantic search using embeddings
      queryEmbedding = await this.generateEmbedding(query, agentId);
      const results = await this.semanticSearch(agentId, queryEmbedding, type, scope, limit, threshold);
      memories = results.memories;
      relevanceScores = results.scores;
    } else {
      // Keyword-based search
      const queryBuilder = this.memoryRepository.createQueryBuilder('m')
        .where('m.agentId = :agentId', { agentId });

      if (type) queryBuilder.andWhere('m.type = :type', { type });
      if (scope) queryBuilder.andWhere('m.scope = :scope', { scope });

      // Apply filters
      for (const filter of filters) {
        this.applyFilter(queryBuilder, filter);
      }

      // Text search on key and value
      if (query) {
        queryBuilder.andWhere(
          '(m.key ILIKE :query OR CAST(m.value AS TEXT) ILIKE :query)',
          { query: `%${query}%` }
        );
      }

      // Filter by importance
      queryBuilder.andWhere('m.importance >= :threshold', { threshold: threshold.toString() });

      // Filter by expiration
      queryBuilder.andWhere(
        '(m.expiresAt IS NULL OR m.expiresAt > :now)',
        { now: new Date() }
      );

      // Order by importance and recency
      queryBuilder
        .orderBy('m.importance', 'DESC')
        .addOrderBy('m.lastAccessedAt', 'DESC')
        .limit(limit);

      memories = await queryBuilder.getMany();
      relevanceScores = memories.map(() => 1.0); // Default score for keyword search
    }

    // Apply filters
    memories = this.applyFilters(memories, filters);

    // Update access counts
    if (memories.length > 0) {
      await this.updateAccessCounts(memories.map(m => m.id));
    }

    return {
      memories,
      totalCount: memories.length,
      relevanceScores,
      queryEmbedding,
    };
  }

  private async semanticSearch(
    agentId: string,
    queryEmbedding: number[],
    type?: MemoryType,
    scope?: MemoryScope,
    limit: number = 50,
    threshold: number = 0.7
  ): Promise<{ memories: AgentMemory[]; scores: number[] }> {
    const queryBuilder = this.memoryRepository.createQueryBuilder('m')
      .where('m.agentId = :agentId', { agentId })
      .andWhere('(m.expiresAt IS NULL OR m.expiresAt > :now)', { now: new Date() })
      .andWhere('m.embedding IS NOT NULL');
    if (type) queryBuilder.andWhere('m.type = :type', { type });
    if (scope) queryBuilder.andWhere('m.scope = :scope', { scope });

    const candidates = await queryBuilder.getMany();
    const norm = (vector: number[]) => Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    const queryNorm = norm(queryEmbedding);
    if (!queryNorm) return { memories: [], scores: [] };

    const ranked = candidates
      .map(memory => {
        const vector = memory.embedding || [];
        const length = Math.min(vector.length, queryEmbedding.length);
        let dot = 0;
        for (let index = 0; index < length; index++) dot += vector[index] * queryEmbedding[index];
        const denominator = norm(vector) * queryNorm;
        return { memory, score: denominator ? dot / denominator : 0 };
      })
      .filter(result => result.score >= threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return {
      memories: ranked.map(result => result.memory),
      scores: ranked.map(result => result.score),
    };
  }

  private applyFilters(memories: AgentMemory[], filters: MemoryFilter[]): AgentMemory[] {
    if (filters.length === 0) return memories;

    return memories.filter(memory => {
      return filters.every(filter => {
        const value = this.getNestedValue(memory, filter.field);
        return this.compareValues(value, filter.operator, filter.value);
      });
    });
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((obj, key) => obj?.[key], obj);
  }

  private compareValues(value: any, operator: string, target: any): boolean {
    switch (operator) {
      case 'equals': return value === target;
      case 'not_equals': return value !== target;
      case 'contains': return String(value).includes(String(target));
      case 'starts_with': return String(value).startsWith(String(target));
      case 'ends_with': return String(value).endsWith(String(target));
      case 'greater_than': return Number(value) > Number(target);
      case 'less_than': return Number(value) < Number(target);
      case 'in': return Array.isArray(target) && target.includes(value);
      case 'not_in': return Array.isArray(target) && !target.includes(value);
      case 'regex': return new RegExp(target).test(String(value));
      default: return false;
    }
  }

  async getMemory(agentId: string, type: MemoryType, scope: MemoryScope, key: string): Promise<AgentMemory | null> {
    return this.memoryRepository.findOne({
      where: { agentId, type, scope, key },
    });
  }

  async getMemoryById(id: string): Promise<AgentMemory | null> {
    return this.memoryRepository.findOne({ where: { id } });
  }

  async updateMemory(id: string, updates: Partial<any>): Promise<AgentMemory | null> {
    const memory = await this.memoryRepository.findOne({ where: { id } });
    if (!memory) return null;

    // Create version entry
    const versionEntry: VersionEntry = {
      version: (memory.versionHistory?.length || 0) + 1,
      value: memory.value,
      timestamp: new Date(),
      changeType: 'update',
      reason: 'Memory updated',
      author: 'system',
    };

    Object.assign(memory, updates);
    memory.versionHistory = [...(memory.versionHistory || []), versionEntry].slice(-50);
    memory.updatedAt = new Date();

    return this.memoryRepository.save(memory);
  }

  async deleteMemory(id: string): Promise<void> {
    await this.memoryRepository.delete(id);
  }

  async deleteMemories(agentId: string, filters: MemoryFilter[]): Promise<number> {
    const queryBuilder = this.memoryRepository.createQueryBuilder('m')
      .where('m.agentId = :agentId', { agentId });

    for (const filter of filters) {
      this.applyFilter(queryBuilder, filter);
    }

    const result = await queryBuilder.delete().execute();
    return result.affected || 0;
  }

  private applyFilter(queryBuilder: any, filter: MemoryFilter): void {
    const column = `m.${filter.field}`;
    switch (filter.operator) {
      case 'equals':
        queryBuilder.andWhere(`${column} = :value`, { value: filter.value });
        break;
      case 'not_equals':
        queryBuilder.andWhere(`${column} != :value`, { value: filter.value });
        break;
      case 'contains':
        queryBuilder.andWhere(`${column} ILIKE :value`, { value: `%${filter.value}%` });
        break;
      case 'starts_with':
        queryBuilder.andWhere(`${column} ILIKE :value`, { value: `${filter.value}%` });
        break;
      case 'ends_with':
        queryBuilder.andWhere(`${column} ILIKE :value`, { value: `%${filter.value}` });
        break;
      case 'greater_than':
        queryBuilder.andWhere(`${column} > :value`, { value: filter.value });
        break;
      case 'less_than':
        queryBuilder.andWhere(`${column} < :value`, { value: filter.value });
        break;
      case 'in':
        queryBuilder.andWhere(`${column} IN (:...value)`, { value: filter.value });
        break;
      case 'not_in':
        queryBuilder.andWhere(`${column} NOT IN (:...value)`, { value: filter.value });
        break;
      case 'regex':
        queryBuilder.andWhere(`${column} ~ :value`, { value: filter.value });
        break;
    }
  }

  private async updateAccessCounts(ids: string[]): Promise<void> {
    if (ids.length === 0) return;

    await this.memoryRepository
      .createQueryBuilder()
      .update(AgentMemory)
      .set({
        accessCount: () => 'access_count + 1',
        lastAccessedAt: new Date(),
      })
      .whereInIds(ids)
      .execute();
  }

  // ============ MEMORY CONSOLIDATION ============

  async consolidate(params: MemoryConsolidationParams): Promise<MemoryConsolidationResult> {
    const { agentId, types = Object.values(MemoryType), minImportance = 0.3, maxAge = 365, strategy = 'importance' } = params;

    let consolidatedCount = 0;
    let promotedCount = 0;
    let archivedCount = 0;
    let deletedCount = 0;
    let newConnections = 0;
    const insights: ConsolidationInsight[] = [];

    // Get memories to consolidate
    const cutoffDate = new Date(Date.now() - maxAge * 24 * 60 * 60 * 1000);

    const memories = await this.memoryRepository
      .createQueryBuilder('m')
      .where('m.agentId = :agentId', { agentId })
      .andWhere('m.type IN (:...types)', { types })
      .andWhere('m.createdAt < :cutoff', { cutoff: cutoffDate })
      .andWhere('m.importance >= :minImportance', { minImportance: minImportance.toString() })
      .andWhere('m.persistent = :persistent', { persistent: true })
      .getMany();

    // Analyze patterns and consolidate
    for (const memory of memories) {
      const action = await this.determineConsolidationAction(memory, strategy, minImportance);

      switch (action) {
        case 'promote':
          await this.promoteMemory(memory);
          promotedCount++;
          break;
        case 'archive':
          await this.archiveMemory(memory);
          archivedCount++;
          break;
        case 'delete':
          await this.memoryRepository.delete(memory.id);
          deletedCount++;
          break;
        case 'merge':
          await this.mergeMemories(memory);
          consolidatedCount++;
          break;
        case 'tag':
          await this.autoTagMemory(memory);
          break;
      }
    }

    // Find patterns and create insights
    const patterns = await this.findMemoryPatterns(agentId, memories);
    for (const pattern of patterns) {
      insights.push({
        pattern: pattern.description,
        frequency: pattern.frequency,
        confidence: pattern.confidence,
        action: pattern.suggestedAction,
        affectedMemories: pattern.memoryIds,
      });
      newConnections += pattern.connections;
    }

    this.eventEmitter.emit('memory.consolidated', { agentId, result: { consolidatedCount, promotedCount, archivedCount, deletedCount } });

    return {
      consolidatedCount,
      promotedCount,
      archivedCount,
      deletedCount,
      newConnections,
      insights,
    };
  }

  private async determineConsolidationAction(memory: any, strategy: string, minImportance: number): Promise<string> {
    const importance = parseFloat(memory.importance);
    const age = Date.now() - memory.createdAt.getTime();
    const accessFrequency = memory.accessCount / Math.max(1, (Date.now() - memory.createdAt.getTime()) / (1000 * 60 * 60 * 24));

    if (importance > 0.8 && accessFrequency > 0.1) return 'promote';
    if (importance < minImportance && age > 30 * 24 * 60 * 60 * 1000) return 'delete';
    if (importance < 0.5 && age > 90 * 24 * 60 * 60 * 1000) return 'archive';
    if (memory.associations?.length > 3) return 'merge';
    return 'keep';
  }

  private async promoteMemory(memory: any): Promise<void> {
    memory.type = MemoryType.LONG_TERM;
    memory.importance = Math.min(1.0, parseFloat(memory.importance) + 0.1).toString();
    await this.memoryRepository.save(memory);
  }

  private async archiveMemory(memory: any): Promise<void> {
    memory.persistent = false;
    memory.expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    await this.memoryRepository.save(memory);
  }

  private async mergeMemories(memory: any): Promise<void> {
    // Find similar memories and merge
    // Implementation would find similar memories and merge them
  }

  private async autoTagMemory(memory: any): Promise<void> {
    // Auto-generate tags based on content
    const tags = this.generateTags(memory.value);
    memory.tags = [...new Set([...(memory.tags || []), ...tags])];
    await this.memoryRepository.save(memory);
  }

  private generateTags(value: any): string[] {
    // Simple tag generation
    const tags: string[] = [];
    const str = JSON.stringify(value).toLowerCase();

    const keywords = ['order', 'invoice', 'payment', 'supplier', 'customer', 'product', 'inventory', 'shipment', 'payment'];
    for (const keyword of keywords) {
      if (str.includes(keyword)) tags.push(keyword);
    }

    return tags;
  }

  private async findMemoryPatterns(agentId: string, memories: any[]): Promise<any[]> {
    // Find recurring patterns in memories
    return [];
  }

  // ============ MEMORY STATISTICS ============

  async getStats(agentId: string): Promise<MemoryStats> {
    const memories = await this.memoryRepository.find({ where: { agentId } });

    const byType: Record<string, number> = Object.fromEntries(Object.values(MemoryType).map(type => [type, 0]));
    const byScope: Record<string, number> = Object.fromEntries(Object.values(MemoryScope).map(scope => [scope, 0]));
    let totalImportance = 0;
    let totalConfidence = 0;
    let totalSize = 0;
    let oldest: Date | null = null;
    let newest: Date | null = null;
    let totalAccess = 0;

    for (const memory of memories) {
      byType[memory.type] = (byType[memory.type] || 0) + 1;
      byScope[memory.scope] = (byScope[memory.scope] || 0) + 1;
      totalImportance += parseFloat(memory.importance);
      totalConfidence += parseFloat(memory.confidence);
      totalSize += JSON.stringify(memory.value).length;
      totalAccess += memory.accessCount;

      if (!oldest || memory.createdAt < oldest) oldest = memory.createdAt;
      if (!newest || memory.createdAt > newest) newest = memory.createdAt;
    }

    return {
      totalMemories: memories.length,
      byType,
      byScope,
      avgImportance: memories.length > 0 ? totalImportance / memories.length : 0,
      avgConfidence: memories.length > 0 ? totalConfidence / memories.length : 0,
      totalSize,
      oldestMemory: oldest || new Date(),
      newestMemory: newest || new Date(),
      accessFrequency: memories.length > 0 ? totalAccess / memories.length : 0,
    };
  }

  // ============ EMBEDDING GENERATION ============

  private async generateEmbedding(text: string, agentId: string): Promise<number[]> {
    const cacheKey = `emb:${Buffer.from(text).toString('base64').slice(0, 50)}`;

    if (this.embeddingCache.has(cacheKey)) {
      return this.embeddingCache.get(cacheKey)!;
    }

    try {
      const agent = await this.agentRepository.findOne({ where: { id: agentId } });
      if (!agent?.organizationId) throw new Error('Agent organization is unavailable for embedding generation');
      const sourceId = `agent-memory-${crypto.createHash('sha256').update(`${agentId}:${text}`).digest('hex')}`;
      const embeddings = await this.embeddingService.generateEmbeddings(agent.organizationId, {
        organization_id: agent.organizationId,
        source_type: EmbeddingSourceType.KNOWLEDGE_BASE,
        items: [{ source_id: sourceId, content: text, metadata: { agentId, purpose: 'agent-memory' } }],
        model: EmbeddingModel.TEXT_EMBEDDING_3_SMALL,
      });

      const vector = embeddings[0]?.vector || [];
      this.embeddingCache.set(cacheKey, vector);
      return vector;
    } catch (error) {
      this.logger.warn(`Failed to generate embedding: ${error.message}`);
      return new Array(1536).fill(0); // Default dimension for text-embedding-3-small
    }
  }

  // ============ SCHEDULED TASKS ============

  private startConsolidationScheduler(): void {
    // Run consolidation daily at 2 AM
    this.consolidationInterval = setInterval(async () => {
      try {
        const agents = await this.agentRepository.find({ where: { status: 'active' } });
        for (const agent of agents) {
          await this.consolidate({ agentId: agent.id });
        }
      } catch (error) {
        this.logger.error(`Scheduled consolidation failed: ${error.message}`);
      }
    }, 24 * 60 * 60 * 1000); // 24 hours
  }

  async onModuleDestroy() {
    if (this.consolidationInterval) {
      clearInterval(this.consolidationInterval);
    }
  }
}
