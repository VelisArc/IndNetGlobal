import {
  IsString,
  IsOptional,
  IsNumber,
  IsArray,
  IsObject,
  ValidateNested,
  IsEnum,
  Min,
  Max,
  Length,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReviewStatus } from '../entities/ai-agent-review.entity';

export class ReviewRatingsDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  functionality: number;

  @IsNumber()
  @Min(1)
  @Max(5)
  easeOfUse: number;

  @IsNumber()
  @Min(1)
  @Max(5)
  performance: number;

  @IsNumber()
  @Min(1)
  @Max(5)
  documentation: number;

  @IsNumber()
  @Min(1)
  @Max(5)
  support: number;

  @IsNumber()
  @Min(1)
  @Max(5)
  valueForMoney: number;
}

export class ReviewContextDto {
  @IsString()
  version: string;

  @IsString()
  useCase: string;

  @IsEnum(['development', 'staging', 'production'])
  environment: 'development' | 'staging' | 'production';

  @IsString()
  duration: string;

  @IsNumber()
  @Min(1)
  teamSize: number;
}

export class CreateReviewDto {
  @IsUUID()
  templateId: string;

  @IsUUID()
  @IsOptional()
  installationId?: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @Length(1, 200)
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  pros?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  cons?: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => ReviewRatingsDto)
  @IsOptional()
  ratings?: ReviewRatingsDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ReviewContextDto)
  @IsOptional()
  context?: ReviewContextDto;
}

export class UpdateReviewDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  @IsOptional()
  rating?: number;

  @IsString()
  @Length(1, 200)
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  pros?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  cons?: string[];

  @IsObject()
  @ValidateNested()
  @Type(() => ReviewRatingsDto)
  @IsOptional()
  ratings?: ReviewRatingsDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ReviewContextDto)
  @IsOptional()
  context?: ReviewContextDto;
}

export class ModerateReviewDto {
  @IsEnum(ReviewStatus)
  status: ReviewStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class RespondToReviewDto {
  @IsString()
  content: string;
}

export class VoteReviewDto {
  @IsEnum(['helpful', 'unhelpful'])
  vote: 'helpful' | 'unhelpful';
}

export class ReportReviewDto {
  @IsArray()
  @IsString({ each: true })
  reasons: string[];
}