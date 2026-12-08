import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SwarmEntity } from './swarm.entity';
import { SwarmAgentEntity } from './swarm-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum MemoryType {
  SHORT_TERM = 'short_term',
  LONG_TERM = 'long_term',
  EPISODIC = 'episodic',
  SEMANTIC = 'semantic',
  PROCEDURAL = 'procedural',
  WORKING = 'working',
  SHARED = 'shared',
  EXTERNAL = 'external',
}

export enum MemoryScope {
  AGENT = 'agent',
  SWARM = 'swarm',
  CLUSTER = 'cluster',
  GLOBAL = 'global',
  ORGANIZATION = 'organization',
}

@Entity('ai_agent_swarm_memories')
@Index(['swarmId', 'type'])
@Index(['agentId', 'type'])
@Index(['scope', 'key'])
@Index(['expiresAt'])
export class SwarmMemoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  swarmId: string;

  @ManyToOne(() => SwarmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarmId' })
  swarm: SwarmEntity;

  @Column({ type: 'varchar', length: 50, nullable: true })
  agentId: string;

  @ManyToOne(() => SwarmAgentEntity, agent => agent.memories, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agentId' })
  agent: SwarmAgentEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: MemoryType,
    default: MemoryType.SHORT_TERM,
  })
  type: MemoryType;

  @Column({
    type: 'enum',
    enum: MemoryScope,
    default: MemoryScope.AGENT,
  })
  scope: MemoryScope;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  key: string;

  @Column({ type: 'jsonb', nullable: true })
  value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  embedding: number[];

  @Column({ type: 'float', default: 0.5 })
  importance: number;

  @Column({ type: 'int', default: 0 })
  accessCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastAccessedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    source: string;
    confidence: number;
    tags: string[];
    relatedKeys: string[];
    version: number;
    checksum: string;
    compressed: boolean;
    encrypted: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  consolidation: {
    consolidatedFrom: string[];
    consolidatedAt: Date;
    consolidationVersion: number;
    summary: string;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}