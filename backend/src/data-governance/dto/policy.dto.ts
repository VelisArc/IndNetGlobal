import { Allow, IsString, IsOptional, IsEnum, IsDate, IsArray, ValidateNested, IsObject, IsNumber, IsBoolean, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PolicyType, PolicyStatus, PolicyScope } from '../entities/data-policy.entity';

export class CreatePolicyDto {
  @IsString()
  policyCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(PolicyType)
  type: PolicyType;

  @IsOptional()
  @IsEnum(PolicyStatus)
  status?: PolicyStatus;

  @IsOptional()
  @IsEnum(PolicyScope)
  scope?: PolicyScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => PolicyRulesDto)
  policyRules: PolicyRulesDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableRoles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableSystems?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableDataClassifications?: string[];

  @IsDate()
  @Type(() => Date)
  effectiveFrom: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveUntil?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  reviewFrequencyDays?: number;

  @IsOptional()
  @IsBoolean()
  requiresAcknowledgment?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  version?: number;

  @IsOptional()
  @IsString()
  supersedesPolicyId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceFrameworks?: string[];

  @IsOptional()
  @IsString()
  riskLevel?: string;

  @IsOptional()
  @IsString()
  businessJustification?: string;
}

export class PolicyRulesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PolicyConditionDto)
  conditions: PolicyConditionDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PolicyActionDto)
  actions: PolicyActionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PolicyExceptionDto)
  exceptions?: PolicyExceptionDto[];
}

export class PolicyConditionDto {
  @IsString()
  field: string;

  @IsString()
  operator: string;

  @Allow()
  value: any;

  @IsOptional()
  @IsEnum(['AND', 'OR'])
  logicalOperator?: 'AND' | 'OR';
}

export class PolicyActionDto {
  @IsEnum(['allow', 'deny', 'require_approval', 'mask', 'encrypt', 'audit', 'notify', 'transform'])
  type: 'allow' | 'deny' | 'require_approval' | 'mask' | 'encrypt' | 'audit' | 'notify' | 'transform';

  @IsObject()
  parameters: Record<string, any>;
}

export class PolicyExceptionDto {
  @IsObject()
  condition: Record<string, any>;

  @IsString()
  action: string;

  @IsString()
  reason: string;
}

export class UpdatePolicyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(PolicyType)
  type?: PolicyType;

  @IsOptional()
  @IsEnum(PolicyStatus)
  status?: PolicyStatus;

  @IsOptional()
  @IsEnum(PolicyScope)
  scope?: PolicyScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PolicyRulesDto)
  policyRules?: PolicyRulesDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableRoles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableSystems?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableDataClassifications?: string[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  effectiveUntil?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  reviewFrequencyDays?: number;

  @IsOptional()
  @IsBoolean()
  requiresAcknowledgment?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceFrameworks?: string[];

  @IsOptional()
  @IsString()
  riskLevel?: string;

  @IsOptional()
  @IsString()
  businessJustification?: string;
}

export class PolicyQueryDto {
  @IsOptional()
  @IsEnum(PolicyType)
  type?: PolicyType;

  @IsOptional()
  @IsEnum(PolicyStatus)
  status?: PolicyStatus;

  @IsOptional()
  @IsEnum(PolicyScope)
  scope?: PolicyScope;
}

export class EvaluatePolicyDto {
  @IsObject()
  context: Record<string, any>;
}
