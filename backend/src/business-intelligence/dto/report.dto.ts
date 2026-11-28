import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Report,
  ReportType,
  ReportFormat,
  ReportStatus,
} from '../entities/report.entity';
import { DataSourceType } from '../entities/data-source.entity';

export class QueryConfigDto {
  @ApiProperty({ enum: DataSourceType })
  @IsEnum(DataSourceType)
  dataSource: DataSourceType;

  @ApiProperty()
  @IsString()
  query: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  transformations?: Array<{
    type: 'filter' | 'aggregate' | 'pivot' | 'calculate' | 'format';
    config: Record<string, any>;
  }>;
}

export class VisualizationConfigDto {
  @ApiPropertyOptional({ enum: ['bar', 'line', 'area', 'pie', 'donut', 'scatter', 'heatmap', 'treemap', 'funnel', 'gauge', 'sankey'] })
  @IsOptional()
  @IsString()
  chartType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  xAxis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  yAxis?: string | string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  groupBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  colors?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  options?: Record<string, any>;
}

export class LayoutConfigDto {
  @ApiPropertyOptional({ enum: ['A4', 'A3', 'Letter', 'Legal'] })
  @IsOptional()
  @IsString()
  pageSize?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  @IsOptional()
  @IsString()
  orientation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  margins?: { top: number; bottom: number; left: number; right: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  header?: { enabled: boolean; content: string; height: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  footer?: { enabled: boolean; content: string; height: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  sections?: Array<{
    id: string;
    type: 'table' | 'chart' | 'kpi' | 'text' | 'image' | 'pageBreak';
    title?: string;
    config: Record<string, any>;
    order: number;
  }>;
}

export class ScheduleConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cronExpression?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty({ enum: ReportFormat, isArray: true })
  @IsEnum(ReportFormat, { each: true })
  formats: ReportFormat[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  recipients: Array<{
    type: 'email' | 'webhook' | 'slack' | 'teams';
    address: string;
    format: ReportFormat;
    conditions?: Record<string, any>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  lastRunAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  nextRunAt?: Date;
}

export class AccessControlDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  users?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  teams?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  public?: boolean;
}

export class ParameterDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'date', 'datetime', 'select', 'multiSelect'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty()
  @IsBoolean()
  required: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  defaultValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  options?: Array<{ value: any; label: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dependsOn?: string;
}

export class MetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  author?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedReports?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  dataFreshness?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  cacheTtl?: number;
}

export class CreateReportDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ReportType })
  @IsEnum(ReportType)
  type: ReportType;

  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: ReportFormat })
  @IsOptional()
  @IsEnum(ReportFormat)
  defaultFormat?: ReportFormat;

  @ApiPropertyOptional({ enum: ReportFormat, isArray: true })
  @IsOptional()
  @IsEnum(ReportFormat, { each: true })
  availableFormats?: ReportFormat[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  template?: Report['template'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  dataSources?: Report['dataSources'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schedule?: Report['schedule'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  burstConfig?: Report['burstConfig'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  permissions?: Report['permissions'];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QueryConfigDto)
  queryConfig?: QueryConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VisualizationConfigDto)
  visualizationConfig?: VisualizationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LayoutConfigDto)
  layoutConfig?: LayoutConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleConfigDto)
  scheduleConfig?: ScheduleConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessControlDto)
  accessControl?: AccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MetadataDto)
  metadata?: MetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reportId?: string; // For cloning
}

export class UpdateReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ReportType })
  @IsOptional()
  @IsEnum(ReportType)
  type?: ReportType;

  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: ReportFormat })
  @IsOptional()
  @IsEnum(ReportFormat)
  defaultFormat?: ReportFormat;

  @ApiPropertyOptional({ enum: ReportFormat, isArray: true })
  @IsOptional()
  @IsEnum(ReportFormat, { each: true })
  availableFormats?: ReportFormat[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  template?: Report['template'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  dataSources?: Report['dataSources'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schedule?: Report['schedule'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  burstConfig?: Report['burstConfig'];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  permissions?: Report['permissions'];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => QueryConfigDto)
  queryConfig?: QueryConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => VisualizationConfigDto)
  visualizationConfig?: VisualizationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LayoutConfigDto)
  layoutConfig?: LayoutConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleConfigDto)
  scheduleConfig?: ScheduleConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AccessControlDto)
  accessControl?: AccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MetadataDto)
  metadata?: MetadataDto;
}

export class ExecuteReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional({ enum: ReportFormat })
  @IsOptional()
  @IsEnum(ReportFormat)
  format?: ReportFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  async?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  useCache?: boolean;
}

export class ReportQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ReportType })
  @IsOptional()
  @IsEnum(ReportType)
  type?: ReportType;

  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  scheduleEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  createdById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSystem?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class ScheduleReportDto {
  @ApiProperty({ enum: ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom'] })
  @IsString()
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cronExpression?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  delivery?: Record<string, any>;
}
