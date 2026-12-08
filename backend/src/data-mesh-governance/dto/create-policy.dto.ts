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
  IsBoolean,
} from 'class-validator';
import {
  DataGovernancePolicyType,
  DataGovernancePolicyStatus,
  PolicyEnforcementLevel,
} from '../entities';

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DataGovernancePolicyType })
  @IsEnum(DataGovernancePolicyType)
  policy_type: DataGovernancePolicyType;

  @ApiPropertyOptional({ enum: DataGovernancePolicyStatus })
  @IsOptional()
  @IsEnum(DataGovernancePolicyStatus)
  status?: DataGovernancePolicyStatus;

  @ApiPropertyOptional({ enum: PolicyEnforcementLevel })
  @IsOptional()
  @IsEnum(PolicyEnforcementLevel)
  enforcement_level?: PolicyEnforcementLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rules?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conditions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actions?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicable_domains?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicable_roles?: string[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  exemptions?: any[];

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
  @IsBoolean()
  is_enabled?: boolean;
}
