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
import type { FeatureEntity } from './feature.entity';
import type { FeatureSetEntity } from './feature-set.entity';
import type { FeatureViewEntity } from './feature-view.entity';

export enum FeatureStoreType {
  ONLINE = 'online',
  OFFLINE = 'offline',
  HYBRID = 'hybrid',
}

export enum FeatureDataType {
  STRING = 'string',
  INTEGER = 'integer',
  FLOAT = 'float',
  DOUBLE = 'double',
  BOOLEAN = 'boolean',
  TIMESTAMP = 'timestamp',
  ARRAY_STRING = 'array_string',
  ARRAY_INTEGER = 'array_integer',
  ARRAY_FLOAT = 'array_float',
  EMBEDDING = 'embedding',
  JSON = 'json',
  GEOGRAPHIC = 'geographic',
}

export enum FeatureStoreStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  MAINTENANCE = 'maintenance',
}

@Entity('ml_feature_store')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
@Index(['projectId', 'environment'])
export class FeatureStoreEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: FeatureStoreType,
    default: FeatureStoreType.HYBRID,
  })
  type: FeatureStoreType;

  @Column({
    type: 'enum',
    enum: FeatureStoreStatus,
    default: FeatureStoreStatus.ACTIVE,
  })
  status: FeatureStoreStatus;

  @Column({ length: 100 })
  projectId: string;

  @Column({ length: 50 })
  environment: string; // dev, staging, prod

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    onlineStore?: {
      type: 'redis' | 'dynamodb' | 'cassandra' | 'custom';
      connectionString?: string;
      ttlSeconds?: number;
      maxConnections?: number;
    };
    offlineStore?: {
      type: 'postgresql' | 'bigquery' | 'snowflake' | 'delta_lake' | 'iceberg' | 'hudi';
      connectionString?: string;
      tablePrefix?: string;
      partitioningStrategy?: 'time' | 'entity' | 'hybrid';
    };
    serving?: {
      enabled: boolean;
      endpoint?: string;
      authType?: 'none' | 'api_key' | 'oauth' | 'mtls';
      rateLimitRps?: number;
      cacheTtlSeconds?: number;
    };
    monitoring?: {
      enabled: boolean;
      metricsIntervalSeconds?: number;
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
    costCenter?: string;
    complianceLabels?: string[];
    documentationUrl?: string;
    lineageTracking?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalFeatures?: number;
    totalFeatureSets?: number;
    totalFeatureViews?: number;
    onlineStorageBytes?: number;
    offlineStorageBytes?: number;
    dailyReadRequests?: number;
    dailyWriteRequests?: number;
    avgLatencyMs?: number;
    p99LatencyMs?: number;
    errorRate?: number;
    lastUpdated?: Date;
  };

  @Column({ nullable: true })
  lastSyncAt: Date;

  @Column({ default: 0 })
  syncVersion: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => (require('./feature.entity') as typeof import('./feature.entity')).FeatureEntity, (feature) => feature.featureStore)
  features: FeatureEntity[];

  @OneToMany(() => (require('./feature-set.entity') as typeof import('./feature-set.entity')).FeatureSetEntity, (featureSet) => featureSet.featureStore)
  featureSets: FeatureSetEntity[];

  @OneToMany(() => (require('./feature-view.entity') as typeof import('./feature-view.entity')).FeatureViewEntity, (featureView) => featureView.featureStore)
  featureViews: FeatureViewEntity[];
}