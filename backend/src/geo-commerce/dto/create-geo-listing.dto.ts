import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsUUID,
  IsArray,
  ValidateNested,
  IsDateString,
  Min,
  Max,
  IsUrl,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  GeoListingType,
  GeoTransactionType,
  GeoZoneType,
  GeoListingStatus,
} from '../entities/geo-listing.entity';

export class ConnectivityDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  highway_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  railway_station_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  airport_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  metro_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bus_stop_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  port_km?: number;
}

export class ZoningDetailsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissible_use?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  restricted_use?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_far?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_height_meters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  setback_front_meters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  setback_rear_meters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  setback_side_meters?: number;
}

export class SoilReportDto {
  @IsOptional()
  @IsString()
  soil_type?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bearing_capacity_tonnes_sqm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  water_table_depth_meters?: number;

  @IsOptional()
  @IsString()
  seismic_zone?: string;

  @IsOptional()
  @IsString()
  flood_zone?: string;
}

export class EnvironmentalDto {
  @IsOptional()
  @IsBoolean()
  green_building_certified?: boolean;

  @IsOptional()
  @IsString()
  certification_type?: string;

  @IsOptional()
  @IsString()
  energy_rating?: string;

  @IsOptional()
  @IsBoolean()
  water_harvesting?: boolean;

  @IsOptional()
  @IsBoolean()
  solar_installed?: boolean;

  @IsOptional()
  @IsBoolean()
  waste_management?: boolean;
}

export class FinancialsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000)
  expected_roi_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  payback_period_years?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  cap_rate_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gross_yield_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  net_yield_percent?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComparableSaleDto)
  comparable_sales?: ComparableSaleDto[];
}

export class ComparableSaleDto {
  @IsString()
  address: string;

  @IsNumber()
  @Min(0)
  price_per_sqft: number;

  @IsDateString()
  date: string;

  @IsNumber()
  @Min(0)
  area_sqft: number;
}

export class DocumentsDto {
  @IsString()
  type: string;

  @IsString()
  name: string;

  @IsUrl()
  url: string;

  @IsOptional()
  @IsBoolean()
  verified?: boolean;

  @IsOptional()
  @IsDateString()
  verified_at?: string;

  @IsOptional()
  @IsString()
  verified_by?: string;
}

export class VirtualTourDto {
  @IsOptional()
  @IsBoolean()
  has_3d_tour?: boolean;

  @IsOptional()
  @IsUrl()
  tour_url?: string;

  @IsOptional()
  @IsBoolean()
  has_drone_video?: boolean;

  @IsOptional()
  @IsUrl()
  drone_video_url?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FloorPlanDto)
  floor_plans?: FloorPlanDto[];
}

export class FloorPlanDto {
  @IsString()
  name: string;

  @IsUrl()
  url: string;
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
  keywords?: string[];

  @IsOptional()
  @IsUrl()
  canonical_url?: string;
}

export class CreateGeoListingDto {
  @IsUUID()
  organization_id: string;

  @IsEnum(GeoListingType)
  listing_type: GeoListingType;

  @IsEnum(GeoTransactionType)
  transaction_type: GeoTransactionType;

  @IsOptional()
  @IsEnum(GeoZoneType)
  zone_type?: GeoZoneType;

  @IsOptional()
  @IsEnum(GeoListingStatus)
  status?: GeoListingStatus;

  @IsString()
  @Min(1)
  @Max(200)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  plot_number?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  survey_number?: string;

  @IsOptional()
  @IsString()
  @Max(200)
  address_line_1?: string;

  @IsOptional()
  @IsString()
  @Max(200)
  address_line_2?: string;

  @IsString()
  @Max(100)
  city: string;

  @IsString()
  @Max(100)
  state: string;

  @IsOptional()
  @IsString()
  @Max(20)
  pincode?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  district?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  taluk?: string;

  @IsOptional()
  @IsString()
  @Max(100)
  village?: string;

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

  @IsNumber()
  @Min(0)
  area_sqft: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  area_acres?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  area_hectares?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  built_up_area_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  carpet_area_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floor_area_ratio?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ground_coverage_percent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price_per_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price_per_acre?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthly_rent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthly_rent_per_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lease_term_years?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lock_in_period_months?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  escalation_percent_per_year?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  security_deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maintenance_charges_per_sqft?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  property_tax_per_year?: number;

  @IsOptional()
  @IsString()
  @Max(20)
  ownership_type?: string;

  @IsOptional()
  @IsBoolean()
  is_freehold?: boolean;

  @IsOptional()
  @IsBoolean()
  is_leasehold?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  leasehold_years_remaining?: number;

  @IsOptional()
  @IsBoolean()
  has_clear_title?: boolean;

  @IsOptional()
  @IsBoolean()
  is_mortgaged?: boolean;

  @IsOptional()
  @IsString()
  encumbrances?: string;

  @IsOptional()
  @IsBoolean()
  has_occupancy_certificate?: boolean;

  @IsOptional()
  @IsBoolean()
  has_completion_certificate?: boolean;

  @IsOptional()
  @IsBoolean()
  has_fire_noc?: boolean;

  @IsOptional()
  @IsBoolean()
  has_environmental_clearance?: boolean;

  @IsOptional()
  @IsBoolean()
  has_building_plan_approval?: boolean;

  @IsOptional()
  @IsBoolean()
  is_rera_registered?: boolean;

  @IsOptional()
  @IsString()
  @Max(50)
  rera_registration_number?: string;

  @IsOptional()
  @IsBoolean()
  has_power_connection?: boolean;

  @IsOptional()
  @IsString()
  @Max(50)
  power_load_kva?: string;

  @IsOptional()
  @IsBoolean()
  has_water_connection?: boolean;

  @IsOptional()
  @IsBoolean()
  has_drainage?: boolean;

  @IsOptional()
  @IsBoolean()
  has_effluent_treatment?: boolean;

  @IsOptional()
  @IsBoolean()
  has_road_access?: boolean;

  @IsOptional()
  @IsString()
  @Max(50)
  road_width_feet?: string;

  @IsOptional()
  @IsBoolean()
  is_corner_plot?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  number_of_floors?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  floor_number?: number;

  @IsOptional()
  @IsBoolean()
  has_lift?: boolean;

  @IsOptional()
  @IsBoolean()
  has_parking?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  parking_spaces?: number;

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
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  nearby_landmarks?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ConnectivityDto)
  connectivity?: ConnectivityDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ZoningDetailsDto)
  zoning_details?: ZoningDetailsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SoilReportDto)
  soil_report?: SoilReportDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => EnvironmentalDto)
  environmental?: EnvironmentalDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => FinancialsDto)
  financials?: FinancialsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentsDto)
  documents?: DocumentsDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => VirtualTourDto)
  virtual_tour?: VirtualTourDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SeoDto)
  seo?: SeoDto;

  @IsOptional()
  @IsDateString()
  expires_at?: string;
}