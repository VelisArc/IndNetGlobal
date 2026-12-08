import {
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Execution lifecycle statuses.
 */
export const SWARM_EXECUTION_STATUS = [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
] as const;

export type SwarmExecutionStatus = (typeof SWARM_EXECUTION_STATUS)[number];

export enum ExecutionStatus {
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum ExecutionPhase {
  INITIALIZATION = 'initialization',
  AGENT_SPAWNING = 'agent_spawning',
  TOPOLOGY_BUILDING = 'topology_building',
  TASK_DISTRIBUTION = 'task_distribution',
  EXECUTION = 'execution',
  CONSENSUS = 'consensus',
  AGGREGATION = 'aggregation',
  VALIDATION = 'validation',
  FINALIZATION = 'finalization',
  CLEANUP = 'cleanup',
}

@Entity('ai_swarm_executions')
@Index(['tenantId', 'status'])
@Index(['swarmId', 'status'])
@Index(['startedAt', 'status'])
export class SwarmExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ type: 'uuid', nullable: true })
  executionId: string;

  @Column({ length: 100 })
  swarmId: string;

  @Column({ length: 50, default: 'running' })
  status: string;

  @Column('jsonb')
  input: any;

  @Column('jsonb', { nullable: true })
  output: any;

  @Column('jsonb', { nullable: true })
  intermediateResults: any;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ default: 0 })
  totalSteps: number;

  @Column({ default: 0 })
  completedSteps: number;

  @Column({ default: 0 })
  failedSteps: number;

  @Column('text', { nullable: true })
  errorMessage: string;

  @Column('text', { nullable: true })
  error: string;

  @Column('text', { nullable: true })
  reason: string;

  @Column('jsonb', { nullable: true })
  metrics: Record<string, any>;

  @Column('jsonb', { nullable: true })
  trace: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // ---- Orchestration execution tracking (camelCase service API) ----
  @Column({ length: 100, nullable: true })
  organization_id: string;

  @Column({ length: 100, nullable: true })
  swarm_id: string;

  @Column({ length: 255, nullable: true })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('jsonb', { nullable: true })
  trigger_data: any;

  @Column({ length: 100, nullable: true })
  created_by: string;

  @Column({ length: 100, nullable: true })
  organizationId: string;

  @Column({ length: 100, nullable: true })
  triggeredById: string;

  @Column({ length: 50, nullable: true })
  currentPhase: string;

  @Column('jsonb', { nullable: true })
  configuration: any;

  @Column('jsonb', { nullable: true })
  phaseProgress: Record<string, any>;

  @Column('jsonb', { nullable: true })
  agentStates: Record<string, any>;

  @Column('jsonb', { nullable: true })
  taskStates: Record<string, any>;

  @Column('jsonb', { nullable: true })
  consensusRounds: any;

  @Column('jsonb', { nullable: true })
  resourceUsage: any;

  @Column('jsonb', { nullable: true })
  qualityMetrics: any;

  @Column('jsonb', { nullable: true })
  checkpoints: any;

  @Column('jsonb', { nullable: true })
  errors: any;

  @Column('jsonb', { nullable: true })
  warnings: any;

  @Column({ length: 100, nullable: true })
  correlationId: string;

  @Column('text', { nullable: true })
  failureReason: string;

  @Column('jsonb', { nullable: true })
  errorDetails: Record<string, any>;

  @Column({ nullable: true })
  pausedAt: Date;

  // ---- Swarm service tracking (snake_case service API) ----
  @Column({ type: 'timestamp', nullable: true })
  created_at: Date;
}

// Alias kept for services that reference the entity by its long name.
export { SwarmExecution as SwarmExecutionEntity };