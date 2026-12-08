import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { FeatureEntity } from './feature.entity';

export enum FeatureValueSource {
  ONLINE = 'online',
  OFFLINE = 'offline',
  COMPUTED = 'computed',
  EXTERNAL = 'external',
  CACHED = 'cached',
}

@Entity('ml_feature_values')
@Index(['featureId', 'entityId', 'eventTimestamp'], { unique: true })
@Index(['entityId', 'eventTimestamp'])
@Index(['featureId', 'eventTimestamp'])
@Index(['source', 'eventTimestamp'])
@Index(['ingestionTimestamp'])
export class FeatureValueEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'featureId' })
  featureId: string;

  @Column({ length: 255, name: 'entityId' })
  entityId: string;

  @Column({ length: 100, name: 'entityType' })
  entityType: string;

  @Column({ type: 'jsonb' })
  value: any; // The actual feature value - can be any JSON-serializable type

  @Column({ type: 'timestamp with time zone', name: 'eventTimestamp' })
  eventTimestamp: Date;

  @Column({ type: 'timestamp with time zone', name: 'createdTimestamp', nullable: true })
  createdTimestamp: Date;

  @Column({
    type: 'enum',
    enum: FeatureValueSource,
    default: FeatureValueSource.COMPUTED,
  })
  source: FeatureValueSource;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    ingestionJobId?: string;
    transformationId?: string;
    qualityScore?: number;
    validationPassed?: boolean;
    validationErrors?: string[];
    lineage?: {
      upstreamValues?: string[];
      computationLogic?: string;
    };
  };

  @Column({ type: 'timestamp with time zone', name: 'ingestionTimestamp', default: () => 'CURRENT_TIMESTAMP' })
  ingestionTimestamp: Date;

  @Column({ type: 'timestamp with time zone', name: 'expiryTimestamp', nullable: true })
  expiryTimestamp: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => FeatureEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureId' })
  feature: FeatureEntity;
}

// Partition table for high-volume feature values (time-based partitioning)
export class FeatureValuePartitionEntity extends FeatureValueEntity {
  // This would be implemented as partitioned tables in PostgreSQL
  // e.g., ml_feature_values_2024_01, ml_feature_values_2024_02, etc.
}