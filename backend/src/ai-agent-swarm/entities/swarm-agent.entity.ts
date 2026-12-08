import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { SwarmEntity } from './swarm.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SwarmTaskEntity } from './swarm-task.entity';
import { SwarmCommunicationEntity } from './swarm-communication.entity';
import { SwarmMemoryEntity } from './swarm-memory.entity';
import { AgentSwarm } from './agent-swarm.entity';

/**
 * Roles available for swarm agents (values consumed by the swarm service layer).
 */
export const AGENT_ROLE = [
  'coordinator',
  'worker',
  'planner',
  'executor',
  'validator',
  'researcher',
  'analyst',
  'specialist',
  'monitor',
  'communicator',
  'aggregator',
  'critic',
  'optimizer',
  'custom',
] as const;

export type AgentRole = (typeof AGENT_ROLE)[number];

/**
 * Lifecycle statuses for swarm agents.
 */
export const SWARM_AGENT_STATUS = [
  'initializing',
  'idle',
  'active',
  'assigned',
  'busy',
  'waiting',
  'blocked',
  'completed',
  'failed',
  'retired',
  'draining',
  'terminated',
  'offline',
] as const;

export type SwarmAgentStatusValue = (typeof SWARM_AGENT_STATUS)[number];

export enum SwarmAgentRole {
  COORDINATOR = 'coordinator',
  PLANNER = 'planner',
  EXECUTOR = 'executor',
  VALIDATOR = 'validator',
  RESEARCHER = 'researcher',
  ANALYST = 'analyst',
  SPECIALIST = 'specialist',
  MONITOR = 'monitor',
  COMMUNICATOR = 'communicator',
  AGGREGATOR = 'aggregator',
  CRITIC = 'critic',
  OPTIMIZER = 'optimizer',
  CUSTOM = 'custom',
}

export enum SwarmAgentStatus {
  INITIALIZING = 'initializing',
  IDLE = 'idle',
  ASSIGNED = 'assigned',
  RUNNING = 'running',
  WAITING = 'waiting',
  BLOCKED = 'blocked',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TERMINATED = 'terminated',
  OFFLINE = 'offline',
}

@Entity('ai_agent_swarm_agents')
@Index(['swarmId', 'status'])
@Index(['swarmId', 'role'])
@Index(['organizationId', 'status'])
export class SwarmAgentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  swarmId: string;

  @ManyToOne(() => SwarmEntity, swarm => swarm.agents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarmId' })
  swarm: SwarmEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: SwarmAgentRole,
    default: SwarmAgentRole.EXECUTOR,
  })
  role: SwarmAgentRole;

  @Column({
    type: 'enum',
    enum: SwarmAgentStatus,
    default: SwarmAgentStatus.INITIALIZING,
  })
  @Index()
  status: SwarmAgentStatus;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    skills: string[];
    tools: string[];
    domains: string[];
    languages: string[];
    frameworks: string[];
    maxConcurrentTasks: number;
    supportedTaskTypes: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  llmConfiguration: {
    modelId: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    systemPrompt: string;
    promptTemplate: string;
    fewShotExamples: any[];
  };

  @Column({ type: 'jsonb', nullable: true })
  reasoningConfiguration: {
    strategy: 'chain_of_thought' | 'tree_of_thoughts' | 'graph_of_thoughts' | 'react' | 'plan_and_solve' | 'reflexion';
    maxSteps: number;
    maxDepth: number;
    branchingFactor: number;
    enableSelfCorrection: boolean;
    enableReflection: boolean;
    confidenceThreshold: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  memoryConfiguration: {
    shortTermCapacity: number;
    longTermCapacity: number;
    embeddingModel: string;
    similarityThreshold: number;
    consolidationIntervalMinutes: number;
    importanceDecayRate: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  collaborationConfiguration: {
    communicationProtocols: string[];
    messageFormat: 'json' | 'natural_language' | 'structured';
    maxMessageLength: number;
    responseTimeoutMs: number;
    enableBroadcast: boolean;
    enableDirectMessaging: boolean;
    enableGroupMessaging: boolean;
    trustScore: number;
    reputationWeight: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  position: {
    x: number;
    y: number;
    z: number;
    clusterId: string;
    layer: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  connections: {
    inbound: string[];
    outbound: string[];
    bidirectional: string[];
    parentId: string | null;
    childrenIds: string[];
    peersIds: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  state: {
    currentTaskId: string | null;
    taskQueue: string[];
    completedTasks: string[];
    failedTasks: string[];
    context: Record<string, any>;
    workingMemory: Record<string, any>;
    lastHeartbeat: Date;
    consecutiveFailures: number;
    totalTasksProcessed: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  performanceMetrics: {
    tasksCompleted: number;
    tasksFailed: number;
    avgTaskDurationMs: number;
    successRate: number;
    avgTokensPerTask: number;
    avgCostPerTask: number;
    avgQualityScore: number;
    collaborationScore: number;
    innovationScore: number;
    reliabilityScore: number;
    lastEvaluationAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: {
    currentTokens: number;
    currentMemoryMB: number;
    currentCpuPercent: number;
    peakTokens: number;
    peakMemoryMB: number;
    peakCpuPercent: number;
    totalTokensUsed: number;
    totalCostUsd: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  health: {
    status: 'healthy' | 'degraded' | 'unhealthy' | 'critical';
    lastCheck: Date;
    checks: Array<{
      name: string;
      status: 'pass' | 'warn' | 'fail';
      message: string;
      timestamp: Date;
    }>;
    uptimeSeconds: number;
    restarts: number;
    lastRestartAt: Date | null;
  };

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deactivatedAt: Date;

  @Column({ type: 'text', nullable: true })
  deactivationReason: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => SwarmTaskEntity, task => task.assignedAgent)
  assignedTasks: SwarmTaskEntity[];

  @OneToMany(() => SwarmCommunicationEntity, comm => comm.fromAgent)
  sentMessages: SwarmCommunicationEntity[];

  @OneToMany(() => SwarmCommunicationEntity, comm => comm.toAgent)
  receivedMessages: SwarmCommunicationEntity[];

  @OneToMany(() => SwarmMemoryEntity, memory => memory.agent)
  memories: SwarmMemoryEntity[];
}

/**
 * Swarm agent entity backing the AI agent swarm service layer.
 * Stores aggregated operating statistics and heartbeat data for an agent
 * registered inside a swarm.
 */
@Entity('swarm_agents')
@Index(['swarm_id'])
@Index(['organization_id'])
@Index(['status'])
@Index(['created_at'])
export class SwarmAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  organization_id: string;

  @Column({ type: 'varchar', length: 50 })
  swarm_id: string;

  @ManyToOne(() => AgentSwarm, swarm => swarm.agents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: string;

  @Column({ type: 'varchar', length: 30, default: 'worker' })
  role: string;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: string[];

  @Column({ type: 'simple-json', nullable: true })
  specializations: string[];

  @Column({ type: 'simple-json', nullable: true })
  resource_profile: Record<string, any>;

  @Column({ type: 'varchar', length: 50 })
  created_by: string;

  @Column({ type: 'timestamp', nullable: true })
  retired_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  drained_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_heartbeat: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_task_at: Date;

  @Column({ type: 'int', default: 0 })
  task_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'int', default: 0 })
  average_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 1 })
  weight: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0.5 })
  reputation_score: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // CamelCase aliases for TypeORM mapping
  get organizationId(): string {
    return this.organization_id;
  }
  set organizationId(value: string) {
    this.organization_id = value;
  }

  get swarmId(): string {
    return this.swarm_id;
  }
  set swarmId(value: string) {
    this.swarm_id = value;
  }

  get createdBy(): string {
    return this.created_by;
  }
  set createdBy(value: string) {
    this.created_by = value;
  }

  get lastHeartbeat(): Date {
    return this.last_heartbeat;
  }
  set lastHeartbeat(value: Date) {
    this.last_heartbeat = value;
  }

  get lastTaskAt(): Date {
    return this.last_task_at;
  }
  set lastTaskAt(value: Date) {
    this.last_task_at = value;
  }

  get taskCount(): number {
    return this.task_count;
  }
  set taskCount(value: number) {
    this.task_count = value;
  }

  get successCount(): number {
    return this.success_count;
  }
  set successCount(value: number) {
    this.success_count = value;
  }

  get failureCount(): number {
    return this.failure_count;
  }
  set failureCount(value: number) {
    this.failure_count = value;
  }

  get averageLatencyMs(): number {
    return this.average_latency_ms;
  }
  set averageLatencyMs(value: number) {
    this.average_latency_ms = value;
  }

  get reputationScore(): number {
    return this.reputation_score;
  }
  set reputationScore(value: number) {
    this.reputation_score = value;
  }
}