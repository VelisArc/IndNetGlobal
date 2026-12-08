import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsUUID,
  Min,
  Max,
  IsUrl,
  IsDateString,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  MarketplaceItemType,
  MarketplaceItemStatus,
  LicenseType,
  ReviewStatus,
} from '../entities/ai-agent-marketplace.entity';

export class CreateMarketplaceItemDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  longDescription?: string;

  @IsEnum(MarketplaceItemType)
  type: MarketplaceItemType;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exampleInput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exampleOutput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  compatibility?: Record<string, any>;

  @IsOptional()
  @IsEnum(LicenseType)
  licenseType?: LicenseType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  subscriptionPriceMonthly?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  subscriptionPriceYearly?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  pricingTiers?: PricingTierDto[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsUrl()
  iconUrl?: string;

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  screenshotUrls?: string[];

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  videoUrls?: string[];

  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @IsOptional()
  @IsUrl()
  sourceUrl?: string;

  @IsOptional()
  @IsUrl()
  changelogUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  allowReviews?: boolean;

  @IsOptional()
  @IsBoolean()
  allowForking?: boolean;
}

export class UpdateMarketplaceItemDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  longDescription?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exampleInput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exampleOutput?: Record<string, any>;

  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  compatibility?: Record<string, any>;

  @IsOptional()
  @IsEnum(LicenseType)
  licenseType?: LicenseType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  subscriptionPriceMonthly?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  subscriptionPriceYearly?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PricingTierDto)
  pricingTiers?: PricingTierDto[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsUrl()
  iconUrl?: string;

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  screenshotUrls?: string[];

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  videoUrls?: string[];

  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @IsOptional()
  @IsUrl()
  sourceUrl?: string;

  @IsOptional()
  @IsUrl()
  changelogUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  allowReviews?: boolean;

  @IsOptional()
  @IsBoolean()
  allowForking?: boolean;

  @IsOptional()
  @IsEnum(MarketplaceItemStatus)
  status?: MarketplaceItemStatus;
}

export class PricingTierDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  price: number;

  @IsOptional()
  @IsString()
  billingPeriod?: 'monthly' | 'yearly' | 'one-time';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @IsOptional()
  @IsObject()
  limits?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isPopular?: boolean;
}

export class MarketplaceItemQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(MarketplaceItemType)
  type?: MarketplaceItemType;

  @IsOptional()
  @IsEnum(MarketplaceItemStatus)
  status?: MarketplaceItemStatus;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(LicenseType)
  licenseType?: LicenseType;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minRating?: number;

  @IsOptional()
  @IsString()
  authorId?: string;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'rating' | 'downloadCount' | 'viewCount' | 'price';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}

export class MarketplaceItemResponseDto {
  id: string;
  name: string;
  description: string;
  longDescription: string;
  type: MarketplaceItemType;
  status: MarketplaceItemStatus;
  category: string;
  tags: string[];
  version: string;
  configuration: Record<string, any>;
  schema: Record<string, any>;
  exampleInput: Record<string, any>;
  exampleOutput: Record<string, any>;
  requirements: Record<string, any>;
  compatibility: Record<string, any>;
  licenseType: LicenseType;
  price: number;
  subscriptionPriceMonthly: number;
  subscriptionPriceYearly: number;
  currency: string;
  pricingTiers: PricingTierDto[];
  metadata: Record<string, any>;
  iconUrl: string;
  screenshotUrls: string[];
  videoUrls: string[];
  documentationUrl: string;
  sourceUrl: string;
  changelogUrl: string;
  downloadCount: number;
  installCount: number;
  viewCount: number;
  averageRating: number;
  reviewCount: number;
  favoriteCount: number;
  isPublic: boolean;
  isFeatured: boolean;
  isVerified: boolean;
  allowReviews: boolean;
  allowForking: boolean;
  publishedAt: Date;
  lastUpdatedAt: Date;
  organizationId: string;
  authorId: string;
  reviewerId: string;
  reviewNotes: string;
  reviewedAt: Date;
  moderationFlags: Record<string, any>;
  analytics: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  organization?: any;
  author?: any;
  versions?: MarketplaceVersionResponseDto[];
  reviews?: MarketplaceReviewResponseDto[];
  installations?: MarketplaceInstallationResponseDto[];
  isFavorited?: boolean;
  userInstallation?: MarketplaceInstallationResponseDto;
}

export class MarketplaceVersionResponseDto {
  id: string;
  itemId: string;
  version: string;
  changelog: string;
  configuration: Record<string, any>;
  schema: Record<string, any>;
  compatibility: Record<string, any>;
  isLatest: boolean;
  isStable: boolean;
  deprecatedAt: Date;
  createdAt: Date;
}

export class MarketplaceReviewResponseDto {
  id: string;
  itemId: string;
  userId: string;
  rating: number;
  title: string;
  content: string;
  pros: string[];
  cons: string[];
  metadata: Record<string, any>;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  unhelpfulCount: number;
  moderatorId: string;
  moderationNotes: string;
  moderatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  user?: any;
}

export class CreateReviewDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pros?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cons?: string[];
}

export class UpdateReviewDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pros?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cons?: string[];
}

export class MarketplaceInstallationResponseDto {
  id: string;
  itemId: string;
  organizationId: string;
  userId: string;
  version: string;
  configuration: Record<string, any>;
  customizations: Record<string, any>;
  status: string;
  installedAt: Date;
  lastUsedAt: Date;
  uninstalledAt: Date;
  errorInfo: Record<string, any>;
  usageCount: number;
  totalCost: number;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  item?: MarketplaceItemResponseDto;
}

export class InstallItemDto {
  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsObject()
  customizations?: Record<string, any>;
}

export class MarketplaceCollectionResponseDto {
  id: string;
  name: string;
  description: string;
  iconUrl: string;
  isPublic: boolean;
  organizationId: string;
  userId: string;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  items?: MarketplaceCollectionItemResponseDto[];
  itemCount?: number;
}

export class CreateCollectionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl()
  iconUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateCollectionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl()
  iconUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class MarketplaceCollectionItemResponseDto {
  id: string;
  collectionId: string;
  itemId: string;
  sortOrder: number;
  notes: string;
  createdAt: Date;
  item?: MarketplaceItemResponseDto;
}

export class AddToCollectionDto {
  @IsUUID()
  itemId: string;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class MarketplacePurchaseResponseDto {
  id: string;
  itemId: string;
  organizationId: string;
  userId: string;
  licenseType: LicenseType;
  amount: number;
  currency: string;
  pricingTier: Record<string, any>;
  subscriptionStartsAt: Date;
  subscriptionEndsAt: Date;
  autoRenew: boolean;
  status: string;
  transactionId: string;
  paymentDetails: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  item?: MarketplaceItemResponseDto;
}

export class PurchaseItemDto {
  @IsEnum(LicenseType)
  licenseType: LicenseType;

  @IsOptional()
  @IsObject()
  pricingTier?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @IsOptional()
  @IsObject()
  paymentDetails?: Record<string, any>;
}

export class MarketplaceAnalyticsEventDto {
  @IsString()
  eventType: string;

  @IsOptional()
  @IsUUID()
  itemId?: string;

  @IsOptional()
  @IsObject()
  eventData?: Record<string, any>;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsUrl()
  referrer?: string;
}

export class MarketplaceStatsResponseDto {
  totalItems: number;
  publishedItems: number;
  totalDownloads: number;
  totalInstalls: number;
  totalReviews: number;
  averageRating: number;
  itemsByType: Record<MarketplaceItemType, number>;
  itemsByCategory: Record<string, number>;
  itemsByLicense: Record<LicenseType, number>;
  topItems: MarketplaceItemResponseDto[];
  topCategories: Array<{ category: string; count: number }>;
  recentActivity: MarketplaceAnalyticsEventDto[];
}

export class ModerationActionDto {
  @IsEnum(ReviewStatus)
  status: ReviewStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class BulkModerationDto {
  @IsArray()
  @IsUUID(undefined, { each: true })
  itemIds: string[];

  @IsEnum(MarketplaceItemStatus)
  status: MarketplaceItemStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class FeatureItemDto {
  @IsBoolean()
  featured: boolean;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class VerifyItemDto {
  @IsBoolean()
  verified: boolean;

  @IsOptional()
  @IsString()
  reason?: string;
}