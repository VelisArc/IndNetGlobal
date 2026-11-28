import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum AnalyticsType {
  PERFORMANCE = 'performance',
  CONFORMANCE = 'conformance',
  VARIANT = 'variant',
  ROOT_CAUSE = 'root_cause',
  AUTOMATION = 'automation',
  BOTTLENECK = 'bottleneck',
  RESOURCE = 'resource',
  TREND = 'trend',
  COMPARISON = 'comparison',
  PREDICTION = 'prediction',
}

export enum AnalyticsStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export interface AnalyticsConfiguration {
  timeRange: { from: string; to: string };
  filters?: Record<string, any>;
  groupBy?: string[];
  metrics?: string[];
  visualization?: {
    type: 'line' | 'bar' | 'pie' | 'heatmap' | 'sankey' | 'gantt' | 'scatter';
    config: Record<string, any>;
  };
}

export interface AnalyticsResult {
  summary: Record<string, any>;
  details: any[];
  insights: Array<{
    type: string;
    title: string;
    description: string;
    severity: 'info' | 'warning' | 'critical';
    metric?: string;
    value?: number;
    threshold?: number;
    recommendation?: string;
  }>;
  charts?: Array<{
    type: string;
    title: string;
    data: any;
    config: Record<string, any>;
  }>;
  exportData?: {
    format: 'csv' | 'json' | 'excel';
    url: string;
  };
}

@Entity('process_analytics')
@Index(['processModelId', 'type'])
@Index(['processModelId', 'status'])
@Index(['createdBy', 'createdAt'])
export class ProcessAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'process_model_id' })
  processModelId: string;

  @Column({ type: 'enum', enum: AnalyticsType })
  type: AnalyticsType;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AnalyticsStatus, default: AnalyticsStatus.PENDING })
  status: AnalyticsStatus;

  @Column({ type: 'jsonb' })
  configuration: AnalyticsConfiguration;

  @Column({ type: 'jsonb', nullable: true })
  result: AnalyticsResult;

  @Column({ name: 'progress_percent', default: 0 })
  progressPercent: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ name: 'execution_time_seconds', nullable: true })
  executionTimeSeconds: number;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
