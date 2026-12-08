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
  ProtocolType,
  AdapterStatus,
  AuthenticationType,
  MessageFormat,
} from '../entities';

export class CreateAdapterDto {
  @ApiProperty()
  @IsString()
  adapter_name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ProtocolType })
  @IsEnum(ProtocolType)
  protocol_type: ProtocolType;

  @ApiPropertyOptional({ enum: AdapterStatus })
  @IsOptional()
  @IsEnum(AdapterStatus)
  status?: AdapterStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endpoint_url?: string;

  @ApiPropertyOptional({ default: 443 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  @Type(() => Number)
  port?: number;

  @ApiPropertyOptional({ enum: AuthenticationType })
  @IsOptional()
  @IsEnum(AuthenticationType)
  authentication_type?: AuthenticationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  authentication_config?: any;

  @ApiPropertyOptional({ enum: MessageFormat })
  @IsOptional()
  @IsEnum(MessageFormat)
  message_format?: MessageFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  request_schema?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  response_schema?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  query_parameters?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  error_handling_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retry_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rate_limit_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  owner_team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentation_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  swagger_url?: string;
}
