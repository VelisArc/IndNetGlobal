import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  KeyType,
  KeyAlgorithm,
  KeyStatus,
  KeyUsage,
} from '../entities';

export class CreateKeyDto {
  @ApiProperty()
  @IsString()
  key_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: KeyType })
  @IsEnum(KeyType)
  key_type: KeyType;

  @ApiProperty({ enum: KeyAlgorithm })
  @IsEnum(KeyAlgorithm)
  algorithm: KeyAlgorithm;

  @ApiPropertyOptional({ enum: KeyStatus })
  @IsOptional()
  @IsEnum(KeyStatus)
  status?: KeyStatus;

  @ApiPropertyOptional({ enum: KeyUsage, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(KeyUsage, { each: true })
  key_usage?: KeyUsage[];

  @ApiPropertyOptional({ default: 2048 })
  @IsOptional()
  @IsInt()
  @Min(256)
  @Max(16384)
  @Type(() => Number)
  key_size?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  key_metadata?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  certificates?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expires_at?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  is_quantum_resistant?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  max_usage_count?: number;
}
