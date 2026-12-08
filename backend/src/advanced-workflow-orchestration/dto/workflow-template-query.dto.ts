import {
  IsOptional,
  IsEnum,
  IsString,
  IsArray,
  IsNumber,
  IsUUID,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { WorkflowTemplateCategory, WorkflowTemplateStatus, WorkflowTemplateVisibility } from '../entities/workflow-template.entity';

export class WorkflowTemplateQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(WorkflowTemplateCategory)
  category?: WorkflowTemplateCategory;

  @IsOptional()
  @IsEnum(WorkflowTemplateStatus)
  status?: WorkflowTemplateStatus;

  @IsOptional()
  @IsEnum(WorkflowTemplateVisibility)
  visibility?: WorkflowTemplateVisibility;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  tags?: string[];

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'usageCount' | 'averageRating' | 'publishedAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';

  @IsOptional()
  @IsBoolean()
  includeDefinition?: boolean;

  @IsOptional()
  @IsBoolean()
  includeReviews?: boolean;
}

export class WorkflowTemplateVersionQueryDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'version' | 'createdAt' | 'changeType';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class WorkflowTemplateReviewDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  comment: string;
}