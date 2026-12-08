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
import { FeatureStoreEntity } from './feature-store.entity';
import { FeatureSetEntity } from './feature-set.entity';

export enum FeatureViewStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FeatureViewType {
  REAL_TIME = 'real_time',
  BATCH = 'batch',
  STREAMING = 'streaming',
  HYBRID = 'hybrid',
}

@Entity('ml_feature_views')
@Index(['featureStoreId', 'name'], { unique: true })
@Index(['featureSetId', 'status'])
@Index(['type', 'status'])
export class FeatureViewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: FeatureViewType,
    default: FeatureViewType.HYBRID,
  })
  type: FeatureViewType;

  @Column({
    type: 'enum',
    enum: FeatureViewStatus,
    default: FeatureViewStatus.DRAFT,
  })
  status: FeatureViewStatus;

  @Column({ type: 'jsonb', nullable: true })
  featureSelection: {
    featureIds: string[];
    renameMapping?: Record<string, string>; // originalName -> newName
    transformations?: Array<{
      featureId: string;
      transformation: string; // SQL expression or JS function
      outputName?: string;
    }>;
    filters?: Array<{
      featureId: string;
      operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex';
      value: any;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  joinConfiguration: {
    joinType: 'inner' | 'left' | 'right' | 'full';
    leftEntityType: string;
    rightEntityType: string;
    leftKey: string;
    rightKey: string;
    timeTravelConfig?: {
      enabled: boolean;
      timestampColumn: string;
      maxAge?: string; // e.g., '24h'
      allowFuture?: boolean;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  servingSpec: {
    entityKeys: string[]; // Required keys for lookup
    featureNames: string[]; // Features to return
    defaultValues?: Record<string, any>;
    onlineEnabled: boolean;
    offlineEnabled: boolean;
    streamingEnabled?: boolean;
    streamingConfig?: {
      topicName: string;
      keySerializer: string;
      valueSerializer: string;
      partitions?: number;
      replicationFactor?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  performanceConfig: {
    onlineCacheTtlSeconds?: number;
    batchSize?: number;
    maxConcurrentRequests?: number;
    timeoutMs?: number;
    retryPolicy?: {
      maxRetries: number;
      backoffMs: number;
      exponentialBackoff: boolean;
    };
    circuitBreaker?: {
      enabled: boolean;
      failureThreshold: number;
      resetTimeoutMs: number;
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
    targetApplications?: string[];
    businessContext?: string;
    complianceLabels?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalRequests?: number;
    avgLatencyMs?: number;
    p50LatencyMs?: number;
    p99LatencyMs?: number;
    errorRate?: number;
    cacheHitRate?: number;
    throughputRps?: number;
    lastAccessedAt?: Date;
    dataFreshnessHours?: number;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  lastRefreshedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FeatureStoreEntity, (store) => store.featureViews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureStoreId' })
  featureStore: FeatureStoreEntity;

  @Column({ name: 'featureStoreId' })
  featureStoreId: string;

  @ManyToOne(() => FeatureSetEntity, (featureSet) => featureSet.featureViews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureSetId' })
  featureSet: FeatureSetEntity;

  @Column({ name: 'featureSetId' })
  featureSetId: string;
}