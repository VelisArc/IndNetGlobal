import { IsString, IsOptional, IsEnum, IsObject, ValidateNested, IsArray, IsUUID, IsNumber, Min, Max, Length, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ConfigurationScope, ConfigurationType } from '../entities/ai-agent-configuration.entity';

export class ConfigurationSchemaDto {
  @IsObject()
  @IsOptional()
  properties?: Record<string, {
    type: string;
    description?: string;
    default?: any;
    enum?: any[];
    minimum?: number;
    maximum?: number;
    pattern?: string;
    format?: string;
    items?: Record<string, any>;
    required?: string[];
  }>;

  @IsArray()
  @IsOptional()
  required?: string[];

  @IsBoolean()
  @IsOptional()
  additionalProperties?: boolean;
}

export class ConfigurationUiSchemaDto {
  @IsArray()
  @IsOptional()
  'ui:order'?: string[];

  @IsObject()
  @IsOptional()
  'ui:widget'?: Record<string, string>;

  @IsObject()
  @IsOptional()
  'ui:options'?: Record<string, any>;

  @IsArray()
  @IsOptional()
  'ui:fieldOrder'?: string[];
}

export class ConfigurationValidationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  @IsOptional()
  rules?: Array<{
    field: string;
    rule: 'required' | 'min' | 'max' | 'pattern' | 'custom' | 'enum' | 'type';
    value: any;
    message: string;
  }>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  @IsOptional()
  crossFieldRules?: Array<{
    fields: string[];
    rule: 'equals' | 'notEquals' | 'sumEquals' | 'custom';
    value: any;
    message: string;
  }>;
}

export class ConfigurationMetadataDto {
  @IsNumber()
  @IsOptional()
  version?: number;

  @IsBoolean()
  @IsOptional()
  deprecated?: boolean;

  @IsString()
  @IsOptional()
  deprecatedSince?: string;

  @IsString()
  @IsOptional()
  replacementKey?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @IsBoolean()
  @IsOptional()
  sensitive?: boolean;

  @IsBoolean()
  @IsOptional()
  encrypted?: boolean;

  @IsBoolean()
  @IsOptional()
  readOnly?: boolean;

  @IsBoolean()
  @IsOptional()
  systemManaged?: boolean;

  @IsBoolean()
  @IsOptional()
  exportable?: boolean;

  @IsBoolean()
  @IsOptional()
  importable?: boolean;

  @IsObject()
  @IsOptional()
  inheritance?: {
    allowed: boolean;
    parentKey?: string;
    overrideStrategy: 'merge' | 'replace' | 'deep_merge';
  };
}

export class ConfigurationSecretsDto {
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  keys?: string[];

  @IsString()
  @IsOptional()
  encryptionKeyId?: string;

  @IsObject()
  @IsOptional()
  rotationPolicy?: {
    enabled: boolean;
    interval: string;
    lastRotatedAt?: string;
    nextRotationAt?: string;
  };

  @IsObject()
  @IsOptional()
  accessControl?: {
    roles: string[];
    users: string[];
    serviceAccounts: string[];
  };

  @IsObject()
  @IsOptional()
  audit?: {
    enabled: boolean;
    logAccess: boolean;
    logModification: boolean;
  };
}

export class ConfigurationFeatureFlagsDto {
  [key: string]: {
    enabled: boolean;
    rolloutPercentage: number;
    targetingRules: Array<{
      attribute: string;
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'in' | 'notIn' | 'greaterThan' | 'lessThan';
      value: any;
    }>;
    variants: Array<{
      key: string;
      value: any;
      weight: number;
    }>;
    startDate?: string;
    endDate?: string;
  };
}

export class CreateConfigurationDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Length(1, 100)
  key: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(ConfigurationScope)
  @IsOptional()
  scope?: ConfigurationScope;

  @IsEnum(ConfigurationType)
  @IsOptional()
  type?: ConfigurationType;

  @IsObject()
  @IsOptional()
  value?: Record<string, any>;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationSchemaDto)
  @IsOptional()
  schema?: ConfigurationSchemaDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationUiSchemaDto)
  @IsOptional()
  uiSchema?: ConfigurationUiSchemaDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationValidationDto)
  @IsOptional()
  validation?: ConfigurationValidationDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationMetadataDto)
  @IsOptional()
  metadata?: ConfigurationMetadataDto;

  @IsObject()
  @IsOptional()
  environment?: {
    development?: Record<string, any>;
    staging?: Record<string, any>;
    production?: Record<string, any>;
    test?: Record<string, any>;
    custom?: Record<string, Record<string, any>>;
  };

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationSecretsDto)
  @IsOptional()
  secrets?: ConfigurationSecretsDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationFeatureFlagsDto)
  @IsOptional()
  featureFlags?: ConfigurationFeatureFlagsDto;

  @IsUUID()
  @IsOptional()
  installationId?: string;

  @IsUUID()
  @IsOptional()
  parentConfigurationId?: string;
}

export class UpdateConfigurationDto {
  @IsString()
  @Length(1, 200)
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsOptional()
  value?: Record<string, any>;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationSchemaDto)
  @IsOptional()
  schema?: ConfigurationSchemaDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationUiSchemaDto)
  @IsOptional()
  uiSchema?: ConfigurationUiSchemaDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationValidationDto)
  @IsOptional()
  validation?: ConfigurationValidationDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationMetadataDto)
  @IsOptional()
  metadata?: ConfigurationMetadataDto;

  @IsObject()
  @IsOptional()
  environment?: {
    development?: Record<string, any>;
    staging?: Record<string, any>;
    production?: Record<string, any>;
    test?: Record<string, any>;
    custom?: Record<string, Record<string, any>>;
  };

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationSecretsDto)
  @IsOptional()
  secrets?: ConfigurationSecretsDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ConfigurationFeatureFlagsDto)
  @IsOptional()
  featureFlags?: ConfigurationFeatureFlagsDto;
}

export class DeployConfigurationDto {
  @IsArray()
  @IsString({ each: true })
  environments: string[];

  @IsEnum(['immediate', 'rolling', 'blue_green', 'canary'])
  @IsOptional()
  strategy?: 'immediate' | 'rolling' | 'blue_green' | 'canary';

  @IsBoolean()
  @IsOptional()
  rollbackOnFailure?: boolean;

  @IsBoolean()
  @IsOptional()
  validationRequired?: boolean;

  @IsBoolean()
  @IsOptional()
  approvalRequired?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  approvers?: string[];

  @IsString()
  @IsOptional()
  scheduledAt?: string;
}