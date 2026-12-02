import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgentExecution } from './ai-agent-execution.entity';

export enum AiAgentStepType {
  LLM_CALL = 'llm_call',
  TOOL_CALL = 'tool_call',
  CONDITION = 'condition',
  LOOP = 'loop',
  PARALLEL = 'parallel',
  HUMAN_INPUT = 'human_input',
  WAIT = 'wait',
  SUB_AGENT = 'sub_agent',
  DATA_TRANSFORM = 'data_transform',
  CUSTOM = 'custom',
}

export enum AiAgentStepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  WAITING = 'waiting',
}

@Entity('ai_agent_execution_steps')
@Index('IDX_ai_agent_execution_steps_execution_id_sequence', ['executionId', 'sequence'])
@Index('IDX_ai_agent_execution_steps_execution_id_status', ['executionId', 'status'])
export class AiAgentExecutionStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @ManyToOne(() => AiAgentExecution, (execution) => execution.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: AiAgentExecution;

  @Column({ name: 'sequence', type: 'int' })
  sequence: number;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentStepType,
    default: AiAgentStepType.LLM_CALL,
  })
  type: AiAgentStepType;

  @Column({
    type: 'simple-enum',
    enum: AiAgentStepStatus,
    default: AiAgentStepStatus.PENDING,
  })
  status: AiAgentStepStatus;

  @Column({ name: 'input', type: 'simple-json', default: '{}' })
  input: Record<string, unknown>;

  @Column({ name: 'output', type: 'simple-json', nullable: true })
  output: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    model?: string;
    prompt?: string;
    tool?: string;
    toolParameters?: Record<string, unknown>;
    condition?: string;
    loopConfig?: { items: string; maxIterations: number };
    subAgentId?: string;
    transformScript?: string;
    timeoutMs?: number;
    retryConfig?: { maxRetries: number; backoffMs: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    tokensUsed: number;
    cost: number;
    latencyMs: number;
    toolCalls: number;
    errors: number;
  };

  @Column({ name: 'error', type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', default: '[]' })
  artifacts: Array<{
    id: string;
    type: string;
    name: string;
    url: string;
    metadata: Record<string, unknown>;
  }>;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}