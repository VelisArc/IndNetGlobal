import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
} from 'class-validator';

export enum SdkLanguage {
  TYPESCRIPT = 'typescript',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  GO = 'go',
  JAVA = 'java',
  CSHARP = 'csharp',
}

export class GenerateSdkDto {
  @ApiPropertyOptional({ description: 'OpenAPI specification URL' })
  @IsOptional()
  @IsUrl()
  spec_url?: string;

  @ApiPropertyOptional({ enum: SdkLanguage, default: SdkLanguage.TYPESCRIPT })
  @IsOptional()
  @IsEnum(SdkLanguage)
  language?: SdkLanguage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  api_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  package_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class SdkGenerationOptionsDto {
  @ApiPropertyOptional({ enum: SdkLanguage })
  @IsOptional()
  @IsEnum(SdkLanguage)
  language?: SdkLanguage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  package_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  include_tests?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  include_docs?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  include_endpoints?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  options?: Record<string, any>;
}
