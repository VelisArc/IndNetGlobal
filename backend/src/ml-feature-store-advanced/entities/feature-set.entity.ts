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
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { FeatureStoreEntity } from './feature-store.entity';
import type { FeatureEntity } from './feature.entity';
import type { FeatureViewEntity } from './feature-view.entity';

export enum FeatureSetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FeatureSetType {
  TRAINING = 'training',
  INFERENCE = 'inference',
  MONITORING = 'monitoring',
  EXPERIMENTATION = 'experimentation',
  PRODUCTION = 'production',
}

@Entity('ml_feature_sets')
@Index(['featureStoreId', 'name'], { unique: true })
@Index(['entityType', 'status'])
@Index(['type', 'status'])
export class FeatureSetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  entityType: string; // e.g., 'user', 'product', 'transaction'

  @Column({
    type: 'enum',
    enum: FeatureSetType,
    default: FeatureSetType.TRAINING,
  })
  type: FeatureSetType;

  @Column({
    type: 'enum',
    enum: FeatureSetStatus,
    default: FeatureSetStatus.DRAFT,
  })
  status: FeatureSetStatus;

  @Column({ type: 'jsonb', nullable: true })
  featureSelection: {
    includedFeatures: string[]; // feature IDs
    excludedFeatures?: string[];
    featureGroups?: string[]; // logical groupings
    autoIncludeDerived?: boolean;
    maxFeatures?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  entitySpecification: {
    entityIdColumn: string;
    timestampColumn: string;
    eventTimestampColumn?: string;
    createdTimestampColumn?: string;
    partitionKeys?: string[];
    clusteringKeys?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  materializationConfig: {
    enabled: boolean;
    schedule?: string; // cron expression
    incremental?: boolean;
    lookbackWindow?: string; // e.g., '30d'
    storageFormat?: 'parquet' | 'delta' | 'iceberg' | 'csv' | 'json';
    compression?: 'snappy' | 'gzip' | 'zstd' | 'none';
    partitioningStrategy?: 'time' | 'entity' | 'hybrid';
    retentionPeriod?: string; // e.g., '90d', '1y'
    targetStorage?: 'offline' | 'online' | 'both';
  };

  @Column({ type: 'jsonb', nullable: true })
  servingConfig: {
    onlineServingEnabled: boolean;
    offlineServingEnabled: boolean;
    vectorIndexEnabled?: boolean;
    vectorIndexConfig?: {
      indexType: 'hnsw' | 'ivf' | 'flat' | 'pq';
      metricType: 'l2' | 'ip' | 'cosine';
      m?: number;
      efConstruction?: number;
      efSearch?: number;
      nlist?: number;
    };
    cacheConfig?: {
      enabled: boolean;
      ttlSeconds?: number;
      maxSizeMb?: number;
      evictionPolicy?: 'lru' | 'lfu' | 'fifo' | 'random';
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: {
    enabled: boolean;
    dataQualityChecks?: Array<{
      name: string;
      type: 'completeness' | 'uniqueness' | 'validity' | 'consistency' | 'timeliness' | 'accuracy';
      threshold: number;
      severity: 'info' | 'warning' | 'critical';
      schedule?: string;
    }>;
    driftDetection?: {
      enabled: boolean;
      method: 'psi' | 'ks' | 'chi_square' | 'js_divergence' | 'wasserstein' | 'custom';
      threshold: number;
      referenceWindow?: string;
      currentWindow?: string;
      schedule?: string;
    };
    performanceTracking?: {
      enabled: boolean;
      metricsIntervalSeconds?: number;
      latencyPercentiles?: number[];
      alertThresholds?: {
        latencyP99Ms?: number;
        errorRatePercent?: number;
        stalenessHours?: number;
      };
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    version?: string;
    documentationUrl?: string;
    useCases?: string[];
    targetModels?: string[];
    businessContext?: string;
    complianceLabels?: string[];
    costEstimate?: {
      monthlyComputeCost?: number;
      monthlyStorageCost?: number;
      currency?: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalFeatures?: number;
    totalEntities?: number;
    totalRows?: number;
    storageBytes?: number;
    lastMaterializedAt?: Date;
    materializationDurationMs?: number;
    dataFreshnessHours?: number;
    avgLatencyMs?: number;
    p99LatencyMs?: number;
    errorRate?: number;
    cacheHitRate?: number;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  lastMaterializedAt: Date;

  @Column({ nullable: true })
  lastValidatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FeatureStoreEntity, (store) => store.featureSets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureStoreId' })
  featureStore: FeatureStoreEntity;

  @Column({ name: 'featureStoreId' })
  featureStoreId: string;

  @ManyToMany(() => (require('./feature.entity') as typeof import('./feature.entity')).FeatureEntity, (feature) => feature.featureSet)
  @JoinTable({
    name: 'ml_feature_set_features',
    joinColumn: { name: 'featureSetId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'featureId', referencedColumnName: 'id' },
  })
  features: FeatureEntity[];

  @OneToMany(() => (require('./feature-view.entity') as typeof import('./feature-view.entity')).FeatureViewEntity, (view) => view.featureSet)
  featureViews: FeatureViewEntity[];
}