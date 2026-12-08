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

export enum QueryType {
  SELECT = 'select',
  AGGREGATION = 'aggregation',
  COMPARISON = 'comparison',
  TREND = 'trend',
  FORECAST = 'forecast',
  ANOMALY = 'anomaly',
  INSIGHT = 'insight',
}

export enum QueryStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum DataSourceType {
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  SQLSERVER = 'sqlserver',
  MONGODB = 'mongodb',
  ELASTICSEARCH = 'elasticsearch',
  BIGQUERY = 'bigquery',
  SNOWFLAKE = 'snowflake',
  API = 'api',
  FILE = 'file',
}

@Entity('nl_queries')
@Index(['organization_id', 'status'])
@Index(['query_type'])
@Index(['created_at'])
export class NlQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'text' })
  natural_language_query: string;

  @Column({ type: 'text', nullable: true })
  generated_sql: string;

  @Column({ type: 'enum', enum: QueryType })
  query_type: QueryType;

  @Column({ type: 'enum', enum: QueryStatus, default: QueryStatus.PENDING })
  status: QueryStatus;

  @Column({ type: 'jsonb', default: [] })
  data_sources: DataSourceType[];

  @Column({ type: 'jsonb', default: {} })
  schema_context: any;

  @Column({ type: 'jsonb', default: {} })
  query_parameters: any;

  @Column({ type: 'jsonb', nullable: true })
  results: any;

  @Column({ type: 'jsonb', default: [] })
  columns: any[];

  @Column({ type: 'integer', default: 0 })
  row_count: number;

  @Column({ type: 'integer', default: 0 })
  execution_time_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'jsonb', default: [] })
  suggested_visualizations: any[];

  @Column({ type: 'boolean', default: false })
  is_favorite: boolean;

  @Column({ type: 'text', nullable: true })
  tags: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('nl_query_saved_results')
@Index(['organization_id', 'query_id'])
@Index(['created_at'])
export class NlQuerySavedResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  query_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  result_data: any;

  @Column({ type: 'jsonb', default: [] })
  columns: any[];

  @Column({ type: 'integer', default: 0 })
  row_count: number;

  @Column({ type: 'text', nullable: true })
  chart_type: string;

  @Column({ type: 'jsonb', default: {} })
  chart_config: any;

  @Column({ type: 'integer', default: 0 })
  access_count: number;

  @Column({ type: 'boolean', default: false })
  is_public: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
