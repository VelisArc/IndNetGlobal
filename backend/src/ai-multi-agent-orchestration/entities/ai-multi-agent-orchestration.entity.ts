import {
  Entity,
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

export enum AgentType {
  PROCUREMENT_SPECIALIST = 'procurement_specialist',
  CONTRACT_ANALYST = 'contract_analyst',
  SUPPLIER_EVALUATOR = 'supplier_evaluator',
  RISK_ASSESSOR = 'risk_assessor',
  SPEND_ANALYZER = 'spend_analyzer',
  NEGOTIATION_STRATEGIST = 'negotiation_strategist',
  COMPLIANCE_CHECKER = 'compliance_checker',
  DEMAND_FORECASTER = 'demand_forecaster',
  MARKET_INTELLIGENCE = 'market_intelligence',
  CUSTOM = 'custom',
}

export enum AgentStatus {
  IDLE = 'idle',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TERMINATED = 'terminated',
}

export enum WorkflowStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

export enum CommunicationType {
  DIRECT = 'direct',
  BROADCAST = 'broadcast',
  REQUEST_RESPONSE = 'request_response',
  EVENT = 'event',
}

export enum CoordinationPattern {
  SEQUENTIAL = 'sequential',
  PARALLEL = 'parallel',
  PIPELINE = 'pipeline',
  HIERARCHICAL = 'hierarchical',
  CONSENSUS = 'consensus',
  AUCTION = 'auction',
  VOTING = 'voting',
}

@Entity('ai_agents')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'isActive'])
export class AIAgentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: AgentType })
  type: AgentType;

  @Column({ name: 'status', type: 'simple-enum', enum: AgentStatus, default: AgentStatus.IDLE })
  status: AgentStatus;

  @Column({ name: 'llm_model_id', type: 'uuid', nullable: true })
  llmModelId: string;

  @Column({ name: 'system_prompt', type: 'text' })
  systemPrompt: string;

  @Column({ name: 'capabilities', type: 'simple-json', default: '[]' })
  capabilities: string[];

  @Column({ name: 'tools', type: 'simple-json', default: '[]' })
  tools: string[];

  @Column({ name: 'memory_config', type: 'simple-json', nullable: true })
  memoryConfig: {
    type: 'short_term' | 'long_term' | 'episodic' | 'semantic';
    maxTokens: number;
    retentionDays: number;
    embeddingModel?: string;
  };

  @Column({ name: 'reasoning_config', type: 'simple-json', nullable: true })
  reasoningConfig: {
    strategy: 'chain_of_thought' | 'tree_of_thoughts' | 'react' | 'plan_and_solve';
    maxSteps: number;
    temperature: number;
    enableReflection: boolean;
  };

  @Column({ name: 'collaboration_config', type: 'simple-json', nullable: true })
  collaborationConfig: {
    canDelegate: boolean;
    canReceiveDelegation: boolean;
    maxConcurrentTasks: number;
    preferredPatterns: CoordinationPattern[];
  };

  @Column({ name: 'performance_metrics', type: 'simple-json', nullable: true })
  performanceMetrics: {
    tasksCompleted: number;
    successRate: number;
    avgResponseTimeMs: number;
    avgTokensPerTask: number;
    totalCostUsd: number;
  };

  @Column({ name: 'configuration', type: 'simple-json', nullable: true })
  configuration: Record<string, any>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'last_active_at', type: 'timestamp', nullable: true })
  lastActiveAt: Date;
}

@Entity('ai_agent_workflows')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'createdBy'])
export class AIAgentWorkflowEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'status', type: 'simple-enum', enum: WorkflowStatus, default: WorkflowStatus.DRAFT })
  status: WorkflowStatus;

  @Column({ name: 'coordination_pattern', type: 'simple-enum', enum: CoordinationPattern })
  coordinationPattern: CoordinationPattern;

  @Column({ name: 'steps', type: 'simple-json' })
  steps: Array<{
    id: string;
    name: string;
    agentType: AgentType;
    agentId?: string;
    taskTemplate: string;
    inputMapping: Record<string, string>;
    outputMapping: Record<string, string>;
    dependsOn: string[];
    condition?: string;
    retryPolicy?: {
      maxRetries: number;
      backoffMs: number;
    };
    timeoutMinutes?: number;
  }>;

  @Column({ name: 'global_config', type: 'simple-json', nullable: true })
  globalConfig: {
    maxParallelSteps: number;
    globalTimeoutMinutes: number;
    failureStrategy: 'stop' | 'continue' | 'compensate';
    enableCheckpointing: boolean;
    checkpointInterval: number;
  };

  @Column({ name: 'input_schema', type: 'simple-json', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ name: 'output_schema', type: 'simple-json', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt: Date;
}

@Entity('ai_workflow_executions')
@Index(['organizationId', 'workflowId', 'status'])
@Index(['organizationId', 'status', 'createdAt'])
@Index(['correlationId'])
export class AIWorkflowExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'workflow_id', type: 'uuid' })
  workflowId: string;

  @ManyToOne(() => AIAgentWorkflowEntity)
  @JoinColumn({ name: 'workflow_id' })
  workflow: AIAgentWorkflowEntity;

  @Column({ name: 'status', type: 'simple-enum', enum: WorkflowStatus, default: WorkflowStatus.PENDING })
  status: WorkflowStatus;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'input', type: 'simple-json' })
  input: Record<string, any>;

  @Column({ name: 'output', type: 'simple-json', nullable: true })
  output: Record<string, any>;

  @Column({ name: 'current_step_id', length: 255, nullable: true })
  currentStepId: string;

  @Column({ name: 'step_results', type: 'simple-json', nullable: true })
  stepResults: Record<string, any>;

  @Column({ name: 'step_statuses', type: 'simple-json', nullable: true })
  stepStatuses: Record<string, TaskStatus>;

  @Column({ name: 'agent_assignments', type: 'simple-json', nullable: true })
  agentAssignments: Record<string, string>;

  @Column({ name: 'total_tokens', type: 'int', default: 0 })
  totalTokens: number;

  @Column({ name: 'total_cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 })
  totalCostUsd: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_details', type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_tasks')
@Index(['organizationId', 'executionId', 'status'])
@Index(['organizationId', 'agentId', 'status'])
@Index(['executionId', 'stepId'])
export class AIAgentTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @ManyToOne(() => AIWorkflowExecutionEntity)
  @JoinColumn({ name: 'execution_id' })
  execution: AIWorkflowExecutionEntity;

  @Column({ name: 'workflow_id', type: 'uuid' })
  workflowId: string;

  @Column({ name: 'step_id', length: 255 })
  stepId: string;

  @Column({ name: 'agent_id', type: 'uuid', nullable: true })
  agentId: string;

  @ManyToOne(() => AIAgentEntity, { nullable: true })
  @JoinColumn({ name: 'agent_id' })
  agent: AIAgentEntity;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ name: 'agent_type', type: 'simple-enum', enum: AgentType })
  agentType: AgentType;

  @Column({ name: 'status', type: 'simple-enum', enum: TaskStatus, default: TaskStatus.PENDING })
  status: TaskStatus;

  @Column({ name: 'task_input', type: 'simple-json' })
  taskInput: Record<string, any>;

  @Column({ name: 'task_output', type: 'simple-json', nullable: true })
  taskOutput: Record<string, any>;

  @Column({ name: 'prompt_used', type: 'text', nullable: true })
  promptUsed: string;

  @Column({ name: 'response_raw', type: 'text', nullable: true })
  responseRaw: string;

  @Column({ name: 'tokens_used', type: 'int', default: 0 })
  tokensUsed: number;

  @Column({ name: 'prompt_tokens', type: 'int', default: 0 })
  promptTokens: number;

  @Column({ name: 'completion_tokens', type: 'int', default: 0 })
  completionTokens: number;

  @Column({ name: 'cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 })
  costUsd: number;

  @Column({ name: 'duration_ms', type: 'int', default: 0 })
  durationMs: number;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retryCount: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_communications')
@Index(['organizationId', 'fromAgentId', 'createdAt'])
@Index(['organizationId', 'toAgentId', 'createdAt'])
@Index(['executionId', 'createdAt'])
export class AIAgentCommunicationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'execution_id', type: 'uuid', nullable: true })
  executionId: string;

  @ManyToOne(() => AIWorkflowExecutionEntity, { nullable: true })
  @JoinColumn({ name: 'execution_id' })
  execution: AIWorkflowExecutionEntity;

  @Column({ name: 'from_agent_id', type: 'uuid', nullable: true })
  fromAgentId: string;

  @ManyToOne(() => AIAgentEntity, { nullable: true })
  @JoinColumn({ name: 'from_agent_id' })
  fromAgent: AIAgentEntity;

  @Column({ name: 'to_agent_id', type: 'uuid', nullable: true })
  toAgentId: string;

  @ManyToOne(() => AIAgentEntity, { nullable: true })
  @JoinColumn({ name: 'to_agent_id' })
  toAgent: AIAgentEntity;

  @Column({ name: 'type', type: 'simple-enum', enum: CommunicationType })
  type: CommunicationType;

  @Column({ name: 'subject', length: 500, nullable: true })
  subject: string;

  @Column({ name: 'payload', type: 'simple-json' })
  payload: Record<string, any>;

  @Column({ name: 'reply_to_id', type: 'uuid', nullable: true })
  replyToId: string;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_memories')
@Index(['organizationId', 'agentId', 'type', 'createdAt'])
@Index(['organizationId', 'executionId', 'type'])
export class AIAgentMemoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @ManyToOne(() => AIAgentEntity)
  @JoinColumn({ name: 'agent_id' })
  agent: AIAgentEntity;

  @Column({ name: 'execution_id', type: 'uuid', nullable: true })
  executionId: string;

  @Column({ name: 'type', length: 50 })
  type: string;

  @Column({ name: 'key', length: 255 })
  key: string;

  @Column({ name: 'value', type: 'simple-json' })
  value: Record<string, any>;

  @Column({ name: 'embedding', type: 'vector', nullable: true })
  embedding: number[];

  @Column({ name: 'importance', type: 'decimal', precision: 3, scale: 2, default: 0.5 })
  importance: number;

  @Column({ name: 'access_count', type: 'int', default: 0 })
  accessCount: number;

  @Column({ name: 'last_accessed_at', type: 'timestamp', nullable: true })
  lastAccessedAt: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_benchmarks')
@Index(['organizationId', 'agentType', 'benchmarkName'])
export class AIAgentBenchmarkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'agent_type', type: 'simple-enum', enum: AgentType })
  agentType: AgentType;

  @Column({ name: 'benchmark_name', length: 255 })
  benchmarkName: string;

  @Column({ name: 'benchmark_version', length: 50, default: '1.0' })
  benchmarkVersion: string;

  @Column({ name: 'test_cases', type: 'simple-json' })
  testCases: Array<{
    input: Record<string, any>;
    expectedOutput: Record<string, any>;
    criteria: string[];
    weight: number;
  }>;

  @Column({ name: 'results', type: 'simple-json', nullable: true })
  results: {
    passed: number;
    failed: number;
    score: number;
    details: Array<{
      testCaseIndex: number;
      passed: boolean;
      actualOutput: Record<string, any>;
      score: number;
      feedback: string;
    }>;
  };

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'run_by', type: 'uuid', nullable: true })
  runBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'run_by' })
  runner: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;
}

export const AIAgentEntities = [
  AIAgentEntity,
  AIAgentWorkflowEntity,
  AIWorkflowExecutionEntity,
  AIAgentTaskEntity,
  AIAgentCommunicationEntity,
  AIAgentMemoryEntity,
  AIAgentBenchmarkEntity,
];