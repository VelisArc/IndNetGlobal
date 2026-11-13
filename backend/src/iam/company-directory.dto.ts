import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CompanyDirectoryDto {
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsString() @MaxLength(100) type?: string;
  @IsOptional() @IsString() @MaxLength(100) country?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional()
  @IsIn([
    'verified',
    'unverified',
    'pending',
    'rejected',
    'expired',
    'under_review',
  ])
  verification?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  min_rating?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1700)
  @Max(2100)
  founded_before?: number;
  @IsOptional()
  @IsIn(['<50', '50-200', '200-500', '500-1000', '1000_plus'])
  employees?: string;
  @IsOptional()
  @IsIn(['<1_cr', '1-10_cr', '10-50_cr', '50-100_cr', '100_cr_plus'])
  revenue?: string;
  @IsOptional() @IsString() @MaxLength(100) certification?: string;
  @IsOptional() @IsIn(['true', 'false']) has_products?: string;
  @IsOptional() @IsIn(['true', 'false']) offers_logistics?: string;
  @IsOptional() @IsIn(['name', 'newest', 'oldest', 'rating']) sort?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit?: number;
}
