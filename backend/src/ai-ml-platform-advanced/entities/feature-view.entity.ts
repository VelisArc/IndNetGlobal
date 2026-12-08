import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { FeatureStoreAdvanced } from './feature-store-advanced.entity';

@Entity('feature_views')
@Index(['featureStoreId', 'name'], { unique: true })
@Index(['featureStoreId', 'status'])
@Index(['entities'])
export class FeatureView {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  featureStoreId: string;

  @ManyToOne(() => FeatureStoreAdvanced, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'feature_store_id' })
  featureStore: FeatureStoreAdvanced;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  entities: Array<{
    name: string;
    joinKeys: string[];
    description?: string;
  }>;

  @Column({ type: 'jsonb' })
  schema: Array<{
    name: string;
    type: 'INT32' | 'INT64' | 'FLOAT32' | 'FLOAT64' | 'STRING' | 'BOOL' | 'BYTES' | 'TIMESTAMP' | 'ARRAY' | 'STRUCT' | 'MAP';
    nullable: boolean;
    description?: string;
    tags?: Record<string, string>;
    constraints?: {
      min?: number;
      max?: number;
      pattern?: string;
      enum?: any[];
    };
  }>;

  @Column({ type: 'jsonb' })
  source: {
    type: 'BATCH' | 'STREAM' | 'PUSH' | 'REQUEST';
    batchSource?: {
      query: string;
      eventTimestampColumn: string;
      createdTimestampColumn?: string;
      fieldMapping?: Record<string, string>;
      timestampField?: string;
    };
    streamSource?: {
      topic: string;
      eventTimestampColumn: string;
      watermarkDelayMs: number;
      fieldMapping?: Record<string, string>;
    };
    pushSource?: {
      endpoint: string;
      batchSource: any;
    };
    requestSource?: {
      schema: any;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  transformations: Array<{
    name: string;
    type: 'SQL' | 'PYTHON' | 'PANDAS' | 'POLARS' | 'CUSTOM';
    code: string;
    inputs: string[];
    outputs: string[];
    dependencies?: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  aggregation: {
    type: 'SUM' | 'COUNT' | 'AVG' | 'MIN' | 'MAX' | 'STDDEV' | 'VARIANCE' | 'APPROX_COUNT_DISTINCT' | 'APPROX_QUANTILES' | 'TOP_K' | 'CUSTOM';
    window: {
      type: 'FIXED' | 'SLIDING' | 'SESSION' | 'CUSTOM';
      size: string;
      offset?: string;
    };
    groupBy: string[];
    filter?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  onlineConfig: {
    enabled: boolean;
    ttlDays?: number;
    refreshIntervalMs?: number;
    maxStalenessMs?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  offlineConfig: {
    enabled: boolean;
    materializationInterval?: string;
    startDate?: Date;
    endDate?: Date;
  };

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: 'draft' | 'active' | 'deprecated' | 'archived';

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}