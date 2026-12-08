import { IsString, IsOptional, IsEnum, IsUUID, IsObject, IsArray, ValidateNested, IsInt, Min, Max, IsNumber, IsBoolean, IsDate } from 'class-validator';
import { Type } from 'class-transformer';
import { CepPatternType, CepActionType, CepWindowType, CepStatus } from '../entities/complex-event-processing.entity';

export class CepConditionDto {
  @IsString()
  field: string;

  @IsString()
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex' | 'exists';

  @IsArray()
  @IsOptional()
  value?: any[];

  @IsString()
  @IsOptional()
  valueStr?: string;

  @IsNumber()
  @IsOptional()
  valueNum?: number;

  @IsBoolean()
  @IsOptional()
  valueBool?: boolean;

  @IsObject()
  @IsOptional()
  nestedCondition?: Record<string, any>;
}

export class CepActionDto {
  @IsEnum(CepActionType)
  type: CepActionType;

  @IsObject()
  @IsOptional()
  config?: Record<string, any>;

  @IsArray()
  @IsOptional()
  targetFields?: string[];

  @IsString()
  @IsOptional()
  webhookUrl?: string;

  @IsString()
  @IsOptional()
  workflowId?: string;

  @IsString()
  @IsOptional()
  targetTopic?: string;
}

export class CepWindowConfigDto {
  @IsEnum(CepWindowType)
  windowType: CepWindowType;

  @IsInt()
  @Min(100)
  @Max(604800000)
  windowSizeMs: number;

  @IsInt()
  @Min(100)
  @Max(604800000)
  @IsOptional()
  windowSlideMs?: number;

  @IsString()
  @IsOptional()
  sessionGapMs?: string;

  @IsInt()
  @Min(1)
  @Max(100000)
  @IsOptional()
  countWindowSize?: number;

  @IsObject()
  @IsOptional()
  customConfig?: Record<string, any>;
}

export class CreateCepPatternDto {
  @IsUUID()
  @IsOptional()
  processorId?: string;

  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(CepPatternType)
  patternType: CepPatternType;

  @IsObject()
  patternDefinition: Record<string, any>;

  @ValidateNested({ each: true })
  @Type(() => CepConditionDto)
  @IsArray()
  @IsOptional()
  conditions?: CepConditionDto[];

  @ValidateNested()
  @Type(() => CepWindowConfigDto)
  @IsOptional()
  windowConfig?: CepWindowConfigDto;

  @ValidateNested({ each: true })
  @Type(() => CepActionDto)
  @IsArray()
  actions: CepActionDto[];

  @IsObject()
  @IsOptional()
  actionConfig?: Record<string, any>;

  @IsObject()
  @IsOptional()
  runtimeConfig?: Record<string, any>;
}

export class UpdateCepPatternDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsOptional()
  patternDefinition?: Record<string, any>;

  @ValidateNested({ each: true })
  @Type(() => CepConditionDto)
  @IsArray()
  @IsOptional()
  conditions?: CepConditionDto[];

  @ValidateNested()
  @Type(() => CepWindowConfigDto)
  @IsOptional()
  windowConfig?: CepWindowConfigDto;

  @ValidateNested({ each: true })
  @Type(() => CepActionDto)
  @IsArray()
  @IsOptional()
  actions?: CepActionDto[];

  @IsObject()
  @IsOptional()
  actionConfig?: Record<string, any>;

  @IsEnum(CepStatus)
  @IsOptional()
  status?: CepStatus;
}

export class CepPatternFilterDto {
  @IsEnum(CepStatus)
  @IsOptional()
  status?: CepStatus;

  @IsEnum(CepPatternType)
  @IsOptional()
  patternType?: CepPatternType;

  @IsUUID()
  @IsOptional()
  processorId?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  limit?: number;
}

export class CepMatchQueryDto {
  @IsUUID()
  @IsOptional()
  patternId?: string;

  @IsString()
  @IsOptional()
  eventId?: string;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  fromDate?: Date;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  toDate?: Date;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  offset?: number;
}

export class CepAlertQueryDto {
  @IsUUID()
  @IsOptional()
  patternId?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  severity?: string;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  fromDate?: Date;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  toDate?: Date;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  offset?: number;
}

export class CepAlertActionDto {
  @IsString()
  @IsOptional()
  acknowledgedBy?: string;

  @IsString()
  @IsOptional()
  resolvedBy?: string;

  @IsString()
  @IsOptional()
  resolution?: string;
}