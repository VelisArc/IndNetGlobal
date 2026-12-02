import {
  IsString,
  IsNotEmpty,
  IsArray,
  IsOptional,
  IsDateString,
  IsEnum,
  IsObject,
  IsBoolean,
  IsNumber,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAccessRequestDto {
  @IsString()
  @IsNotEmpty()
  resource_type: string;

  @IsString()
  @IsNotEmpty()
  resource_id: string;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsOptional()
  @IsString()
  justification?: string;

  @IsOptional()
  @IsString()
  business_impact?: string;

  @IsOptional()
  @IsString()
  risk_assessment?: string;

  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  threat_level?: string;
}

export class ApproveAccessRequestDto {
  @IsOptional()
  @IsString()
  approval_notes?: string;

  @IsOptional()
  @IsObject()
  approval_conditions?: Record<string, any>;
}

export class CreateJITAccessRequestDto {
  @IsString()
  @IsNotEmpty()
  target_user_id: string;

  @IsString()
  @IsNotEmpty()
  resource_type: string;

  @IsOptional()
  @IsString()
  resource_id?: string;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsOptional()
  @IsEnum(['temporary', 'elevated', 'break_glass'])
  access_type?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  justification?: string;

  @IsOptional()
  @IsString()
  business_justification?: string;

  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  urgency?: string;

  @IsOptional()
  @IsBoolean()
  pre_approval_required?: boolean;

  @IsOptional()
  @IsNumber()
  approval_threshold?: number;

  @IsOptional()
  @IsNumber()
  auto_revoke_after_minutes?: number;

  @IsOptional()
  @IsObject()
  constraints?: Record<string, any>;
}

export class ExtendJITAccessDto {
  @IsString()
  @IsNotEmpty()
  jit_request_id: string;

  @IsOptional()
  @IsNumber()
  additional_minutes?: number;
}

export interface JITAccessSummary {
  id: string;
  target_user: string;
  resource_type: string;
  resource_id?: string;
  permissions: string[];
  status: string;
  granted_at?: Date;
  expires_at?: Date;
  time_remaining_minutes?: number;
  is_expired: boolean;
}