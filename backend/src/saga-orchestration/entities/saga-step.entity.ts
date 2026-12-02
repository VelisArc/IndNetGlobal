import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StepStatus } from '../saga-orchestration-enums';

/**
 * Execution record for one step within a saga instance. Captures input, output,
 * error, timing, and retry count so a failed step can be retried or compensated
 * with full context.
 */
@Entity('saga_orchestration_steps')
@Index(['saga_id', 'step_name'])
@Index(['saga_id', 'status'])
@Index(['status', 'updated_at'])
export class SagaStepExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'saga_id', type: 'uuid' })
  saga_id: string;

  @Column({ name: 'step_name', length: 100 })
  step_name: string;

  @Column({ name: 'display_name', length: 200, nullable: true })
  display_name: string;

  @Column({
    type: 'enum',
    enum: StepStatus,
    default: StepStatus.PENDING,
  })
  status: StepStatus;

  @Column({ name: 'action_module', length: 100, nullable: true })
  action_module: string;

  @Column({ name: 'action_endpoint', length: 255, nullable: true })
  action_endpoint: string;

  @Column({ name: 'action_method', length: 10, nullable: true })
  action_method: string;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count: number;

  @Column({ name: 'max_retries', type: 'int', default: 0 })
  max_retries: number;

  @Column({ name: 'http_status', type: 'int', nullable: true })
  http_status: number;

  @Column({ name: 'duration_ms', type: 'int', nullable: true })
  duration_ms: number;

  @Column({ name: 'compensation_triggered', type: 'boolean', default: false })
  compensation_triggered: boolean;

  @Column({ name: 'compensated_at', type: 'timestamptz', nullable: true })
  compensated_at: Date;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ name: 'idempotency_key', length: 255, nullable: true })
  idempotency_key: string;

  @Column({ type: 'jsonb', nullable: true })
  history: Array<{
    at: Date;
    action: string;
    actor?: string;
    from?: StepStatus;
    to: StepStatus;
    note?: string;
  }>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
