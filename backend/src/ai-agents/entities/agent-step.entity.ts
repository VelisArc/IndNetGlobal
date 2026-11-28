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
import { AgentExecution } from './agent-execution.entity';

export enum StepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
  ROLLED_BACK = 'rolled_back',
}

export enum StepType {
  THINKING = 'thinking',
  PLANNING = 'planning',
  TOOL_USE = 'tool_use',
  MEMORY_READ = 'memory_read',
  MEMORY_WRITE = 'memory_write',
  COMMUNICATION = 'communication',
  DECISION = 'decision',
  VALIDATION = 'validation',
  TRANSFORMATION = 'transformation',
  AGGREGATION = 'aggregation',
  FILTERING = 'filtering',
  SORTING = 'sorting',
  SEARCH = 'search',
  COMPUTATION = 'computation',
  CODE_GENERATION = 'code_generation',
  CODE_EXECUTION = 'code_execution',
  API_CALL = 'api_call',
  DATABASE_QUERY = 'database_query',
  FILE_OPERATION = 'file_operation',
  EMAIL = 'email',
  NOTIFICATION = 'notification',
  WORKFLOW_TRIGGER = 'workflow_trigger',
  AGENT_DELEGATION = 'agent_delegation',
  HUMAN_INTERACTION = 'human_interaction',
  WAIT = 'wait',
  CUSTOM = 'custom',
}

@Entity('agent_steps')
@Index(['executionId', 'status'])
@Index(['stepId'])
@Index(['type'])
export class AgentStep {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  executionId: string;

  @ManyToOne(() => AgentExecution, execution => execution.stepsDetail)
  @JoinColumn({ name: 'executionId' })
  execution: AgentExecution;

  @Column('varchar', { length: 100 })
  stepId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column({ type: 'enum', enum: StepType })
  type: StepType;

  @Column({ type: 'enum', enum: StepStatus, default: StepStatus.PENDING })
  status: StepStatus;

  @Column('int')
  sequence: number;

  @Column('jsonb', { nullable: true })
  input: Record<string, any>;

  @Column('jsonb', { nullable: true })
  output: Record<string, any>;

  @Column('jsonb', { nullable: true })
  context: Record<string, any>;

  @Column('jsonb', { nullable: true })
  reasoning: ReasoningTrace;

  @Column('jsonb', { nullable: true })
  toolCall: ToolCall;

  @Column('jsonb', { nullable: true })
  toolResult: ToolResult;

  @Column('jsonb', { nullable: true })
  validation: ValidationResult;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { nullable: true })
  durationMs: string;

  @Column('text', { nullable: true })
  error: string;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('jsonb', { nullable: true })
  tokensUsed: TokenUsage;

  @Column('jsonb', { nullable: true })
  cost: CostBreakdown;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ReasoningTrace {
  thoughts: Thought[];
  conclusion: string;
  confidence: number;
  alternatives: Alternative[];
  assumptions: Assumption[];
  evidence: Evidence[];
}

export interface Thought {
  id: string;
  content: string;
  type: 'observation' | 'analysis' | 'synthesis' | 'decision' | 'question' | 'hypothesis' | 'reflection';
  confidence: number;
  timestamp: Date;
  dependencies: string[];
}

export interface Alternative {
  description: string;
  pros: string[];
  cons: string[];
  confidence: number;
  reason: string;
}

export interface Assumption {
  statement: string;
  confidence: number;
  validation: 'validated' | 'pending' | 'invalid' | 'unknown';
  evidence: string[];
}

export interface Evidence {
  source: string;
  content: string;
  relevance: number;
  credibility: number;
  timestamp: Date;
}

export interface ToolCall {
  toolId: string;
  toolName: string;
  parameters: Record<string, any>;
  timeout: number;
  retryPolicy: RetryPolicy;
  idempotencyKey?: string;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface ToolResult {
  success: boolean;
  data?: any;
  error?: ToolError;
  executionTimeMs: number;
  tokensUsed?: number;
  cost?: number;
  sideEffects?: SideEffect[];
}

export interface ToolError {
  code: string;
  message: string;
  details?: any;
  retryable: boolean;
  suggestedAction?: string;
}

export interface SideEffect {
  type: 'state_change' | 'external_call' | 'data_write' | 'notification' | 'workflow_trigger' | 'custom';
  description: string;
  target: string;
  parameters: Record<string, any>;
  reversible: boolean;
  rollbackAction?: string;
}

export interface ValidationResult {
  passed: boolean;
  checks: ValidationCheck[];
  score: number;
  warnings: ValidationWarning[];
  errors: ValidationError[];
}

export interface ValidationCheck {
  name: string;
  type: 'schema' | 'business_rule' | 'constraint' | 'consistency' | 'completeness' | 'accuracy' | 'custom';
  passed: boolean;
  details: string;
  severity: 'info' | 'warning' | 'error';
}

export interface ValidationWarning {
  check: string;
  message: string;
  severity: 'low' | 'medium' | 'high';
}

export interface ValidationError {
  check: string;
  message: string;
  code: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  promptCost: number;
  completionCost: number;
  totalCost: number;
}

export interface CostBreakdown {
  compute: number;
  tokens: number;
  storage: number;
  network: number;
  total: number;
  currency: string;
}