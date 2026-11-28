import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AgentMemoryEntity, MemoryType, MemoryImportance } from '../entities/agent-memory.entity';
import { AiAgentEntity } from '../entities/ai-agent.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface MemoryQuery {
  agentId?: string;
  organizationId?: string;
  types?: MemoryType[];
  keys?: string[];
  tags?: string[];
  importance?: MemoryImportance;
  limit?: number;
  offset?: number;
  since?: Date;
  until?: Date;
}

interface StoredMemory {
  key: string;
  content: string;
  type: MemoryType;
  importance: MemoryImportance;
  structuredData?: Record<string, any>;
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);
  private readonly SHORT_TERM_TTL_HOURS = 24;
  private readonly MAX_MEMORIES_PER_AGENT = 10000;

  constructor(
    @InjectRepository(AgentMemoryEntity)
    private readonly memoryRepo: Repository<AgentMemoryEntity>,
    @InjectRepository(AiAgentEntity)
    private readonly agentRepo: Repository<AiAgentEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async storeMemory(
    agentId: string,
    organizationId: string,
    memory: StoredMemory
  ): Promise<AgentMemoryEntity> {
    // Check memory limit
    const count = await this.memoryRepo.count({
      where: { agent_id: agentId, is_active: true },
    });

    if (count >= this.MAX_MEMORIES_PER_AGENT) {
      await this.evictOldMemories(agentId, organizationId);
    }

    // Generate embedding (simplified - in reality use embedding service)
    const embedding = await this.generateEmbedding(memory.content);

    const entity = this.memoryRepo.create({
      agent_id: agentId,
      organization_id: organizationId,
      type: memory.type,
      key: memory.key,
      content: memory.content,
      structured_data: memory.structuredData,
      embedding_vector: embedding,
      metadata: memory.metadata,
      importance: memory.importance,
      expires_at: memory.expiresAt || (memory.type === MemoryType.SHORT_TERM
        ? new Date(Date.now() + this.SHORT_TERM_TTL_HOURS * 60 * 60 * 1000)
        : null),
    });

    const saved = await this.memoryRepo.save(entity);

    this.eventEmitter.emit('ai-agent.memory.stored', {
      memoryId: saved.id,
      agentId,
      organizationId,
      type: memory.type,
      key: memory.key,
    });

    return saved;
  }

  async storeMemories(
    agentId: string,
    organizationId: string,
    memories: StoredMemory[]
  ): Promise<AgentMemoryEntity[]> {
    const entities = memories.map(m => {
      const embedding = this.generateEmbedding(m.content);
      return this.memoryRepo.create({
        agent_id: agentId,
        organization_id: organizationId,
        type: m.type,
        key: m.key,
        content: m.content,
        structured_data: m.structuredData,
        embedding_vector: embedding,
        metadata: m.metadata,
        importance: m.importance,
        expires_at: m.expiresAt || (m.type === MemoryType.SHORT_TERM
          ? new Date(Date.now() + this.SHORT_TERM_TTL_HOURS * 60 * 60 * 1000)
          : null),
      });
    });

    const saved = await this.memoryRepo.save(entities);

    this.eventEmitter.emit('ai-agent.memories.stored', {
      count: saved.length,
      agentId,
      organizationId,
    });

    return saved;
  }

  async retrieveMemories(
    agentId: string,
    organizationId: string,
    query: MemoryQuery = {}
  ): Promise<AgentMemoryEntity[]> {
    const qb = this.memoryRepo.createQueryBuilder('m')
      .where('m.agent_id = :agentId', { agentId })
      .andWhere('m.organization_id = :orgId', { orgId: organizationId })
      .andWhere('m.is_active = :active', { active: true });

    if (query.types?.length) {
      qb.andWhere('m.type IN (:...types)', { types: query.types });
    }

    if (query.keys?.length) {
      qb.andWhere('m.key IN (:...keys)', { keys: query.keys });
    }

    if (query.tags?.length) {
      qb.andWhere('m.metadata->\'tags\' @> :tags', { tags: JSON.stringify(query.tags) });
    }

    if (query.importance) {
      qb.andWhere('m.importance >= :importance', { importance: query.importance });
    }

    if (query.since) {
      qb.andWhere('m.created_at >= :since', { since: query.since });
    }

    if (query.until) {
      qb.andWhere('m.created_at <= :until', { until: query.until });
    }

    // Exclude expired short-term memories
    qb.andWhere('(m.expires_at IS NULL OR m.expires_at > :now)', { now: new Date() });

    // Order by importance and recency
    qb.orderBy('m.importance', 'DESC')
      .addOrderBy('m.last_accessed_at', 'DESC')
      .addOrderBy('m.created_at', 'DESC');

    if (query.limit) {
      qb.take(query.limit);
    }
    if (query.offset) {
      qb.skip(query.offset);
    }

    const memories = await qb.getMany();

    // Update access tracking
    if (memories.length > 0) {
      await this.updateAccessTracking(memories.map(m => m.id));
    }

    return memories;
  }

  async searchMemoriesByContent(
    agentId: string,
    organizationId: string,
    searchText: string,
    options: { limit?: number; threshold?: number } = {}
  ): Promise<AgentMemoryEntity[]> {
    const { limit = 10, threshold = 0.7 } = options;

    // Simplified text search - in reality use vector similarity search
    const memories = await this.memoryRepo
      .createQueryBuilder('m')
      .where('m.agent_id = :agentId', { agentId })
      .andWhere('m.organization_id = :orgId', { orgId: organizationId })
      .andWhere('m.is_active = :active', { active: true })
      .andWhere('(m.expires_at IS NULL OR m.expires_at > :now)', { now: new Date() })
      .andWhere('m.content ILIKE :search', { search: `%${searchText}%` })
      .orderBy('m.importance', 'DESC')
      .addOrderBy('m.created_at', 'DESC')
      .take(limit)
      .getMany();

    if (memories.length > 0) {
      await this.updateAccessTracking(memories.map(m => m.id));
    }

    return memories;
  }

  async searchMemoriesByEmbedding(
    agentId: string,
    organizationId: string,
    queryEmbedding: number[],
    options: { limit?: number; threshold?: number } = {}
  ): Promise<AgentMemoryEntity[]> {
    // This would use pgvector or similar for actual vector similarity search
    // For now, fall back to text search
    return this.searchMemoriesByContent(agentId, organizationId, '', options);
  }

  private async updateAccessTracking(memoryIds: string[]): Promise<void> {
    if (memoryIds.length === 0) return;

    await this.memoryRepo
      .createQueryBuilder()
      .update(AgentMemoryEntity)
      .set({
        access_count: () => 'access_count + 1',
        last_accessed_at: new Date(),
      })
      .where('id IN (:...ids)', { ids: memoryIds })
      .execute();
  }

  async updateMemory(
    memoryId: string,
    updates: Partial<Pick<AgentMemoryEntity, 'content' | 'structured_data' | 'metadata' | 'importance' | 'key'>>
  ): Promise<AgentMemoryEntity | null> {
    const memory = await this.memoryRepo.findOne({ where: { id: memoryId } });
    if (!memory) return null;

    Object.assign(memory, updates);

    // Regenerate embedding if content changed
    if (updates.content) {
      memory.embedding_vector = await this.generateEmbedding(updates.content);
    }

    return this.memoryRepo.save(memory);
  }

  async consolidateMemories(agentId: string, organizationId: string): Promise<{
    consolidated: number;
    promoted: number;
    archived: number;
  }> {
    // Find short-term memories that have been accessed frequently
    const shortTermMemories = await this.memoryRepo.find({
      where: {
        agent_id: agentId,
        organization_id: organizationId,
        type: MemoryType.SHORT_TERM,
        is_active: true,
      },
    });

    let consolidated = 0;
    let promoted = 0;
    let archived = 0;

    for (const memory of shortTermMemories) {
      // Promote frequently accessed memories to long-term
      if (memory.access_count >= 5 && memory.importance >= MemoryImportance.MEDIUM) {
        memory.type = MemoryType.LONG_TERM;
        memory.expires_at = null;
        memory.importance = Math.min(memory.importance + 1, MemoryImportance.CRITICAL);
        memory.consolidation_count++;
        await this.memoryRepo.save(memory);
        promoted++;
      }
      // Consolidate similar memories
      else if (memory.consolidation_count > 0) {
        consolidated++;
      }
      // Archive old, unaccessed memories
      else if (memory.access_count === 0 && memory.created_at < new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)) {
        memory.is_active = false;
        await this.memoryRepo.save(memory);
        archived++;
      }
    }

    this.logger.log(`Memory consolidation for agent ${agentId}: ${consolidated} consolidated, ${promoted} promoted, ${archived} archived`);

    return { consolidated, promoted, archived };
  }

  async evictOldMemories(agentId: string, organizationId: string, keepCount = 5000): Promise<number> {
    const memories = await this.memoryRepo
      .createQueryBuilder('m')
      .where('m.agent_id = :agentId', { agentId })
      .andWhere('m.organization_id = :orgId', { orgId: organizationId })
      .andWhere('m.is_active = :active', { active: true })
      .orderBy('m.importance', 'ASC')
      .addOrderBy('m.last_accessed_at', 'ASC')
      .addOrderBy('m.created_at', 'ASC')
      .skip(keepCount)
      .take(1000)
      .getMany();

    if (memories.length === 0) return 0;

    const ids = memories.map(m => m.id);
    await this.memoryRepo
      .createQueryBuilder()
      .update(AgentMemoryEntity)
      .set({ is_active: false })
      .where('id IN (:...ids)', { ids })
      .execute();

    this.logger.log(`Evicted ${ids.length} old memories for agent ${agentId}`);
    return ids.length;
  }

  async deleteMemory(memoryId: string): Promise<boolean> {
    const result = await this.memoryRepo.delete({ id: memoryId });
    return (result.affected || 0) > 0;
  }

  async getMemoryStats(agentId: string, organizationId: string): Promise<{
    total: number;
    byType: Record<MemoryType, number>;
    byImportance: Record<MemoryImportance, number>;
    oldestMemory: Date | null;
    newestMemory: Date | null;
    totalSizeBytes: number;
  }> {
    const memories = await this.memoryRepo.find({
      where: { agent_id: agentId, organization_id: organizationId, is_active: true },
      select: ['type', 'importance', 'created_at', 'content'],
    });

    const byType: Record<MemoryType, number> = {
      [MemoryType.SHORT_TERM]: 0,
      [MemoryType.LONG_TERM]: 0,
      [MemoryType.EPISODIC]: 0,
      [MemoryType.PROCEDURAL]: 0,
      [MemoryType.SEMANTIC]: 0,
      [MemoryType.WORKING]: 0,
      [MemoryType.DECLARATIVE]: 0,
      [MemoryType.SENSORY]: 0,
    };

    const byImportance: Record<MemoryImportance, number> = {
      [MemoryImportance.LOW]: 0,
      [MemoryImportance.MEDIUM]: 0,
      [MemoryImportance.HIGH]: 0,
      [MemoryImportance.CRITICAL]: 0,
    };

    let totalSize = 0;
    let oldest: Date | null = null;
    let newest: Date | null = null;

    for (const m of memories) {
      byType[m.type]++;
      byImportance[m.importance]++;
      totalSize += Buffer.byteLength(m.content, 'utf8');

      if (!oldest || m.created_at < oldest) oldest = m.created_at;
      if (!newest || m.created_at > newest) newest = m.created_at;
    }

    return {
      total: memories.length,
      byType,
      byImportance,
      oldestMemory: oldest,
      newestMemory: newest,
      totalSizeBytes: totalSize,
    };
  }

  async extractMemoriesFromExecution(
    agentId: string,
    organizationId: string,
    execution: any
  ): Promise<StoredMemory[]> {
    const memories: StoredMemory[] = [];

    // Extract key decisions
    if (execution.decisions) {
      for (const decision of execution.decisions) {
        memories.push({
          key: `decision:${decision.decision_id}`,
          content: `Decision: ${decision.type}. Reasoning: ${decision.reasoning}. Chose: ${decision.chosen_option}`,
          type: MemoryType.EPISODIC,
          importance: MemoryImportance.HIGH,
          metadata: {
            source: 'execution',
            source_id: execution.id,
            tags: ['decision', decision.type],
            entities_mentioned: [],
          },
        });
      }
    }

    // Extract tool usage patterns
    if (execution.steps) {
      const toolUsage = execution.steps
        .filter((s: any) => s.status === 'completed')
        .map((s: any) => s.tool);

      if (toolUsage.length > 0) {
        memories.push({
          key: `tool_pattern:${execution.id}`,
          content: `Tools used in sequence: ${toolUsage.join(' -> ')}`,
          type: MemoryType.PROCEDURAL,
          importance: MemoryImportance.MEDIUM,
          metadata: {
            source: 'execution',
            source_id: execution.id,
            tags: ['tool_usage', 'pattern'],
          },
        });
      }
    }

    // Extract outcomes
    if (execution.output) {
      memories.push({
        key: `outcome:${execution.id}`,
        content: `Execution result: ${JSON.stringify(execution.output)}`,
        type: MemoryType.EPISODIC,
        importance: execution.status === 'completed' ? MemoryImportance.HIGH : MemoryImportance.MEDIUM,
        metadata: {
          source: 'execution',
          source_id: execution.id,
          tags: ['outcome', execution.status],
        },
      });
    }

    // Extract errors as learning
    if (execution.error_message) {
      memories.push({
        key: `error:${execution.id}`,
        content: `Error during ${execution.agent?.name || 'unknown agent'}: ${execution.error_message}`,
        type: MemoryType.EPISODIC,
        importance: MemoryImportance.HIGH,
        metadata: {
          source: 'execution',
          source_id: execution.id,
          tags: ['error', 'learning'],
        },
      });
    }

    return memories;
  }

  private async generateEmbedding(text: string): Promise<number[]> {
    // Simplified - in reality use OpenAI embeddings, Sentence Transformers, etc.
    // Return a dummy 384-dimension vector (typical for MiniLM)
    const hash = this.simpleHash(text);
    const embedding = new Array(384).fill(0);
    for (let i = 0; i < 384; i++) {
      embedding[i] = Math.sin(hash + i) * 0.5;
    }
    return embedding;
  }

  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
}
