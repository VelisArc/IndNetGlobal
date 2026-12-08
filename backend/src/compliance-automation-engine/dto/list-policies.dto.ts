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
import { ComplianceFramework, CompliancePolicyStatus } from '../entities';

export class ListPoliciesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ComplianceFramework })
  @IsOptional()
  @IsEnum(ComplianceFramework)
  framework?: ComplianceFramework;

  @ApiPropertyOptional({ enum: CompliancePolicyStatus })
  @IsOptional()
  @IsEnum(CompliancePolicyStatus)
  status?: CompliancePolicyStatus;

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
