import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, ValidateNested, IsObject, IsDate, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { RetentionAction, RetentionTrigger, RetentionPolicyStatus } from '../entities/data-retention-policy.entity';

export class CreateRetentionPolicyDto {
  @IsString()
  policyCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(RetentionPolicyStatus)
  status?: RetentionPolicyStatus;

  @IsString()
  entityName: string;

  @IsString()
  systemName: string;

  @IsOptional()
  @IsUUID()
  dataClassificationId?: string;

  @IsOptional()
  @IsObject()
  filterConditions?: Record<string, any>;

  @IsEnum(RetentionTrigger)
  triggerType: RetentionTrigger;

  @IsOptional()
  @IsString()
  triggerDateField?: string;

  @IsOptional()
  @IsString()
  triggerBusinessEvent?: string;

  @IsNumber()
  @Min(1)
  retentionPeriodDays: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gracePeriodDays?: number;

  @IsOptional()
  @IsEnum(RetentionAction)
  action?: RetentionAction;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ActionParametersDto)
  actionParameters?: ActionParametersDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RetentionScheduleDto)
  schedule?: RetentionScheduleDto;

  @IsOptional()
  @IsBoolean()
  legalHoldExempt?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceFrameworks?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RegulatoryCitationDto)
  regulatoryCitations?: RegulatoryCitationDto[];

  @IsOptional()
  @IsString()
  businessJustification?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RiskAssessmentDto)
  riskAssessment?: RiskAssessmentDto;

  @IsOptional()
  @IsNumber()
  @Min(1)
  reviewFrequencyDays?: number;
}

export class ActionParametersDto {
  @IsOptional()
  @IsBoolean()
  hardDelete?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fields?: string[];

  @IsOptional()
  @IsString()
  archiveLocation?: string;

  @IsOptional()
  @IsString()
  encryptionKeyId?: string;

  @IsOptional()
  @IsObject()
  maskingRules?: Record<string, any>;

  @IsOptional()
  @IsString()
  anonymizationMethod?: string;

  @IsOptional()
  @IsBoolean()
  legalHoldCheck?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationRecipients?: string[];

  @IsOptional()
  @IsBoolean()
  approvalRequired?: boolean;

  @IsOptional()
  @IsUUID()
  approvalWorkflowId?: string;
}

export class RetentionScheduleDto {
  @IsEnum(['continuous', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'on_demand'])
  type: 'continuous' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'on_demand';

  @IsOptional()
  @IsString()
  cronExpression?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  batchSize?: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RetentionBatchWindowDto)
  batchWindow?: RetentionBatchWindowDto;
}

export class RetentionBatchWindowDto {
  @IsString()
  start: string;

  @IsString()
  end: string;
}

export class RegulatoryCitationDto {
  @IsString()
  framework: string;

  @IsString()
  section: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  url?: string;
}

export class RiskAssessmentDto {
  @IsEnum(['low', 'medium', 'high'])
  dataLossRisk: 'low' | 'medium' | 'high';

  @IsEnum(['low', 'medium', 'high'])
  complianceRisk: 'low' | 'medium' | 'high';

  @IsEnum(['low', 'medium', 'high'])
  operationalImpact: 'low' | 'medium' | 'high';

  @IsArray()
  @IsString({ each: true })
  mitigationMeasures: string[];
}

export class UpdateRetentionPolicyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(RetentionPolicyStatus)
  status?: RetentionPolicyStatus;

  @IsOptional()
  @IsString()
  entityName?: string;

  @IsOptional()
  @IsString()
  systemName?: string;

  @IsOptional()
  @IsUUID()
  dataClassificationId?: string;

  @IsOptional()
  @IsObject()
  filterConditions?: Record<string, any>;

  @IsOptional()
  @IsEnum(RetentionTrigger)
  triggerType?: RetentionTrigger;

  @IsOptional()
  @IsString()
  triggerDateField?: string;

  @IsOptional()
  @IsString()
  triggerBusinessEvent?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  retentionPeriodDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gracePeriodDays?: number;

  @IsOptional()
  @IsEnum(RetentionAction)
  action?: RetentionAction;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ActionParametersDto)
  actionParameters?: ActionParametersDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RetentionScheduleDto)
  schedule?: RetentionScheduleDto;

  @IsOptional()
  @IsBoolean()
  legalHoldExempt?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceFrameworks?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RegulatoryCitationDto)
  regulatoryCitations?: RegulatoryCitationDto[];

  @IsOptional()
  @IsString()
  businessJustification?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RiskAssessmentDto)
  riskAssessment?: RiskAssessmentDto;

  @IsOptional()
  @IsNumber()
  @Min(1)
  reviewFrequencyDays?: number;
}

export class RetentionPolicyQueryDto {
  @IsOptional()
  @IsEnum(RetentionPolicyStatus)
  status?: RetentionPolicyStatus;

  @IsOptional()
  @IsString()
  entityName?: string;

  @IsOptional()
  @IsEnum(RetentionAction)
  action?: RetentionAction;
}
