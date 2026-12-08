import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DataQualityRuleStatus,
} from '../entities';

export class UpdateRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DataQualityRuleStatus })
  @IsOptional()
  @IsEnum(DataQualityRuleStatus)
  status?: DataQualityRuleStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_dataset?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_column?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rule_definition?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  threshold_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schedule_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notification_channels?: string[];
}
