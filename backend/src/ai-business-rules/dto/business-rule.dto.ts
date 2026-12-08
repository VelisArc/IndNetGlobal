import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BusinessRuleType,
  BusinessRuleStatus,
  BusinessRuleLanguage,
  BusinessRuleScope,
  BusinessRuleTrigger,
} from '../entities/business-rule.entity';

export class RuleParameterDto {
  @IsString()
  name: string;

  @IsString()
  type: 'string' | 'number' | 'boolean' | 'date' | 'array' | 'object';

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  required?: boolean;

  @IsOptional()
  defaultValue?: any;

  @IsObject()
  @IsOptional()
  validation?: Record<string, any>;
}

export class RuleConditionDto {
  @IsString()
  field: string;

  @IsString()
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex' | 'exists' | 'between';

  @IsOptional()
  value?: any;

  @IsArray()
  @IsOptional()
  values?: any[];

  @IsString()
  @IsOptional()
  logicalOperator?: 'AND' | 'OR';

  @IsObject()
  @IsOptional()
  nestedCondition?: Record<string, any>;
}

export class RuleActionDto {
  @IsString()
  type: 'set_field' | 'calculate' | 'validate' | 'notify' | 'route' | 'approve' | 'reject' | 'call_api' | 'execute_workflow' | 'log' | 'custom';

  @IsObject()
  config: Record<string, any>;

  @IsInt()
  @Min(0)
  @IsOptional()
  order?: number;

  @IsBoolean()
  @IsOptional()
  stopOnError?: boolean;
}

export class TestCaseDto {
  @IsString()
  name: string;

  @IsObject()
  inputData: Record<string, any>;

  @IsObject()
  expectedOutput: Record<string, any>;

  @IsString()
  @IsOptional()
  description?: string;
}

export class CreateBusinessRuleDto {
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @IsString()
  @Min(1)
  @Max(100)
  code: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(BusinessRuleType)
  ruleType: BusinessRuleType;

  @IsUUID()
  @IsOptional()
  templateId?: string;

  @IsBoolean()
  @IsOptional()
  isTemplate?: boolean;

  @IsEnum(BusinessRuleLanguage)
  @IsOptional()
  language?: BusinessRuleLanguage;

  @IsEnum(BusinessRuleScope)
  @IsOptional()
  scope?: BusinessRuleScope;

  @IsString()
  @IsOptional()
  scopeRef?: string;

  @IsString()
  naturalLanguageDescription: string;

  @ValidateNested({ each: true })
  @Type(() => RuleParameterDto)
  @IsArray()
  @IsOptional()
  parameters?: RuleParameterDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleConditionDto)
  @IsArray()
  @IsOptional()
  conditions?: RuleConditionDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleActionDto)
  @IsArray()
  @IsOptional()
  actions?: RuleActionDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleActionDto)
  @IsArray()
  @IsOptional()
  elseActions?: RuleActionDto[];

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  priority?: number;

  @IsBoolean()
  @IsOptional()
  stopOnMatch?: boolean;

  @IsBoolean()
  @IsOptional()
  isAsync?: boolean;

  @IsArray()
  @IsEnum(BusinessRuleTrigger, { each: true })
  @IsOptional()
  triggers?: BusinessRuleTrigger[];

  @IsObject()
  @IsOptional()
  scheduleConfig?: Record<string, any>;

  @IsObject()
  @IsOptional()
  eventConfig?: Record<string, any>;

  @ValidateNested({ each: true })
  @Type(() => TestCaseDto)
  @IsArray()
  @IsOptional()
  testCases?: TestCaseDto[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];
}

export class UpdateBusinessRuleDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  naturalLanguageDescription?: string;

  @IsEnum(BusinessRuleStatus)
  @IsOptional()
  status?: BusinessRuleStatus;

  @ValidateNested({ each: true })
  @Type(() => RuleParameterDto)
  @IsArray()
  @IsOptional()
  parameters?: RuleParameterDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleConditionDto)
  @IsArray()
  @IsOptional()
  conditions?: RuleConditionDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleActionDto)
  @IsArray()
  @IsOptional()
  actions?: RuleActionDto[];

  @ValidateNested({ each: true })
  @Type(() => RuleActionDto)
  @IsArray()
  @IsOptional()
  elseActions?: RuleActionDto[];

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  priority?: number;

  @IsBoolean()
  @IsOptional()
  stopOnMatch?: boolean;

  @IsBoolean()
  @IsOptional()
  isAsync?: boolean;

  @IsArray()
  @IsEnum(BusinessRuleTrigger, { each: true })
  @IsOptional()
  triggers?: BusinessRuleTrigger[];

  @IsObject()
  @IsOptional()
  scheduleConfig?: Record<string, any>;

  @IsObject()
  @IsOptional()
  eventConfig?: Record<string, any>;

  @ValidateNested({ each: true })
  @Type(() => TestCaseDto)
  @IsArray()
  @IsOptional()
  testCases?: TestCaseDto[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];
}

export class BusinessRuleFilterDto {
  @IsEnum(BusinessRuleStatus)
  @IsOptional()
  status?: BusinessRuleStatus;

  @IsEnum(BusinessRuleType)
  @IsOptional()
  ruleType?: BusinessRuleType;

  @IsEnum(BusinessRuleScope)
  @IsOptional()
  scope?: BusinessRuleScope;

  @IsString()
  @IsOptional()
  scopeRef?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @IsBoolean()
  @IsOptional()
  isTemplate?: boolean;

  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;
}

export class ExecuteRuleDto {
  @IsObject()
  inputData: Record<string, any>;

  @IsObject()
  @IsOptional()
  contextData?: Record<string, any>;

  @IsString()
  @IsOptional()
  correlationId?: string;

  @IsString()
  @IsOptional()
  trigger?: string;
}

export class ExecuteRuleSetDto {
  @IsObject()
  inputData: Record<string, any>;

  @IsObject()
  @IsOptional()
  contextData?: Record<string, any>;

  @IsString()
  @IsOptional()
  correlationId?: string;

  @IsString()
  @IsOptional()
  trigger?: string;

  @IsBoolean()
  @IsOptional()
  stopOnFirstMatch?: boolean;
}

export class CreateRuleSetDto {
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsUUID('4', { each: true })
  ruleIds: string[];

  @IsObject()
  @IsOptional()
  executionOrder?: Record<string, any>;

  @IsObject()
  @IsOptional()
  conflictResolution?: Record<string, any>;
}

export class CreateTemplateDto {
  @IsString()
  @Min(1)
  @Max(255)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @Min(1)
  @Max(100)
  category: string;

  @IsString()
  naturalLanguagePattern: string;

  @IsObject()
  @IsOptional()
  parameterSchema?: Record<string, any>;

  @IsArray()
  @IsOptional()
  exampleInputs?: Record<string, any>[];

  @IsArray()
  @IsOptional()
  exampleOutputs?: Record<string, any>[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];
}