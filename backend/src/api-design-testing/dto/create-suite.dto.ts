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
  IsUrl,
} from 'class-validator';
import {
  ApiTestSuiteType,
  ApiTestSuiteStatus,
} from '../entities';

export class CreateSuiteDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ApiTestSuiteType })
  @IsEnum(ApiTestSuiteType)
  suite_type: ApiTestSuiteType;

  @ApiPropertyOptional({ enum: ApiTestSuiteStatus })
  @IsOptional()
  @IsEnum(ApiTestSuiteStatus)
  status?: ApiTestSuiteStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  base_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  auth_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  headers?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  test_cases?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  environment_variables?: any;
}
