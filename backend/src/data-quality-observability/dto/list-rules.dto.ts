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
import { DataQualityDimension, DataQualityRuleStatus } from '../entities';

export class ListRulesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DataQualityDimension })
  @IsOptional()
  @IsEnum(DataQualityDimension)
  dimension?: DataQualityDimension;

  @ApiPropertyOptional({ enum: DataQualityRuleStatus })
  @IsOptional()
  @IsEnum(DataQualityRuleStatus)
  status?: DataQualityRuleStatus;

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
