import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDecimal,
  IsInt,
  IsObject,
  IsArray,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  TokenStatus,
} from '../entities';

export class UpdateTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  symbol?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: TokenStatus })
  @IsOptional()
  @IsEnum(TokenStatus)
  status?: TokenStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  blockchain_network?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_supply?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(36)
  @Type(() => Number)
  decimals?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  roles?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  permissions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  tokenomics?: any;
}
