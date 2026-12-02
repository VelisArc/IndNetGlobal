import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum RoundStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity({ name: 'fl_training_round' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'round_number'])
@Index(['model_id', 'round_number'], { unique: true })
export class TrainingRound {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'model_id' })
  modelId: string;

  @Column({ type: 'varchar', length: 200, name: 'model_name', nullable: true })
  modelName: string | null;

  @Column({ type: 'int', name: 'round_number' })
  roundNumber: number;

  @Column({
    type: 'enum',
    enum: RoundStatus,
    name: 'status',
    default: RoundStatus.PENDING,
  })
  status: RoundStatus;

  @Column({ type: 'jsonb', name: 'configuration', default: '{}' })
  configuration: Record<string, unknown>;

  @Column({ type: 'int', name: 'participant_count', default: 0 })
  participantCount: number;

  @Column({ type: 'int', name: 'completed_count', default: 0 })
  completedCount: number;

  @Column({ type: 'float', name: 'global_accuracy', default: 0 })
  globalAccuracy: number;

  @Column({ type: 'float', name: 'global_loss', default: 0 })
  globalLoss: number;

  @Column({ type: 'text', name: 'aggregated_model_url', nullable: true })
  aggregatedModelUrl: string | null;

  @Column({ type: 'jsonb', name: 'aggregation_metrics', default: '{}' })
  aggregationMetrics: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'started_at', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'deadline_at', nullable: true })
  deadlineAt: Date | null;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
