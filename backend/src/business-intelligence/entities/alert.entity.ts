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
import { Report } from './report.entity';
import { Dashboard } from './dashboard.entity';
import { Widget } from './widget.entity';
import { Dataset } from './dataset.entity';

export enum AlertType {
  THRESHOLD = 'threshold',
  ANOMALY = 'anomaly',
  TREND = 'trend',
  SCHEDULE = 'schedule',
  DATA_QUALITY = 'data_quality',
  EXECUTION_FAILURE = 'execution_failure',
  CUSTOM = 'custom',
}

export enum AlertCondition {
  GREATER_THAN = 'gt',
  GREATER_THAN_OR_EQUAL = 'gte',
  LESS_THAN = 'lt',
  LESS_THAN_OR_EQUAL = 'lte',
  EQUAL = 'eq',
  NOT_EQUAL = 'neq',
  BETWEEN = 'between',
  OUTSIDE_RANGE = 'outside',
  CONTAINS = 'contains',
  NOT_CONTAINS = 'not_contains',
  IS_NULL = 'is_null',
  IS_NOT_NULL = 'is_not_null',
  CHANGE_PERCENT = 'change_pct',
  CHANGE_ABSOLUTE = 'change_abs',
  RATE_OF_CHANGE = 'rate_of_change',
  STANDARD_DEVIATION = 'std_dev',
  Z_SCORE = 'z_score',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  DISABLED = 'disabled',
}

export enum AlertFrequency {
  IMMEDIATE = 'immediate',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  ON_CHANGE = 'on_change',
  ON_RESOLUTION = 'on_resolution',
}

@Entity('bi_alerts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'type'])
@Index(['reportId', 'status'])
@Index(['dashboardId', 'status'])
@Index(['widgetId', 'status'])
@Index(['datasetId', 'status'])
@Index(['lastEvaluatedAt'])
export class Alert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AlertType })
  type: AlertType;

  @Column({ type: 'enum', enum: AlertSeverity, default: AlertSeverity.WARNING })
  severity: AlertSeverity;

  @Column({ type: 'enum', enum: AlertStatus, default: AlertStatus.ACTIVE })
  status: AlertStatus;

  @Column({ type: 'jsonb', nullable: true })
  condition: {
    metric: string;
    operator: AlertCondition;
    value: number | string | [number, number];
    timeWindow?: {
      value: number;
      unit: 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks';
    };
    groupBy?: string[];
    filters?: Record<string, any>;
    // Anomaly detection specific
    algorithm?: 'zscore' | 'iqr' | 'isolation_forest' | 'prophet' | 'arima' | 'custom';
    sensitivity?: number;
    seasonality?: 'daily' | 'weekly' | 'monthly' | 'yearly';
    trainingWindow?: number;
    // Trend specific
    trendDirection?: 'increasing' | 'decreasing' | 'any';
    minDataPoints?: number;
  };

  @Column({ type: 'enum', enum: AlertFrequency, default: AlertFrequency.IMMEDIATE })
  frequency: AlertFrequency;

  @Column({ type: 'jsonb', nullable: true })
  notifications: Array<{
    channel: 'email' | 'webhook' | 'slack' | 'teams' | 'sms' | 'push' | 'in_app';
    config: Record<string, any>;
    template?: string;
    conditions?: Record<string, any>;
    severity?: AlertSeverity[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  escalation: {
    enabled: boolean;
    levels: Array<{
      delayMinutes: number;
      channels: Array<{
        channel: 'email' | 'webhook' | 'slack' | 'teams' | 'sms' | 'push' | 'in_app';
        config: Record<string, any>;
        recipients: string[];
      }>;
      requireAcknowledgment: boolean;
      autoResolve: boolean;
    }>;
    maxEscalations: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  suppression: {
    enabled: boolean;
    rules: Array<{
      type: 'time' | 'maintenance' | 'dependency' | 'manual';
      config: Record<string, any>;
    }>;
    suppressForMinutes?: number;
    maxSuppressionsPerHour?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    runbookUrl?: string;
    dashboardUrl?: string;
    relatedAlerts?: string[];
    owner?: string;
    team?: string;
  };

  @Column({ type: 'int', default: 0 })
  triggerCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastTriggeredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastEvaluatedAt: Date;

  @Column({ name: 'widget_id', type: 'uuid', nullable: true })
  widgetId: string;

  @ManyToOne(() => Widget, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'widget_id' })
  widget: Widget;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => Dataset, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dataset_id' })
  dataset: Dataset;

  @Column({ type: 'timestamp', nullable: true })
  nextEvaluationAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @ManyToOne(() => Report, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'report_id' })
  report: Report;

  @Column({ type: 'uuid', nullable: true })
  reportId: string;

  @ManyToOne(() => Dashboard, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: Dashboard;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
