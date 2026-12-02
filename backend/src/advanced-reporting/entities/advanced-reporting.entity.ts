import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

/**
 * Report Definitions - Reusable report templates
 */
@Entity('report_definitions')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'status'])
@Unique(['organization_id', 'code'])
@Unique(['organization_id', 'id'])
export class ReportDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  category: 'financial' | 'procurement' | 'inventory' | 'supplier' | 'operations' | 'quality' | 'risk' | 'compliance' | 'esg' | 'executive' | 'custom';

  @Column({ type: 'varchar', length: 30 })
  report_type: 'tabular' | 'pivot' | 'chart' | 'dashboard' | 'kpi' | 'scorecard' | 'trend' | 'comparison' | 'drill_down' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  data_source: {
    primary_entity: string;
    joins: Array<{
      entity: string;
      join_type: 'inner' | 'left' | 'right';
      on?: string;
    }>;
    filters: Array<{
      field: string;
      operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'between' | 'in' | 'not_in' | 'like' | 'is_null' | 'is_not_null';
      value: any;
      is_parameter: boolean;
      parameter_name?: string;
    }>;
    group_by: string[];
    order_by: Array<{ field: string; direction: 'asc' | 'desc' }>;
    limit: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  columns: Array<{
    field: string;
    label: string;
    data_type: 'string' | 'number' | 'currency' | 'percentage' | 'date' | 'datetime' | 'boolean' | 'link';
    format?: string;
    width?: number;
    align?: 'left' | 'center' | 'right';
    sortable: boolean;
    filterable: boolean;
    visible: boolean;
    aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct';
    conditional_formatting?: Array<{
      condition: string;
      format: Record<string, any>;
    }>;
    drill_down?: {
      report_id: string;
      parameter_mapping: Record<string, string>;
    };
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  visualizations: Array<{
    id: string;
    type: 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter' | 'heatmap' | 'treemap' | 'funnel' | 'gauge' | 'kpi' | 'table';
    title: string;
    config: Record<string, any>;
    data_mapping: Record<string, string>;
    filters: Record<string, any>;
    position: { x: number; y: number; w: number; h: number };
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  parameters: Array<{
    name: string;
    label: string;
    data_type: 'string' | 'number' | 'date' | 'datetime' | 'boolean' | 'select' | 'multi_select';
    default_value: any;
    required: boolean;
    options?: Array<{ value: any; label: string }>;
    validation?: Record<string, any>;
    depends_on?: string;
    cascade_options?: Record<string, any[]>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'on_demand';
    cron_expression?: string;
    timezone: string;
    recipients: Array<{ user_id: string; format: 'pdf' | 'excel' | 'csv' | 'email' | 'link' }>;
    delivery_method: 'email' | 'portal' | 'webhook' | 'ftp' | 's3';
    delivery_config: Record<string, any>;
    parameters: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    is_public: boolean;
    roles: string[];
    users: string[];
    teams: string[];
    export_allowed: boolean;
    schedule_allowed: boolean;
    modify_allowed: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  cache: {
    enabled: boolean;
    ttl_minutes: number;
    invalidate_on: string[];
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: 'draft' | 'published' | 'archived' | 'deprecated';

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  last_updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  published_at: Date;
}

/**
 * Report Executions - Track report runs
 */
@Entity('report_executions')
@Index(['organization_id', 'report_id', 'executed_at'])
@Index(['organization_id', 'executed_by', 'executed_at'])
@Index(['organization_id', 'status'])
export class ReportExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  report_id: string;

  @ManyToOne(() => ReportDefinition)
  @JoinColumn({ name: 'report_id' })
  report: ReportDefinition;

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, any>;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'partial';

  @Column({ type: 'simple-json', default: '{}' })
  result: {
    row_count: number;
    column_count: number;
    execution_time_ms: number;
    data_size_bytes: number;
    cache_hit: boolean;
    preview_data: Array<Record<string, any>>;
    columns: string[];
  };

  @Column({ type: 'simple-json', default: '[]' })
  exports: Array<{
    format: 'pdf' | 'excel' | 'csv' | 'json' | 'html';
    file_path: string;
    file_size: number;
    generated_at: string;
    downloaded: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  error: {
    message: string;
    stack: string;
    stage: 'validation' | 'query' | 'processing' | 'formatting' | 'export';
  };

  @Column({ type: 'varchar', length: 50, nullable: true })
  triggered_by: 'manual' | 'scheduled' | 'api' | 'webhook' | 'alert';

  @Column({ type: 'uuid', nullable: true })
  executed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'executed_by' })
  executor: User;

  @Column({ type: Date })
  executed_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Dashboards - Composable dashboard definitions
 */
@Entity('dashboards')
@Index(['organization_id', 'owner_id'])
@Index(['organization_id', 'is_public'])
@Unique(['organization_id', 'id'])
export class Dashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  category: 'executive' | 'operational' | 'analytical' | 'tactical' | 'personal' | 'shared';

  @Column({ type: 'simple-json', default: '{}' })
  layout: {
    columns: 12;
    row_height: number;
    widgets: Array<{
      id: string;
      type: 'report' | 'chart' | 'kpi' | 'table' | 'text' | 'image' | 'iframe' | 'custom';
      title: string;
      config: Record<string, any>;
      position: { x: number; y: number; w: number; h: number };
      report_id?: string;
      chart_config?: Record<string, any>;
      kpi_config?: {
        metric: string;
        value_field: string;
        target_field?: string;
        trend_field?: string;
        format: string;
        thresholds: Array<{ value: number; color: string; label: string }>;
      };
      refresh_interval: number;
      filters: Record<string, any>;
      drill_down_enabled: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '[]' })
  global_filters: Array<{
    name: string;
    label: string;
    data_type: string;
    default_value: any;
    applies_to: string[];
    options?: Array<{ value: any; label: string }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  theme: {
    primary_color: string;
    background_color: string;
    font_family: string;
    dark_mode: boolean;
    chart_palette: string[];
  };

  @Column({ type: 'boolean', default: false })
  is_public: boolean;

  @Column({ type: 'uuid' })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'simple-json', default: '{}' })
  sharing: {
    users: Array<{ user_id: string; permission: 'view' | 'edit' | 'admin' }>;
    teams: Array<{ team_id: string; permission: 'view' | 'edit' | 'admin' }>;
    roles: Array<{ role: string; permission: 'view' | 'edit' | 'admin' }>;
    public_link_enabled: boolean;
    public_link_token: string;
    embed_allowed: boolean;
  };

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'int', default: 0 })
  favorite_count: number;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: 'draft' | 'published' | 'archived';

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  last_updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  last_viewed_at: Date;
}

/**
 * KPI Definitions - Key Performance Indicators
 */
@Entity('kpi_definitions')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'kpi_type'])
@Unique(['organization_id', 'code'])
@Unique(['organization_id', 'id'])
export class KPIDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  category: 'financial' | 'procurement' | 'inventory' | 'supplier' | 'operations' | 'quality' | 'risk' | 'compliance' | 'esg' | 'hr' | 'custom';

  @Column({ type: 'varchar', length: 30 })
  kpi_type: 'leading' | 'lagging' | 'input' | 'output' | 'process' | 'outcome';

  @Column({ type: 'simple-json', default: '{}' })
  formula: {
    type: 'sql' | 'expression' | 'function' | 'manual';
    expression: string;
    parameters: Array<{
      name: string;
      type: 'number' | 'aggregate';
      default?: number;
      source_entity?: string;
      field?: string;
      aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct';
      date_field?: string;
    }>;
    data_sources: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  targets: {
    target_value: number;
    target_direction: 'higher_is_better' | 'lower_is_better' | 'target_range';
    target_min?: number;
    target_max?: number;
    warning_threshold?: number;
    critical_threshold?: number;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
    baseline_value: number;
    baseline_period: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  visualization: {
    chart_type: 'gauge' | 'bullet' | 'trend' | 'sparkline' | 'number';
    format: 'number' | 'currency' | 'percentage' | 'ratio' | 'duration';
    decimal_places: number;
    prefix: string;
    suffix: string;
    color_scheme: 'green_red' | 'red_green' | 'blue' | 'custom';
    show_target: boolean;
    show_trend: boolean;
    show_sparkline: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  calculation: {
    frequency: 'real_time' | 'hourly' | 'daily' | 'weekly' | 'monthly';
    lookback_periods: number;
    aggregation: 'latest' | 'sum' | 'avg' | 'min' | 'max';
    dimensions: string[];
    filters: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  alerts: {
    enabled: boolean;
    channels: string[];
    recipients: string[];
    conditions: Array<{
      condition: 'above' | 'below' | 'equals' | 'change' | 'trend';
      threshold: number;
      severity: 'info' | 'warning' | 'critical';
      message: string;
    }>;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * KPI Values - Historical KPI measurements
 */
@Entity('kpi_values')
@Index(['organization_id', 'kpi_id', 'period'])
@Index(['organization_id', 'period'])
@Unique(['organization_id', 'kpi_id', 'period'])
export class KPIValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  kpi_id: string;

  @ManyToOne(() => KPIDefinition)
  @JoinColumn({ name: 'kpi_id' })
  kpi: KPIDefinition;

  @Column({ type: 'varchar', length: 20 })
  period: string;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'numeric', precision: 14, scale: 4 })
  value: number;

  @Column({ type: 'numeric', precision: 14, scale: 4, nullable: true })
  target_value: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  variance_pct: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  status: 'on_track' | 'at_risk' | 'off_track' | 'exceeding';

  @Column({ type: 'simple-json', default: '{}' })
  dimension_values: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    calculation_method: string;
    data_quality_score: number;
    sample_size: number;
    confidence_interval: [number, number] | null;
    anomalies: string[];
  };

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Scheduled Reports - Automated report delivery
 */
@Entity('scheduled_reports')
@Index(['organization_id', 'report_id', 'is_active'])
@Index(['organization_id', 'next_run'])
export class ScheduledReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  report_id: string;

  @ManyToOne(() => ReportDefinition)
  @JoinColumn({ name: 'report_id' })
  report: ReportDefinition;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, any>;

  @Column({ type: 'varchar', length: 30 })
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom';

  @Column({ type: 'varchar', length: 100, nullable: true })
  cron_expression: string;

  @Column({ type: 'varchar', length: 50, default: 'UTC' })
  timezone: string;

  @Column({ type: 'simple-json', default: '{}' })
  delivery: {
    methods: Array<'email' | 'portal' | 'webhook' | 'ftp' | 's3'>;
    email: {
      to: string[];
      cc: string[];
      subject: string;
      body: string;
      attachments: boolean;
    };
    webhook: {
      url: string;
      headers: Record<string, string>;
      payload_template: string;
    };
    ftp: {
      host: string;
      username: string;
      path: string;
    };
    s3: {
      bucket: string;
      prefix: string;
      region: string;
    };
    formats: Array<'pdf' | 'excel' | 'csv' | 'json' | 'html'>;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: Date, nullable: true })
  last_run: Date;

  @Column({ type: Date, nullable: true })
  locked_until: Date;

  @Column({ type: Date, nullable: true })
  next_run: Date;

  @Column({ type: 'int', default: 0 })
  run_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: Date, nullable: true })
  last_failure: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Report Favorites & Subscriptions
 */
@Entity('report_subscriptions')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'report_id'])
@Unique(['organization_id', 'user_id', 'subscription_type', 'report_id'])
@Unique(['organization_id', 'user_id', 'subscription_type', 'dashboard_id'])
export class ReportSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  report_id: string;

  @ManyToOne(() => ReportDefinition)
  @JoinColumn({ name: 'report_id' })
  report: ReportDefinition;

  @Column({ type: 'uuid', nullable: true })
  dashboard_id: string;

  @ManyToOne(() => Dashboard)
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: Dashboard;

  @Column({ type: 'varchar', length: 20 })
  subscription_type: 'favorite' | 'scheduled' | 'alert' | 'digest';

  @Column({ type: 'simple-json', default: '{}' })
  preferences: {
    frequency: 'real_time' | 'daily' | 'weekly' | 'monthly';
    format: 'pdf' | 'excel' | 'csv' | 'link';
    parameters: Record<string, any>;
    alert_conditions: Array<{
      metric: string;
      condition: string;
      threshold: number;
    }>;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export * from './advanced-reporting.entity';
