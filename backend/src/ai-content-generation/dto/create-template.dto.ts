import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { TemplateCategory } from '../entities/content-template.entity';

export class CreateTemplateDto {
  @IsString()
  @IsNotEmpty()
  key: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(TemplateCategory)
  category: TemplateCategory;

  @IsString()
  @IsNotEmpty()
  promptTemplate: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  variables?: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'select' | 'multiselect' | 'file' | 'url';
    label: string;
    description: string;
    required: boolean;
    defaultValue: unknown;
    options?: Array<{ label: string; value: unknown }>;
    validation?: Record<string, unknown>;
    example?: string;
  }>;

  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @IsOptional()
  @IsObject()
  configuration?: {
    temperature: number;
    maxTokens: number;
    topP: number;
    model: string | null;
    responseFormat: 'text' | 'json' | 'markdown' | 'html';
  };

  @IsOptional()
  @IsObject()
  seo?: {
    enabled: boolean;
    targetKeywords: string[];
    keywordDensity: number;
    metaDescription: boolean;
    headingStructure: boolean;
    internalLinks: Array<{ anchor: string; url: string }>;
    externalLinks: Array<{ anchor: string; url: string }>;
    schemaMarkup?: Record<string, unknown>;
  };
}