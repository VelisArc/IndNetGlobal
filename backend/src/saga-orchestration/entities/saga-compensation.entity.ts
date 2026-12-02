import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { CompensationStatus } from '../saga-orchestration-enums';

/**
 * Record of a compensation action executed to roll back a completed step when a
 * downstream step fails. Compensations are idempotent and auditable.
 */
@Entity('saga_orchestration_compensations')
@Index(['saga_id', 'step_name'])
@Index(['saga_id', 'status'])
@Index(['status', 'created_at'])
export class SagaCompensationLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'saga_id', type: 'uuid' })
  saga_id: string;

  @Column({ name: 'step_name', length: 100 })
  step_name: string;

  @Column({ name: 'compensation_module', length: 100, nullable: true })
  compensation_module: string;

  @Column({ name: 'compensation_endpoint', length: 255, nullable: true })
  compensation_endpoint: string;

  @Column({ name: 'compensation_method', length: 10, nullable: true })
  compensation_method: string;

  @Column({
    type: 'enum',
    enum: CompensationStatus,
    default: CompensationStatus.PENDING,
  })
  status: CompensationStatus;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count: number;

  @Column({ name: 'http_status', type: 'int', nullable: true })
  http_status: number;

  @Column({ name: 'duration_ms', type: 'int', nullable: true })
  duration_ms: number;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executed_at: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
