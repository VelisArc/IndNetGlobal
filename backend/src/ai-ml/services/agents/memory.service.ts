import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { EmbeddingService } from '../embedding.service';
import { EmbeddingModel, EmbeddingSourceType } from '../../entities/embedding.entity';
import { ConfigService } from '@nestjs/config';
import {
  MemoryEntryEntity,
  EpisodicMemoryEntity,
  SemanticMemoryEntity,
  ProceduralMemoryEntity,
} from '../../entities/agent/agent-memory.entity';

export interface MemoryEntry {
  id: string;
  type: 'observation' | 'action' | 'result' | 'reflection' | 'fact';
  content: any;
  importance: number; // 0-1
  timestamp: Date;
  tags: string[];
  embedding?: number[];
  accessCount: number;
  lastAccessed: Date;
}

export interface EpisodicMemory {
  id: string;
  executionId: string;
  task: string;
  outcome: 'success' | 'partial' | 'failure';
  keyLearnings: string[];
  steps: any[];
  timestamp: Date;
  durationMs: number;
  toolCalls: number;
}

export interface SemanticMemory {
  id: string;
  concept: string;
  knowledge: Record<string, any>;
  confidence: number; // 0-1
  source: string;
  lastUpdated: Date;
  accessCount: number;
  relatedConcepts: string[];
}

export interface ProceduralMemory {
  id: string;
  procedure: string;
  steps: PlanStep[];
  successRate: number;
  avgDuration: number;
  avgToolCalls: number;
  lastUsed: Date;
  useCount: number;
  variations: ProcedureVariation[];
}

export interface PlanStep {
  id: string;
  description: string;
  tool: string;
  parameters: Record<string, any>;
  dependsOn: string[];
  estimatedDuration: number;
}

export interface ProcedureVariation {
  context: Record<string, any>;
  steps: PlanStep[];
  successRate: number;
  useCount: number;
}

export interface AgentMemory {
  shortTerm: MemoryEntry[];
  longTerm: MemoryEntry[];
  episodic: EpisodicMemory[];
  semantic: SemanticMemory[];
  procedural: ProceduralMemory[];
}

@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);
  private memoryCache: Map<string, AgentMemory> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  private cacheTimestamps: Map<string, number> = new Map();

  constructor(
    @InjectRepository(MemoryEntryEntity)
    private readonly memoryEntryRepository: Repository<MemoryEntryEntity>,
    @InjectRepository(EpisodicMemoryEntity)
    private readonly episodicMemoryRepository: Repository<EpisodicMemoryEntity>,
    @InjectRepository(SemanticMemoryEntity)
    private readonly semanticMemoryRepository: Repository<SemanticMemoryEntity>,
    @InjectRepository(ProceduralMemoryEntity)
    private readonly proceduralMemoryRepository: Repository<ProceduralMemoryEntity>,
    private readonly embeddingService: EmbeddingService,
    private readonly configService: ConfigService,
  ) {}

  async getRelevantMemory(agentId: string, organizationId: string, query: any): Promise<AgentMemory> {
    const cacheKey = `${agentId}:${organizationId}`;

    // Check cache
    if (this.isCacheValid(cacheKey)) {
      const cached = this.memoryCache.get(cacheKey);
      if (cached) {
        return this.filterRelevantMemory(cached, query);
      }
    }

    // Load from database
    const memory = await this.loadMemoryFromDB(agentId, organizationId);
    this.memoryCache.set(cacheKey, memory);
    this.cacheTimestamps.set(cacheKey, Date.now());

    return this.filterRelevantMemory(memory, query);
  }

  private isCacheValid(cacheKey: string): boolean {
    const timestamp = this.cacheTimestamps.get(cacheKey);
    return timestamp !== undefined && (Date.now() - timestamp) < this.CACHE_TTL;
  }

  private async loadMemoryFromDB(agentId: string, organizationId: string): Promise<AgentMemory> {
    const [shortTerm, longTerm, episodic, semantic, procedural] = await Promise.all([
      this.memoryEntryRepository.find({
        where: { agentId, organizationId, type: In(['observation', 'action', 'result']) },
        order: { timestamp: 'DESC' },
        take: 100,
      }),
      this.memoryEntryRepository.find({
        where: { agentId, organizationId, type: In(['reflection', 'fact']) },
        order: { importance: 'DESC', timestamp: 'DESC' },
        take: 200,
      }),
      this.episodicMemoryRepository.find({
        where: { agentId, organizationId },
        order: { timestamp: 'DESC' },
        take: 50,
      }),
      this.semanticMemoryRepository.find({
        where: { agentId, organizationId },
        order: { confidence: 'DESC', accessCount: 'DESC' },
        take: 200,
      }),
      this.proceduralMemoryRepository.find({
        where: { agentId, organizationId },
        order: { successRate: 'DESC', useCount: 'DESC' },
        take: 50,
      }),
    ]);

    return {
      shortTerm: shortTerm.map(this.mapMemoryEntry),
      longTerm: longTerm.map(this.mapMemoryEntry),
      episodic: episodic.map(this.mapEpisodicMemory),
      semantic: semantic.map(this.mapSemanticMemory),
      procedural: procedural.map(this.mapProceduralMemory),
    };
  }

  private filterRelevantMemory(memory: AgentMemory, query: any): AgentMemory {
    // Use embeddings to find semantically relevant memories
    // For now, return recent and important memories
    const queryStr = JSON.stringify(query).toLowerCase();

    return {
      shortTerm: memory.shortTerm
        .filter(m => this.isRelevant(m.content, queryStr))
        .slice(0, 20),
      longTerm: memory.longTerm
        .filter(m => this.isRelevant(m.content, queryStr) || m.importance > 0.8)
        .slice(0, 50),
      episodic: memory.episodic
        .filter(e => this.isRelevant(e.task, queryStr) || e.outcome === 'failure')
        .slice(0, 10),
      semantic: memory.semantic
        .filter(s => this.isRelevant(s.concept, queryStr) || s.confidence > 0.9)
        .slice(0, 20),
      procedural: memory.procedural
        .filter(p => this.isRelevant(p.procedure, queryStr) || p.successRate > 0.8)
        .slice(0, 10),
    };
  }

  private isRelevant(content: any, query: string): boolean {
    const str = JSON.stringify(content).toLowerCase();
    const queryTerms = query.split(/\s+/).filter(t => t.length > 2);
    return queryTerms.some(term => str.includes(term));
  }

  async recordExecutionStep(
    agentId: string,
    organizationId: string,
    step: {
      executionId: string;
      step: number;
      action: string;
      reasoning: string;
      result: any;
      success: boolean;
    }
  ): Promise<void> {
    const entries: MemoryEntry[] = [
      {
        id: `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        type: 'action',
        content: { action: step.action, reasoning: step.reasoning },
        importance: 0.6,
        timestamp: new Date(),
        tags: [step.action, 'execution_step'],
        accessCount: 0,
        lastAccessed: new Date(),
      },
      {
        id: `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        type: 'result',
        content: { result: step.result, success: step.success },
        importance: step.success ? 0.7 : 0.9, // Failures are more important to remember
        timestamp: new Date(),
        tags: [step.action, 'execution_result', step.success ? 'success' : 'failure'],
        accessCount: 0,
        lastAccessed: new Date(),
      },
    ];

    // Generate embeddings for semantic search
    for (const entry of entries) {
      try {
        const embedding = await this.embeddingService.generateEmbeddings(organizationId, {
          organization_id: organizationId,
          source_type: EmbeddingSourceType.CUSTOM,
          items: [{
            source_id: `${agentId}:${entry.id}`,
            content: JSON.stringify(entry.content),
            metadata: { agent_id: agentId, memory_type: entry.type },
          }],
          model: EmbeddingModel.TEXT_EMBEDDING_3_SMALL,
        });
        entry.embedding = embedding[0]?.vector;
      } catch (error) {
        this.logger.warn(`Failed to generate embedding for memory: ${error.message}`);
      }
    }

    // Save to database
    const entities = entries.map(e => this.memoryEntryRepository.create({
      id: e.id,
      agentId,
      organizationId,
      type: e.type,
      content: e.content,
      importance: e.importance,
      timestamp: e.timestamp,
      tags: e.tags,
      embedding: e.embedding,
      accessCount: e.accessCount,
      lastAccessed: e.lastAccessed,
    }));

    await this.memoryEntryRepository.save(entities);

    // Invalidate cache
    this.invalidateCache(`${agentId}:${organizationId}`);
  }

  async recordEpisodicMemory(
    agentId: string,
    organizationId: string,
    memory: {
      executionId: string;
      task: string;
      outcome: 'success' | 'partial' | 'failure';
      keyLearnings: string[];
      timestamp: Date;
    }
  ): Promise<void> {
    const entity = this.episodicMemoryRepository.create({
      id: `epi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      agentId,
      organizationId,
      executionId: memory.executionId,
      task: memory.task,
      outcome: memory.outcome,
      keyLearnings: memory.keyLearnings,
      timestamp: memory.timestamp,
    });

    await this.episodicMemoryRepository.save(entity);
    this.invalidateCache(`${agentId}:${organizationId}`);
  }

  async updateSemanticMemory(
    agentId: string,
    organizationId: string,
    learning: {
      concept: string;
      knowledge: Record<string, any>;
      confidence: number;
      source: string;
    }
  ): Promise<void> {
    // Check if concept exists
    let existing = await this.semanticMemoryRepository.findOne({
      where: { agentId, organizationId, concept: learning.concept },
    });

    if (existing) {
      // Update with higher confidence or merge knowledge
      if (learning.confidence > existing.confidence) {
        existing.confidence = learning.confidence;
        existing.knowledge = { ...existing.knowledge, ...learning.knowledge };
        existing.lastUpdated = new Date();
        existing.source = learning.source;
      }
      existing.accessCount++;
      await this.semanticMemoryRepository.save(existing);
    } else {
      const entity = this.semanticMemoryRepository.create({
        id: `sem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        agentId,
        organizationId,
        concept: learning.concept,
        knowledge: learning.knowledge,
        confidence: learning.confidence,
        source: learning.source,
        lastUpdated: new Date(),
        accessCount: 1,
        relatedConcepts: [],
      });
      await this.semanticMemoryRepository.save(entity);
    }

    this.invalidateCache(`${agentId}:${organizationId}`);
  }

  async updateProceduralMemory(
    agentId: string,
    organizationId: string,
    procedure: {
      procedure: string;
      steps: PlanStep[];
      successRate: number;
      avgDuration: number;
      avgToolCalls: number;
    }
  ): Promise<void> {
    let existing = await this.proceduralMemoryRepository.findOne({
      where: { agentId, organizationId, procedure: procedure.procedure },
    });

    if (existing) {
      // Update running averages
      const totalUses = existing.useCount + 1;
      existing.successRate = (existing.successRate * existing.useCount + procedure.successRate) / totalUses;
      existing.avgDuration = (existing.avgDuration * existing.useCount + procedure.avgDuration) / totalUses;
      existing.avgToolCalls = (existing.avgToolCalls * existing.useCount + procedure.avgToolCalls) / totalUses;
      existing.useCount = totalUses;
      existing.lastUsed = new Date();

      // Add variation if steps differ significantly
      const stepsDiffer = JSON.stringify(existing.steps) !== JSON.stringify(procedure.steps);
      if (stepsDiffer) {
        const variations = existing.variations || [];
        variations.push({
          context: {},
          steps: procedure.steps,
          successRate: procedure.successRate,
          useCount: 1,
        });
        existing.variations = variations.slice(-10); // Keep last 10 variations
      }

      await this.proceduralMemoryRepository.save(existing);
    } else {
      const entity = this.proceduralMemoryRepository.create({
        id: `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        agentId,
        organizationId,
        procedure: procedure.procedure,
        steps: procedure.steps,
        successRate: procedure.successRate,
        avgDuration: procedure.avgDuration,
        avgToolCalls: procedure.avgToolCalls,
        lastUsed: new Date(),
        useCount: 1,
        variations: [],
      });
      await this.proceduralMemoryRepository.save(entity);
    }

    this.invalidateCache(`${agentId}:${organizationId}`);
  }

  async consolidateMemory(agentId: string, organizationId: string): Promise<void> {
    this.logger.log(`Consolidating memory for agent ${agentId}`);

    // Move important short-term memories to long-term
    const shortTerm = await this.memoryEntryRepository.find({
      where: { agentId, organizationId, type: In(['observation', 'action', 'result']) },
      order: { importance: 'DESC', timestamp: 'DESC' },
    });

    for (const entry of shortTerm) {
      if (entry.importance > 0.75 && entry.type !== 'fact') {
        // Promote to long-term as fact/reflection
        entry.type = 'fact';
        entry.importance = Math.min(entry.importance + 0.1, 1.0);
        await this.memoryEntryRepository.save(entry);
      }
    }

    // Decay old memories
    await this.decayOldMemories(agentId, organizationId);

    // Extract patterns from episodic memories
    await this.extractSemanticPatterns(agentId, organizationId);

    // Merge similar procedural memories
    await this.mergeSimilarProcedures(agentId, organizationId);

    this.invalidateCache(`${agentId}:${organizationId}`);
  }

  private async decayOldMemories(agentId: string, organizationId: string): Promise<void> {
    const decayThreshold = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // 90 days

    // Decay importance of old, rarely accessed memories
    const oldMemories = await this.memoryEntryRepository.find({
      where: { agentId, organizationId, timestamp: LessThan(decayThreshold) },
    });

    for (const memory of oldMemories) {
      if (memory.accessCount < 3 && memory.importance > 0.3) {
        memory.importance = Math.max(memory.importance - 0.05, 0.1);
        await this.memoryEntryRepository.save(memory);
      }
    }

    // Archive very old, low-importance memories
    const archiveThreshold = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000); // 1 year
    const toArchive = await this.memoryEntryRepository.find({
      where: { agentId, organizationId, timestamp: LessThan(archiveThreshold), importance: LessThan(0.3) },
    });

    for (const memory of toArchive) {
      // Move to cold storage (separate table) or delete
      await this.memoryEntryRepository.remove(memory);
    }
  }

  private async extractSemanticPatterns(agentId: string, organizationId: string): Promise<void> {
    // Analyze recent episodic memories for patterns
    const recentEpisodic = await this.episodicMemoryRepository.find({
      where: { agentId, organizationId },
      order: { timestamp: 'DESC' },
      take: 100,
    });

    // Group by task type and extract common patterns
    const taskGroups: Record<string, EpisodicMemoryEntity[]> = {};
    for (const episode of recentEpisodic) {
      const taskType = this.categorizeTask(episode.task);
      if (!taskGroups[taskType]) taskGroups[taskType] = [];
      taskGroups[taskType].push(episode);
    }

    for (const [taskType, episodes] of Object.entries(taskGroups)) {
      if (episodes.length >= 3) {
        const successRate = episodes.filter(e => e.outcome === 'success').length / episodes.length;
        const avgDuration = episodes.reduce((sum, e) => sum + e.durationMs, 0) / episodes.length;

        await this.updateSemanticMemory(agentId, organizationId, {
          concept: `task_pattern_${taskType}`,
          knowledge: {
            taskType,
            sampleSize: episodes.length,
            successRate,
            avgDurationMs: avgDuration,
            commonFailures: this.extractCommonFailures(episodes),
          },
          confidence: Math.min(0.5 + episodes.length * 0.05, 0.95),
          source: 'pattern_extraction',
        });
      }
    }
  }

  private categorizeTask(task: string): string {
    const lower = task.toLowerCase();
    if (lower.includes('procure') || lower.includes('purchase') || lower.includes('rfq') || lower.includes('quote')) {
      return 'procurement';
    }
    if (lower.includes('inventory') || lower.includes('stock') || lower.includes('replenish')) {
      return 'inventory';
    }
    if (lower.includes('financial') || lower.includes('invoice') || lower.includes('payment') || lower.includes('budget')) {
      return 'financial';
    }
    if (lower.includes('supplier') || lower.includes('vendor') || lower.includes('risk')) {
      return 'supplier_management';
    }
    return 'general';
  }

  private extractCommonFailures(episodes: EpisodicMemoryEntity[]): string[] {
    const failures = episodes.filter(e => e.outcome === 'failure');
    const failurePatterns: Record<string, number> = {};

    for (const episode of failures) {
      for (const learning of episode.keyLearnings) {
        failurePatterns[learning] = (failurePatterns[learning] || 0) + 1;
      }
    }

    return Object.entries(failurePatterns)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pattern]) => pattern);
  }

  private async mergeSimilarProcedures(agentId: string, organizationId: string): Promise<void> {
    const procedures = await this.proceduralMemoryRepository.find({
      where: { agentId, organizationId },
    });

    // Group by similar procedure names
    const groups: Record<string, ProceduralMemoryEntity[]> = {};
    for (const proc of procedures) {
      const key = this.normalizeProcedureName(proc.procedure);
      if (!groups[key]) groups[key] = [];
      groups[key].push(proc);
    }

    for (const [name, procs] of Object.entries(groups)) {
      if (procs.length > 1) {
        // Keep the best one, merge variations into it
        const best = procs.sort((a, b) => b.successRate - a.successRate)[0];

        for (const proc of procs) {
          if (proc.id !== best.id) {
            // Merge variations
            best.variations = [...(best.variations || []), ...(proc.variations || [])];
            // Update usage stats
            best.useCount += proc.useCount;
            // Remove duplicate
            await this.proceduralMemoryRepository.remove(proc);
          }
        }

        await this.proceduralMemoryRepository.save(best);
      }
    }
  }

  private normalizeProcedureName(name: string): string {
    return name.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '_')
      .replace(/(create|generate|make|build|process|handle|manage)/g, '')
      .trim();
  }

  private invalidateCache(cacheKey: string): void {
    this.memoryCache.delete(cacheKey);
    this.cacheTimestamps.delete(cacheKey);
  }

  // Mapping functions
  private mapMemoryEntry(entity: MemoryEntryEntity): MemoryEntry {
    return {
      id: entity.id,
      type: entity.type as MemoryEntry['type'],
      content: entity.content,
      importance: entity.importance,
      timestamp: entity.timestamp,
      tags: entity.tags,
      embedding: entity.embedding,
      accessCount: entity.accessCount,
      lastAccessed: entity.lastAccessed,
    };
  }

  private mapEpisodicMemory(entity: EpisodicMemoryEntity): EpisodicMemory {
    return {
      id: entity.id,
      executionId: entity.executionId,
      task: entity.task,
      outcome: entity.outcome as EpisodicMemory['outcome'],
      keyLearnings: entity.keyLearnings,
      steps: entity.steps || [],
      timestamp: entity.timestamp,
      durationMs: entity.durationMs,
      toolCalls: entity.toolCalls,
    };
  }

  private mapSemanticMemory(entity: SemanticMemoryEntity): SemanticMemory {
    return {
      id: entity.id,
      concept: entity.concept,
      knowledge: entity.knowledge,
      confidence: entity.confidence,
      source: entity.source,
      lastUpdated: entity.lastUpdated,
      accessCount: entity.accessCount,
      relatedConcepts: entity.relatedConcepts,
    };
  }

  private mapProceduralMemory(entity: ProceduralMemoryEntity): ProceduralMemory {
    return {
      id: entity.id,
      procedure: entity.procedure,
      steps: entity.steps,
      successRate: entity.successRate,
      avgDuration: entity.avgDuration,
      avgToolCalls: entity.avgToolCalls,
      lastUsed: entity.lastUsed,
      useCount: entity.useCount,
      variations: entity.variations,
    };
  }

  // Cleanup
  async cleanupOldMemories(olderThanDays: number = 365): Promise<number> {
    const threshold = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

    const [memories, episodic, semantic, procedural] = await Promise.all([
      this.memoryEntryRepository.delete({ timestamp: LessThan(threshold) }),
      this.episodicMemoryRepository.delete({ timestamp: LessThan(threshold) }),
      this.semanticMemoryRepository.delete({ lastUpdated: LessThan(threshold) }),
      this.proceduralMemoryRepository.delete({ lastUsed: LessThan(threshold) }),
    ]);

    return (memories.affected || 0) + (episodic.affected || 0) + (semantic.affected || 0) + (procedural.affected || 0);
  }

  async getMemoryStats(agentId: string, organizationId: string): Promise<any> {
    const [shortTerm, longTerm, episodic, semantic, procedural] = await Promise.all([
      this.memoryEntryRepository.count({ where: { agentId, organizationId, type: In(['observation', 'action', 'result']) } }),
      this.memoryEntryRepository.count({ where: { agentId, organizationId, type: In(['reflection', 'fact']) } }),
      this.episodicMemoryRepository.count({ where: { agentId, organizationId } }),
      this.semanticMemoryRepository.count({ where: { agentId, organizationId } }),
      this.proceduralMemoryRepository.count({ where: { agentId, organizationId } }),
    ]);

    return { shortTerm, longTerm, episodic, semantic, procedural };
  }
}
