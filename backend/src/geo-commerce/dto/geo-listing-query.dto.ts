import {
  IsOptional,
  IsEnum,
  IsNumber,
  IsInt,
  IsString,
  IsBoolean,
  IsUUID,
  IsArray,
  IsDateString,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  GeoListingType,
  GeoTransactionType,
  GeoZoneType,
  GeoListingStatus,
} from '../entities/geo-listing.entity';

export class GeoListingQueryDto {
  @IsOptional()
  @IsUUID()
  organization_id?: string;

  @IsOptional()
  @IsEnum(GeoListingType)
  listing_type?: GeoListingType;

  @IsOptional()
  @IsEnum(GeoTransactionType)
  transaction_type?: GeoTransactionType;

  @IsOptional()
  @IsEnum(GeoZoneType)
  zone_type?: GeoZoneType;

  @IsOptional()
  @IsEnum(GeoListingStatus)
  status?: GeoListingStatus;

  @IsOptional()
  @IsString()
  @Max(100)
  city?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  state?: string;

  @IsOptional()
  @IsString()
  @Max(20)
  pincode?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  district?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_price_per_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_price_per_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_monthly_rent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_monthly_rent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_area_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_area_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_area_acres?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_area_acres?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_built_up_area_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_built_up_area_sqft?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @IsOptional()
  @IsBoolean()
  has_parking?: boolean;

  @IsOptional()
  @IsBoolean()
  has_lift?: boolean;

  @IsOptional()
  @IsBoolean()
  has_security?: boolean;

  @IsOptional()
  @IsBoolean()
  has_fire_safety?: boolean;

  @IsOptional()
  @IsBoolean()
  has_cctv?: boolean;

  @IsOptional()
  @IsBoolean()
  has_backup_power?: boolean;

  @IsOptional()
  @IsBoolean()
  has_power_connection?: boolean;

  @IsOptional()
  @IsBoolean()
  has_water_connection?: boolean;

  @IsOptional()
  @IsBoolean()
  has_drainage?: boolean;

  @IsOptional()
  @IsBoolean()
  is_corner_plot?: boolean;

  @IsOptional()
  @IsBoolean()
  is_rera_registered?: boolean;

  @IsOptional()
  @IsBoolean()
  has_clear_title?: boolean;

  @IsOptional()
  @IsBoolean()
  is_freehold?: boolean;

  @IsOptional()
  @IsBoolean()
  is_leasehold?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_number_of_floors?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_number_of_floors?: number;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  radius_km?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sort_by?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  page_size?: number;

  @IsOptional()
  @IsDateString()
  created_after?: string;

  @IsOptional()
  @IsDateString()
  created_before?: string;

  @IsOptional()
  @IsDateString()
  published_after?: string;

  @IsOptional()
  @IsDateString()
  published_before?: string;

  @IsOptional()
  @IsBoolean()
  only_verified?: boolean;

  @IsOptional()
  @IsBoolean()
  only_featured?: boolean;

  @IsOptional()
  @IsBoolean()
  include_inactive?: boolean;
}