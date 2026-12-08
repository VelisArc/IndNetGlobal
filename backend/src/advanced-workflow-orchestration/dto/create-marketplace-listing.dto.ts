import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
  IsArray,
  IsUrl,
  Length,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { MarketplaceListingType, MarketplaceListingStatus, PricingModel } from '../entities/workflow-marketplace.entity';

export class MarketplaceScreenshotDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsString()
  caption?: string;

  @IsNumber()
  order: number;
}

export class MarketplaceRequirementsDto {
  @IsOptional()
  @IsString()
  minimumVersion?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredModules?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredIntegrations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  compatibleEnvironments?: string[];
}

export class MarketplacePricingDto {
  @IsString()
  currency: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  oneTimePrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  subscriptionPrice?: number;

  @IsOptional()
  @IsString()
  subscriptionInterval?: 'monthly' | 'yearly';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  usagePricePerExecution?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  tiers?: PricingTierDto[];

  @IsOptional()
  @IsObject()
  freeTierLimits?: Record<string, number>;
}

export class PricingTierDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  price: number;

  @IsOptional()
  @IsString()
  interval?: 'monthly' | 'yearly';

  @IsArray()
  @IsString({ each: true })
  features: string[];

  @IsObject()
  limits: Record<string, number>;
}

export class MarketplaceLicenseDto {
  @IsString()
  type: 'MIT' | 'Apache-2.0' | 'GPL-3.0' | 'BSD-3-Clause' | 'Proprietary' | 'Custom';

  @IsOptional()
  @IsString()
  customText?: string;

  @IsOptional()
  @IsUrl()
  url?: string;

  @IsBoolean()
  allowsCommercialUse: boolean;

  @IsBoolean()
  allowsModification: boolean;

  @IsBoolean()
  allowsDistribution: boolean;

  @IsBoolean()
  requiresAttribution: boolean;
}

export class MarketplaceMetadataDto {
  @IsOptional()
  @IsString()
  estimatedSetupTime?: string;

  @IsOptional()
  @IsString()
  difficulty?: 'beginner' | 'intermediate' | 'advanced';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  useCases?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  industries?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  integrations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedVersions?: string[];
}

export class CreateMarketplaceListingDto {
  @IsUUID()
  templateId: string;

  @IsOptional()
  @IsEnum(MarketplaceListingType)
  listingType?: MarketplaceListingType = MarketplaceListingType.TEMPLATE;

  @IsString()
  @Length(1, 255)
  title: string;

  @IsString()
  @Length(1, 500)
  shortDescription: string;

  @IsString()
  longDescription: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MarketplaceScreenshotDto)
  screenshots?: MarketplaceScreenshotDto[];

  @IsOptional()
  @IsUrl()
  videoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categories?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceRequirementsDto)
  requirements?: MarketplaceRequirementsDto;

  @IsOptional()
  @IsEnum(PricingModel)
  pricingModel?: PricingModel = PricingModel.FREE;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplacePricingDto)
  pricing?: MarketplacePricingDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceLicenseDto)
  license?: MarketplaceLicenseDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceMetadataDto)
  metadata?: MarketplaceMetadataDto;
}

export class UpdateMarketplaceListingDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  shortDescription?: string;

  @IsOptional()
  @IsString()
  longDescription?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MarketplaceScreenshotDto)
  screenshots?: MarketplaceScreenshotDto[];

  @IsOptional()
  @IsUrl()
  videoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categories?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceRequirementsDto)
  requirements?: MarketplaceRequirementsDto;

  @IsOptional()
  @IsEnum(PricingModel)
  pricingModel?: PricingModel;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplacePricingDto)
  pricing?: MarketplacePricingDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceLicenseDto)
  license?: MarketplaceLicenseDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MarketplaceMetadataDto)
  metadata?: MarketplaceMetadataDto;

  @IsOptional()
  @IsEnum(MarketplaceListingStatus)
  status?: MarketplaceListingStatus;
}

export class MarketplaceQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(MarketplaceListingType)
  listingType?: MarketplaceListingType;

  @IsOptional()
  @IsEnum(MarketplaceListingStatus)
  status?: MarketplaceListingStatus;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  categories?: string[];

  @IsOptional()
  @IsEnum(PricingModel)
  pricingModel?: PricingModel;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isOfficial?: boolean;

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  @Type(() => Number)
  minRating?: number;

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
  sortBy?: 'createdAt' | 'updatedAt' | 'title' | 'viewCount' | 'downloadCount' | 'installCount' | 'averageRating' | 'reviewCount' | 'publishedAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class InstallMarketplaceListingDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsOptional()
  @IsObject()
  installationConfig?: Record<string, any>;

  @IsOptional()
  @IsString()
  subscriptionTier?: string;

  @IsOptional()
  @IsString()
  paymentMethodId?: string;
}

export class MarketplaceReviewDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @Length(1, 255)
  title: string;

  @IsString()
  content: string;

  @IsString()
  version: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pros?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cons?: string[];
}

export class MarketplaceCollectionDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsUUID('4', { each: true })
  listingIds: string[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean = true;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}