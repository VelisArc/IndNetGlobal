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
  IsUUID,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InsightType, InsightSeverity } from '../entities';

export class CreateInsightDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: InsightType })
  @IsEnum(InsightType)
  insight_type: InsightType;

  @ApiPropertyOptional({ enum: InsightSeverity })
  @IsOptional()
  @IsEnum(InsightSeverity)
  severity?: InsightSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source_module?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  source_entity_id?: string;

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

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  confidence_score?: number;
}
