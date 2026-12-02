import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AggregationAlgorithm {
  FEDERATED_AVERAGING = 'federated_averaging',
  FEDERATED_SGD = 'federated_sgd',
  FEDPROX = 'fedprox',
  FEDERA = 'federa',
  QUANTILE_BASED = 'quantile_based',
  MEDIAN = 'median',
  TRIMMED_MEAN = 'trimmed_mean',
}

export enum AggregationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity({ name: 'fl_aggregation_job' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'round_id'])
@Index(['organization_id', 'algorithm'])
export class AggregationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'round_id' })
  roundId: string;

  @Column({ type: 'int', name: 'round_number' })
  roundNumber: number;

  @Column({ type: 'varchar', length: 200, name: 'model_id', nullable: true })
  modelId: string | null;

  @Column({ type: 'varchar', length: 200, name: 'model_name', nullable: true })
  modelName: string | null;

  @Column({
    type: 'enum',
    enum: AggregationAlgorithm,
    name: 'algorithm',
  })
  algorithm: AggregationAlgorithm;

  @Column({
    type: 'enum',
    enum: AggregationStatus,
    name: 'status',
    default: AggregationStatus.PENDING,
  })
  status: AggregationStatus;

  @Column({ type: 'int', name: 'updates_collected', default: 0 })
  updatesCollected: number;

  @Column({ type: 'int', name: 'updates_required', default: 0 })
  updatesRequired: number;

  @Column({ type: 'float', name: 'aggregated_accuracy', default: 0 })
  aggregatedAccuracy: number;

  @Column({ type: 'float', name: 'aggregated_loss', default: 0 })
  aggregatedLoss: number;

  @Column({ type: 'text', name: 'aggregated_model_url', nullable: true })
  aggregatedModelUrl: string | null;

  @Column({ type: 'jsonb', name: 'aggregation_config', default: '{}' })
  aggregationConfig: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'byzantine_detection', default: '{}' })
  byzantineDetection: Record<string, unknown>;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'timestamp with time zone', name: 'started_at', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
