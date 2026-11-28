import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsDate,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsBoolean,
  IsNumber,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApprovalStatus, ApprovalType } from '../entities/cpq-approval.entity';

export class ApprovalDecisionDto {
  @IsUUID()
  approvalId: string;

  @IsEnum(['approve', 'reject', 'delegate', 'escalate'])
  decision: 'approve' | 'reject' | 'delegate' | 'escalate';

  @IsOptional()
  @IsString()
  comments?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  conditions?: string[];

  @IsOptional()
  @IsUUID()
  delegatedToId?: string;

  @IsOptional()
  @IsString()
  escalationReason?: string;
}

export class CreateApprovalWorkflowDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApprovalStepDto)
  steps: ApprovalStepDto[];
}

export class ApprovalStepDto {
  @IsString()
  name: string;

  @IsEnum(['user', 'group', 'role', 'hierarchy'])
  approverType: 'user' | 'group' | 'role' | 'hierarchy';

  @IsString()
  approverValue: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApprovalConditionDto)
  conditions?: ApprovalConditionDto[];

  @IsOptional()
  @IsBoolean()
  isParallel?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(168)
  timeoutHours?: number;

  @IsOptional()
  @IsUUID()
  escalationUserId?: string;
}

export class ApprovalConditionDto {
  @IsString()
  field: string;

  @IsString()
  operator: string;

  @IsAny()
  value: any;
}

function IsAny() {
  return (target: any, propertyKey: string) => {
    // Custom validation would go here
  };
}