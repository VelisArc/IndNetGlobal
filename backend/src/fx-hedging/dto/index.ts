import {
  IsArray,
  IsBoolean,
  IsDate,
  IsDecimal,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const HEDGE_TYPES = ['cash_flow', 'fair_value', 'net_investment'] as const;
export const HEDGE_STATUSES = ['open', 'settled', 'matured', 'cancelled'] as const;
export const HEDGE_INSTRUMENT_TYPES = [
  'forward',
  'option',
  'swap',
  'futures',
  'money_market',
] as const;
export const EXPOSURE_TYPES = [
  'receivable',
  'payable',
  'forecast_transaction',
  'foreign_currency_loan',
  'net_investment',
] as const;
export const EFFECTIVENESS_RESULTS = ['effective', 'ineffective', 'watch'] as const;
export const EXPOSURE_STATUSES = [
  'open',
  'partially_hedged',
  'fully_hedged',
  'matured',
  'closed',
] as const;

export class CreateFxExposureDto {
  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsIn(EXPOSURE_TYPES)
  exposureType!: ExposureType;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsNumber()
  @Min(0)
  functionalAmount!: number;

  @IsDate()
  transactionDate!: Date;

  @IsDate()
  dueDate!: Date;

  @IsString()
  @IsNotEmpty()
  baseCurrency!: string;

  @IsNumber()
  @Min(0.000001)
  spotRate!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  hedgedPercent?: number;

  @IsIn(EXPOSURE_STATUSES)
  @IsOptional()
  status?: ExposureStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateFxExposureDto {
  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(EXPOSURE_TYPES)
  @IsOptional()
  exposureType?: ExposureType;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0.01)
  @IsOptional()
  amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  functionalAmount?: number;

  @IsDate()
  @IsOptional()
  dueDate?: Date;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  hedgedPercent?: number;

  @IsIn(EXPOSURE_STATUSES)
  @IsOptional()
  status?: ExposureStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}

export type ExposureStatus =
  | 'open'
  | 'partially_hedged'
  | 'fully_hedged'
  | 'matured'
  | 'closed';

export type ExposureType = (typeof EXPOSURE_TYPES)[number];

export class ExposureStatusDto {
  @IsIn(EXPOSURE_STATUSES)
  status!: ExposureStatus;
}

export class CreateFxHedgeDto {
  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsIn(HEDGE_TYPES)
  hedgeType!: HedgeType;

  @IsIn(HEDGE_INSTRUMENT_TYPES)
  instrumentType!: HedgeInstrumentType;

  @IsString()
  @IsNotEmpty()
  currencyPair!: string;

  @IsNumber()
  @Min(0.01)
  notional!: number;

  @IsNumber()
  @Min(0.000001)
  contractRate!: number;

  @IsNumber()
  @Min(0.000001)
  spotRateAtInitiation!: number;

  @IsDate()
  tradeDate!: Date;

  @IsDate()
  maturityDate!: Date;

  @IsNumber()
  @IsOptional()
  forwardPoints?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  premiumPaid?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  premiumReceived?: number;

  @IsIn(HEDGE_STATUSES)
  @IsOptional()
  status?: HedgeStatus;

  @IsString()
  @IsOptional()
  counterparty?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export type HedgeType = (typeof HEDGE_TYPES)[number];
export type HedgeStatus = (typeof HEDGE_STATUSES)[number];
export type HedgeInstrumentType = (typeof HEDGE_INSTRUMENT_TYPES)[number];

export class UpdateFxHedgeDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsIn(HEDGE_TYPES)
  @IsOptional()
  hedgeType?: HedgeType;

  @IsIn(HEDGE_INSTRUMENT_TYPES)
  @IsOptional()
  instrumentType?: HedgeInstrumentType;

  @IsString()
  @IsOptional()
  currencyPair?: string;

  @IsNumber()
  @Min(0.01)
  @IsOptional()
  notional?: number;

  @IsNumber()
  @Min(0.000001)
  @IsOptional()
  contractRate?: number;

  @IsDate()
  @IsOptional()
  maturityDate?: Date;

  @IsNumber()
  @IsOptional()
  forwardPoints?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  premiumPaid?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  premiumReceived?: number;

  @IsIn(HEDGE_STATUSES)
  @IsOptional()
  status?: HedgeStatus;

  @IsString()
  @IsOptional()
  counterparty?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class HedgeStatusDto {
  @IsIn(HEDGE_STATUSES)
  status!: HedgeStatus;
}

export class CreateHedgeRelationshipDto {
  @IsUUID()
  exposureId!: string;

  @IsUUID()
  hedgeId!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  hedgeRatio?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateHedgeRelationshipDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  hedgeRatio?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  effectivenessPercent?: number;

  @IsIn(EFFECTIVENESS_RESULTS)
  @IsOptional()
  effectivenessResult?: EffectivenessResult;

  @IsString()
  @IsOptional()
  notes?: string;
}

export type EffectivenessResult = (typeof EFFECTIVENESS_RESULTS)[number];

export class RunEffectivenessTestDto {
  @IsUUID()
  relationshipId!: string;

  @IsDate()
  testDate!: Date;

  @IsString()
  @IsNotEmpty()
  method!: string;

  @IsNumber()
  @Min(0)
  @Max(200)
  effectivenessPercent!: number;

  @IsString()
  @IsOptional()
  detail?: string;

  @IsString()
  @IsOptional()
  testedBy?: string;
}

export class CreateMarkToMarketDto {
  @IsUUID()
  hedgeId!: string;

  @IsDate()
  valuationDate!: Date;

  @IsNumber()
  @Min(0.000001)
  marketRate!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ListFxExposureDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @IsOptional()
  page?: number;

  @IsNumber()
  @IsOptional()
  limit?: number;
}

export class ListFxHedgeDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  currencyPair?: string;

  @IsNumber()
  @IsOptional()
  page?: number;

  @IsNumber()
  @IsOptional()
  limit?: number;
}
