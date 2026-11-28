import { IsString, IsOptional, IsEnum, IsObject, IsArray, ValidateNested, IsBoolean, IsNumber, IsDate, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { HttpMethod, EndpointStatus, ParameterLocation } from '../entities/api-endpoint.entity';

export class CreateEndpointDto {
  @IsString()
  path: string;

  @IsEnum(HttpMethod)
  method: HttpMethod;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  operationId?: string;

  @IsOptional()
  @IsEnum(EndpointStatus)
  status?: EndpointStatus;

  @IsOptional()
  @IsBoolean()
  isDeprecated?: boolean;

  @IsOptional()
  @IsString()
  deprecationMessage?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  deprecatedSince?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RequestBodyDto)
  requestBody?: RequestBodyDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ResponsesDto)
  responses?: ResponsesDto;

  @IsOptional()
  @IsObject()
  callbacks?: Record<string, any>;

  @IsOptional()
  @IsObject()
  security?: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit?: RateLimitDto;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;

  @IsOptional()
  @IsBoolean()
  corsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  authRequired?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedRoles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RequestValidationDto)
  requestValidation?: RequestValidationDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ResponseTransformationDto)
  responseTransformation?: ResponseTransformationDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DocumentationDto)
  documentation?: DocumentationDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples?: ExampleDto[];
}

export class ParameterDto {
  @IsString()
  name: string;

  @IsEnum(ParameterLocation)
  in: ParameterLocation;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsBoolean()
  deprecated?: boolean;

  @IsOptional()
  @IsBoolean()
  allowEmptyValue?: boolean;

  @IsOptional()
  @IsString()
  style?: string;

  @IsOptional()
  @IsBoolean()
  explode?: boolean;

  @IsOptional()
  @IsBoolean()
  allowReserved?: boolean;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  example?: any;

  @IsOptional()
  @IsObject()
  examples?: Record<string, any>;
}

export class RequestBodyDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsObject()
  content?: Record<string, MediaTypeDto>;
}

export class MediaTypeDto {
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  example?: any;

  @IsOptional()
  @IsObject()
  examples?: Record<string, any>;

  @IsOptional()
  @IsObject()
  encoding?: Record<string, any>;
}

export class ResponsesDto {
  @IsObject()
  @ValidateNested({ each: true })
  responses: Record<string, ResponseDto>;
}

export class ResponseDto {
  @IsString()
  description: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @IsOptional()
  @IsObject()
  content?: Record<string, MediaTypeDto>;

  @IsOptional()
  @IsObject()
  links?: Record<string, any>;
}

export class RateLimitDto {
  @IsNumber()
  @Min(1)
  requests: number;

  @IsNumber()
  @Min(1000)
  windowMs: number;

  @IsOptional()
  @IsEnum(['global', 'per_key', 'per_ip', 'per_user'])
  scope?: 'global' | 'per_key' | 'per_ip' | 'per_user';

  @IsOptional()
  @IsString()
  customKey?: string;
}

export class RequestValidationDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  strict?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxBodySize?: number;
}

export class ResponseTransformationDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  template?: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;
}

export class DocumentationDto {
  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExternalDocsDto)
  externalDocs?: ExternalDocsDto;

  @IsOptional()
  @IsBoolean()
  deprecated?: boolean;
}

export class ExternalDocsDto {
  @IsString()
  description: string;

  @IsString()
  url: string;
}

export class ExampleDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  request?: any;

  @IsOptional()
  response?: any;
}

export class UpdateEndpointDto {
  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsEnum(HttpMethod)
  method?: HttpMethod;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  operationId?: string;

  @IsOptional()
  @IsEnum(EndpointStatus)
  status?: EndpointStatus;

  @IsOptional()
  @IsBoolean()
  isDeprecated?: boolean;

  @IsOptional()
  @IsString()
  deprecationMessage?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  deprecatedSince?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  parameters?: ParameterDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RequestBodyDto)
  requestBody?: RequestBodyDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ResponsesDto)
  responses?: ResponsesDto;

  @IsOptional()
  @IsObject()
  callbacks?: Record<string, any>;

  @IsOptional()
  @IsObject()
  security?: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RateLimitDto)
  rateLimit?: RateLimitDto;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  timeoutMs?: number;

  @IsOptional()
  @IsBoolean()
  corsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  authRequired?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedRoles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RequestValidationDto)
  requestValidation?: RequestValidationDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ResponseTransformationDto)
  responseTransformation?: ResponseTransformationDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DocumentationDto)
  documentation?: DocumentationDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples?: ExampleDto[];
}

export class EndpointQueryDto {
  @IsOptional()
  @IsEnum(HttpMethod)
  method?: HttpMethod;

  @IsOptional()
  @IsEnum(EndpointStatus)
  status?: EndpointStatus;

  @IsOptional()
  @IsString()
  path?: string;
}

export class ValidateEndpointDto {
  @IsString()
  endpointId: string;
}

export class TestEndpointDto {
  @IsString()
  endpointId: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  body?: any;
}

export class GenerateMockResponseDto {
  @IsString()
  endpointId: string;
}
