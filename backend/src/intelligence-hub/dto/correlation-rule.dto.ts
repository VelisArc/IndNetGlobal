import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsArray,
  IsObject,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CorrelationRuleType, CorrelationOperator, CorrelationAction } from '../entities/correlation-rule.entity';

export class CorrelationConditionDto {
  @IsString()
  field: string;

  @IsEnum(CorrelationOperator)
  operator: CorrelationOperator;

  @IsOptional()
  value?: any;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class CorrelationActionConfigDto {
  @IsEnum(CorrelationAction)
  action: CorrelationAction;

  @IsObject()
  config: Record<string, any>;
}

export class CreateCorrelationRuleDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(CorrelationRuleType)
  rule_type: CorrelationRuleType;

  @IsArray()
  @IsString({ each: true })
  source_modules: string[];

  @IsArray()
  @IsString({ each: true })
  target_modules: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrelationConditionDto)
  conditions: CorrelationConditionDto[];

  @IsArray()
  @IsEnum(CorrelationOperator, { each: true })
  operators: CorrelationOperator[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10080)
  time_window_minutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  minimum_occurrences?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_threshold?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrelationActionConfigDto)
  actions: CorrelationActionConfigDto[];

  @IsOptional()
  @IsObject()
  action_config?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateCorrelationRuleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  source_modules?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  target_modules?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrelationConditionDto)
  conditions?: CorrelationConditionDto[];

  @IsOptional()
  @IsArray()
  @IsEnum(CorrelationOperator, { each: true })
  operators?: CorrelationOperator[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10080)
  time_window_minutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  minimum_occurrences?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence_threshold?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrelationActionConfigDto)
  actions?: CorrelationActionConfigDto[];

  @IsOptional()
  @IsObject()
  action_config?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CorrelationRuleFiltersDto {
  @IsOptional()
  @IsEnum(CorrelationRuleType)
  rule_type?: CorrelationRuleType;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  source_modules?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  target_modules?: string[];

  @IsOptional()
  @IsString()
  search?: string;
}