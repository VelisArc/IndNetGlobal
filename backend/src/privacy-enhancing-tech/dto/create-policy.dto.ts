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
  IsDecimal,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PrivacyTechnique,
  PrivacyPolicyStatus,
  DataClassification,
  ComplianceFramework,
} from '../entities';

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PrivacyTechnique })
  @IsEnum(PrivacyTechnique)
  privacy_technique: PrivacyTechnique;

  @ApiPropertyOptional({ enum: PrivacyPolicyStatus })
  @IsOptional()
  @IsEnum(PrivacyPolicyStatus)
  status?: PrivacyPolicyStatus;

  @ApiProperty({ enum: DataClassification })
  @IsEnum(DataClassification)
  data_classification: DataClassification;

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

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Type(() => Number)
  privacy_budget?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Type(() => Number)
  epsilon?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsDecimal()
  @Min(0)
  @Max(1)
  @Type(() => Number)
  delta?: number;

  @ApiPropertyOptional({ default: 5 })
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
