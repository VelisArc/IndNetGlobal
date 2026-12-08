import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsArray,
  IsUUID,
  IsEnum,
  IsObject,
} from 'class-validator';
import {
  ApiLifecycleStage,
  ApiLifecyclePolicyStatus,
} from '../entities';

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  api_id: string;

  @ApiProperty()
  @IsString()
  api_version: string;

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
