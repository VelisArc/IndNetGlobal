import {
  ApiProperty,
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
  TokenType,
  TokenStatus,
  TokenStandard,
} from '../entities';

export class CreateTokenDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  symbol: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: TokenType })
  @IsEnum(TokenType)
  token_type: TokenType;

  @ApiPropertyOptional({ enum: TokenStatus })
  @IsOptional()
  @IsEnum(TokenStatus)
  status?: TokenStatus;

  @ApiProperty({ enum: TokenStandard })
  @IsEnum(TokenStandard)
  token_standard: TokenStandard;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  blockchain_network?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  total_supply?: number;

  @ApiPropertyOptional({ default: 18 })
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
