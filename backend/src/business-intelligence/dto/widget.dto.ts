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
  WidgetType,
  WidgetDataSource,
} from '../entities/widget.entity';

export class WidgetVisualizationConfigDto {
  @ApiPropertyOptional()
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
  yAxis?: string[];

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

  // Table specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  columns?: string[] | Array<{
    field: string;
    header: string;
    type: string;
    sortable?: boolean;
    filterable?: boolean;
    width?: number;
    formatter?: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pagination?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  pageSize?: number;

  // Pivot table specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  rows?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  values?: string[];

  @ApiPropertyOptional({ enum: ['sum', 'avg', 'count', 'min', 'max', 'median'] })
  @IsOptional()
  @IsString()
  aggregator?: string;

  // KPI / Metric card specific
  @ApiPropertyOptional({ enum: ['number', 'currency', 'percentage', 'duration'] })
  @IsOptional()
  @IsString()
  format?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  suffix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  decimals?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showTrend?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  trendConfig?: {
    field: string;
    period: string;
    comparisonType: 'absolute' | 'percentage';
  };

  // Progress bar specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  min?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  thresholds?: Array<{
    value: number;
    color: string;
    label: string;
  }>;

  // Funnel specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  stages?: Array<{
    name: string;
    valueField: string;
    labelField: string;
  }>;

  // Map specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  geoField?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  valueField?: string;

  @ApiPropertyOptional({ enum: ['choropleth', 'bubble', 'heatmap', 'marker'] })
  @IsOptional()
  @IsString()
  mapType?: string;

  // Text specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  markdown?: boolean;

  // Image specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  link?: string;

  // IFrame specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iframeUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(2000)
  height?: number;

  // Custom component specific
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  component?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  props?: Record<string, any>;
}

export class WidgetDrillDownConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetWidgetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetDashboardId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class WidgetAlertConfigDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  conditions?: Array<{
    metric: string;
    operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'neq';
    threshold: number;
    severity: 'info' | 'warning' | 'critical';
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  notifications?: Array<{
    type: 'email' | 'webhook' | 'in_app' | 'slack' | 'teams';
    config: Record<string, any>;
    template?: string;
  }>;
}

export class WidgetMetadataDto {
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
  relatedWidgets?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  manualData?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dataFreshness?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  cacheTtl?: number;
}

export class CreateWidgetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: WidgetType })
  @IsEnum(WidgetType)
  type: WidgetType;

  @ApiPropertyOptional({ enum: WidgetDataSource })
  @IsOptional()
  @IsEnum(WidgetDataSource)
  dataSource?: WidgetDataSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  apiConfig?: {
    url: string;
    method: string;
    headers: Record<string, string>;
    params: Record<string, any>;
    authentication?: { type: string; credentials: Record<string, string> };
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetVisualizationConfigDto)
  visualizationConfig?: WidgetVisualizationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetDrillDownConfigDto)
  drillDownConfig?: WidgetDrillDownConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetAlertConfigDto)
  alertConfig?: WidgetAlertConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(60)
  @Max(86400)
  cacheTtlSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  templateParameters?: Array<{
    name: string;
    type: string;
    required: boolean;
    default?: any;
    description: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetMetadataDto)
  metadata?: WidgetMetadataDto;
}

export class UpdateWidgetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: WidgetType })
  @IsOptional()
  @IsEnum(WidgetType)
  type?: WidgetType;

  @ApiPropertyOptional({ enum: WidgetDataSource })
  @IsOptional()
  @IsEnum(WidgetDataSource)
  dataSource?: WidgetDataSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  query?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  apiConfig?: {
    url: string;
    method: string;
    headers: Record<string, string>;
    params: Record<string, any>;
    authentication?: { type: string; credentials: Record<string, string> };
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetVisualizationConfigDto)
  visualizationConfig?: WidgetVisualizationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetDrillDownConfigDto)
  drillDownConfig?: WidgetDrillDownConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetAlertConfigDto)
  alertConfig?: WidgetAlertConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(60)
  @Max(86400)
  cacheTtlSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  templateParameters?: Array<{
    name: string;
    type: string;
    required: boolean;
    default?: any;
    description: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => WidgetMetadataDto)
  metadata?: WidgetMetadataDto;
}

export class ExecuteWidgetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  useCache?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10000)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fields?: string[];
}

export class WidgetQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: WidgetType })
  @IsOptional()
  @IsEnum(WidgetType)
  type?: WidgetType;

  @ApiPropertyOptional({ enum: WidgetDataSource })
  @IsOptional()
  @IsEnum(WidgetDataSource)
  dataSource?: WidgetDataSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  datasetId?: string;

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
