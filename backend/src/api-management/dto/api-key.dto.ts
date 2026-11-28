import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsUUID,
  IsArray,
  IsNumber,
  Min,
  Max,
  IsObject,
  ValidateNested,
  IsBoolean,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiKeyType, ApiKeyStatus } from '../entities/api-key.entity';

export class CreateKeyDto {
  @IsUUID()
  subscriptionId: string;

  @IsString()
  keyName: string;

  @IsOptional()
  @IsEnum(ApiKeyType)
  type?: ApiKeyType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedIps?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit?: RateLimitDto;

  @IsOptional()
  @IsBoolean()
  rotationEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  rotationIntervalDays?: number;
}

export class RateLimitDto {
  @IsNumber()
  @Min(1)
  requests: number;

  @IsNumber()
  @Min(1000)
  windowMs: number;
}

export class UpdateKeyDto {
  @IsOptional()
  @IsString()
  keyName?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedIps?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit?: RateLimitDto;

  @IsOptional()
  @IsBoolean()
  rotationEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  rotationIntervalDays?: number;
}

export class KeyQueryDto {
  @IsOptional()
  @IsUUID()
  subscriptionId?: string;

  @IsOptional()
  @IsEnum(ApiKeyStatus)
  status?: ApiKeyStatus;

  @IsOptional()
  @IsEnum(ApiKeyType)
  type?: ApiKeyType;
}

export class RevokeKeyDto {
  @IsString()
  keyId: string;

  @IsString()
  reason: string;
}

export class RotateKeyDto {
  @IsString()
  keyId: string;
}

export class ValidateKeyDto {
  @IsString()
  keyPrefix: string;

  @IsString()
  plainKey: string;
}

export class KeyStatsQueryDto {
  @IsOptional()
  @IsUUID()
  subscriptionId?: string;
}
