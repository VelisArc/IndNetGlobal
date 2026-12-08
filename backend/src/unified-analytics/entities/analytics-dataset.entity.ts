import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DatasetType {
  TRANSACTIONAL = 'transactional',
  EVENT = 'event',
  TIME_SERIES = 'time_series',
  PANEL = 'panel',
  DIMENSION = 'dimension',
  FACT = 'fact',
  AGGREGATE = 'aggregate',
}

export enum DatasetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum RefreshFrequency {
  REAL_TIME = 'real_time',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  MANUAL = 'manual',
}

export enum DataQualityStatus {
  EXCELLENT = 'excellent',
  GOOD = 'good',
  FAIR = 'fair',
  POOR = 'poor',
  UNKNOWN = 'unknown',
}

@Entity('analytics_datasets')
@Index(['organization_id', 'status'])
@Index(['dataset_type'])
@Index(['refresh_frequency'])
@Index(['created_at'])
export class AnalyticsDataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  dataset_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DatasetType })
  dataset_type: DatasetType;

  @Column({ type: 'enum', enum: DatasetStatus, default: DatasetStatus.DRAFT })
  status: DatasetStatus;

  @Column({ type: 'enum', enum: RefreshFrequency, default: RefreshFrequency.DAILY })
  refresh_frequency: RefreshFrequency;

  @Column({ type: 'jsonb', default: {} })
  source_config: any;

  @Column({ type: 'jsonb', default: {} })
  schema_definition: any;

  @Column({ type: 'jsonb', default: [] })
  columns: any[];

  @Column({ type: 'jsonb', default: [] })
  metrics: any[];

  @Column({ type: 'jsonb', default: [] })
  dimensions: any[];

  @Column({ type: 'jsonb', default: {} })
  partitioning_config: any;

  @Column({ type: 'jsonb', default: {} })
  storage_config: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  steward_team: string;

  @Column({ type: 'text', nullable: true })
  data_source_url: string;

  @Column({ type: 'integer', default: 0 })
  row_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  size_mb: number;

  @Column({ type: 'enum', enum: DataQualityStatus, default: DataQualityStatus.UNKNOWN })
  data_quality_status: DataQualityStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_score: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_refreshed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_refresh_due: Date;

  @Column({ type: 'integer', default: 0 })
  total_queries: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_query_time_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('analytics_queries')
@Index(['organization_id', 'dataset_id'])
@Index(['status'])
@Index(['created_at'])
export class AnalyticsQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  dataset_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar' })
  query_name: string;

  @Column({ type: 'text' })
  query_text: string;

  @Column({ type: 'jsonb', default: {} })
  query_params: any;

  @Column({ type: 'jsonb', nullable: true })
  results: any;

  @Column({ type: 'integer', default: 0 })
  row_count: number;

  @Column({ type: 'integer', default: 0 })
  execution_time_ms: number;

  @Column({ type: 'boolean', default: false })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @CreateDateColumn()
  executed_at: Date;
}
