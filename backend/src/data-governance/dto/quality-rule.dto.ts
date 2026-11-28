import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, ValidateNested, IsObject, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { QualityRuleType, QualityRuleStatus, QualityRuleSeverity } from '../entities/data-quality-rule.entity';

export class CreateQualityRuleDto {
  @IsString()
  ruleCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(QualityRuleType)
  type: QualityRuleType;

  @IsOptional()
  @IsEnum(QualityRuleSeverity)
  severity?: QualityRuleSeverity;

  @IsOptional()
  @IsEnum(QualityRuleStatus)
  status?: QualityRuleStatus;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsString()
  fieldName?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => RuleDefinitionDto)
  ruleDefinition: RuleDefinitionDto;

  @IsArray()
  @IsString({ each: true })
  dimensions: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableSystems?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleDto)
  schedule?: ScheduleDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RemediationDto)
  remediation?: RemediationDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  alertThreshold?: number;
}

export class RuleDefinitionDto {
  @IsObject()
  @ValidateNested()
  @Type(() => ConditionDto)
  condition: ConditionDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ThresholdDto)
  threshold: ThresholdDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SamplingDto)
  sampling?: SamplingDto;
}

export class ConditionDto {
  @IsEnum(['sql', 'javascript', 'regex', 'range', 'enum', 'custom_function', 'cross_field', 'referential'])
  type: 'sql' | 'javascript' | 'regex' | 'range' | 'enum' | 'custom_function' | 'cross_field' | 'referential';

  @IsString()
  expression: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

export class ThresholdDto {
  @IsEnum(['percentage', 'count', 'absolute'])
  type: 'percentage' | 'count' | 'absolute';

  @IsNumber()
  value: number;

  @IsEnum(['gt', 'gte', 'lt', 'lte', 'eq', 'neq'])
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
}

export class SamplingDto {
  @IsBoolean()
  enabled: boolean;

  @IsNumber()
  @Min(0)
  @Max(1)
  rate: number;

  @IsEnum(['random', 'systematic', 'stratified'])
  method: 'random' | 'systematic' | 'stratified';
}

export class ScheduleDto {
  @IsEnum(['continuous', 'scheduled', 'on_demand', 'batch'])
  type: 'continuous' | 'scheduled' | 'on_demand' | 'batch';

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => BatchWindowDto)
  batchWindow?: BatchWindowDto;
}

export class BatchWindowDto {
  @IsString()
  start: string;

  @IsString()
  end: string;
}

export class RemediationDto {
  @IsBoolean()
  autoRemediate: boolean;

  @IsEnum(['reject', 'quarantine', 'correct', 'flag', 'notify', 'default_value'])
  remediationAction: 'reject' | 'quarantine' | 'correct' | 'flag' | 'notify' | 'default_value';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrectionRuleDto)
  correctionRules?: CorrectionRuleDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationRecipients?: string[];

  @IsOptional()
  @IsUUID()
  escalationPolicyId?: string;
}

export class CorrectionRuleDto {
  @IsString()
  condition: string;

  @IsString()
  action: string;

  @IsObject()
  parameters: Record<string, any>;
}

export class UpdateQualityRuleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(QualityRuleType)
  type?: QualityRuleType;

  @IsOptional()
  @IsEnum(QualityRuleSeverity)
  severity?: QualityRuleSeverity;

  @IsOptional()
  @IsEnum(QualityRuleStatus)
  status?: QualityRuleStatus;

  @IsOptional()
  @IsString()
  entityName?: string;

  @IsOptional()
  @IsString()
  fieldName?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RuleDefinitionDto)
  ruleDefinition?: RuleDefinitionDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dimensions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableSystems?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduleDto)
  schedule?: ScheduleDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RemediationDto)
  remediation?: RemediationDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  alertThreshold?: number;
}

export class QualityRuleQueryDto {
  @IsOptional()
  @IsEnum(QualityRuleType)
  type?: QualityRuleType;

  @IsOptional()
  @IsEnum(QualityRuleStatus)
  status?: QualityRuleStatus;

  @IsOptional()
  @IsString()
  entityName?: string;
}
