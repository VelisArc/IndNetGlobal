import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsDateString,
  IsUUID,
  IsObject,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DelegationRuleType, DelegationRuleStatus, DelegationScope } from '../entities/delegation-rule.entity';
import { DelegationRequestStatus, DelegationRequestType } from '../entities/delegation-request.entity';
import { AuthorityMatrixType, AuthorityMatrixStatus } from '../entities/authority-matrix.entity';

export class CreateDelegationRuleDto {
  @IsString()
  ruleCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(DelegationRuleType)
  ruleType: DelegationRuleType;

  @IsOptional()
  @IsEnum(DelegationRuleStatus)
  status?: DelegationRuleStatus;

  @IsOptional()
  @IsEnum(DelegationScope)
  scope?: DelegationScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsUUID()
  delegatorId: string;

  @IsOptional()
  @IsUUID()
  delegateeId?: string;

  @IsNumber()
  @Min(0)
  approvalLimitAmount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @Type(() => Boolean)
  requiresSecondaryApproval?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryApprovalLimitAmount?: number;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @IsString()
  conditions?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateDelegationRuleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(DelegationRuleType)
  ruleType?: DelegationRuleType;

  @IsOptional()
  @IsEnum(DelegationRuleStatus)
  status?: DelegationRuleStatus;

  @IsOptional()
  @IsEnum(DelegationScope)
  scope?: DelegationScope;

  @IsOptional()
  @IsString()
  scopeValue?: string;

  @IsOptional()
  @IsUUID()
  delegateeId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  approvalLimitAmount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @Type(() => Boolean)
  requiresSecondaryApproval?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryApprovalLimitAmount?: number;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @IsString()
  conditions?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListDelegationRulesDto {
  @IsOptional()
  @IsEnum(DelegationRuleStatus)
  status?: DelegationRuleStatus;

  @IsOptional()
  @IsEnum(DelegationRuleType)
  ruleType?: DelegationRuleType;

  @IsOptional()
  @IsEnum(DelegationScope)
  scope?: DelegationScope;

  @IsOptional()
  @IsUUID()
  delegatorId?: string;

  @IsOptional()
  @IsUUID()
  delegateeId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  limit?: number = 20;
}

export class CreateDelegationRequestDto {
  @IsUUID()
  delegationRuleId: string;

  @IsEnum(DelegationRequestType)
  requestType: DelegationRequestType;

  @IsUUID()
  delegateeId: string;

  @IsDateString()
  effectiveFrom: string;

  @IsDateString()
  effectiveTo: string;

  @IsNumber()
  @Min(0)
  delegatedLimitAmount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsString()
  businessJustification: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateDelegationRequestStatusDto {
  @IsEnum(DelegationRequestStatus)
  status: DelegationRequestStatus;

  @IsOptional()
  @IsString()
  approvalNotes?: string;
}

export class ListDelegationRequestsDto {
  @IsOptional()
  @IsEnum(DelegationRequestStatus)
  status?: DelegationRequestStatus;

  @IsOptional()
  @IsEnum(DelegationRequestType)
  requestType?: DelegationRequestType;

  @IsOptional()
  @IsUUID()
  delegatorId?: string;

  @IsOptional()
  @IsUUID()
  delegateeId?: string;

  @IsOptional()
  @IsUUID()
  delegationRuleId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  limit?: number = 20;
}

export class CreateAuthorityMatrixDto {
  @IsString()
  matrixCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(AuthorityMatrixType)
  matrixType: AuthorityMatrixType;

  @IsOptional()
  @IsEnum(AuthorityMatrixStatus)
  status?: AuthorityMatrixStatus;

  @IsUUID()
  roleId: string;

  @IsString()
  roleName: string;

  @IsNumber()
  @Min(0)
  minAmount: number;

  @IsNumber()
  @Min(0)
  maxAmount: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  requiredApproverRoleId?: string;

  @IsOptional()
  @IsString()
  requiredApproverRoleName?: string;

  @IsOptional()
  @Type(() => Boolean)
  requiresSecondaryApproval?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryApproverCount?: number;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @IsString()
  conditions?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateAuthorityMatrixDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AuthorityMatrixType)
  matrixType?: AuthorityMatrixType;

  @IsOptional()
  @IsEnum(AuthorityMatrixStatus)
  status?: AuthorityMatrixStatus;

  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsString()
  roleName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxAmount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsUUID()
  requiredApproverRoleId?: string;

  @IsOptional()
  @IsString()
  requiredApproverRoleName?: string;

  @IsOptional()
  @Type(() => Boolean)
  requiresSecondaryApproval?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryApproverCount?: number;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @IsString()
  conditions?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ListAuthorityMatrixDto {
  @IsOptional()
  @IsEnum(AuthorityMatrixStatus)
  status?: AuthorityMatrixStatus;

  @IsOptional()
  @IsEnum(AuthorityMatrixType)
  matrixType?: AuthorityMatrixType;

  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  limit?: number = 20;
}
