import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsObject,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MDM_DOMAIN_STATUS } from '../entities';

export class CreateMdmDomainDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsObject()
  attribute_schema?: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  tenant_column?: string;

  @IsOptional()
  @IsEnum(MDM_DOMAIN_STATUS)
  status?: (typeof MDM_DOMAIN_STATUS)[number];
}

export class UpdateMdmDomainDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsObject()
  attribute_schema?: Record<string, any>;

  @IsOptional()
  @IsEnum(MDM_DOMAIN_STATUS)
  status?: (typeof MDM_DOMAIN_STATUS)[number];
}

export class MdmDomainQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(MDM_DOMAIN_STATUS)
  status?: (typeof MDM_DOMAIN_STATUS)[number];

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}
