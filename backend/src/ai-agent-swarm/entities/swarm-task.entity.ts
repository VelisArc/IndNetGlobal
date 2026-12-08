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
import { AgentSwarm } from './agent-swarm.entity';
import { SwarmAgentEntity } from './swarm-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

/**
 * Task lifecycle statuses used by the swarm service layer.
 */
export const SWARM_TASK_STATUS = [
  'pending',
  'queued',
  'assigned',
  'running',
  'waiting_dependencies',
  'waiting_resources',
  'waiting_consensus',
  'completed',
  'failed',
  'cancelled',
  'skipped',
  'retrying',
] as const;

export enum SwarmTaskStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  ASSIGNED = 'assigned',
  RUNNING = 'running',
  WAITING_DEPENDENCIES = 'waiting_dependencies',
  WAITING_RESOURCES = 'waiting_resources',
  WAITING_CONSENSUS = 'waiting_consensus',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
  RETRYING = 'retrying',
}

/**
 * Task priority levels used by the swarm service layer.
 */
export enum SwarmTaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

// Alias for type-safe enum usage
export { SwarmTaskPriority as SwarmTaskPriorityEnum };
export { SwarmTaskType as SwarmTaskTypeEnum };

export const SWARM_TASK_PRIORITY = [
  'low',
  'medium',
  'high',
  'critical',
  'emergency',
] as const;

export type SwarmTaskPriorityValue = (typeof SWARM_TASK_PRIORITY)[number];

/**
 * Task classification types.
 */
export enum SwarmTaskType {
  ANALYSIS = 'analysis',
  RESEARCH = 'research',
  PLANNING = 'planning',
  CODE_GENERATION = 'code_generation',
  DATA_PROCESSING = 'data_processing',
  VALIDATION = 'validation',
  SUMMARIZATION = 'summarization',
  TRANSLATION = 'translation',
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  REASONING = 'reasoning',
  AGGREGATION = 'aggregation',
  MONITORING = 'monitoring',
  COMMUNICATION = 'communication',
  CUSTOM = 'custom',
}

export const SWARM_TASK_TYPE = [
  'analysis',
  'research',
  'planning',
  'code_generation',
  'data_processing',
  'validation',
  'summarization',
  'translation',
  'classification',
  'extraction',
  'reasoning',
  'aggregation',
  'monitoring',
  'communication',
  'custom',
] as const;

export type SwarmTaskTypeValue = (typeof SWARM_TASK_TYPE)[number];

@Entity('ai_agent_swarm_tasks')
@Index(['swarmId', 'status'])
@Index(['assignedAgentId', 'status'])
@Index(['organizationId', 'status'])
@Index(['priority', 'createdAt'])
export class SwarmTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  swarmId: string;

  @ManyToOne(() => AgentSwarm, swarm => swarm.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarmId' })
  swarm: AgentSwarm;

  @Column({ type: 'varchar', length: 50, nullable: true })
  assignedAgentId: string;

  @ManyToOne(() => SwarmAgentEntity, agent => agent.assignedTasks, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'assignedAgentId' })
  assignedAgent: SwarmAgentEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: SWARM_TASK_STATUS,
    default: 'pending',
  })
  @Index()
  status: SwarmTaskStatus;

  @Column({
    type: 'enum',
    enum: SWARM_TASK_PRIORITY,
    default: 'medium',
  })
  priority: SwarmTaskPriority;

  @Column({ type: 'varchar', length: 100, nullable: true })
  taskType: string;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    timeoutMinutes: number;
    maxRetries: number;
    retryDelayMs: number;
    requiresConsensus: boolean;
    consensusThreshold: number;
    requiredCapabilities: string[];
    requiredTools: string[];
    dependencies: string[];
    parallelizable: boolean;
    checkpointEnabled: boolean;
    checkpointIntervalMs: number;
    streamingEnabled: boolean;
    streamingChunkSize: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  executionContext: {
    globalInput: Record<string, any>;
    sharedMemory: Record<string, any>;
    agentStates: Record<string, any>;
    variables: Record<string, any>;
    secrets: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  result: {
    success: boolean;
    data: Record<string, any>;
    error: {
      code: string;
      message: string;
      stack: string;
      retryable: boolean;
    } | null;
    tokensUsed: number;
    costUsd: number;
    durationMs: number;
    qualityScore: number;
    metadata: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    queuedAt: Date;
    assignedAt: Date | null;
    startedAt: Date | null;
    completedAt: Date | null;
    durationMs: number;
    waitTimeMs: number;
    executionTimeMs: number;
    tokensUsed: number;
    costUsd: number;
    memoryPeakMB: number;
    cpuPeakPercent: number;
    networkInBytes: number;
    networkOutBytes: number;
    retryCount: number;
    checkpointCount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  consensus: {
    required: boolean;
    threshold: number;
    votes: Array<{
      agentId: string;
      vote: 'approve' | 'reject' | 'abstain';
      confidence: number;
      reasoning: string;
      weight: number;
      timestamp: Date;
    }>;
    result: 'approved' | 'rejected' | 'pending' | null;
    completedAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  communication: {
    messagesSent: number;
    messagesReceived: number;
    broadcastMessages: number;
    directMessages: number;
    avgResponseTimeMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  dependencies: {
    dependsOn: string[];
    dependents: string[];
    blocking: string[];
    blockedBy: string[];
    allResolved: boolean;
  };

  @Column({ type: 'int', default: 0 })
  attemptNumber: number;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deadlineAt: Date;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

export { SwarmTask as SwarmTaskEntity };