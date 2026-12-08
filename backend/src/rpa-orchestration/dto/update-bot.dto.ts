import {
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
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BotStatus,
  BotTrigger,
} from '../entities';

export class UpdateBotDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bot_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: BotStatus })
  @IsOptional()
  @IsEnum(BotStatus)
  status?: BotStatus;

  @ApiPropertyOptional({ enum: BotTrigger })
  @IsOptional()
  @IsEnum(BotTrigger)
  trigger?: BotTrigger;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  automation_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  trigger_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  steps?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  error_handling_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  notifications_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  required_applications?: string[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  credentials?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  max_retries?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  timeout_seconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
