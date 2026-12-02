import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsArray,
  IsObject,
  ValidateNested,
  IsUrl,
  IsUUID,
  Min,
  Max,
  Length,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AgentCategory, AgentPricingModel, AgentVisibility } from '../entities/ai-agent-template.entity';

export class TemplateMetadataDto {
  @IsString()
  @IsOptional()
  version?: string;

  @IsString()
  @IsOptional()
  author?: string;

  @IsString()
  @IsOptional()
  license?: string;

  @IsUrl()
  @IsOptional()
  repository?: string;

  @IsUrl()
  @IsOptional()
  documentation?: string;

  @IsUrl()
  @IsOptional()
  changelog?: string;

  @IsString()
  @IsOptional()
  minPlatformVersion?: string;

  @IsString()
  @IsOptional()
  maxPlatformVersion?: string;

  @IsArray()
  @IsOptional()
  dependencies?: Array<{
    name: string;
    version: string;
    optional: boolean;
  }>;

  @IsArray()
  @IsOptional()
  capabilities?: string[];

  @IsArray()
  @IsOptional()
  supportedLanguages?: string[];

  @IsArray()
  @IsOptional()
  requiredPermissions?: string[];

  @IsObject()
  @IsOptional()
  resourceRequirements?: {
    cpu: string;
    memory: string;
    storage: string;
    gpu?: boolean;
  };
}

export class TemplateConfigurationDto {
  @IsObject()
  @IsOptional()
  schema?: Record<string, any>;

  @IsObject()
  @IsOptional()
  defaults?: Record<string, any>;

  @IsObject()
  @IsOptional()
  validation?: Record<string, any>;

  @IsObject()
  @IsOptional()
  uiSchema?: Record<string, any>;

  @IsArray()
  @IsOptional()
  secrets?: string[];

  @IsObject()
  @IsOptional()
  environmentVariables?: Record<string, string>;
}

export class TemplateManifestDto {
  @IsString()
  entryPoint: string;

  @IsEnum(['node', 'python', 'wasm', 'container'])
  runtime: 'node' | 'python' | 'wasm' | 'container';

  @IsString()
  version: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  files: Array<{
    path: string;
    size: number;
    checksum: string;
    type: 'code' | 'config' | 'asset' | 'model';
  }>;

  @IsArray()
  @IsOptional()
  apis?: Array<{
    name: string;
    endpoint: string;
    method: string;
    description: string;
    inputSchema: Record<string, any>;
    outputSchema: Record<string, any>;
  }>;

  @IsArray()
  @IsOptional()
  events?: Array<{
    name: string;
    description: string;
    payloadSchema: Record<string, any>;
  }>;

  @IsArray()
  @IsOptional()
  schedules?: Array<{
    name: string;
    cron: string;
    timezone: string;
    enabled: boolean;
  }>;

  @IsArray()
  @IsOptional()
  webhooks?: Array<{
    name: string;
    url: string;
    events: string[];
    secret: string;
  }>;
}

export class TemplateBrandingDto {
  @IsUrl()
  @IsOptional()
  icon?: string;

  @IsUrl()
  @IsOptional()
  banner?: string;

  @IsArray()
  @IsOptional()
  screenshots?: string[];

  @IsUrl()
  @IsOptional()
  videoUrl?: string;

  @IsObject()
  @IsOptional()
  colorScheme?: {
    primary: string;
    secondary: string;
    accent: string;
  };
}

export class TemplateSupportDto {
  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  slack?: string;

  @IsString()
  @IsOptional()
  discord?: string;

  @IsUrl()
  @IsOptional()
  documentationUrl?: string;

  @IsUrl()
  @IsOptional()
  issueTrackerUrl?: string;

  @IsObject()
  @IsOptional()
  sla?: {
    responseTime: string;
    resolutionTime: string;
    availability: string;
  };
}

export class TemplateComplianceDto {
  @IsArray()
  @IsOptional()
  certifications?: string[];

  @IsBoolean()
  @IsOptional()
  dataProcessingAgreement?: boolean;

  @IsBoolean()
  @IsOptional()
  gdprCompliant?: boolean;

  @IsBoolean()
  @IsOptional()
  soc2Compliant?: boolean;

  @IsBoolean()
  @IsOptional()
  hipaaCompliant?: boolean;

  @IsBoolean()
  @IsOptional()
  iso27001Compliant?: boolean;

  @IsArray()
  @IsOptional()
  dataResidency?: string[];

  @IsBoolean()
  @IsOptional()
  encryptionAtRest?: boolean;

  @IsBoolean()
  @IsOptional()
  encryptionInTransit?: boolean;
}

export class TemplateSeoDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsOptional()
  keywords?: string[];

  @IsUrl()
  @IsOptional()
  ogImage?: string;
}

export class CreateTemplateDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Length(1, 100)
  slug: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  longDescription?: string;

  @IsEnum(AgentCategory)
  category: AgentCategory;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateMetadataDto)
  @IsOptional()
  metadata?: TemplateMetadataDto;

  @IsEnum(AgentPricingModel)
  @IsOptional()
  pricingModel?: AgentPricingModel;

  @IsNumber()
  @Min(0)
  @IsOptional()
  price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  subscriptionPrice?: number;

  @IsArray()
  @IsOptional()
  pricingTiers?: Array<{
    name: string;
    price: number;
    features: string[];
    usageLimits: Record<string, number>;
  }>;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateConfigurationDto)
  @IsOptional()
  configuration?: TemplateConfigurationDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateManifestDto)
  manifest: TemplateManifestDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateBrandingDto)
  @IsOptional()
  branding?: TemplateBrandingDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateSupportDto)
  @IsOptional()
  support?: TemplateSupportDto;

  @IsEnum(AgentVisibility)
  @IsOptional()
  visibility?: AgentVisibility;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateComplianceDto)
  @IsOptional()
  compliance?: TemplateComplianceDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TemplateSeoDto)
  @IsOptional()
  seo?: TemplateSeoDto;
}