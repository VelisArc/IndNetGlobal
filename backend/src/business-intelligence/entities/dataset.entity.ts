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
  TABLE = 'table',
  VIEW = 'view',
  QUERY = 'query',
  FILE = 'file',
  API = 'api',
  CUBE = 'cube',
  STREAM = 'stream',
}

export enum DatasetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('bi_datasets')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'sourceConnectionId'])
export class Dataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DatasetType,
    default: DatasetType.QUERY,
  })
  type: DatasetType;

  @Column({
    type: 'enum',
    enum: DatasetStatus,
    default: DatasetStatus.DRAFT,
  })
  status: DatasetStatus;

  @Column({ name: 'source_connection_id', type: 'uuid', nullable: true })
  @Index()
  sourceConnectionId: string;

  @Column({ name: 'source_table', type: 'varchar', length: 255, nullable: true })
  sourceTable: string;

  @Column({ type: 'text', nullable: true })
  query: string;

  @Column({ type: 'jsonb', nullable: true })
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
    description?: string;
    is_primary_key?: boolean;
    is_foreign_key?: boolean;
    references?: { table: string; column: string };
  }>;

  @Column({ name: 'sample_data', type: 'jsonb', nullable: true })
  sampleData: Array<Record<string, any>>;

  @Column({ name: 'row_count', type: 'int', default: 0 })
  rowCount: number;

  @Column({ name: 'size_bytes', type: 'bigint', default: 0 })
  sizeBytes: number;

  @Column({ type: 'jsonb', nullable: true })
  partitioning: {
    type: 'range' | 'list' | 'hash';
    column: string;
    partitions: Array<{ name: string; range?: string; values?: any[] }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  indexes: Array<{
    name: string;
    columns: string[];
    type: 'btree' | 'hash' | 'gin' | 'gist';
    is_unique: boolean;
  }>;

  @Column({ name: 'refresh_policy', type: 'jsonb', nullable: true })
  refreshPolicy: {
    enabled: boolean;
    frequency: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'realtime';
    schedule?: string;
    incremental?: boolean;
    watermark_column?: string;
  };

  @Column({ name: 'last_refreshed_at', type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;

  @Column({ name: 'next_refresh_at', type: 'timestamp', nullable: true })
  nextRefreshAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  lineage: {
    upstream: Array<{ dataset_id: string; dataset_name: string; relationship: string }>;
    downstream: Array<{ dataset_id: string; dataset_name: string; relationship: string }>;
  };

  @Column({ name: 'quality_metrics', type: 'jsonb', nullable: true })
  qualityMetrics: {
    completeness: number;
    uniqueness: number;
    validity: number;
    consistency: number;
    timeliness: number;
    accuracy: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
