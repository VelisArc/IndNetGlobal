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
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PrivacyPolicyStatus,
  DataClassification,
  ComplianceFramework,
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

  @ApiPropertyOptional({ enum: PrivacyPolicyStatus })
  @IsOptional()
  @IsEnum(PrivacyPolicyStatus)
  status?: PrivacyPolicyStatus;

  @ApiPropertyOptional({ enum: DataClassification })
  @IsOptional()
  @IsEnum(DataClassification)
  data_classification?: DataClassification;

  @ApiPropertyOptional({ enum: ComplianceFramework, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ComplianceFramework, { each: true })
  compliance_frameworks?: ComplianceFramework[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  technique_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  data_attributes?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  protected_fields?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exempt_fields?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Type(() => Number)
  privacy_budget?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Type(() => Number)
  epsilon?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(1)
  @Type(() => Number)
  delta?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  k_value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewer_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  is_enabled?: boolean;
}
