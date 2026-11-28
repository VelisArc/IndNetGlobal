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

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum ExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  RETRY = 'retry',
}

@Entity('automation_executions')
@Index(['automation_id', 'status'])
@Index(['triggered_by', 'created_at'])
@Index(['status', 'created_at'])
export class AutomationExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  automation_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by: string;

  @Column({
    type: 'enum',
    enum: ExecutionTrigger,
    default: ExecutionTrigger.MANUAL,
  })
  trigger_source: ExecutionTrigger;

  @Column({ type: 'jsonb', default: {} })
  trigger_data: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  input_variables: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  output_variables: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ExecutionStatus,
    default: ExecutionStatus.PENDING,
  })
  status: ExecutionStatus;

  @Column({ type: 'int', default: 0 })
  current_step_index: number;

  @Column({ type: 'int', default: 0 })
  completed_steps: number;

  @Column({ type: 'int', default: 0 })
  failed_steps: number;

  @Column({ type: 'int', default: 0 })
  skipped_steps: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'uuid', nullable: true })
  parent_execution_id: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AutomationEntity, (automation) => automation.executions)
  @JoinColumn({ name: 'automation_id' })
  automation: AutomationEntity;
}
