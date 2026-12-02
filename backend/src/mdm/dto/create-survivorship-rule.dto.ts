import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  MaxLength,
} from 'class-validator';
import { MDM_SURVIVORSHIP_STRATEGY } from '../entities';

export class CreateMdmSurvivorshipRuleDto {
  @IsUUID()
  domain_id: string;

  @IsString()
  @MaxLength(100)
  attribute_name: string;

  @IsEnum(MDM_SURVIVORSHIP_STRATEGY)
  strategy: (typeof MDM_SURVIVORSHIP_STRATEGY)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  preferred_source_table?: string;

  @IsOptional()
  @IsEnum(['true', 'false'])
  is_active?: string;
}

export class UpdateMdmSurvivorshipRuleDto {
  @IsOptional()
  @IsEnum(MDM_SURVIVORSHIP_STRATEGY)
  strategy?: (typeof MDM_SURVIVORSHIP_STRATEGY)[number];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  preferred_source_table?: string;

  @IsOptional()
  @IsEnum(['true', 'false'])
  is_active?: string;
}
