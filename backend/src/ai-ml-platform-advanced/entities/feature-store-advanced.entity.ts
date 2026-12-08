import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { FeatureView } from './feature-view.entity';
import { FeatureService } from './feature-service.entity';
// Sub-entities live in their own files and are re-exported here for the entity barrel.
export { FeatureView } from './feature-view.entity';
export { FeatureService } from './feature-service.entity';

export enum FeatureStoreType {
  ONLINE = 'online',
  OFFLINE = 'offline',
  HYBRID = 'hybrid',
}

export enum FeatureStoreStatus {
  ACTIVE = 'active',
  PROVISIONING = 'provisioning',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
  DECOMMISSIONED = 'decommissioned',
}

@Entity('feature_stores_advanced')
@Index(['name', 'organizationId'], { unique: true })
@Index(['type', 'status'])
export class FeatureStoreAdvanced {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: FeatureStoreType,
    default: FeatureStoreType.HYBRID,
  })
  type: FeatureStoreType;

  @Column({
    type: 'enum',
    enum: FeatureStoreStatus,
    default: FeatureStoreStatus.PROVISIONING,
  })
  status: FeatureStoreStatus;

  @Column({ type: 'jsonb' })
  onlineStore: {
    type: 'REDIS' | 'DYNAMODB' | 'CASSANDRA' | 'HBASE' | 'FIRESTORE' | 'COSMOS_DB' | 'CUSTOM';
    config: Record<string, any>;
    connectionPool: {
      minConnections: number;
      maxConnections: number;
      connectionTimeoutMs: number;
      idleTimeoutMs: number;
    };
    readReplicas?: Array<{
      region: string;
      endpoint: string;
      weight: number;
    }>;
    encryption: {
      atRest: boolean;
      inTransit: boolean;
      keyId?: string;
    };
  };

  @Column({ type: 'jsonb' })
  offlineStore: {
    type: 'BIGQUERY' | 'SNOWFLAKE' | 'REDSHIFT' | 'DATABRICKS' | 'POSTGRESQL' | 'MYSQL' | 'PARQUET' | 'ICEBERG' | 'DELTA_LAKE' | 'HUDI' | 'CUSTOM';
    config: Record<string, any>;
    partitioning?: {
      column: string;
      type: 'DAY' | 'HOUR' | 'MONTH' | 'YEAR';
    };
    clustering?: string[];
    retentionDays?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  registry: {
    type: 'SQL' | 'FILE' | 'GIT' | 'CUSTOM';
    config: Record<string, any>;
    versioning: boolean;
    lineageTracking: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  compute: {
    engine: 'SPARK' | 'FLINK' | 'BEAM' | 'RAY' | 'DUCKDB' | 'POLARS' | 'CUSTOM';
    config: Record<string, any>;
    defaultResources: {
      driverMemory: string;
      executorMemory: string;
      executorCores: number;
      numExecutors: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    metricsEnabled: boolean;
    metricsPort?: number;
    alertingEnabled: boolean;
    alertChannels?: Array<{ type: string; config: any }>;
    healthCheckIntervalMs: number;
    latencyPercentiles: number[];
    sloTargets: {
      p50LatencyMs: number;
      p99LatencyMs: number;
      availability: number;
      throughputPerSec: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  accessControl: {
    readRoles: string[];
    writeRoles: string[];
    adminRoles: string[];
    auditLogging: boolean;
    piiDetection: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  currentStats: {
    featureViews: number;
    featureServices: number;
    totalFeatures: number;
    onlineStorageGb: number;
    offlineStorageGb: number;
    avgOnlineLatencyMs: number;
    avgOfflineLatencyMs: number;
    writeThroughputPerSec: number;
    readThroughputPerSec: number;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => FeatureView, (view) => view.featureStore)
  featureViews: FeatureView[];

  @OneToMany(() => FeatureService, (service) => service.featureStore)
  featureServices: FeatureService[];
}

