import {
  ReportStatus,
  ReportFormat,
  ReportScheduleFrequency,
  DeliveryChannel,
} from '../embedded-reporting-enums';
import { ReportJobStatus } from '../embedded-reporting-enums';

export interface CreateReportDefinitionDto {
  name: string;
  description?: string;
  module: string;
  dataset: string;
  columns: Record<string, unknown>;
  filters?: Record<string, unknown>;
  format?: ReportFormat;
  parameters?: ReportParameterDto[];
}

export interface ReportDefinitionQuery {
  module?: string;
  status?: ReportStatus | 'all';
  format?: ReportFormat;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ReportParameterDto {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'select' | 'multiselect' | 'boolean';
  required?: boolean;
  options?: string[];
  default_value?: unknown;
}

export interface PublishReportDto {
  report_id: string;
  status: ReportStatus;
}

export interface GenerateReportDto {
  report_id: string;
  format?: ReportFormat;
  parameters?: Record<string, unknown>;
}

export interface CreateReportScheduleDto {
  report_id: string;
  frequency: ReportScheduleFrequency;
  cron_expression: string;
  timezone?: string;
  is_active?: boolean;
}

export interface DeliverReportDto {
  job_id: string;
  channel: DeliveryChannel;
  recipient: string;
}

export interface ReportDefinitionView {
  id: string;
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
  parameters: ReportParameterDto[];
  created_at: Date;
  updated_at: Date;
}

export interface ReportScheduleView {
  id: string;
  report_id: string;
  frequency: ReportScheduleFrequency;
  cron_expression: string;
  timezone: string;
  next_run_at: Date;
  is_active: boolean;
  created_at: Date;
}

export interface ReportJobView {
  id: string;
  report_id: string;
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

export interface ReportDeliveryView {
  id: string;
  job_id: string;
  channel: DeliveryChannel;
  recipient: string;
  status: string;
  sent_at: Date;
  error: Record<string, unknown>;
  created_at: Date;
}

export interface ReportTemplateDto {
  name: string;
  module: string;
  layout?: Record<string, unknown>;
  styles?: Record<string, unknown>;
  is_default?: boolean;
}

export interface ReportTemplateView {
  id: string;
  name: string;
  module: string;
  layout: Record<string, unknown>;
  styles: Record<string, unknown>;
  is_default: boolean;
  created_at: Date;
}

export interface ReportAnalytics {
  total_reports: number;
  total_jobs: number;
  total_deliveries: number;
  jobs_by_status: Record<string, number>;
  reports_by_module: Record<string, number>;
  recent_jobs: ReportJobView[];
  failed_jobs: ReportJobView[];
}
