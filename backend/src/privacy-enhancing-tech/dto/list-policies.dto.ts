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
import { PrivacyTechnique, PrivacyPolicyStatus, DataClassification } from '../entities';

export class ListPoliciesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PrivacyTechnique })
  @IsOptional()
  @IsEnum(PrivacyTechnique)
  privacy_technique?: PrivacyTechnique;

  @ApiPropertyOptional({ enum: PrivacyPolicyStatus })
  @IsOptional()
  @IsEnum(PrivacyPolicyStatus)
  status?: PrivacyPolicyStatus;

  @ApiPropertyOptional({ enum: DataClassification })
  @IsOptional()
  @IsEnum(DataClassification)
  data_classification?: DataClassification;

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
