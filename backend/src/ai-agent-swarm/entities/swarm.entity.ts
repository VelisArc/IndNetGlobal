import {
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SwarmAgentEntity } from './swarm-agent.entity';
import { SwarmTaskEntity } from './swarm-task.entity';
import { SwarmTopologyEntity } from './swarm-topology.entity';

export enum SwarmStatus {
  DRAFT = 'draft',
  INITIALIZING = 'initializing',
  ACTIVE = 'active',
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPED = 'stopped',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum SwarmType {
  HIERARCHICAL = 'hierarchical',
  MESH = 'mesh',
  STAR = 'star',
  RING = 'ring',
  TREE = 'tree',
  HYBRID = 'hybrid',
  DYNAMIC = 'dynamic',
  FEDERATED = 'federated',
}

export interface SwarmObjectives {
  primary: string;
  secondary?: string[];
  successCriteria: Record<string, any>;
  constraints?: Record<string, any>;
  kpis?: Record<string, any>;
}

export interface SwarmTopologyDefinition {
  type: SwarmType;
  parameters: Record<string, any>;
}

export interface SwarmConfiguration {
  maxAgents: number;
  maxConcurrentTasks: number;
  taskTimeoutMinutes: number;
  communicationTimeoutMs: number;
  consensusThreshold: number;
  retryPolicy: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelayMs: number;
  };
  resourceLimits: {
    maxTokensPerAgent: number;
    maxMemoryMB: number;
    maxCpuPercent: number;
  };
  monitoring: {
    metricsIntervalSeconds: number;
    healthCheckIntervalSeconds: number;
    alertThresholds: {
      errorRate: number;
      avgTaskDurationMs: number;
      agentUtilization: number;
    };
  };
}

export interface SwarmMetrics {
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  avgTaskDurationMs: number;
  totalTokensUsed: number;
  totalCostUsd: number;
  communicationCount: number;
  consensusRounds: number;
  uptimePercent: number;
  lastActivityAt: Date | null;
}

@Entity('ai_swarms')
@Index(['tenantId', 'status'])
@Index(['topologyId', 'status'])
export class Swarm {
  @PrimaryColumn('uuid')
  swarmId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 100 })
  topologyId: string;

  @Column({ length: 50, default: 'initializing' })
  status: string;

  @Column('jsonb')
  agentIds: string[];

  @Column('jsonb', { nullable: true })
  configuration: any;

  @Column('jsonb', { nullable: true })
  sharedMemory: any;

  @Column('jsonb', { nullable: true })
  globalContext: any;

  @Column({ default: 0 })
  executionCount: number;

  @Column({ default: 0 })
  successCount: number;

  @Column({ default: 0 })
  errorCount: number;

  @Column({ nullable: true })
  lastExecutedAt: Date;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * Rich swarm entity used by the swarm orchestration services.
 * Complements the lightweight {@link Swarm} runtime record above.
 */
@Entity('ai_swarm_entities')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'swarmType'])
@Index(['createdById'])
export class SwarmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: SwarmType,
    default: SwarmType.MESH,
  })
  swarmType: SwarmType;

  @Column({
    type: 'enum',
    enum: SwarmStatus,
    default: SwarmStatus.DRAFT,
  })
  @Index()
  status: SwarmStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Partial<SwarmConfiguration>;

  @Column({ type: 'jsonb', nullable: true })
  topology: SwarmTopologyDefinition;

  @Column({ type: 'jsonb', nullable: true })
  objectives: SwarmObjectives;

  @Column({ type: 'jsonb', nullable: true })
  globalContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sharedMemory: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Partial<SwarmMetrics>;

  @Column({ type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'text', nullable: true })
  failureReason: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Inverse relations
  @OneToMany(() => SwarmAgentEntity, (agent) => agent.swarm, { cascade: false })
  agents: SwarmAgentEntity[];

  @OneToMany(() => SwarmTaskEntity, (task) => task.swarm, { cascade: false })
  tasks: SwarmTaskEntity[];

  @OneToMany(() => SwarmTopologyEntity, (topology) => topology.swarm, { cascade: false })
  topologies: SwarmTopologyEntity[];
}