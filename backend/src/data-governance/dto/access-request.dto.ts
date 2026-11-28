import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsDate,
  IsArray,
  ValidateNested,
  IsObject,
  IsBoolean,
} from 'class-validator';

import { Type } from 'class-transformer';
import { AccessRequestType, AccessRequestStatus, AccessRequestUrgency } from '../entities/data-access-request.entity';

export class CreateAccessRequestDto {
  @IsUUID()
  dataClassificationId?: string;

  @IsString()
  systemName: string;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fieldNames?: string[];

  @IsOptional()
  @IsObject()
  filterConditions?: Record<string, any>;

  @IsString()
  businessJustification: string;

  @IsOptional()
  @IsString()
  useCaseDescription?: string;

  @IsEnum(AccessRequestType)
  type: AccessRequestType;

  @IsOptional()
  @IsEnum(AccessRequestUrgency)
  urgency?: AccessRequestUrgency;

  @IsDate()
  @Type(() => Date)
  requestedAccessFrom: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedAccessUntil?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];

  @IsOptional()
  @IsBoolean()
  requiresTraining?: boolean;

  @IsOptional()
  @IsBoolean()
  ndaSigned?: boolean;

  @IsOptional()
  @IsUUID()
  ndaDocumentId?: string;
}

export class UpdateAccessRequestDto {
  @IsOptional()
  @IsEnum(AccessRequestStatus)
  status?: AccessRequestStatus;

  @IsOptional()
  @IsEnum(AccessRequestUrgency)
  urgency?: AccessRequestUrgency;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedAccessFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  requestedAccessUntil?: Date;

  @IsOptional()
  @IsString()
  businessJustification?: string;

  @IsOptional()
  @IsString()
  useCaseDescription?: string;
}

export class ProcessAccessRequestDto {
  @IsEnum(['approve', 'reject'])
  decision: 'approve' | 'reject';

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  approvedFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  approvedUntil?: Date;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApprovalConditionDto)
  conditions?: ApprovalConditionDto[];
}

export class ApprovalConditionDto {
  @IsString()
  type: string;

  @IsObject()
  parameters: Record<string, any>;
}

export class RevokeAccessDto {
  @IsString()
  reason: string;
}

export class AccessRequestQueryDto {
  @IsOptional()
  @IsEnum(AccessRequestStatus)
  status?: AccessRequestStatus;

  @IsOptional()
  @IsUUID()
  requesterId?: string;

  @IsOptional()
  @IsEnum(AccessRequestType)
  type?: AccessRequestType;

  @IsOptional()
  @IsEnum(AccessRequestUrgency)
  urgency?: AccessRequestUrgency;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dateFrom?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dateTo?: Date;
}
