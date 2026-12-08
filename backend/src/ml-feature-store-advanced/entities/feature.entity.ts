import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { FeatureStoreEntity } from './feature-store.entity';
import { FeatureSetEntity } from './feature-set.entity';
import { FeatureValueEntity } from './feature-value.entity';
import { FeatureTransformationEntity } from './feature-transformation.entity';

export enum FeatureStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FeatureSourceType {
  RAW = 'raw',
  DERIVED = 'derived',
  AGGREGATED = 'aggregated',
  EMBEDDING = 'embedding',
  EXTERNAL = 'external',
  COMPUTED = 'computed',
}

@Entity('ml_features')
@Index(['featureStoreId', 'name'], { unique: true })
@Index(['entityType', 'status'])
@Index(['sourceType', 'status'])
@Index(['tags'])
export class FeatureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  entityType: string; // e.g., 'user', 'product', 'transaction', 'supplier'

  @Column({
    type: 'enum',
    enum: FeatureDataType,
    default: FeatureDataType.FLOAT,
  })
  dataType: FeatureDataType;

  @Column({ nullable: true })
  dimension: number; // for embeddings and arrays

  @Column({
    type: 'enum',
    enum: FeatureStatus,
    default: FeatureStatus.DRAFT,
  })
  status: FeatureStatus;

  @Column({
    type: 'enum',
    enum: FeatureSourceType,
    default: FeatureSourceType.RAW,
  })
  sourceType: FeatureSourceType;

  @Column({ type: 'jsonb', nullable: true })
  sourceConfig: {
    tableName?: string;
    columnName?: string;
    query?: string;
    transformationId?: string;
    externalApi?: {
      endpoint: string;
      method: string;
      headers?: Record<string, string>;
      authConfig?: Record<string, any>;
    };
    parentFeatures?: string[]; // for derived features
    aggregationConfig?: {
      function: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'stddev' | 'percentile' | 'custom';
      windowSize?: string; // e.g., '7d', '30d', '1h'
      groupBy?: string[];
      filter?: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  validationRules: {
    required?: boolean;
    minValue?: number;
    maxValue?: number;
    allowedValues?: any[];
    regexPattern?: string;
    customValidator?: string; // JavaScript function as string
    nullPercentageThreshold?: number;
    driftThreshold?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  servingConfig: {
    onlineEnabled: boolean;
    offlineEnabled: boolean;
    defaultValue?: any;
    ttlSeconds?: number;
    precomputeEnabled?: boolean;
    precomputeSchedule?: string; // cron expression
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    version?: string;
    documentationUrl?: string;
    businessContext?: string;
    sensitivityLevel?: 'public' | 'internal' | 'confidential' | 'restricted';
    piiFields?: string[];
    complianceLabels?: string[];
    lineage?: {
      upstreamFeatures?: string[];
      downstreamConsumers?: string[];
      transformationLogic?: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalValues?: number;
    uniqueValues?: number;
    nullCount?: number;
    nullPercentage?: number;
    minValue?: number;
    maxValue?: number;
    meanValue?: number;
    stdDevValue?: number;
    quantiles?: Record<string, number>;
    topValues?: Array<{ value: any; count: number }>;
    driftScore?: number;
    lastComputedAt?: Date;
    dataFreshnessHours?: number;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  lastComputedAt: Date;

  @Column({ nullable: true })
  lastValidatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FeatureStoreEntity, (store) => store.features, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureStoreId' })
  featureStore: FeatureStoreEntity;

  @Column({ name: 'featureStoreId' })
  featureStoreId: string;

  @ManyToOne(() => FeatureSetEntity, (featureSet) => featureSet.features, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'featureSetId' })
  featureSet: FeatureSetEntity;

  @Column({ nullable: true })
  featureSetId: string;

  @OneToMany(() => FeatureValueEntity, (value) => value.feature)
  values: FeatureValueEntity[];

  @OneToMany(() => FeatureTransformationEntity, (transform) => transform.outputFeature)
  transformations: FeatureTransformationEntity[];
}

// Import at the bottom to avoid circular dependency
import { FeatureDataType } from './feature-store.entity';