export enum ReportStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum ReportFormat {
  PDF = 'pdf',
  EXCEL = 'xlsx',
  CSV = 'csv',
  HTML = 'html',
}

export enum ReportScheduleFrequency {
  ONCE = 'once',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
}

export enum ReportJobStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum DeliveryChannel {
  EMAIL = 'email',
  WEBHOOK = 'webhook',
  DOWNLOAD = 'download',
  SFTP = 'sftp',
}

export interface ReportDefinition {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  module: string;
  dataset: string;
  columns: Record<string, unknown>;
  filters: Record<string, unknown>;
  status: ReportStatus;
  format: ReportFormat;
  is_scheduled: boolean;
  owner_user_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface ReportSchedule {
  id: string;
  report_id: string;
  organization_id: string;
  frequency: ReportScheduleFrequency;
  cron_expression: string;
  timezone: string;
  next_run_at: Date;
  is_active: boolean;
  created_at: Date;
}

export interface ReportJob {
  id: string;
  report_id: string;
  organization_id: string;
  status: ReportJobStatus;
  parameters: Record<string, unknown>;
  output_url: string;
  file_size: number;
  page_count: number;
  started_at: Date;
  completed_at: Date;
  error: Record<string, unknown>;
  created_at: Date;
}

export interface ReportDelivery {
  id: string;
  job_id: string;
  organization_id: string;
  channel: DeliveryChannel;
  recipient: string;
  status: 'pending' | 'sent' | 'failed';
  sent_at: Date;
  error: Record<string, unknown>;
  created_at: Date;
}

export interface ReportTemplate {
  id: string;
  organization_id: string;
  name: string;
  module: string;
  layout: Record<string, unknown>;
  styles: Record<string, unknown>;
  is_default: boolean;
  created_at: Date;
}

export interface ReportParameter {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'select' | 'multiselect' | 'boolean';
  required: boolean;
  options?: string[];
  default_value?: unknown;
}
