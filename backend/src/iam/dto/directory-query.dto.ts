import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Bound public discovery queries before they reach wildcard/product lookups. */
export class DirectoryQueryDto {
  @IsOptional() @IsString() @MaxLength(160) @Transform(trim) q?: string;
  @IsOptional() @IsString() @MaxLength(80) @Transform(trim) type?: string;
  @IsOptional() @IsString() @MaxLength(100) @Transform(trim) country?: string;
  @IsOptional() @IsString() @MaxLength(100) @Transform(trim) city?: string;
  @IsOptional() @IsString() @MaxLength(100) @Transform(trim) state?: string;
  @IsOptional() @IsIn(['true', 'false']) verified?: string;
  @IsOptional() @IsIn(['verified', 'newest', 'name']) sort?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit = 24;
}
