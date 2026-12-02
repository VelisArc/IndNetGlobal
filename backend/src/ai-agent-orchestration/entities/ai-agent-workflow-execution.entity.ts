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
import { AiAgentWorkflow } from './ai-agent-workflow.entity';

export enum AiAgentWorkflowExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

@Entity('ai_agent_workflow_executions')
@Index('idx_ai_agent_workflow_executions_workflow_status', ['workflowId', 'status'])
@Index('idx_ai_agent_workflow_executions_org_status', ['organizationId', 'status'])
export class AiAgentWorkflowExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'workflow_id' })
  workflowId: string;

  @ManyToOne(() => AiAgentWorkflow, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: AiAgentWorkflow;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentWorkflowExecutionStatus,
    default: AiAgentWorkflowExecutionStatus.PENDING,
    name: 'status',
  })
  status: AiAgentWorkflowExecutionStatus;

  @Column({ type: 'simple-json', default: '{}', name: 'input' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'variables' })
  variables: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'output' })
  output: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'step_outputs' })
  stepOutputs: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'error' })
  error: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'execution_time_ms' })
  executionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'cost_usd' })
  costUsd: number;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}