import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsArray,
  IsEnum,
  IsObject,
} from 'class-validator';
import {
  ApiLifecycleStage,
  ApiLifecyclePolicyStatus,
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

  @ApiPropertyOptional({ enum: ApiLifecycleStage })
  @IsOptional()
  @IsEnum(ApiLifecycleStage)
  stage?: ApiLifecycleStage;

  @ApiPropertyOptional({ enum: ApiLifecyclePolicyStatus })
  @IsOptional()
  @IsEnum(ApiLifecyclePolicyStatus)
  status?: ApiLifecyclePolicyStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deprecation_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sunset_date?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  versions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  migration_guide?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  notification_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  compliance_rules?: any;
}
