import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('ai_agent_memory_entries')
@Index(['agentId', 'organizationId'])
@Index(['type'])
@Index(['timestamp'])
export class MemoryEntryEntity {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column('simple-json')
  content: any;

  @Column('decimal', { precision: 3, scale: 2 })
  importance: number;

  @CreateDateColumn()
  timestamp: Date;

  @Column('simple-json')
  tags: string[];

  @Column('simple-json', { nullable: true })
  embedding: number[];

  @Column('int', { default: 0 })
  accessCount: number;

  @Column('timestamp')
  lastAccessed: Date;
}

@Entity('ai_agent_episodic_memory')
@Index(['agentId', 'organizationId'])
@Index(['timestamp'])
export class EpisodicMemoryEntity {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @Column('text')
  task: string;

  @Column({ type: 'varchar', length: 20 })
  outcome: string;

  @Column('simple-json')
  keyLearnings: string[];

  @Column('simple-json', { nullable: true })
  steps: any[];

  @CreateDateColumn()
  timestamp: Date;

  @Column('int')
  durationMs: number;

  @Column('int')
  toolCalls: number;
}

@Entity('ai_agent_semantic_memory')
@Index(['agentId', 'organizationId'])
@Index(['concept'])
@Index(['confidence'])
export class SemanticMemoryEntity {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column('text')
  concept: string;

  @Column('simple-json')
  knowledge: Record<string, any>;

  @Column('decimal', { precision: 3, scale: 2 })
  confidence: number;

  @Column('text')
  source: string;

  @Column('timestamp')
  lastUpdated: Date;

  @Column('int', { default: 0 })
  accessCount: number;

  @Column('simple-json', { nullable: true })
  relatedConcepts: string[];
}

@Entity('ai_agent_procedural_memory')
@Index(['agentId', 'organizationId'])
@Index(['procedure'])
@Index(['successRate'])
export class ProceduralMemoryEntity {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column('text')
  procedure: string;

  @Column('simple-json')
  steps: any[];

  @Column('decimal', { precision: 3, scale: 2 })
  successRate: number;

  @Column('int')
  avgDuration: number;

  @Column('int')
  avgToolCalls: number;

  @Column('timestamp')
  lastUsed: Date;

  @Column('int', { default: 0 })
  useCount: number;

  @Column('simple-json', { nullable: true })
  variations: any[];
}
