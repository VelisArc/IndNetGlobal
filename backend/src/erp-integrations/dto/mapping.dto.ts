import { IsString, IsOptional, IsEnum, IsUUID, IsBoolean, IsNumber, IsObject, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { MappingType, MappingDirection } from '../entities/erp-mapping.entity';

export class CreateMappingDto {
  @IsUUID()
  integrationId: string;

  @IsString()
  entityType: string;

  @IsString()
  platformField: string;

  @IsString()
  erpField: string;

  @IsOptional()
  @IsString()
  erpTable?: string;

  @IsEnum(MappingType)
  type: MappingType;

  @IsEnum(MappingDirection)
  direction: MappingDirection;

  @IsOptional()
  isRequired?: boolean;

  @IsOptional()
  isPrimaryKey?: boolean;

  @IsOptional()
  @IsString()
  defaultValue?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TransformationDto)
  transformation?: TransformationDto;

  @IsOptional()
  @IsObject()
  lookupValues?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidationRuleDto)
  validationRules?: ValidationRuleDto[];

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  @IsString()
  description?: string;
}

export class TransformationDto {
  @IsEnum(['direct', 'format', 'lookup', 'formula', 'conditional', 'script'])
  type: 'direct' | 'format' | 'lookup' | 'formula' | 'conditional' | 'script';

  @IsObject()
  config: Record<string, any>;
}

export class ValidationRuleDto {
  @IsEnum(['required', 'format', 'range', 'custom'])
  type: 'required' | 'format' | 'range' | 'custom';

  @IsObject()
  config: Record<string, any>;

  @IsString()
  errorMessage: string;
}

export class UpdateMappingDto {
  @IsOptional()
  @IsString()
  platformField?: string;

  @IsOptional()
  @IsString()
  erpField?: string;

  @IsOptional()
  @IsString()
  erpTable?: string;

  @IsOptional()
  @IsEnum(MappingType)
  type?: MappingType;

  @IsOptional()
  @IsEnum(MappingDirection)
  direction?: MappingDirection;

  @IsOptional()
  isRequired?: boolean;

  @IsOptional()
  isPrimaryKey?: boolean;

  @IsOptional()
  @IsString()
  defaultValue?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TransformationDto)
  transformation?: TransformationDto;

  @IsOptional()
  @IsObject()
  lookupValues?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidationRuleDto)
  validationRules?: ValidationRuleDto[];

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}

export class BulkMappingDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMappingDto)
  mappings: CreateMappingDto[];
}

export class CopyMappingsDto {
  @IsUUID()
  sourceIntegrationId: string;
}

export class MappingTemplateDto {
  @IsString()
  templateName: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMappingDto)
  customizations?: Partial<CreateMappingDto>[];
}