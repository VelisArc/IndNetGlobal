import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AiAgentEntity } from './ai-agent.entity';
import { User } from '../../../iam/entities/user.entity';

export enum AgentExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REQUIRES_APPROVAL = 'requires_approval',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum AgentExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  THRESHOLD = 'threshold',
  CHAT = 'chat',
  API = 'api',
}

@Entity('ai_agent_executions')
@Index(['agent_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['triggered_by', 'created_at'])
@Index(['created_at'])
export class AiAgentExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  agent_id: string;

  @ManyToOne(() => AiAgentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgentEntity;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by' })
  trigger_user: User;

  @Column({
    type: 'enum',
    enum: AgentExecutionTrigger,
    default: AgentExecutionTrigger.MANUAL,
  })
  trigger_type: AgentExecutionTrigger;

  @Column({ type: 'jsonb', default: {} })
  trigger_data: Record<string, any>;

  @Column({
    type: 'enum',
    enum: AgentExecutionStatus,
    default: AgentExecutionStatus.PENDING,
  })
  status: AgentExecutionStatus;

  @Column({ type: 'jsonb', default: {} })
  input: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  output: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  steps: Array<{
    id?: string;
    step_id: string;
    name: string;
    type: string;
    status: string;
    input: Record<string, any>;
    output: Record<string, any>;
    started_at: Date;
    completed_at: Date | null;
    error: string | null;
    iterations: number;
    action?: string;
    reasoning?: string;
    result?: any;
    toolCall?: Record<string, any>;
    durationMs?: number;
    tokensUsed?: number;
    confidence?: number;
  }>;

  @Column({ type: 'int', default: 0 })
  current_step: number;

  @Column({ type: 'int', default: 0 })
  total_steps: number;

  @Column({ type: 'int', default: 0 })
  iterations: number;

  @Column({ type: 'bigint', default: 0 })
  tokens_used: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  cost_usd: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'jsonb', default: {} })
  error_details: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @Column({ type: 'int', default: 0 })
  total_tool_calls: number;

  @Column({ type: 'uuid', nullable: true })
  parent_execution_id: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'text', nullable: true })
  approval_notes: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
