import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsEnum,
  IsDate,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export type ApiKeyStatus = 'active' | 'revoked' | 'expired' | 'suspended';
export type ApiKeyRateLimit = 'none' | 'low' | 'medium' | 'high' | 'unlimited';

export class CreateApiKeyDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @Type(() => Date)
  expires_at?: Date;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  scopes?: string[];

  @IsEnum(['none', 'low', 'medium', 'high', 'unlimited'])
  @IsOptional()
  rate_limit?: ApiKeyRateLimit;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allow_ips?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  deny_ips?: string[];
}

export class UpdateApiKeyDto {
  @IsString()
  @IsOptional()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @Type(() => Date)
  expires_at?: Date;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  scopes?: string[];

  @IsEnum(['none', 'low', 'medium', 'high', 'unlimited'])
  @IsOptional()
  rate_limit?: ApiKeyRateLimit;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allow_ips?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  deny_ips?: string[];

  @IsEnum(['active', 'revoked', 'expired', 'suspended'])
  @IsOptional()
  status?: ApiKeyStatus;
}

export class RotateApiKeyDto {
  @IsString()
  @IsOptional()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @Type(() => Date)
  expires_at?: Date;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  scopes?: string[];
}