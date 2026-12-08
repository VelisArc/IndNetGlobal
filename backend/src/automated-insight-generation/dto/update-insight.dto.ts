import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsUUID,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InsightSeverity, InsightStatus } from '../entities';

export class UpdateInsightDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: InsightSeverity })
  @IsOptional()
  @IsEnum(InsightSeverity)
  severity?: InsightSeverity;

  @ApiPropertyOptional({ enum: InsightStatus })
  @IsOptional()
  @IsEnum(InsightStatus)
  status?: InsightStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  data_points?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metrics?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  recommendations?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  visual_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  confidence_score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dismissed_reason?: string;
}
