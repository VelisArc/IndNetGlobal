import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

const HOLDER_TYPES = ['individual', 'corporate', 'fund', 'trust'];

export class CreateShareholderDto {
  @IsString()
  name!: string;

  @IsIn(HOLDER_TYPES)
  @IsOptional()
  holder_type?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  tax_id?: string;

  @IsEmail()
  @IsOptional()
  email?: string;
}

export class CreateShareClassDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  par_value?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsBoolean()
  @IsOptional()
  voting_rights?: boolean;
}

export class SetShareholdingDto {
  @IsString()
  shareholder_id!: string;

  @IsString()
  share_class_id!: string;

  @IsInt()
  @Min(0)
  shares!: number;
}

export class DeclareDividendDto {
  @IsString()
  share_class_id!: string;

  @IsNumber()
  @Min(0)
  amount_per_share!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  withholding_pct?: number;

  @IsDateString()
  record_date!: string;

  @IsDateString()
  @IsOptional()
  payment_date?: string;

  @IsString()
  @IsOptional()
  currency?: string;
}