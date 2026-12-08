import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { KeyType, KeyStatus, KeyAlgorithm } from '../entities';

export class ListKeysDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: KeyType })
  @IsOptional()
  @IsEnum(KeyType)
  key_type?: KeyType;

  @ApiPropertyOptional({ enum: KeyStatus })
  @IsOptional()
  @IsEnum(KeyStatus)
  status?: KeyStatus;

  @ApiPropertyOptional({ enum: KeyAlgorithm })
  @IsOptional()
  @IsEnum(KeyAlgorithm)
  algorithm?: KeyAlgorithm;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
