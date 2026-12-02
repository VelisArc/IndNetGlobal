import {
  IsString,
  IsOptional,
  IsArray,
  IsEnum,
  IsNumber,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';

export enum RoleTemplateType {
  STANDARD = 'standard',
  CUSTOM = 'custom',
  PROJECT = 'project',
}

export class CreateRoleTemplateDto {
  @IsString()
  name: string;

  @IsString()
  code: string;

  @IsEnum(RoleTemplateType)
  @IsOptional()
  type?: RoleTemplateType;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsNumber()
  @IsOptional()
  slotCount?: number;
}

export class UpdateRoleTemplateDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  permissions?: string[];

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}

export class CreatePermissionPolicyDto {
  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsNumber()
  @IsOptional()
  priority?: number;

  @IsOptional()
  conditions: {
    resource_types: string[];
    actions: string[];
    principals?: string[];
    attributes?: Record<string, any>;
  };

  @IsOptional()
  effect: {
    allow: string[];
    deny: string[];
  };
}

export class UpdatePermissionPolicyDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  @Max(1000000)
  @IsOptional()
  priority?: number;

  @IsOptional()
  conditions: {
    resource_types: string[];
    actions: string[];
    principals?: string[];
    attributes?: Record<string, any>;
  };

  @IsOptional()
  effect: {
    allow: string[];
    deny: string[];
  };

  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}

export class RequestJitAccessDto {
  @IsString()
  subject_type: string;

  @IsString()
  subject_id: string;

  @IsString()
  role_assigned: string;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsString()
  justification: string;

  @IsNumber()
  @IsOptional()
  duration_minutes?: number;

  @IsBoolean()
  @IsOptional()
  requires_approval?: boolean;
}

export class ApproveAccessRequestDto {
  @IsString()
  requestId: string;
}

export class RejectAccessRequestDto {
  @IsString()
  requestId: string;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class GenerateJitTokenDto {
  @IsString()
  @IsOptional()
  userId?: string;

  @IsString()
  role: string;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsNumber()
  @IsOptional()
  durationMinutes?: number;
}

export class RecordSessionDto {
  @IsString()
  sessionId: string;

  @IsString()
  userId: string;

  @IsString()
  @IsOptional()
  deviceId?: string;

  @IsString()
  @IsOptional()
  ipAddress?: string;

  @IsString()
  @IsOptional()
  userAgent?: string;

  @IsString()
  @IsOptional()
  latitude?: string;

  @IsString()
  @IsOptional()
  longitude?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  countryCode?: string;

  @IsString()
  @IsOptional()
  browser?: string;

  @IsString()
  @IsOptional()
  os?: string;

  @IsString()
  @IsOptional()
  deviceType?: string;

  @IsNumber()
  @IsOptional()
  durationMinutes?: number;
}

export class SessionAnalyticsFilterDto {
  @IsString()
  @IsOptional()
  userId?: string;

  @IsString()
  @IsOptional()
  status?: 'active' | 'ended';

  @IsOptional()
  dateFrom?: Date;

  @IsOptional()
  dateTo?: Date;

  @IsNumber()
  @IsOptional()
  minRiskScore?: number;
}

export class AssignRoleTemplateDto {
  @IsString()
  userId: string;

  @IsString()
  templateId: string;
}

export class UserPermissionsCheckDto {
  @IsString()
  resourceType: string;

  @IsString()
  action: string;
}

// RoleTemplateType is declared above; the historical self-referential re-export
// was removed (TS2484: conflicts with its own declaration).
