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
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BotType,
  BotStatus,
  BotTrigger,
} from '../entities';

export class CreateBotDto {
  @ApiProperty()
  @IsString()
  bot_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: BotType })
  @IsEnum(BotType)
  bot_type: BotType;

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

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  max_retries?: number;

  @ApiPropertyOptional({ default: 300 })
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
