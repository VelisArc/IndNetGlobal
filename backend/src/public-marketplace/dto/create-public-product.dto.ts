import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
  Max,
  IsUrl,
  IsBoolean,
  IsInt,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PublicListingStatus,
  PublicProductType,
} from '../entities/public-product.entity';

export class ProductImageDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsString()
  alt?: string;

  @IsBoolean()
  is_primary: boolean;

  @IsInt()
  @Min(0)
  sort_order: number;

  @IsOptional()
  @IsEnum(['image', 'video', '3d', 'ar'])
  type?: 'image' | 'video' | '3d' | 'ar';
}

export class ProductVideoDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsUrl()
  thumbnail?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  duration?: number;

  @IsEnum(['youtube', 'vimeo', 'self_hosted'])
  provider: 'youtube' | 'vimeo' | 'self_hosted';
}

export class ProductDocumentDto {
  @IsString()
  name: string;

  @IsUrl()
  url: string;

  @IsEnum(['datasheet', 'manual', 'certificate', 'warranty', 'brochure', 'other'])
  type: 'datasheet' | 'manual' | 'certificate' | 'warranty' | 'brochure' | 'other';
}

export class ShippingDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  weight_kg?: number;

  @IsOptional()
  @IsObject()
  dimensions_cm?: { l: number; w: number; h: number };

  @IsOptional()
  @IsString()
  shipping_class?: string;

  @IsOptional()
  @IsBoolean()
  free_shipping?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  shipping_cost?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  estimated_delivery_days?: number;

  @IsOptional()
  @IsString()
  ships_from?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  restricted_countries?: string[];

  @IsOptional()
  @IsBoolean()
  hazmat?: boolean;
}

export class WarehouseLocationDto {
  @IsString()
  location_id: string;

  @IsInt()
  @Min(0)
  quantity: number;
}

export class SkuVariantDto {
  @IsString()
  sku: string;

  @IsObject()
  attributes: Record<string, string>;

  @IsNumber()
  @Min(0)
  price: number;

  @IsInt()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  images?: string[];
}

export class InventoryDto {
  @IsOptional()
  @IsBoolean()
  track_inventory?: boolean;

  @IsOptional()
  @IsBoolean()
  allow_backorders?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  low_stock_threshold?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WarehouseLocationDto)
  warehouse_locations?: WarehouseLocationDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SkuVariantDto)
  sku_variants?: SkuVariantDto[];
}

export class SeoDto {
  @IsOptional()
  @IsString()
  meta_title?: string;

  @IsOptional()
  @IsString()
  meta_description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  meta_keywords?: string[];

  @IsOptional()
  @IsUrl()
  canonical_url?: string;

  @IsOptional()
  @IsObject()
  structured_data?: any;
}

export class SocialDto {
  @IsOptional()
  @IsString()
  og_title?: string;

  @IsOptional()
  @IsString()
  og_description?: string;

  @IsOptional()
  @IsUrl()
  og_image?: string;

  @IsOptional()
  @IsString()
  twitter_card?: string;

  @IsOptional()
  @IsString()
  twitter_title?: string;

  @IsOptional()
  @IsString()
  twitter_description?: string;

  @IsOptional()
  @IsUrl()
  twitter_image?: string;
}

export class PromotionDto {
  @IsString()
  id: string;

  @IsString()
  name: string;

  @IsEnum(['discount', 'bogo', 'bundle', 'free_shipping', 'gift'])
  type: 'discount' | 'bogo' | 'bundle' | 'free_shipping' | 'gift';

  @IsNumber()
  @Min(0)
  value: number;

  @IsString()
  starts_at: string;

  @IsString()
  ends_at: string;

  @IsOptional()
  @IsObject()
  conditions?: any;
}

export class WarrantyDto {
  @IsEnum(['manufacturer', 'seller', 'extended', 'none'])
  type: 'manufacturer' | 'seller' | 'extended' | 'none';

  @IsOptional()
  @IsInt()
  @Min(0)
  duration_months?: number;

  @IsOptional()
  @IsString()
  coverage?: string;

  @IsOptional()
  @IsUrl()
  terms_url?: string;
}

export class ReturnsDto {
  @IsBoolean()
  accepted: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  days?: number;

  @IsOptional()
  @IsString()
  conditions?: string;

  @IsOptional()
  @IsEnum(['buyer', 'seller', 'split'])
  return_shipping_paid_by?: 'buyer' | 'seller' | 'split';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  restocking_fee_percent?: number;
}

export class AttributeDto {
  @IsString()
  name: string;

  @IsString()
  value: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  group?: string;
}

export class SaleBadgeDto {
  @IsString()
  text: string;

  @IsString()
  color: string;

  @IsEnum(['percentage', 'fixed', 'badge_only'])
  type: 'percentage' | 'fixed' | 'badge_only';
}

export class CreatePublicProductDto {
  @IsUUID()
  organization_id: string;

  @IsOptional()
  @IsUUID()
  category_id?: string;

  @IsOptional()
  @IsUUID()
  brand_id?: string;

  @IsOptional()
  @IsUUID()
  internal_product_id?: string;

  @IsOptional()
  @IsEnum(PublicListingStatus)
  status?: PublicListingStatus;

  @IsEnum(PublicProductType)
  product_type: PublicProductType;

  @IsString()
  @Min(1)
  @Max(200)
  name: string;

  @IsOptional()
  @IsString()
  @Max(250)
  slug?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  sku?: string;

  @IsOptional()
  @IsString()
  short_description?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  html_description?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttributeDto)
  attributes?: AttributeDto[];

  @IsNumber()
  @Min(0)
  price: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  compare_at_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cost_price?: number;

  @IsOptional()
  @IsString()
  @Max(3)
  currency?: string;

  @IsOptional()
  @IsBoolean()
  tax_inclusive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tax_rate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images?: ProductImageDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVideoDto)
  videos?: ProductVideoDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductDocumentDto)
  documents?: ProductDocumentDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ShippingDto)
  shipping?: ShippingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => InventoryDto)
  inventory?: InventoryDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SeoDto)
  seo?: SeoDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SocialDto)
  social?: SocialDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionDto)
  promotions?: PromotionDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => WarrantyDto)
  warranty?: WarrantyDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ReturnsDto)
  returns?: ReturnsDto;

  @IsOptional()
  @IsBoolean()
  is_featured?: boolean;

  @IsOptional()
  @IsBoolean()
  is_bestseller?: boolean;

  @IsOptional()
  @IsBoolean()
  is_new_arrival?: boolean;

  @IsOptional()
  @IsDateString()
  sale_starts_at?: string;

  @IsOptional()
  @IsDateString()
  sale_ends_at?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SaleBadgeDto)
  sale_badge?: SaleBadgeDto;
}
