import { IsString, IsOptional, IsEnum, IsUrl, IsObject, ValidateNested, IsArray, IsDate, IsNumber, Min, Max, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiType, ApiStatus, ApiVisibility } from '../entities/api-definition.entity';

export class CreateApiDefinitionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ApiType)
  type?: ApiType;

  @IsOptional()
  @IsEnum(ApiStatus)
  status?: ApiStatus;

  @IsOptional()
  @IsEnum(ApiVisibility)
  visibility?: ApiVisibility;

  @IsOptional()
  @IsString()
  basePath?: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactUrl?: string;

  @IsOptional()
  @IsString()
  licenseName?: string;

  @IsOptional()
  @IsString()
  licenseUrl?: string;

  @IsOptional()
  @IsString()
  termsOfService?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServerDto)
  servers?: ServerDto[];

  @IsOptional()
  @IsObject()
  securitySchemes?: Record<string, SecuritySchemeDto>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  globalParameters?: ParameterDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TagDto)
  tags?: TagDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExternalDocsDto)
  externalDocs?: ExternalDocsDto;
}

export class ServerDto {
  @IsUrl()
  url: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class SecuritySchemeDto {
  @IsEnum(['apiKey', 'http', 'oauth2', 'openIdConnect'])
  type: 'apiKey' | 'http' | 'oauth2' | 'openIdConnect';

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(['query', 'header', 'cookie'])
  in?: 'query' | 'header' | 'cookie';

  @IsOptional()
  @IsString()
  scheme?: string;

  @IsOptional()
  @IsString()
  bearerFormat?: string;

  @IsOptional()
  @IsObject()
  flows?: Record<string, any>;
}

export class ParameterDto {
  @IsString()
  name: string;

  @IsEnum(['query', 'header', 'path', 'cookie'])
  in: 'query' | 'header' | 'path' | 'cookie';

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  example?: any;
}

export class TagDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExternalDocsDto)
  externalDocs?: ExternalDocsDto;
}

export class ExternalDocsDto {
  @IsString()
  description: string;

  @IsUrl()
  url: string;
}

export class UpdateApiDefinitionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ApiType)
  type?: ApiType;

  @IsOptional()
  @IsEnum(ApiStatus)
  status?: ApiStatus;

  @IsOptional()
  @IsEnum(ApiVisibility)
  visibility?: ApiVisibility;

  @IsOptional()
  @IsString()
  basePath?: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactUrl?: string;

  @IsOptional()
  @IsString()
  licenseName?: string;

  @IsOptional()
  @IsString()
  licenseUrl?: string;

  @IsOptional()
  @IsString()
  termsOfService?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServerDto)
  servers?: ServerDto[];

  @IsOptional()
  @IsObject()
  securitySchemes?: Record<string, SecuritySchemeDto>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParameterDto)
  globalParameters?: ParameterDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TagDto)
  tags?: TagDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExternalDocsDto)
  externalDocs?: ExternalDocsDto;
}

export class ApiDefinitionQueryDto {
  @IsOptional()
  @IsEnum(ApiType)
  type?: ApiType;

  @IsOptional()
  @IsEnum(ApiStatus)
  status?: ApiStatus;

  @IsOptional()
  @IsEnum(ApiVisibility)
  visibility?: ApiVisibility;
}

export class ImportOpenApiDto {
  @IsObject()
  spec: Record<string, any>;
}

export class ValidateOpenApiDto {
  @IsObject()
  spec: Record<string, any>;
}

export class ExportOpenApiDto {
  @IsOptional()
  @IsString()
  format?: 'json' | 'yaml';
}
