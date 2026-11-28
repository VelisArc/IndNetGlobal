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
  DashboardType,
  DashboardStatus,
  RefreshInterval,
} from '../entities/dashboard.entity';
import { WidgetType, ChartType } from '../entities/dashboard-widget.entity';

export class DashboardLayoutDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(24)
  columns: number;

  @ApiProperty()
  @IsNumber()
  @Min(10)
  rowHeight: number;

  @ApiProperty()
  @IsObject()
  breakpoints: Record<string, number>;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  widgets: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    minW?: number;
    minH?: number;
    maxW?: number;
    maxH?: number;
    static?: boolean;
    draggable?: boolean;
    resizable?: boolean;
  }>;
}

export class DashboardThemeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  backgroundColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  textColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  borderColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  widgetBackgroundColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  widgetBorderColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fontFamily?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  borderRadius?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  shadow?: boolean;
}

export class DashboardFilterDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ enum: ['date', 'select', 'multiSelect', 'text', 'number', 'boolean'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  column: string;

  @ApiProperty({ enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'like', 'between'] })
  @IsString()
  operator: string;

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
  @IsArray()
  @IsString({ each: true })
  dependentFilters?: string[];

  @ApiProperty()
  @IsBoolean()
  visible: boolean;
}

export class DashboardAccessControlDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  embedToken?: string;
}

export class DashboardMetadataDto {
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
  relatedDashboards?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dataSources?: string[];
}

export class CreateDashboardDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DashboardType })
  @IsEnum(DashboardType)
  type: DashboardType;

  @ApiPropertyOptional({ enum: DashboardStatus })
  @IsOptional()
  @IsEnum(DashboardStatus)
  status?: DashboardStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardLayoutDto)
  layout?: DashboardLayoutDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardThemeDto)
  theme?: DashboardThemeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DashboardFilterDto)
  filters?: DashboardFilterDto[];

  @ApiPropertyOptional({ enum: RefreshInterval })
  @IsOptional()
  @IsEnum(RefreshInterval)
  refreshInterval?: RefreshInterval;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardAccessControlDto)
  accessControl?: DashboardAccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardMetadataDto)
  metadata?: DashboardMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reportId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  widgetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  refreshSchedule?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sharing?: Record<string, any>;
}

export class UpdateDashboardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DashboardType })
  @IsOptional()
  @IsEnum(DashboardType)
  type?: DashboardType;

  @ApiPropertyOptional({ enum: DashboardStatus })
  @IsOptional()
  @IsEnum(DashboardStatus)
  status?: DashboardStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardLayoutDto)
  layout?: DashboardLayoutDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardThemeDto)
  theme?: DashboardThemeDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DashboardFilterDto)
  filters?: DashboardFilterDto[];

  @ApiPropertyOptional({ enum: RefreshInterval })
  @IsOptional()
  @IsEnum(RefreshInterval)
  refreshInterval?: RefreshInterval;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardAccessControlDto)
  accessControl?: DashboardAccessControlDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardMetadataDto)
  metadata?: DashboardMetadataDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  widgetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  refreshSchedule?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sharing?: Record<string, any>;
}

export class DashboardQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DashboardType })
  @IsOptional()
  @IsEnum(DashboardType)
  type?: DashboardType;

  @ApiPropertyOptional({ enum: DashboardStatus })
  @IsOptional()
  @IsEnum(DashboardStatus)
  status?: DashboardStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  createdById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  favoriteByUserId?: string;
}

export class CloneDashboardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cloneWidgets?: boolean;
}
