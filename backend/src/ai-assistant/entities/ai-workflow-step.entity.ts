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
import { AiWorkflowEntity } from './ai-workflow.entity';

export enum WorkflowStepType {
  AI_PROMPT = 'ai_prompt',
  CONDITION = 'condition',
  LOOP = 'loop',
  PARALLEL = 'parallel',
  WAIT = 'wait',
  API_CALL = 'api_call',
  DATABASE_QUERY = 'database_query',
  TRANSFORM = 'transform',
  NOTIFICATION = 'notification',
  APPROVAL = 'approval',
  HUMAN_TASK = 'human_task',
  SUB_WORKFLOW = 'sub_workflow',
  CUSTOM = 'custom',
}

export enum WorkflowStepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
}

@Entity('ai_workflow_steps')
@Index(['workflow_id', 'order_index'])
@Index(['step_type'])
export class AiWorkflowStepEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflow_id: string;

  @Column({ type: 'int' })
  order_index: number;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkflowStepType,
  })
  step_type: WorkflowStepType;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  input_mapping: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  output_mapping: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  retry_policy: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: false })
  continue_on_failure: boolean;

  @Column({ type: 'boolean', default: false })
  is_parallel: boolean;

  @Column({ type: 'uuid', nullable: true })
  parallel_group_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AiWorkflowEntity, (workflow) => workflow.steps)
  @JoinColumn({ name: 'workflow_id' })
  workflow: AiWorkflowEntity;
}
