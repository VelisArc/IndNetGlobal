import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsObject,
  IsNumber,
  ValidateNested,
  MaxLength,
  IsArray,
  ArrayNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ContentType, ContentGenerationStatus } from '../entities/ai-content-generation.entity';

export class CreateBrandVoiceDto {
  @IsOptional()
  @IsEnum(['professional', 'casual', 'friendly', 'authoritative', 'conversational', 'custom'])
  tone?: 'professional' | 'casual' | 'friendly' | 'authoritative' | 'conversational' | 'custom';

  @IsOptional()
  @IsEnum(['concise', 'detailed', 'persuasive', 'informative', 'creative', 'technical'])
  style?: 'concise' | 'detailed' | 'persuasive' | 'informative' | 'creative' | 'technical';

  @IsOptional()
  @IsEnum(['simple', 'moderate', 'sophisticated', 'industry_specific'])
  vocabulary?: 'simple' | 'moderate' | 'sophisticated' | 'industry_specific';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  personality?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  doNotUse?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mustUse?: string[];
}

export class CreateGuardrailsDto {
  @IsOptional()
  @IsNumber()
  toxicityThreshold?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  bannedTopics?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  bannedWords?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredDisclaimers?: string[];
}

export class CreateSeoDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetKeywords?: string[];

  @IsOptional()
  @IsNumber()
  keywordDensity?: number;
}

export class CreateContentGenerationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsEnum(ContentType)
  type: ContentType;

  @IsEnum(ContentGenerationStatus)
  status?: ContentGenerationStatus = ContentGenerationStatus.DRAFT;

  @IsObject()
  configuration: {
    model: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    systemPrompt?: string;
    responseFormat?: 'text' | 'json' | 'markdown' | 'html';
  };

  @IsOptional()
  @IsObject()
  brandVoice?: {
    tone?: 'professional' | 'casual' | 'friendly' | 'authoritative' | 'conversational' | 'custom';
    style?: 'concise' | 'detailed' | 'persuasive' | 'informative' | 'creative' | 'technical';
    vocabulary?: 'simple' | 'moderate' | 'sophisticated' | 'industry_specific';
    personality?: string[];
    doNotUse?: string[];
    mustUse?: string[];
    examples?: Array<{ context: string; good: string; bad: string }>;
  };

  @IsOptional()
  @IsObject()
  guardrails?: {
    contentFilter?: boolean;
    piiDetection?: boolean;
    toxicityThreshold?: number;
    bannedTopics?: string[];
    bannedWords?: string[];
    requiredDisclaimers?: string[];
    factChecking?: boolean;
    citationRequired?: boolean;
    maxLength?: number;
    minLength?: number;
  };

  @IsOptional()
  @IsObject()
  seo?: {
    enabled?: boolean;
    targetKeywords?: string[];
    keywordDensity?: number;
    metaDescription?: boolean;
    headingStructure?: boolean;
    internalLinks?: Array<{ anchor: string; url: string }>;
    externalLinks?: Array<{ anchor: string; url: string }>;
    schemaMarkup?: Record<string, unknown>;
  };

  @IsOptional()
  @IsObject()
  localization?: {
    sourceLanguage?: string;
    targetLanguages?: string[];
    translateAutomatically?: boolean;
    preserveFormatting?: boolean;
    glossary?: Array<{ term: string; translations: Record<string, string> }>;
  };

  @IsOptional()
  @IsObject()
  workflow?: {
    requiresReview?: boolean;
    reviewers?: Array<{ userId: string; role: string; order: number }>;
    approvalThreshold?: number;
    autoPublish?: boolean;
    publishChannels?: string[];
    scheduling?: { enabled: boolean; timezone: string; defaultTime: string };
  };

  @IsOptional()
  @IsObject()
  integrations?: {
    cms?: Array<{ type: string; config: Record<string, unknown> }>;
    social?: Array<{ platform: string; config: Record<string, unknown> }>;
    email?: Array<{ provider: string; config: Record<string, unknown> }>;
    webhooks?: Array<{ url: string; events: string[]; secret: string }>;
  };
}