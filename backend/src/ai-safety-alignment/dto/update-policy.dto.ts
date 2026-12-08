import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
} from 'class-validator';
import {
  SafetyPolicyStatus,
  SafetyViolationAction,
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

  @ApiPropertyOptional({ enum: SafetyPolicyStatus })
  @IsOptional()
  @IsEnum(SafetyPolicyStatus)
  status?: SafetyPolicyStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rules?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_patterns?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  blocked_patterns?: string[];

  @ApiPropertyOptional({ enum: SafetyViolationAction })
  @IsOptional()
  @IsEnum(SafetyViolationAction)
  default_action?: SafetyViolationAction;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  action_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  is_enabled?: boolean;
}
