import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum QueryStatus {
  PENDING = 'pending',
  PLANNING = 'planning',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum QueryType {
  AD_HOC = 'ad_hoc',
  SCHEDULED = 'scheduled',
  SUBSCRIPTION = 'subscription',
  EXPORT = 'export',
  ML_TRAINING = 'ml_training',
  REPORT = 'report',
}

@Entity('cross_module_queries')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy', 'createdAt'])
@Index(['status', 'nextRunAt'])
export class CrossModuleQuery {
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
    enum: QueryType,
    default: QueryType.AD_HOC,
  })
  type: QueryType;

  @Column({
    type: 'enum',
    enum: QueryStatus,
    default: QueryStatus.PENDING,
  })
  status: QueryStatus;

  @Column({ type: 'jsonb' })
  query: {
    // SQL-like query across modules
    sql?: string;
    // Or structured query
    structured?: {
      select: Array<{
        module: string;
        entity: string;
        fields: string[];
        aliases?: Record<string, string>;
        aggregations?: Array<{
          function: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'STDDEV' | 'VARIANCE' | 'PERCENTILE' | 'CUSTOM';
          field: string;
          alias: string;
          params?: Record<string, any>;
        }>;
      }>;
      from: Array<{
        module: string;
        entity: string;
        alias: string;
        joinConditions?: Array<{
          leftModule: string;
          leftEntity: string;
          leftField: string;
          rightModule: string;
          rightEntity: string;
          rightField: string;
          joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
        }>;
      }>;
      where?: Array<{
        module: string;
        entity: string;
        field: string;
        operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'like' | 'ilike' | 'between' | 'is_null' | 'is_not_null' | 'custom';
        value: any;
        logicalOperator?: 'AND' | 'OR';
      }>;
      groupBy?: Array<{
        module: string;
        entity: string;
        field: string;
      }>;
      having?: Array<{
        module: string;
        entity: string;
        field: string;
        operator: string;
        value: any;
      }>;
      orderBy?: Array<{
        module: string;
        entity: string;
        field: string;
        direction: 'ASC' | 'DESC';
      }>;
      limit?: number;
      offset?: number;
    };
    // Or natural language query
    naturalLanguage?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  executionPlan: {
    steps: Array<{
      id: string;
      type: 'FETCH' | 'JOIN' | 'AGGREGATE' | 'FILTER' | 'TRANSFORM' | 'ENRICH' | 'ML_INFERENCE' | 'CUSTOM';
      module?: string;
      description: string;
      config: Record<string, any>;
      dependencies: string[];
      estimatedCost: number;
      estimatedRows: number;
    }>;
    optimizationHints: Record<string, any>;
    parallelization: {
      enabled: boolean;
      maxParallelism: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    cronExpression?: string;
    intervalMs?: number;
    timezone: string;
    startDate?: Date;
    endDate?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  output: {
    format: 'JSON' | 'CSV' | 'PARQUET' | 'AVRO' | 'ARROW' | 'EXCEL' | 'HTML' | 'MARKDOWN';
    destination: 'API_RESPONSE' | 'FILE' | 'DATABASE' | 'EVENT_STREAM' | 'WEBHOOK' | 'EMAIL' | 'STORAGE';
    destinationConfig: Record<string, any>;
    compression?: 'none' | 'gzip' | 'snappy' | 'zstd' | 'lz4';
    partitioning?: {
      fields: string[];
      strategy: 'HASH' | 'RANGE' | 'LIST';
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  caching: {
    enabled: boolean;
    ttlSeconds: number;
    keyPrefix: string;
    invalidateOn: Array<{
      module: string;
      entity: string;
      event: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  result: {
    rowCount: number;
    byteSize: number;
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
    }>;
    sampleData?: any[];
    executionTimeMs: number;
    queryPlan?: any;
    warnings?: string[];
  };

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('query_templates')
@Index(['organizationId', 'category'])
@Index(['isPublic'])
export class QueryTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'jsonb' })
  query: any;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Array<{
    name: string;
    type: string;
    default: any;
    required: boolean;
    description?: string;
    options?: any[];
  }>;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}