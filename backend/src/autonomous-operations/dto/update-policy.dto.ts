import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsInt,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AutomationPolicyStatus,
} from '../entities';

export class UpdatePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AutomationPolicyStatus })
  @IsOptional()
  @IsEnum(AutomationPolicyStatus)
  status?: AutomationPolicyStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  trigger_conditions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  approval_config?: any;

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
  @Max(86400)
  @Type(() => Number)
  timeout_seconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_approval?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
