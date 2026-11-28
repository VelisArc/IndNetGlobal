import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum RealTimeMetricType {
  COUNTER = 'counter',
  GAUGE = 'gauge',
  HISTOGRAM = 'histogram',
  SUMMARY = 'summary',
  RATE = 'rate',
  DELTA = 'delta',
  SET = 'set',
  TIMING = 'timing',
}

export enum RealTimeMetricAggregation {
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  RATE = 'rate',
  PERCENTILE = 'percentile',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  UNIQUE = 'unique',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export interface RealTimeMetricConfig {
  name: string;
  type: RealTimeMetricType;
  description: string;
  unit: string;
  tags: MetricTag[];
  retention: RetentionConfig;
  downsampling: DownsamplingConfig;
  alerting: AlertConfig;
}

export interface MetricTag {
  key: string;
  value: string;
  required: boolean;
  description: string;
}

export interface RetentionConfig {
  raw: string;
  aggregated: string;
  compressed: string;
}

export interface DownsamplingConfig {
  enabled: boolean;
  intervals: DownsamplingInterval[];
  aggregation: RealTimeMetricAggregation;
}

export interface DownsamplingInterval {
  interval: string;
  retention: string;
  aggregation: RealTimeMetricAggregation;
}

export interface AlertConfig {
  enabled: boolean;
  rules: AlertRule[];
  notification_channels: string[];
  escalation: EscalationPolicy;
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: AlertCondition;
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical' | 'emergency';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  enabled: boolean;
  cooldown: string;
  runbook_url?: string;
}

export interface AlertCondition {
  operator: 'gt' | 'lt' | 'eq' | 'neq' | 'gte' | 'lte' | 'rate_of_change' | 'anomaly' | 'missing' | 'present';
  threshold: number;
  window: string;
  aggregation: RealTimeMetricAggregation;
}

export interface EscalationPolicy {
  enabled: boolean;
  levels: EscalationLevel[];
  repeat_interval: string;
  max_escalations: number;
}

export interface EscalationLevel {
  level: number;
  delay: string;
  channels: string[];
  notify_on_ack: boolean;
}

interface RealTimeMetricDocument {
  organizationId: string;
  name: string;
  type: RealTimeMetricType;
  description: string;
  unit: string;
  tags: MetricTag[];
  retention: RetentionConfig;
  downsampling: DownsamplingConfig;
  alerting: AlertConfig;
}

export interface MetricSample {
  timestamp: Date;
  value: number;
  tags: Record<string, string>;
  metadata?: Record<string, any>;
}

export interface AggregatedMetric {
  metric: string;
  timestamp: Date;
  aggregation: RealTimeMetricAggregation;
  value: number;
  count: number;
  min?: number;
  max?: number;
  stddev?: number;
  percentiles?: Record<string, number>;
  tags: Record<string, string>;
}

export interface RealTimeDashboard {
  id: string;
  name: string;
  description: string;
  panels: DashboardPanel[];
  layout: DashboardLayout;
  refresh_interval: string;
  time_range: TimeRange;
  filters: DashboardFilter[];
  variables: DashboardVariable[];
  sharing: SharingConfig;
}

export interface DashboardPanel {
  id: string;
  title: string;
  type: 'graph' | 'stat' | 'table' | 'heatmap' | 'gauge' | 'bar_chart' | 'pie_chart' | 'heatmap' | 'text' | 'logs' | 'traces';
  grid_pos: GridPosition;
  targets: PanelTarget[];
  options: PanelOptions;
  thresholds: Threshold[];
  overrides: Override[];
  field_config: FieldConfig;
}

export interface GridPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PanelTarget {
  metric: string;
  query: string;
  aggregation: RealTimeMetricAggregation;
  interval: string;
  legend_format: string;
  filters: Record<string, string>;
}

export interface PanelOptions {
  legend: LegendConfig;
  tooltip: TooltipConfig;
  axes: AxesConfig;
  lines: LinesConfig;
  fill: FillConfig;
  points: PointsConfig;
  thresholds: Threshold[];
  color: ColorConfig;
}

export interface LegendConfig {
  show: boolean;
  position: 'bottom' | 'right' | 'left' | 'top';
  values: boolean;
  calcs: ('mean' | 'min' | 'max' | 'last' | 'first' | 'count' | 'sum')[];
  sort_by: string;
  sort_desc: boolean;
}

export interface TooltipConfig {
  mode: 'single' | 'multi' | 'all';
  sort: 'none' | 'asc' | 'desc';
  sort_by: string;
}

export interface AxesConfig {
  x: AxisConfig;
  y: AxisConfig[];
}

export interface AxisConfig {
  label: string;
  unit: string;
  scale: 'linear' | 'log' | 'symlog' | 'sqrt';
  min?: number;
  max?: number;
  decimals: number;
  show: boolean;
}

export interface LinesConfig {
  show: boolean;
  width: number;
  fill: number;
  style: 'solid' | 'dash' | 'dot' | 'dashdot';
  step: 'none' | 'before' | 'after' | 'center';
}

export interface FillConfig {
  opacity: number;
  gradient: 'none' | 'hue' | 'opacity' | 'scheme';
}

export interface PointsConfig {
  show: boolean;
  size: number;
  shape: 'circle' | 'square' | 'triangle' | 'star' | 'diamond' | 'cross' | 'x';
  fill: number;
}

export interface Threshold {
  value: number;
  color: string;
  label?: string;
  line: boolean;
  fill: boolean;
  opacity: number;
}

export interface Override {
  matcher: OverrideMatcher;
  properties: OverrideProperty[];
}

export interface OverrideMatcher {
  type: 'by_name' | 'by_regex' | 'by_type' | 'by_query' | 'by_frame';
  value: string;
  options?: Record<string, any>;
}

export interface OverrideProperty {
  id: string;
  value: any;
}

export interface FieldConfig {
  defaults: FieldDefaults;
  overrides: FieldOverride[];
}

export interface FieldDefaults {
  unit: string;
  decimals: number;
  min?: number;
  max?: number;
  thresholds: Threshold[];
  mappings: ValueMapping[];
  color: ColorConfig;
}

export interface FieldOverride {
  matcher: OverrideMatcher;
  properties: OverrideProperty[];
}

export interface ValueMapping {
  type: 'value' | 'range' | 'regex' | 'special';
  options: Record<string, any>;
  result: MappingResult;
}

export interface MappingResult {
  text?: string;
  color?: string;
  icon?: string;
  index?: number;
}

export interface ColorConfig {
  mode: 'palette-classic' | 'thresholds' | 'fixed' | 'gradient';
  scheme: string;
  fixed_color?: string;
}

export interface DashboardLayout {
  type: 'grid' | 'flex' | 'absolute';
  columns: number;
  row_height: number;
  margin: number;
  breakpoints: Breakpoint[];
}

export interface Breakpoint {
  name: string;
  min_width: number;
  max_width: number;
  columns: number;
}

export interface DashboardFilter {
  id: string;
  name: string;
  type: 'text' | 'select' | 'multiselect' | 'date' | 'time_range' | 'custom';
  default: any;
  options: FilterOption[];
  query: string;
  required: boolean;
  locked: boolean;
  cascade: boolean;
}

export interface FilterOption {
  label: string;
  value: any;
  selected: boolean;
}

export interface DashboardVariable {
  id: string;
  name: string;
  type: 'query' | 'interval' | 'textbox' | 'constant' | 'data_source' | 'adhoc';
  default: any;
  options: VariableOption[];
  refresh: number;
  multi: boolean;
  include_all: boolean;
  all_value: any;
  query: string;
  regex: string;
  sort: number;
  label: string;
  hide: number;
  skip_url_sync: boolean;
}

export interface VariableOption {
  text: string;
  value: any;
  selected: boolean;
}

export interface TimeRange {
  from: string;
  to: string;
  raw: { from: string; to: string };
}

export interface SharingConfig {
  public: boolean;
  public_url?: string;
  embed_enabled: boolean;
  embed_code?: string;
  snapshot_enabled: boolean;
  snapshot_url?: string;
  permissions: Permission[];
}

export interface Permission {
  user_id: string;
  role: 'viewer' | 'editor' | 'admin';
  inherited: boolean;
}

export interface RealTimeAnalyticsQuery {
  metrics: string[];
  filters: Record<string, string>;
  interval: string;
  aggregation: RealTimeMetricAggregation;
  limit: number;
  offset: number;
  order_by: 'timestamp' | 'value';
  order_dir: 'asc' | 'desc';
  time_range: TimeRange;
  downsampling: boolean;
  fill_gaps: boolean;
  fill_value: number;
}

export interface TimeRange {
  from: string;
  to: string;
  raw: { from: string; to: string };
}

export interface RealTimeAlert {
  id: string;
  rule_id: string;
  rule_name: string;
  metric: string;
  value: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical' | 'emergency';
  status: 'firing' | 'resolved' | 'acknowledged' | 'suppressed';
  starts_at: Date;
  ends_at?: Date;
  acknowledged_at?: Date;
  acknowledged_by?: string;
  annotations: Record<string, string>;
  labels: Record<string, string>;
  generator_url: string;
  runbook_url?: string;
}

export interface AlertNotification {
  alert: RealTimeAlert;
  channel: string;
  recipient: string;
  subject: string;
  body: string;
  sent_at: Date;
  delivered: boolean;
  delivery_error?: string;
}

export interface AnomalyDetectionConfig {
  enabled: boolean;
  method: 'statistical' | 'ml' | 'rule_based' | 'hybrid';
  sensitivity: number;
  training_window: string;
  detection_window: string;
  min_samples: number;
  seasonality: SeasonalityConfig;
  trend: TrendConfig;
  alerts: AnomalyAlertConfig[];
}

export interface SeasonalityConfig {
  enabled: boolean;
  period: string;
  harmonics: number;
  method: 'stl' | 'tbats' | 'prophet' | 'custom';
}

export interface TrendConfig {
  enabled: boolean;
  method: 'linear' | 'polynomial' | 'exponential' | 'loess' | 'custom';
  window: string;
  order: number;
}

export interface AnomalyAlertConfig {
  enabled: boolean;
  sensitivity: number;
  min_deviation: number;
  max_alerts_per_hour: number;
  cooldown: string;
  channels: string[];
}

export interface RealTimeAnomaly {
  id: string;
  metric: string;
  timestamp: Date;
  expected_value: number;
  actual_value: number;
  deviation: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  anomaly_type: 'point' | 'collective' | 'contextual' | 'seasonal' | 'trend' | 'level_shift';
  tags: Record<string, string>;
  explanation: string;
  confidence: number;
  similar_anomalies: string[];
}