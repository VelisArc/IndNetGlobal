import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MarketplaceListingType, PricingModel } from '../entities/workflow-marketplace.entity';

export class InstallMarketplaceListingDto {
  @IsString()
  listingId: string;

  @IsString()
  organizationId: string;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  autoUpdate?: boolean;
}

export class MarketplaceReviewDto {
  @IsString()
  listingId: string;

  @IsString()
  reviewerId: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  comment: string;

  @IsOptional()
  @IsObject()
  pros?: string[];

  @IsOptional()
  @IsObject()
  cons?: string[];
}

export class MarketplaceCollectionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  listingIds?: string[];
}

export class UpdateMarketplaceCollectionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  listingIds?: string[];
}