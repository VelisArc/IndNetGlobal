import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ReportFormat {
  PDF = 'pdf',
  EXCEL = 'xlsx',
  CSV = 'csv',
  JSON = 'json',
  HTML = 'html',
  POWERPOINT = 'pptx',
}

export enum ReportScheduleFrequency {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export enum ReportStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum DeliveryMethod {
  EMAIL = 'email',
  IN_APP = 'in_app',
  SLACK = 'slack',
  TEAMS = 'teams',
  WEBHOOK = 'webhook',
  FTP = 'ftp',
  S3 = 's3',
}

@Entity('bi_reports')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_by'])
@Index(['schedule_enabled', 'next_run_at'])
export class BiReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  layout: BiReportLayout;

  @Column({ type: 'simple-json', default: '[]' })
  sections: BiReportSection[];

  @Column({ type: 'simple-json', default: '{}' })
  parameters: BiReportParameter[];

  @Column({ type: 'simple-json', default: '{}' })
  dataSources: BiReportDataSource[];

  @Column({ type: 'simple-json', default: '{}' })
  schedule: BiReportSchedule;

  @Column({ type: 'simple-json', default: '[]' })
  deliveries: BiReportDelivery[];

  @Column({ type: 'simple-json', default: '{}' })
  branding: BiReportBranding;

  @Column({ default: ReportStatus.DRAFT })
  status: ReportStatus;

  @Column({ default: false })
  schedule_enabled: boolean;

  @Column({ type: Date, nullable: true })
  next_run_at: Date;

  @Column({ type: Date, nullable: true })
  last_run_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  last_run_result: BiRunResult;

  @Column({ type: 'int', default: 0 })
  run_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    run: string[];
    schedule: string[];
    admin: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  settings: {
    pageSize: 'A4' | 'Letter' | 'Legal';
    orientation: 'portrait' | 'landscape';
    margins: { top: number; right: number; bottom: number; left: number };
    header?: BiReportHeaderFooter;
    footer?: BiReportHeaderFooter;
    watermark?: string;
    password?: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface BiReportLayout {
  type: 'page' | 'continuous';
  pageSize: 'A4' | 'Letter' | 'Legal' | 'Custom';
  customWidth?: number;
  customHeight?: number;
  orientation: 'portrait' | 'landscape';
  margins: { top: number; right: number; bottom: number; left: number };
  columns: number;
  gap: number;
  backgroundColor?: string;
  backgroundImage?: string;
}

export interface BiReportSection {
  id: string;
  name: string;
  type: 'header' | 'body' | 'footer' | 'cover' | 'toc' | 'appendix';
  position: number;
  isRepeatable: boolean;
  repeatConfig?: {
    dataSource: string;
    groupBy: string;
    pageBreak: 'before' | 'after' | 'none';
  };
  elements: BiReportElement[];
  conditions?: BiSectionCondition[];
}

export interface BiReportElement {
  id: string;
  type: 'text' | 'rich_text' | 'image' | 'chart' | 'table' | 'pivot' | 'kpi' | 'gauge' | 'subreport' | 'page_break' | 'spacer' | 'line' | 'box' | 'barcode' | 'qr_code' | 'signature' | 'custom';
  position: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
  content: BiElementContent;
  style: BiElementStyle;
  conditions?: BiElementCondition[];
  dataBinding?: BiDataBinding;
}

export interface BiElementContent {
  text?: string;
  html?: string;
  markdown?: string;
  imageUrl?: string;
  imageData?: string;
  chartConfig?: BiChartConfig;
  tableConfig?: BiTableConfig;
  kpiConfig?: BiKpiConfig;
  gaugeConfig?: BiGaugeConfig;
  barcodeConfig?: BiBarcodeConfig;
  qrCodeConfig?: BiQrCodeConfig;
  customComponent?: string;
  customProps?: Record<string, any>;
}

export interface BiElementStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  backgroundColor?: string;
  border?: BiBorderStyle;
  borderRadius?: number;
  padding?: number | { top: number; right: number; bottom: number; left: number };
  margin?: number | { top: number; right: number; bottom: number; left: number };
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  letterSpacing?: number;
  opacity?: number;
  rotate?: number;
  zIndex?: number;
}

export interface BiBorderStyle {
  width: number;
  style: 'solid' | 'dashed' | 'dotted' | 'double';
  color: string;
  radius?: number;
}

export interface BiChartConfig {
  type: 'line' | 'bar' | 'pie' | 'area' | 'scatter' | 'radar' | 'funnel' | 'gauge' | 'treemap' | 'heatmap' | 'waterfall' | 'boxplot' | 'candlestick';
  dataSource: string;
  series: BiChartSeries[];
  xAxis?: BiChartAxis;
  yAxis?: BiChartAxis;
  legend?: BiChartLegend;
  tooltip?: BiChartTooltip;
  grid?: BiChartGrid;
  title?: BiChartTitle;
  colors?: string[];
  animations?: boolean;
}

export interface BiChartSeries {
  name: string;
  dataField: string;
  type?: string;
  stack?: string;
  yAxisIndex?: number;
  itemStyle?: Record<string, any>;
  label?: BiChartLabel;
}

export interface BiChartLabel {
  show: boolean;
  position?: string;
  formatter?: string;
  color?: string;
  fontSize?: number;
}

export interface BiChartAxis {
  field: string;
  type: 'category' | 'value' | 'time' | 'log';
  label?: string;
  min?: number;
  max?: number;
  interval?: number;
  formatter?: string;
  rotate?: number;
  show?: boolean;
}

export interface BiChartLegend {
  show: boolean;
  position?: 'top' | 'bottom' | 'left' | 'right';
  orient?: 'horizontal' | 'vertical';
}

export interface BiChartTooltip {
  show: boolean;
  trigger?: 'item' | 'axis';
  formatter?: string;
}

export interface BiChartGrid {
  show: boolean;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export interface BiChartTitle {
  text: string;
  left?: 'left' | 'center' | 'right';
  top?: 'top' | 'middle' | 'bottom';
  textStyle?: Record<string, any>;
}

export interface BiTableConfig {
  dataSource: string;
  columns: BiTableColumn[];
  pagination?: BiTablePagination;
  sorting?: BiTableSorting;
  filtering?: BiTableFiltering;
  grouping?: BiTableGrouping;
  aggregation?: BiTableAggregation;
  styling?: BiTableStyling;
}

export interface BiTableColumn {
  field: string;
  header: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  align?: 'left' | 'center' | 'right';
  format?: string;
  sortable?: boolean;
  filterable?: boolean;
  resizable?: boolean;
  visible?: boolean;
  pinned?: 'left' | 'right';
  cellRenderer?: string;
  cellStyle?: Record<string, any>;
  headerStyle?: Record<string, any>;
}

export interface BiTablePagination {
  enabled: boolean;
  pageSize: number;
  pageSizes?: number[];
}

export interface BiTableSorting {
  enabled: boolean;
  defaultSort?: { field: string; order: 'asc' | 'desc' }[];
  multiSort?: boolean;
}

export interface BiTableFiltering {
  enabled: boolean;
  mode?: 'menu' | 'row' | 'header';
}

export interface BiTableGrouping {
  enabled: boolean;
  fields: string[];
  showAggregates: boolean;
}

export interface BiTableAggregation {
  enabled: boolean;
  fields: { field: string; type: 'sum' | 'avg' | 'min' | 'max' | 'count' }[];
}

export interface BiTableStyling {
  striped?: boolean;
  bordered?: boolean;
  hoverable?: boolean;
  compact?: boolean;
  headerStyle?: Record<string, any>;
  rowStyle?: Record<string, any>;
  cellStyle?: Record<string, any>;
}

export interface BiKpiConfig {
  dataSource: string;
  valueField: string;
  label?: string;
  prefix?: string;
  suffix?: string;
  format?: string;
  precision?: number;
  trend?: BiKpiTrend;
  target?: BiKpiTarget;
  thresholds?: BiKpiThreshold[];
  sparkline?: BiSparklineConfig;
}

export interface BiKpiTrend {
  enabled: boolean;
  field: string;
  period: string;
  format?: string;
}

export interface BiKpiTarget {
  enabled: boolean;
  value: number;
  label?: string;
  color?: string;
}

export interface BiKpiThreshold {
  min: number;
  max: number;
  color: string;
  label?: string;
}

export interface BiSparklineConfig {
  enabled: boolean;
  type: 'line' | 'bar' | 'area';
  field: string;
  color?: string;
  fillColor?: string;
}

export interface BiGaugeConfig {
  dataSource: string;
  valueField: string;
  min: number;
  max: number;
  ranges: BiGaugeRange[];
  needle?: BiGaugeNeedle;
  label?: BiGaugeLabel;
  detail?: BiGaugeDetail;
}

export interface BiGaugeRange {
  min: number;
  max: number;
  color: string;
  label?: string;
}

export interface BiGaugeNeedle {
  show: boolean;
  length?: string;
  width?: number;
  color?: string;
}

export interface BiGaugeLabel {
  show: boolean;
  formatter?: string;
  color?: string;
  fontSize?: number;
}

export interface BiGaugeDetail {
  show: boolean;
  formatter?: string;
  color?: string;
  fontSize?: number;
}

export interface BiBarcodeConfig {
  dataSource: string;
  field: string;
  format: 'CODE128' | 'CODE39' | 'EAN13' | 'EAN8' | 'UPC' | 'QR' | 'DATAMATRIX' | 'PDF417';
  width?: number;
  height?: number;
  showText?: boolean;
  fontSize?: number;
  margin?: number;
}

export interface BiQrCodeConfig {
  dataSource: string;
  field: string;
  size?: number;
  level?: 'L' | 'M' | 'Q' | 'H';
  margin?: number;
  color?: {
    dark: string;
    light: string;
  };
  logo?: string;
}

export interface BiSectionCondition {
  id: string;
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'like' | 'is_null' | 'is_not_null';
  value: any;
  logic?: 'and' | 'or';
}

export interface BiElementCondition {
  id: string;
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'like' | 'is_null' | 'is_not_null';
  value: any;
  action: 'hide' | 'show' | 'disable' | 'style';
  style?: BiElementStyle;
}

export interface BiDataBinding {
  dataSource: string;
  field: string;
  format?: string;
  transform?: string;
}

export interface BiReportParameter {
  id: string;
  name: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'select' | 'multiselect' | 'daterange' | 'organization' | 'user' | 'warehouse' | 'supplier' | 'product';
  required: boolean;
  defaultValue?: any;
  options?: { value: any; label: string }[];
  dataSource?: BiReportDataSource;
  validation?: BiParameterValidation;
  dependsOn?: string;
  dependsOnValue?: any;
  description?: string;
  group?: string;
}

export interface BiParameterValidation {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  customValidator?: string;
}

export interface BiReportDataSource {
  id: string;
  name: string;
  type: 'sql' | 'rest' | 'graphql' | 'entity' | 'function' | 'cached';
  config: {
    query?: string;
    entity?: string;
    endpoint?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    variables?: Record<string, any>;
    functionName?: string;
    functionParams?: Record<string, any>;
    cacheKey?: string;
    cacheTTL?: number;
  };
  parameters?: Record<string, string>;
  transformations?: BiTransformation[];
  schema?: BiFieldSchema[];
}

export interface BiTransformation {
  id: string;
  type: 'filter' | 'group' | 'aggregate' | 'calculate' | 'pivot' | 'join' | 'union' | 'sort' | 'limit' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface BiFieldSchema {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'json';
  label?: string;
  format?: string;
  isDimension: boolean;
  isMeasure: boolean;
  aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct' | 'median' | 'percentile';
}

export interface BiReportSchedule {
  frequency: ReportScheduleFrequency;
  cronExpression?: string;
  timezone: string;
  startDate: Date;
  endDate?: Date;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  monthOfYear?: number;
  hour: number;
  minute: number;
  retryOnFailure: boolean;
  retryCount: number;
  retryInterval: number;
  timeout: number;
}

export interface BiReportDelivery {
  id: string;
  method: DeliveryMethod;
  name: string;
  config: {
    recipients?: string[];
    subject?: string;
    body?: string;
    attachmentName?: string;
    format?: ReportFormat;
    webhookUrl?: string;
    webhookHeaders?: Record<string, string>;
    slackChannel?: string;
    teamsChannel?: string;
    ftpHost?: string;
    ftpPath?: string;
    s3Bucket?: string;
    s3Key?: string;
    s3Region?: string;
  };
  conditions?: BiDeliveryCondition[];
  isActive: boolean;
}

export interface BiDeliveryCondition {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin';
  value: any;
}

export interface BiReportBranding {
  logoUrl?: string;
  logoPosition?: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  fontSize: number;
  headerBackground?: string;
  footerBackground?: string;
  coverTemplate?: string;
  customCss?: string;
}

export interface BiReportHeaderFooter {
  enabled: boolean;
  height: number;
  content: BiReportElement[];
  showPageNumbers: boolean;
  pageNumberFormat: string;
  showDate: boolean;
  dateFormat: string;
}

export interface BiRunResult {
  status: 'success' | 'partial' | 'failed';
  startedAt: Date;
  completedAt?: Date;
  duration: number;
  rowCount: number;
  outputSize: number;
  outputPath?: string;
  format: ReportFormat;
  error?: string;
  warnings?: string[];
  deliveries: BiDeliveryResult[];
}

export interface BiDeliveryResult {
  deliveryId: string;
  status: 'sent' | 'failed' | 'skipped';
  sentAt?: Date;
  error?: string;
  recipientCount?: number;
  messageId?: string;
}