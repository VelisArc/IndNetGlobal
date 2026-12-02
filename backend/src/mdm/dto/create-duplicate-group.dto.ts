import {
  IsString,
  IsOptional,
  IsUUID,
  IsArray,
  IsEnum,
  MaxLength,
} from 'class-validator';
import { MDM_DUP_GROUP_STATUS } from '../entities';

export class CreateMdmDuplicateGroupDto {
  @IsUUID()
  domain_id: string;

  @IsString()
  @MaxLength(100)
  group_code: string;

  @IsArray()
  member_record_ids: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  match_reason?: string;

  @IsOptional()
  @IsEnum(MDM_DUP_GROUP_STATUS)
  status?: (typeof MDM_DUP_GROUP_STATUS)[number];
}

export class UpdateMdmDuplicateGroupDto {
  @IsOptional()
  @IsEnum(MDM_DUP_GROUP_STATUS)
  status?: (typeof MDM_DUP_GROUP_STATUS)[number];

  @IsOptional()
  @IsUUID()
  merged_into_golden_id?: string;

  @IsOptional()
  @IsUUID()
  resolved_by?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  match_reason?: string;
}
