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
  CompliancePolicyStatus,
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

  @ApiPropertyOptional({ enum: CompliancePolicyStatus })
  @IsOptional()
  @IsEnum(CompliancePolicyStatus)
  status?: CompliancePolicyStatus;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  controls?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  evidence_requirements?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  remediation_steps?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  automation_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewer_team?: string;
}
