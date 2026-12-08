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
import { FeatureEntity } from './feature.entity';

export enum TransformationType {
  SQL = 'sql',
  PYTHON = 'python',
  JAVASCRIPT = 'javascript',
  TEMPLATE = 'template',
  AGGREGATION = 'aggregation',
  EMBEDDING = 'embedding',
  CUSTOM = 'custom',
}

export enum TransformationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

@Entity('ml_feature_transformations')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
@Index(['outputFeatureId'])
export class FeatureTransformationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TransformationType,
    default: TransformationType.SQL,
  })
  type: TransformationType;

  @Column({
    type: 'enum',
    enum: TransformationStatus,
    default: TransformationStatus.DRAFT,
  })
  status: TransformationStatus;

  @Column({ type: 'jsonb', nullable: true })
  inputSchema: {
    features: Array<{
      featureId: string;
      alias?: string;
      required: boolean;
      defaultValue?: any;
    }>;
    parameters?: Record<string, {
      type: string;
      required: boolean;
      defaultValue?: any;
      description?: string;
    }>;
  };

  @Column({ type: 'text' })
  logic: string; // SQL query, Python code, JavaScript function, etc.

  @Column({ type: 'jsonb', nullable: true })
  outputSchema: {
    featureName: string;
    dataType: string;
    description?: string;
    nullable?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  executionConfig: {
    engine?: 'postgresql' | 'spark' | 'flink' | 'python' | 'nodejs' | 'custom';
    timeoutSeconds?: number;
    memoryLimitMb?: number;
    cpuLimit?: number;
    parallelism?: number;
    checkpointing?: boolean;
    incrementalProcessing?: boolean;
    watermarkStrategy?: 'event_time' | 'processing_time' | 'ingestion_time';
  };

  @Column({ type: 'jsonb', nullable: true })
  schedulingConfig: {
    enabled: boolean;
    schedule?: string; // cron expression
    triggerType?: 'scheduled' | 'event_driven' | 'manual' | 'continuous';
    eventTrigger?: {
      topic: string;
      filter?: Record<string, any>;
    };
    lookbackWindow?: string; // e.g., '1h', '24h'
    lateDataHandling?: 'drop' | 'process' | 'separate_stream';
  };

  @Column({ type: 'jsonb', nullable: true })
  qualityConfig: {
    validationRules?: Array<{
      name: string;
      expression: string; // SQL or JS expression that returns boolean
      severity: 'info' | 'warning' | 'error';
      actionOnFailure?: 'log' | 'alert' | 'drop' | 'quarantine';
    }>;
    testingEnabled?: boolean;
    testCases?: Array<{
      name: string;
      inputData: Record<string, any>;
      expectedOutput: Record<string, any>;
    }>;
    canaryDeployment?: {
      enabled: boolean;
      trafficPercentage: number;
      durationMinutes: number;
      successCriteria: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: {
    enabled: boolean;
    metricsIntervalSeconds?: number;
    alertThresholds?: {
      latencyP99Ms?: number;
      errorRatePercent?: number;
      dataFreshnessHours?: number;
      outputDriftThreshold?: number;
    };
    customMetrics?: Array<{
      name: string;
      expression: string;
      type: 'counter' | 'gauge' | 'histogram' | 'summary';
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    version?: string;
    documentationUrl?: string;
    businessContext?: string;
    complianceLabels?: string[];
    dependencies?: string[]; // other transformation IDs
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalExecutions?: number;
    successfulExecutions?: number;
    failedExecutions?: number;
    avgExecutionTimeMs?: number;
    p99ExecutionTimeMs?: number;
    avgOutputRows?: number;
    lastExecutedAt?: Date;
    lastSuccessAt?: Date;
    lastFailureAt?: Date;
    errorRate?: number;
    throughputRowsPerSecond?: number;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  lastExecutedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FeatureEntity, (feature) => feature.transformations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'outputFeatureId' })
  outputFeature: FeatureEntity;

  @Column({ name: 'outputFeatureId' })
  outputFeatureId: string;
}

@Entity('ml_transformation_executions')
@Index(['transformationId', 'startedAt'])
@Index(['status', 'startedAt'])
@Index(['triggeredBy'])
export class TransformationExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'transformationId' })
  transformationId: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled', 'partial'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  inputParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputSummary: {
    rowsProcessed?: number;
    rowsOutput?: number;
    bytesProcessed?: number;
    bytesOutput?: number;
    partitionsProcessed?: number;
    qualityMetrics?: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorInfo: {
    message?: string;
    code?: string;
    stackTrace?: string;
    failedStage?: string;
    retryCount?: number;
  };

  @Column({ type: 'timestamp with time zone', name: 'startedAt' })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'completedAt', nullable: true })
  completedAt: Date;

  @Column({ name: 'durationMs', nullable: true })
  durationMs: number;

  @Column({ length: 50, name: 'triggeredBy', nullable: true })
  triggeredBy: string; // 'scheduler', 'event', 'manual', 'api'

  @Column({ length: 100, name: 'triggerId', nullable: true })
  triggerId: string; // job ID, event ID, etc.

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: {
    cpuSeconds?: number;
    memoryMbSeconds?: number;
    networkBytes?: number;
    diskBytes?: number;
  };

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;
}