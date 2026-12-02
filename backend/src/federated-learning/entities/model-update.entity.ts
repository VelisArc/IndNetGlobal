import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum UpdateStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  VALIDATED = 'validated',
  REJECTED = 'rejected',
  AGGREGATED = 'aggregated',
}

@Entity({ name: 'fl_model_update' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'round_id'])
@Index(['organization_id', 'participant_id'])
@Index(['round_id', 'participant_id'], { unique: true })
export class ModelUpdate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'round_id' })
  roundId: string;

  @Column({ type: 'int', name: 'round_number' })
  roundNumber: number;

  @Column({ type: 'uuid', name: 'participant_id' })
  participantId: string;

  @Column({ type: 'varchar', length: 200, name: 'participant_name', nullable: true })
  participantName: string | null;

  @Column({ type: 'varchar', length: 200, name: 'model_id', nullable: true })
  modelId: string | null;

  @Column({ type: 'varchar', length: 200, name: 'model_name', nullable: true })
  modelName: string | null;

  @Column({
    type: 'enum',
    enum: UpdateStatus,
    name: 'status',
    default: UpdateStatus.PENDING,
  })
  status: UpdateStatus;

  @Column({ type: 'text', name: 'update_blob_url', nullable: true })
  updateBlobUrl: string | null;

  @Column({ type: 'bigint', name: 'update_size_bytes', default: 0 })
  updateSizeBytes: number;

  @Column({ type: 'jsonb', name: 'local_metrics', default: '{}' })
  localMetrics: Record<string, unknown>;

  @Column({ type: 'float', name: 'local_accuracy', default: 0 })
  localAccuracy: number;

  @Column({ type: 'float', name: 'local_loss', default: 0 })
  localLoss: number;

  @Column({ type: 'int', name: 'data_samples', default: 0 })
  dataSamples: number;

  @Column({ type: 'jsonb', name: 'dp_noise_added', default: '{}' })
  dpNoiseAdded: Record<string, unknown>;

  @Column({ type: 'text', name: 'validation_notes', nullable: true })
  validationNotes: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'submitted_at', nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'validated_at', nullable: true })
  validatedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
