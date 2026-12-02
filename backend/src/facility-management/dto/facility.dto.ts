import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { FACILITY_STATUSES, FACILITY_TYPES } from '../entities';
import type { FacilityStatus, FacilityType } from '../entities';

/**
 * Query-string booleans arrive as text. `Boolean('false')` is `true`, so a
 * naive transform silently flips the meaning of `?isHeadquarters=false`.
 */
const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return value;
  });

export class FacilityQueryDto {
  @IsOptional()
  @IsString()
  facilityId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(FACILITY_TYPES, { each: true })
  @Type(() => String)
  type?: FacilityType[];

  @IsOptional()
  @IsIn(FACILITY_STATUSES, { each: true })
  @Type(() => String)
  status?: FacilityStatus[];

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isHeadquarters?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}

export class CreateFacilityDto {
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  code!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(FACILITY_TYPES)
  type?: FacilityType;

  @IsOptional()
  @IsIn(FACILITY_STATUSES)
  status?: FacilityStatus;

  @IsOptional()
  @IsString()
  streetAddress?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  stateProvince?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  @IsUrl({}, { message: 'email must be a valid URL/email' })
  email?: string;

  @IsOptional()
  @IsString()
  siteManager?: string;

  @IsOptional()
  @IsString()
  totalFloorArea?: string;

  @IsOptional()
  @IsString()
  operatingHours?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isHeadquarters?: boolean;
}

export class UpdateFacilityDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(FACILITY_TYPES)
  type?: FacilityType;

  @IsOptional()
  @IsIn(FACILITY_STATUSES)
  status?: FacilityStatus;

  @IsOptional()
  @IsString()
  streetAddress?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  stateProvince?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  siteManager?: string;

  @IsOptional()
  @IsString()
  totalFloorArea?: string;

  @IsOptional()
  @IsString()
  operatingHours?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isHeadquarters?: boolean;
}
