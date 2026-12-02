import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const METHODS = ['bank', 'wallet', 'cheque'];
const ADJUSTMENT_TYPES = ['refund', 'chargeback', 'bonus', 'penalty', 'correction'];

export class SettlementLineDto {
  @IsString()
  order_ref!: string;

  @IsNumber()
  @Min(0)
  gross_amount!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  commission_rate_pct?: number;
}

export class CreateSettlementDto {
  @IsString()
  code!: string;

  @IsString()
  seller_ref!: string;

  @IsString()
  period!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettlementLineDto)
  lines!: SettlementLineDto[];

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AddAdjustmentDto {
  @IsIn(ADJUSTMENT_TYPES)
  type!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  reason!: string;
}

export class CreatePayoutDto {
  @IsIn(METHODS)
  @IsOptional()
  method?: string;
}

export class RecordPayoutDto {
  @IsString()
  @IsOptional()
  reference?: string;
}

export class FailPayoutDto {
  @IsString()
  reason!: string;
}