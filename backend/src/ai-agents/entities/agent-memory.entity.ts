import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Agent } from './agent.entity';

export enum MemoryType {
  SHORT_TERM = 'short_term',
  LONG_TERM = 'long_term',
  EPISODIC = 'episodic',
  SEMANTIC = 'semantic',
  WORKING = 'working',
  PROCEDURAL = 'procedural',
  DECLARATIVE = 'declarative',
  SENSORY = 'sensory',
}

export enum MemoryScope {
  AGENT = 'agent',
  EXECUTION = 'execution',
  SESSION = 'session',
  ORGANIZATION = 'organization',
  GLOBAL = 'global',
}

export enum MemoryImportance {
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
  CRITICAL = 4,
}

@Entity('agent_memories')
@Index(['agentId', 'type'])
@Index(['scope', 'key'])
@Index(['importance'])
@Index(['lastAccessedAt'])
export class AgentMemory {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  agentId: string;

  @ManyToOne(() => Agent, agent => agent.memories)
  @JoinColumn({ name: 'agentId' })
  agent: Agent;

  @Column({ type: 'enum', enum: MemoryType })
  type: MemoryType;

  @Column({ type: 'enum', enum: MemoryScope, default: MemoryScope.AGENT })
  scope: MemoryScope;

  @Column('varchar', { length: 255 })
  key: string;

  @Column('jsonb')
  value: any;

  @Column('jsonb', { nullable: true })
  embedding: number[];

  @Column('decimal', { precision: 3, scale: 2, default: 0.5 })
  importance: string;

  @Column('decimal', { precision: 3, scale: 2, default: 1.0 })
  confidence: string;

  @Column('jsonb', { nullable: true })
  metadata: MemoryMetadata;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  associations: Association[];

  @Column('int', { default: 0 })
  accessCount: number;

  @Column('timestamp', { nullable: true })
  lastAccessedAt: Date;

  @Column('timestamp', { nullable: true })
  expiresAt: Date;

  @Column('boolean', { default: true })
  persistent: boolean;

  @Column('jsonb', { nullable: true })
  versionHistory: VersionEntry[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface MemoryMetadata {
  source: 'observation' | 'action' | 'result' | 'reflection' | 'communication' | 'inference' | 'external' | 'custom';
  sourceId?: string;
  context?: Record<string, any>;
  tags: string[];
  category?: string;
  domain?: string;
  language?: string;
  certainty: number;
  verification: 'verified' | 'unverified' | 'disputed' | 'automatic';
  privacy: 'public' | 'private' | 'confidential' | 'restricted';
  retentionPolicy?: RetentionPolicy;
}

export interface RetentionPolicy {
  ttl: string;
  archiveAfter: string;
  deleteAfter: string;
  autoArchive: boolean;
}

export interface Association {
  targetKey: string;
  type: 'causal' | 'temporal' | 'semantic' | 'hierarchical' | 'associative' | 'contrastive' | 'custom';
  strength: number;
  direction: 'bidirectional' | 'unidirectional';
  metadata?: Record<string, any>;
}

export interface VersionEntry {
  version: number;
  value: any;
  timestamp: Date;
  changeType: 'create' | 'update' | 'delete' | 'merge' | 'split' | 'transform';
  reason: string;
  author: string;
}

export interface MemoryQuery {
  agentId: string;
  query: string;
  type?: 'short_term' | 'long_term' | 'episodic' | 'semantic' | 'working' | 'procedural';
  limit: number;
  threshold: number;
  filters: MemoryFilter[];
  includeEmbeddings: boolean;
}

export interface MemoryFilter {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'regex';
  value: any;
}

export interface MemoryResult {
  memories: AgentMemory[];
  totalCount: number;
  relevanceScores: number[];
  queryEmbedding?: number[];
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

// Compatibility aliases for the legacy memory service.
export const AgentMemoryEntity = AgentMemory;
export type AgentMemoryEntity = any;
