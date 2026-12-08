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
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PolicyType,
  PolicyStatus,
  Decision,
} from '../entities';

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  policy_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PolicyType })
  @IsEnum(PolicyType)
  policy_type: PolicyType;

  @ApiPropertyOptional({ enum: PolicyStatus })
  @IsOptional()
  @IsEnum(PolicyStatus)
  status?: PolicyStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  policy_conditions?: any;

  @ApiPropertyOptional({ enum: Decision })
  @IsOptional()
  @IsEnum(Decision)
  default_decision?: Decision;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  allowed_identities?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  denied_identities?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  allowed_devices?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  denied_devices?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  allowed_networks?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  denied_networks?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  allowed_applications?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  denied_applications?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  allowed_data_categories?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  denied_data_categories?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  session_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  risk_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  exceptions?: any[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  is_enabled?: boolean;
}
