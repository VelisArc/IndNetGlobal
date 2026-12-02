import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const PROGRAM_TYPES = ['gift_card', 'voucher'];

export class CreateProgramDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(PROGRAM_TYPES)
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  default_denomination?: number;

  @IsInt()
  @Min(0)
  @Max(120)
  @IsOptional()
  expiry_months?: number;

  @IsBoolean()
  @IsOptional()
  allow_partial?: boolean;

  @IsBoolean()
  @IsOptional()
  allow_topup?: boolean;

  @IsInt()
  @Min(0)
  @IsOptional()
  max_per_customer?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateProgramDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  default_denomination?: number;

  @IsInt()
  @Min(0)
  @Max(120)
  @IsOptional()
  expiry_months?: number;

  @IsBoolean()
  @IsOptional()
  allow_partial?: boolean;

  @IsBoolean()
  @IsOptional()
  allow_topup?: boolean;

  @IsInt()
  @Min(0)
  @IsOptional()
  max_per_customer?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ProgramStatusDto {
  @IsIn(['draft', 'active', 'suspended', 'closed'])
  status!: string;
}

export class IssueCardDto {
  @IsUUID()
  program_id!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  denomination?: number;

  @IsString()
  @IsOptional()
  issued_to?: string;

  @IsString()
  @IsOptional()
  issued_to_name?: string;

  @IsDateString()
  @IsOptional()
  expires_at?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class BulkIssueDto {
  @IsUUID()
  program_id!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  denomination?: number;

  @IsInt()
  @Min(1)
  @Max(5000)
  count!: number;

  @IsString()
  @IsOptional()
  issued_to?: string;

  @IsString()
  @IsOptional()
  issued_to_name?: string;

  @IsDateString()
  @IsOptional()
  expires_at?: string;
}

export class RedeemDto {
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  reference?: string;

  @IsString()
  @IsOptional()
  note?: string;
}

export class TopUpDto {
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  reference?: string;

  @IsString()
  @IsOptional()
  note?: string;
}

export class CardNoteDto {
  @IsString()
  @IsOptional()
  note?: string;
}

export class VoidCardDto {
  @IsString()
  reason!: string;
}

export class SimulateRedeemDto {
  @IsNumber()
  @Min(0)
  balance!: number;

  @IsNumber()
  @Min(0)
  requested!: number;

  @IsBoolean()
  @IsOptional()
  allow_partial?: boolean;
}