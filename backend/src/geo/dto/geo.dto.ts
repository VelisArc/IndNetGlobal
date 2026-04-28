import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateGeoListingDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  listing_type: string;

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsString()
  @IsNotEmpty()
  district: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  pin_code: string;

  price: number;
  area_sqft: number;

  @IsString()
  @IsNotEmpty()
  price_unit: string;

  @IsString()
  @IsNotEmpty()
  usage_type: string;

  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;
}

export class UpdateGeoListingDto {
  @IsOptional()
  @IsString()
  availability?: string;

  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;

  @IsOptional()
  price?: number;
}
