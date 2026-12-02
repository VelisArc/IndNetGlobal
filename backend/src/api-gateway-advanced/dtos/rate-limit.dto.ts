import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsEnum,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum RateLimitScope {
  USER = 'user',
  IP = 'ip',
  ORGANIZATION = 'organization',
  GLOBAL = 'global',
}

export enum ThrottlingStrategy {
  FIXED_WINDOW = 'fixed_window',
  SLIDING_WINDOW = 'sliding_window',
  TOKEN_BUCKET = 'token_bucket',
}

export class RateLimitPolicyDto {
  @ApiProperty({ example: 'api-write-policy' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'Rate limiting for write-heavy operations' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 100, description: 'Maximum requests allowed' })
  @IsNumber()
  @Min(1)
  @Max(100000)
  maxRequests: number;

  @ApiProperty({ example: 60, description: 'Window in seconds' })
  @IsNumber()
  @Min(1)
  @Max(86400)
  windowSeconds: number;

  @ApiProperty({ enum: RateLimitScope, example: RateLimitScope.USER })
  @IsEnum(RateLimitScope)
  scope: RateLimitScope;

  @ApiProperty({ enum: ThrottlingStrategy, example: ThrottlingStrategy.TOKEN_BUCKET })
  @IsEnum(ThrottlingStrategy)
  @IsOptional()
  strategy?: ThrottlingStrategy;

  @ApiProperty({ example: 1, description: 'Burst capacity for token bucket' })
  @IsNumber()
  @IsOptional()
  burstCapacity?: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  isEnabled?: boolean;

  @ApiProperty({ example: ['POST', 'PUT', 'PATCH', 'DELETE'] })
  @IsOptional()
  methods?: string[];

  @ApiProperty({ example: ['/api/v1/**'] })
  @IsOptional()
  paths?: string[];

  @ApiProperty({ example: false })
  @IsBoolean()
  @IsOptional()
  bypassOnAdmin?: boolean;
}

export class CreateRateLimitSnapshotDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  policy_name: string;

  @ApiProperty({ example: '192.168.1.1' })
  @IsString()
  @IsOptional()
  client_ip?: string;

  @ApiProperty({ example: 'user-123' })
  @IsString()
  @IsOptional()
  user_id?: string;

  @ApiProperty({ example: 'org-456' })
  @IsString()
  @IsOptional()
  organization_id?: string;
}