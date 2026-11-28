import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ArticleType,
  ArticleVisibility,
} from '../entities/article.entity';

export class KnowledgeListQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit = 25;

  @IsOptional() @IsString() @MaxLength(200)
  search?: string;

  @IsOptional() @IsEnum(ArticleType)
  type?: ArticleType;

  @IsOptional() @IsUUID()
  category_id?: string;
}

abstract class KnowledgeMetadataDto {
  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}

export class CreateCategoryDto extends KnowledgeMetadataDto {
  @IsString() @MaxLength(255)
  name: string;

  @IsOptional() @IsString() @MaxLength(100)
  slug?: string;

  @IsOptional() @IsString() @MaxLength(10000)
  description?: string;

  @IsOptional() @IsString() @MaxLength(100)
  icon?: string;

  @IsOptional() @IsString() @MaxLength(7)
  color?: string;

  @IsOptional() @IsUUID()
  parent_category_id?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sort_order?: number;

  @IsOptional() @IsBoolean()
  is_active?: boolean;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

export class CreateArticleDto extends KnowledgeMetadataDto {
  @IsString() @MaxLength(255)
  title: string;

  @IsOptional() @IsString() @MaxLength(100)
  slug?: string;

  @IsOptional() @IsString() @MaxLength(10000)
  excerpt?: string;

  @IsOptional() @IsString() @MaxLength(200000)
  content?: string;

  @IsOptional() @IsEnum(ArticleType)
  type?: ArticleType;

  @IsOptional() @IsEnum(ArticleVisibility)
  visibility?: ArticleVisibility;

  @IsOptional() @IsUUID()
  category_id?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true })
  tags?: string[];

  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true })
  keywords?: string[];

  @IsOptional() @IsBoolean()
  allow_comments?: boolean;

  @IsOptional() @IsObject()
  custom_fields?: Record<string, unknown>;
}

export class UpdateArticleDto extends PartialType(CreateArticleDto) {
  @IsOptional() @IsString() @MaxLength(2000)
  change_summary?: string;
}
