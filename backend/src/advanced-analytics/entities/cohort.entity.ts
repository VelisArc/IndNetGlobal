import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CohortType {
  ACQUISITION = 'acquisition',
  RETENTION = 'retention',
  REVENUE = 'revenue',
  BEHAVIORAL = 'behavioral',
  SUPPLIER = 'supplier',
  PRODUCT = 'product',
  GEOGRAPHIC = 'geographic',
  CHANNEL = 'channel',
  CUSTOM = 'custom',
}

export enum CohortPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export enum CohortMetric {
  RETENTION_RATE = 'retention_rate',
  REVENUE = 'revenue',
  ORDERS = 'orders',
  ACTIVE_USERS = 'active_users',
  ENGAGEMENT = 'engagement',
  CHURN_RATE = 'churn_rate',
  LTV = 'ltv',
  ARPU = 'arpu',
  CONVERSION_RATE = 'conversion_rate',
  CUSTOM = 'custom',
}

export enum CohortStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
  DRAFT = 'draft',
}

export interface CohortAnalysisRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: CohortType;
  cohort_definition?: CohortDefinition;
  period?: CohortPeriod;
  start_date: string;
  end_date?: string;
  metrics?: CohortMetric[];
  metric?: CohortMetric;
  custom_metric?: Record<string, any>;
  max_periods?: number;
  filters?: Record<string, any>;
  comparison_cohorts?: string[];
  observations?: Array<{
    entity_id: string;
    timestamp: string;
    value?: number;
  }>;
}

export interface CohortDefinition {
  type: 'time_based' | 'behavior_based' | 'attribute_based' | 'custom';
  criteria: CohortCriteria;
  size: number;
}

export interface CohortCriteria {
  time_window?: { start: string; end: string };
  behaviors?: BehaviorCriteria[];
  attributes?: AttributeCriteria[];
  custom_query?: string;
}

export interface BehaviorCriteria {
  event: string;
  count: number;
  time_window: string;
  properties?: Record<string, any>;
}

export interface AttributeCriteria {
  attribute: string;
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'greater_than' | 'less_than' | 'contains' | 'starts_with' | 'ends_with';
  value: any;
}

@Entity('cohorts')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['createdBy'])
export class Cohort {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CohortType })
  type: CohortType;

  @Column({ type: 'enum', enum: CohortStatus, default: 'draft' })
  status: string;

  @Column('varchar', { length: 100 })
  period: CohortPeriod;

  @Column('timestamp')
  startDate: Date;

  @Column('timestamp', { nullable: true })
  endDate: Date;

  @Column('jsonb')
  cohortDefinition: CohortDefinition;

  @Column('jsonb', { nullable: true })
  filters: Record<string, any>;

  @Column('jsonb')
  metrics: CohortMetric[];

  @Column('jsonb', { nullable: true })
  comparisonCohorts: string[];

  @Column('int', { default: 0 })
  cohortSize: number;

  @Column('int', { default: 12 })
  maxPeriods: number;

  @Column('jsonb', { nullable: true })
  cohortData: CohortData[];

  @Column('jsonb', { nullable: true })
  summary: CohortSummary;

  @Column('timestamp', { nullable: true })
  computedAt: Date;

  @Column('int', { nullable: true })
  computationTimeMs: number;

  @Column('jsonb', { nullable: true })
  retentionRates: number[];

  @Column('jsonb', { nullable: true })
  revenueData: number[];

  @Column('jsonb', { nullable: true })
  behavioralData: BehavioralDataPoint[];

  @Column('jsonb', { nullable: true })
  segmentation: SegmentationResult[];

  @Column('jsonb', { nullable: true })
  insights: CohortInsight[];

  @Column('jsonb', { nullable: true })
  visualizations: VisualizationConfig[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface BehavioralDataPoint {
  period: number;
  date: string;
  cohort_size: number;
  active_users: number;
  retention_rate: number;
  revenue: number;
  orders: number;
  avg_order_value: number;
  metrics: Record<string, number>;
}

export interface SegmentationResult {
  segment: string;
  cohorts: Array<{ cohort_period: string; retention: number[] }>;
}

export interface CohortData {
  cohort_period: string;
  cohort_size: number;
  periods: Array<{
    period_number: number;
    period_label: string;
    value: number;
    percentage: number;
  }>;
}

export interface CohortSummary {
  total_cohorts: number;
  avg_cohort_size: number;
  overall_retention: number[];
  best_cohort: string;
  worst_cohort: string;
  trends: Array<{
    period: number;
    avg_retention: number;
    trend: 'improving' | 'declining' | 'stable';
  }>;
}

export interface CohortResult {
  cohort: Cohort;
  retention_matrix: number[][];
  insights: string[];
}

export interface CohortInsight {
  type: 'trend' | 'anomaly' | 'pattern' | 'comparison' | 'prediction';
  title: string;
  description: string;
  confidence: number;
  supporting_data: Record<string, any>;
  actionable: boolean;
  suggested_actions: string[];
}

export interface VisualizationConfig {
  type: 'retention_curve' | 'heatmap' | 'bar_chart' | 'line_chart' | 'scatter_plot' | 'funnel' | 'sunburst' | 'sankey';
  title: string;
  config: Record<string, any>;
  data_source: string;
}
