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
import { AutomationEntity } from './automation.entity';

export enum AutomationStepType {
  TRIGGER = 'trigger',
  ACTION = 'action',
  CONDITION = 'condition',
  LOOP = 'loop',
  PARALLEL = 'parallel',
  WAIT = 'wait',
  APPROVAL = 'approval',
  HUMAN_TASK = 'human_task',
  SUB_AUTOMATION = 'sub_automation',
  TRANSFORM = 'transform',
  NOTIFICATION = 'notification',
  API_CALL = 'api_call',
  DATABASE_QUERY = 'database_query',
  AI_PROMPT = 'ai_prompt',
  CUSTOM = 'custom',
}

export enum AutomationStepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  CANCELLED = 'cancelled',
}

@Entity('automation_steps')
@Index(['automation_id', 'order_index'])
@Index(['step_type'])
export class AutomationStepEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  automation_id: string;

  @Column({ type: 'int' })
  order_index: number;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AutomationStepType,
  })
  step_type: AutomationStepType;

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

  @Column({ type: 'int', default: 300 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: false })
  continue_on_failure: boolean;

  @Column({ type: 'boolean', default: false })
  is_parallel: boolean;

  @Column({ type: 'uuid', nullable: true })
  parallel_group_id: string;

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_executed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AutomationEntity, (automation) => automation.steps)
  @JoinColumn({ name: 'automation_id' })
  automation: AutomationEntity;
}
