import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { SagaStatus, SagaTriggerType } from '../saga-orchestration-enums';

/**
 * A single long-running business transaction orchestrated across multiple
 * modules. Each saga owns a sequence of step executions and an optional
 * compensation log. All state is persisted so the engine can resume after
 * crashes, retries, or operator intervention.
 */
@Entity('saga_orchestration_sagas')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'definition_key'])
@Index(['organization_id', 'created_at'])
@Index(['definition_key', 'status'])
@Index(['organization_id', 'entity_type', 'entity_id'])
export class SagaInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  definition_key: string;

  @Column({ type: 'int' })
  definition_version: number;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SagaStatus,
    default: SagaStatus.PENDING,
  })
  status: SagaStatus;

  @Column({ type: 'enum', enum: SagaTriggerType, default: SagaTriggerType.API })
  trigger_type: SagaTriggerType;

  /** Business subject this saga acts upon (po, supplier, order, invoice...) */
  @Column({ name: 'entity_type', length: 100, nullable: true })
  entity_type: string;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entity_id: string;

  @Column({ name: 'entity_label', length: 255, nullable: true })
  entity_label: string;

  /** Current step being executed (null when completed/compensated). */
  @Column({ name: 'current_step', length: 100, nullable: true })
  current_step: string;

  @Column({ name: 'completed_step_count', type: 'int', default: 0 })
  completed_step_count: number;

  @Column({ name: 'failed_step_count', type: 'int', default: 0 })
  failed_step_count: number;

  @Column({ name: 'compensated_step_count', type: 'int', default: 0 })
  compensated_step_count: number;

  /** Serialised context shared across steps (variables, mappings, ids). */
  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, unknown>;

  /** Serialised variables exposed to downstream steps. */
  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, unknown>;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ name: 'next_review_at', type: 'timestamptz', nullable: true })
  next_review_at: Date;

  @Column({ name: 'max_duration_seconds', type: 'int', nullable: true })
  max_duration_seconds: number;

  @Column({ name: 'auto_compensate', type: 'boolean', default: true })
  auto_compensate: boolean;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  /** Append-only history of lifecycle transitions. */
  @Column({ type: 'jsonb', nullable: true })
  history: Array<{
    at: Date;
    action: string;
    actor?: string;
    from?: SagaStatus;
    to: SagaStatus;
    note?: string;
  }>;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
