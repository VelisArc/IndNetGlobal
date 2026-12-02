import {
  IsString,
  IsOptional,
  IsUUID,
  IsObject,
  IsEnum,
  MaxLength,
} from 'class-validator';
import { MDM_RECORD_STATUS } from '../entities';

export class CreateMdmRecordDto {
  @IsUUID()
  domain_id: string;

  @IsString()
  @MaxLength(100)
  source_table: string;

  @IsString()
  @MaxLength(100)
  source_id: string;

  @IsObject()
  attributes: Record<string, any>;

  @IsOptional()
  @IsObject()
  normalized_attributes?: Record<string, any>;

  @IsOptional()
  @IsEnum(MDM_RECORD_STATUS)
  status?: (typeof MDM_RECORD_STATUS)[number];
}

export class UpdateMdmRecordDto {
  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  normalized_attributes?: Record<string, any>;

  @IsOptional()
  @IsEnum(MDM_RECORD_STATUS)
  status?: (typeof MDM_RECORD_STATUS)[number];
}
