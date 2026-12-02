import {
  IsString,
  IsOptional,
  IsUUID,
  IsObject,
  IsEnum,
  MaxLength,
} from 'class-validator';
import { MDM_GOLDEN_STATUS } from '../entities';

export class CreateMdmGoldenRecordDto {
  @IsUUID()
  domain_id: string;

  @IsString()
  @MaxLength(120)
  golden_code: string;

  @IsString()
  @MaxLength(500)
  golden_name: string;

  @IsObject()
  attributes: Record<string, any>;

  @IsOptional()
  @IsEnum(MDM_GOLDEN_STATUS)
  status?: (typeof MDM_GOLDEN_STATUS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  merge_note?: string;
}

export class UpdateMdmGoldenRecordDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  golden_name?: string;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;

  @IsOptional()
  @IsEnum(MDM_GOLDEN_STATUS)
  status?: (typeof MDM_GOLDEN_STATUS)[number];

  @IsOptional()
  @IsUUID()
  approved_by?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  merge_note?: string;
}
