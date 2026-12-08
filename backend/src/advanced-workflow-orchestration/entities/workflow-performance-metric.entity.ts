import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';
import { WorkflowExecution } from '../../workflow-engine/entities/workflow-execution.entity';

export enum PerformanceMetricType {
  EXECUTION_TIME = 'execution_time',
  NODE_EXECUTION_TIME = 'node_execution_time',
  QUEUE_TIME = 'queue_time',
  MEMORY_USAGE = 'memory_usage',
  CPU_USAGE = 'cpu_usage',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  RETRY_COUNT = 'retry_count',
  PARALLELISM = 'parallelism',
  BOTTLENECK_NODE = 'bottleneck_node',
  RESOURCE_UTILIZATION = 'resource_utilization',
  COST = 'cost',
}

export enum PerformanceMetricGranularity {
  REALTIME = 'realtime',
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

@Entity('workflow_performance_metrics')
@Index(['workflowDefinitionId', 'metricType', 'granularity', 'timestamp'])
@Index(['workflowExecutionId', 'metricType'])
@Index(['timestamp', 'granularity'])
export class WorkflowPerformanceMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ type: 'uuid', nullable: true })
  workflowExecutionId: string;

  @ManyToOne(() => WorkflowExecution, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'workflow_execution_id' })
  workflowExecution: WorkflowExecution;

  @Column({ type: 'uuid', nullable: true })
  nodeId: string;

  @Column({
    type: 'enum',
    enum: PerformanceMetricType,
  })
  metricType: PerformanceMetricType;

  @Column({
    type: 'enum',
    enum: PerformanceMetricGranularity,
    default: PerformanceMetricGranularity.MINUTE,
  })
  granularity: PerformanceMetricGranularity;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  minValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  maxValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  avgValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  percentile50: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  percentile90: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  percentile95: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  percentile99: number;

  @Column({ type: 'int', default: 1 })
  sampleCount: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  stdDeviation: number;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    environment?: string;
    region?: string;
    version?: string;
    triggerType?: string;
    inputSize?: number;
    outputSize?: number;
  };

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('workflow_performance_alerts')
@Index(['workflowDefinitionId', 'isActive'])
@Index(['metricType', 'severity'])
export class WorkflowPerformanceAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({
    type: 'enum',
    enum: PerformanceMetricType,
  })
  metricType: PerformanceMetricType;

  @Column({ type: 'varchar', length: 50 })
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  threshold: number;

  @Column({ type: 'varchar', length: 20 })
  severity: 'info' | 'warning' | 'critical';

  @Column({ type: 'int', default: 1 })
  evaluationWindow: number;

  @Column({ type: 'varchar', length: 20 })
  evaluationWindowUnit: 'minute' | 'hour' | 'day';

  @Column({ type: 'int', default: 1 })
  consecutiveViolations: number;

  @Column({ type: 'jsonb', nullable: true })
  notificationChannels: Array<{
    type: 'email' | 'webhook' | 'slack' | 'pagerduty' | 'teams';
    config: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  suppressions: Array<{
    startTime: string;
    endTime: string;
    daysOfWeek?: number[];
    reason: string;
  }>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastTriggeredAt: Date;

  @Column({ type: 'int', default: 0 })
  triggerCount: number;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  updatedAt: Date;
}