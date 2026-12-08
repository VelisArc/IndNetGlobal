import { IsString, IsNotEmpty, IsOptional, IsEnum, IsNumber, IsArray, ValidateNested, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export enum QualityDimension {
  RELEVANCE = 'relevance',
  CLARITY = 'clarity',
  CONSISTENCY = 'consistency',
  ENGAGEMENT = 'engagement',
  ACCURACY = 'accuracy',
  COMPLETENESS = 'completeness',
  GRAMMAR = 'grammar',
  TONE_MATCH = 'tone_match',
  SEQUENCE = 'sequence',
  VISUAL_HOOK = 'visual_hook',
}

export enum AssessmentCategory {
  SEO = 'seo',
  COPYWRITING = 'copywriting',
  CONTENT_QUALITY = 'content_quality',
  BRAND_COMPLIANCE = 'brand_compliance',
  ENGAGEMENT = 'engagement',
  FACTUAL_ACCURACY = 'factual_accuracy',
  LEGAL_COMPLIANCE = 'legal_compliance',
  ACCESSIBILITY = 'accessibility',
}

export class ContentAssessmentDto {
  @IsString()
  @IsNotEmpty()
  content: string;

  @IsOptional()
  @IsArray()
  @IsEnum(QualityDimension, { each: true })
  dimensions?: QualityDimension[];

  @IsOptional()
  @IsArray()
  @IsEnum(AssessmentCategory, { each: true })
  categories?: AssessmentCategory[];

  @IsOptional()
  @IsString()
  brandGuidelinesUrl?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  additionalContext?: string;
}