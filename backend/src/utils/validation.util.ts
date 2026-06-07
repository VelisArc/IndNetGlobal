import {
  IsEmail,
  IsString,
  IsOptional,
  IsInt,
  MinLength,
  MaxLength,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsArray,
  IsObject,
  IsDateString,
  IsIn,
  IsUrl,
  Matches,
} from 'class-validator';

export class PaginationDto {
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sort_order?: 'ASC' | 'DESC' = 'DESC';
}

export class SearchQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @IsIn(['products', 'suppliers', 'manufacturers', 'distributors', 'all'])
  type?: string = 'all';

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  min_price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_price?: number;

  @IsOptional()
  @IsIn(['verified', 'unverified', 'all'])
  verification_status?: string = 'all';
}

export function sanitizeInput(input: string): string {
  return input
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .replace(/javascript:/gi, '') // Prevent XSS
    .replace(/on\w+=/gi, '') // Prevent event handlers
    .replace(/\s+/g, ' ')
    .trim();
}

export function validatePhone(phone: string): boolean {
  const patterns = [
    /^\+?[1-9]\d{1,14}$/, // International
    /^(\+?91)?[6-9]\d{9}$/, // India
    /^\+?1?[2-9]\d{2}[2-9]\d{2}\d{4}$/, // US
  ];
  return patterns.some((p) => p.test(phone));
}

export function validateGST(gst: string): boolean {
  return /^(\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1})\d$/.test(gst);
}

export function validatePAN(pan: string): boolean {
  return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan);
}

export function validateCIN(cin: string): boolean {
  return /^[A-Z]{1}\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}[A-Z\d]{3}$/.test(cin);
}

export function validateEmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
}
