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
import { SafetyPolicyType, SafetyPolicyStatus } from '../entities';

export class ListPoliciesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SafetyPolicyType })
  @IsOptional()
  @IsEnum(SafetyPolicyType)
  policy_type?: SafetyPolicyType;

  @ApiPropertyOptional({ enum: SafetyPolicyStatus })
  @IsOptional()
  @IsEnum(SafetyPolicyStatus)
  status?: SafetyPolicyStatus;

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
