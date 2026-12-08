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
import { DataGovernancePolicyType, DataGovernancePolicyStatus } from '../entities';

export class ListPoliciesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DataGovernancePolicyType })
  @IsOptional()
  @IsEnum(DataGovernancePolicyType)
  policy_type?: DataGovernancePolicyType;

  @ApiPropertyOptional({ enum: DataGovernancePolicyStatus })
  @IsOptional()
  @IsEnum(DataGovernancePolicyStatus)
  status?: DataGovernancePolicyStatus;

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
