import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AiAgent } from './ai-agent.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgentExecutionStep } from './ai-agent-execution-step.entity';
import { AiAgentExecutionArtifact } from './ai-agent-execution-artifact.entity';

export enum AiAgentExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  WAITING_FOR_INPUT = 'waiting_for_input',
  WAITING_FOR_TOOL = 'waiting_for_tool',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum AiAgentExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  WEBHOOK = 'webhook',
  API = 'api',
  WORKFLOW = 'workflow',
  CHAT = 'chat',
  EVENT = 'event',
}

@Entity('ai_agent_executions')
@Index('IDX_ai_agent_executions_agent_id_status', ['agentId', 'status'])
@Index('IDX_ai_agent_executions_organization_id_status', ['organizationId', 'status'])
@Index('IDX_ai_agent_executions_triggered_by_id_created_at', ['triggeredById', 'createdAt'])
@Index('IDX_ai_agent_executions_correlation_id', ['correlationId'])
export class AiAgentExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @ManyToOne(() => AiAgent, (agent) => agent.executions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'triggered_by_id', type: 'uuid', nullable: true })
  triggeredById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({
    type: 'simple-enum',
    enum: AiAgentExecutionTrigger,
    default: AiAgentExecutionTrigger.MANUAL,
  })
  trigger: AiAgentExecutionTrigger;

  @Column({
    type: 'simple-enum',
    enum: AiAgentExecutionStatus,
    default: AiAgentExecutionStatus.PENDING,
  })
  status: AiAgentExecutionStatus;

  @Column({ type: 'simple-json', default: '{}' })
  input: {
    messages: Array<{ role: string; content: string; metadata?: Record<string, unknown> }>;
    context: Record<string, unknown>;
    parameters: Record<string, unknown>;
    files: Array<{ id: string; name: string; type: string; url: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  output: {
    messages: Array<{ role: string; content: string; metadata?: Record<string, unknown> }>;
    result: Record<string, unknown>;
    artifacts: string[];
    structuredData: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
    totalCost: number;
    latencyMs: number;
    toolCalls: number;
    toolErrors: number;
    retries: number;
    modelUsed: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    model: string;
    temperature: number;
    maxTokens: number;
    tools: string[];
    maxIterations: number;
    timeoutMs: number;
  };

  // Doubles as a structured failure payload ({ message, stack, code }) for the
  // orchestration service, so it is stored as jsonb and typed loosely.
  @Column({ type: 'simple-json', nullable: true, name: 'error' })
  error: any;

  // Flat execution columns used by the orchestration service.
  @Column({ type: 'uuid', nullable: true, name: 'conversation_id' })
  conversationId: string;

  @Column({ type: 'uuid', nullable: true, name: 'workflow_id' })
  workflowId: string;

  @Column({ type: 'simple-json', nullable: true, name: 'intermediate_steps' })
  intermediateSteps: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true, name: 'tool_calls' })
  toolCalls: Record<string, any>[];

  @Column({ type: 'int', default: 0, name: 'execution_time_ms' })
  executionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'cost_usd' })
  costUsd: number;

  @Column({ type: 'simple-json', nullable: true, name: 'token_usage' })
  tokenUsage: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    stack: string;
    recoverable: boolean;
    suggestedAction: string;
  };

  @Column({ name: 'parent_execution_id', type: 'uuid', nullable: true })
  parentExecutionId: string;

  @ManyToOne(() => AiAgentExecution, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_execution_id' })
  parentExecution: AiAgentExecution;

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @OneToMany(() => AiAgentExecutionStep, (step) => step.execution)
  steps: AiAgentExecutionStep[];

  @OneToMany(() => AiAgentExecutionArtifact, (artifact) => artifact.execution)
  artifacts: AiAgentExecutionArtifact[];

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}