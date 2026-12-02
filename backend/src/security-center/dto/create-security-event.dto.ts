import { IsString, IsNotEmpty, IsOptional, IsIn, IsObject, IsNumber, IsBoolean, IsEnum } from 'class-validator';
import { SECURITY_EVENT_SEVERITIES, type SecurityEventSeverity } from '../entities';

export class CreateSecurityEventDto {
  @IsString()
  @IsNotEmpty()
  event_type: string;

  @IsIn(SECURITY_EVENT_SEVERITIES)
  @IsOptional()
  severity?: SecurityEventSeverity;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsString()
  @IsOptional()
  ip_address?: string;

  @IsString()
  @IsOptional()
  user_agent?: string;

  @IsBoolean()
  @IsOptional()
  requires_attention?: boolean;
}

export class UpdateSecurityEventDto {
  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(SECURITY_EVENT_SEVERITIES)
  @IsOptional()
  severity?: SecurityEventSeverity;

  @IsBoolean()
  @IsOptional()
  is_resolved?: boolean;

  @IsString()
  @IsOptional()
  resolution_notes?: string;
}

export class SecurityEventQueryDto {
  @IsString()
  @IsOptional()
  event_type?: string;

  @IsIn(SECURITY_EVENT_SEVERITIES)
  @IsOptional()
  severity?: SecurityEventSeverity;

  @IsBoolean()
  @IsOptional()
  is_resolved?: boolean;

  @IsString()
  @IsOptional()
  search?: string;

  @IsNumber()
  @IsOptional()
  limit?: number;

  @IsNumber()
  @IsOptional()
  page?: number;
}

export class AlertRuleDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsNotEmpty()
  event_type: string;

  @IsIn(SECURITY_EVENT_SEVERITIES)
  @IsNotEmpty()
  severity_threshold: SecurityEventSeverity;

  @IsString()
  @IsOptional()
  condition?: string;

  @IsObject()
  @IsOptional()
  notification_config?: Record<string, any>;

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}

export class ThreatIndicatorDto {
  @IsString()
  @IsNotEmpty()
  type: string;

  @IsString()
  @IsNotEmpty()
  value: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;

  @IsOptional()
  expires_at?: Date;
}