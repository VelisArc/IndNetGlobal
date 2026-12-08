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
import { ConnectorEntity } from './connector.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TransformationType {
  MAP = 'map',
  FILTER = 'filter',
  FLAT_MAP = 'flat_map',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  WINDOW = 'window',
  ENRICH = 'enrich',
  DEDUPLICATE = 'deduplicate',
  SPLIT = 'split',
  MERGE = 'merge',
  FORMAT = 'format',
  VALIDATE = 'validate',
  CUSTOM = 'custom',
}

@Entity('integration_transformations')
@Index(['organizationId', 'connectorId'])
@Index(['organizationId', 'type'])
export class TransformationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'varchar', length: 50, nullable: true })
  connectorId: string;

  @ManyToOne(() => ConnectorEntity, connector => connector.transformations, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'connectorId' })
  connector: ConnectorEntity;

  @Column({
    type: 'enum',
    enum: TransformationType,
    default: TransformationType.MAP,
  })
  type: TransformationType;

  @Column({ type: 'jsonb', nullable: true })
  config: {
    // For map
    mapping?: Record<string, string>;
    // For filter
    filterExpression?: string;
    filterLanguage?: 'javascript' | 'sql' | 'cel' | 'jq';
    // For flatMap
    expandPath?: string;
    expandFunction?: string;
    // For aggregate
    groupBy?: string[];
    aggregations?: Array<{
      field: string;
      operation: 'count' | 'sum' | 'avg' | 'min' | 'max' | 'first' | 'last' | 'count_distinct';
      alias: string;
    }>;
    // For join
    joinType?: 'inner' | 'left' | 'right' | 'full';
    leftKey?: string;
    rightKey?: string;
    rightSource?: string;
    // For window
    windowType?: 'tumbling' | 'hopping' | 'sliding' | 'session';
    windowSizeMs?: number;
    windowSlideMs?: number;
    // For enrich
    enrichmentSource?: string;
    lookupKey?: string;
    lookupFields?: string[];
    cacheConfig?: {
      enabled: boolean;
      ttlMs: number;
      maxSize: number;
    };
    // For deduplicate
    deduplicationKey?: string | string[];
    keepStrategy?: 'first' | 'last' | 'max' | 'min';
    // For split
    splitField?: string;
    splitSeparator?: string;
    // For merge
    mergeStrategy?: 'concat' | 'merge_objects' | 'array';
    // For format
    outputFormat?: 'json' | 'csv' | 'xml' | 'avro' | 'parquet';
    formatOptions?: Record<string, any>;
    // For validate
    validationRules?: Array<{
      field: string;
      rule: string;
      severity: 'error' | 'warning';
      message: string;
    }>;
    // For custom
    customCode?: string;
    customLanguage?: 'javascript' | 'python' | 'sql';
    customDependencies?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  testCases: Array<{
    name: string;
    description: string;
    input: Record<string, any>;
    expectedOutput: Record<string, any>;
    shouldPass: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    avgExecutionTimeMs: number;
    maxExecutionTimeMs: number;
    minExecutionTimeMs: number;
    executionsCount: number;
    errorCount: number;
    memoryUsageMB: number;
    cpuUsagePercent: number;
  };

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}