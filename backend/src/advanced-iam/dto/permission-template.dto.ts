import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsArray,
  IsOptional,
  IsBoolean,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { PermissionTemplateType } from '../entities/permission-template.entity';

export class CreatePermissionTemplateDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(PermissionTemplateType)
  template_type: PermissionTemplateType;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resource_scopes?: Record<string, string[]>;

  @IsOptional()
  @IsBoolean()
  is_system?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdatePermissionTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  permissions?: string[];

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  resource_scopes?: Record<string, string[]>;

  @IsOptional()
  @IsEnum(['draft', 'active', 'deprecated'])
  status?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ClonePermissionTemplateDto {
  @IsString()
  @IsNotEmpty()
  source_template_id: string;

  @IsString()
  @IsNotEmpty()
  new_name: string;

  @IsOptional()
  @IsString()
  new_description?: string;

  @IsOptional()
  @IsObject()
  overrides?: Record<string, any>;
}

export interface PermissionValidationResult {
  valid: boolean;
  errors: Array<{
    permission: string;
    message: string;
    field?: string;
  }>;
  warnings: Array<{
    permission: string;
    message: string;
  }>;
}