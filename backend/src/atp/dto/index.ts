import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DEMAND_TYPES = [
  'sales_order',
  'purchase_order',
  'production_order',
  'transfer_order',
  'forecast',
  'manual',
] as const;
const SUPPLY_TYPES = [
  'purchase_order',
  'production_order',
  'transfer_in',
  'stock_receipt',
  'on_hand',
  'safety_stock',
] as const;
const HORIZON_TYPES = ['daily', 'weekly', 'monthly'] as const;
const CONSUMPTION_METHODS = ['forward', 'backward'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDemandDto {
  @IsUUID()
  itemId!: string;

  @IsString()
  @IsNotEmpty()
  itemCode!: string;

  @IsString()
  @IsNotEmpty()
  itemName!: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  warehouseCode?: string;

  @IsIn(DEMAND_TYPES)
  demandType!: AtpDemandType;

  @IsUUID()
  @IsOptional()
  sourceId?: string;

  @IsString()
  @IsOptional()
  sourceCode?: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @Matches(DATE_RE, { message: 'requiredDate must be YYYY-MM-DD' })
  requiredDate!: string;

  @IsNumber()
  @Min(0)
  @Max(1000)
  @IsOptional()
  priority?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateDemandDto {
  @IsString()
  @IsOptional()
  itemCode?: string;

  @IsString()
  @IsOptional()
  itemName?: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  warehouseCode?: string;

  @IsIn(DEMAND_TYPES)
  @IsOptional()
  demandType?: AtpDemandType;

  @IsUUID()
  @IsOptional()
  sourceId?: string;

  @IsString()
  @IsOptional()
  sourceCode?: string;

  @IsNumber()
  @Min(0.0001)
  @IsOptional()
  quantity?: number;

  @Matches(DATE_RE, { message: 'requiredDate must be YYYY-MM-DD' })
  @IsOptional()
  requiredDate?: string;

  @IsNumber()
  @Min(0)
  @Max(1000)
  @IsOptional()
  priority?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateSupplyDto {
  @IsUUID()
  itemId!: string;

  @IsString()
  @IsNotEmpty()
  itemCode!: string;

  @IsString()
  @IsNotEmpty()
  itemName!: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  warehouseCode?: string;

  @IsIn(SUPPLY_TYPES)
  supplyType!: AtpSupplyType;

  @IsUUID()
  @IsOptional()
  sourceId?: string;

  @IsString()
  @IsOptional()
  sourceCode?: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @Matches(DATE_RE, { message: 'availableDate must be YYYY-MM-DD' })
  availableDate!: string;

  @Matches(DATE_RE, { message: 'expiresOn must be YYYY-MM-DD' })
  @IsOptional()
  expiresOn?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateSupplyDto {
  @IsString()
  @IsOptional()
  itemCode?: string;

  @IsString()
  @IsOptional()
  itemName?: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  warehouseCode?: string;

  @IsIn(SUPPLY_TYPES)
  @IsOptional()
  supplyType?: AtpSupplyType;

  @IsUUID()
  @IsOptional()
  sourceId?: string;

  @IsString()
  @IsOptional()
  sourceCode?: string;

  @IsNumber()
  @Min(0.0001)
  @IsOptional()
  quantity?: number;

  @Matches(DATE_RE, { message: 'availableDate must be YYYY-MM-DD' })
  @IsOptional()
  availableDate?: string;

  @Matches(DATE_RE, { message: 'expiresOn must be YYYY-MM-DD' })
  @IsOptional()
  expiresOn?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateSnapshotDto {
  @IsUUID()
  itemId!: string;

  @IsString()
  @IsNotEmpty()
  itemCode!: string;

  @IsString()
  @IsNotEmpty()
  itemName!: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  warehouseCode?: string;

  @Matches(DATE_RE, { message: 'snapshotDate must be YYYY-MM-DD' })
  snapshotDate!: string;

  @IsIn(HORIZON_TYPES)
  horizon!: AtpHorizonType;
}

export class UpdatePolicyDto {
  @IsUUID()
  @IsOptional()
  itemId?: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsNumber()
  @Min(0)
  @Max(365)
  @IsOptional()
  timeFenceDays?: number;

  @IsNumber()
  @Min(0)
  @Max(365)
  @IsOptional()
  demandTimeFenceDays?: number;

  @IsNumber()
  @Min(0)
  @Max(365)
  @IsOptional()
  supplyTimeFenceDays?: number;

  @IsNumber()
  @Min(1)
  @Max(3650)
  @IsOptional()
  horizonDays?: number;

  @IsBoolean()
  @IsOptional()
  includeSafetyStock?: boolean;

  @IsBoolean()
  @IsOptional()
  includeOnHand?: boolean;

  @IsBoolean()
  @IsOptional()
  includePurchaseOrders?: boolean;

  @IsBoolean()
  @IsOptional()
  includeProductionOrders?: boolean;

  @IsBoolean()
  @IsOptional()
  includeTransfersIn?: boolean;

  @IsBoolean()
  @IsOptional()
  includeForecasts?: boolean;

  @IsIn(CONSUMPTION_METHODS)
  @IsOptional()
  consumptionMethod?: AtpConsumptionMethod;

  @IsBoolean()
  @IsOptional()
  peggingEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  autoPromise?: boolean;
}

export class CalculateAtpDto {
  @IsUUID()
  itemId!: string;

  @IsUUID()
  @IsOptional()
  warehouseId?: string;

  @IsIn(HORIZON_TYPES)
  @IsOptional()
  horizon?: AtpHorizonType;

  @IsNumber()
  @Min(1)
  @Max(3650)
  @IsOptional()
  horizonDays?: number;

  @IsBoolean()
  @IsOptional()
  forceRecalc?: boolean;
}

export class PromiseDemandDto {
  @IsUUID()
  demandId!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @Matches(DATE_RE, { message: 'promisedDate must be YYYY-MM-DD' })
  promisedDate!: string;

  @IsBoolean()
  @IsOptional()
  isCtp?: boolean;

  @IsUUID()
  @IsOptional()
  supplyId?: string;
}

export class ListQuery {
  @IsNumber()
  @Min(1)
  @IsOptional()
  page?: number;

  @IsNumber()
  @Min(1)
  @Max(500)
  @IsOptional()
  limit?: number;

  @IsString()
  @IsOptional()
  itemId?: string;

  @IsString()
  @IsOptional()
  warehouseId?: string;

  @IsString()
  @IsOptional()
  demandType?: string;

  @IsString()
  @IsOptional()
  supplyType?: string;

  @IsString()
  @IsOptional()
  from?: string;

  @IsString()
  @IsOptional()
  to?: string;
}

export type AtpDemandType = (typeof DEMAND_TYPES)[number];
export type AtpSupplyType = (typeof SUPPLY_TYPES)[number];
export type AtpHorizonType = (typeof HORIZON_TYPES)[number];
export type AtpConsumptionMethod = (typeof CONSUMPTION_METHODS)[number];

export interface AtpDayNetting {
  date: string;
  demand: number;
  supply: number;
  atp: number;
  ctp: number;
  netChange: number;
}

export interface AtpCalculationResult {
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId?: string;
  onHand: number;
  availableToPromise: number;
  capableToPromise: number;
  netChange: number;
  firstPromiseDate: string | null;
  firstCpPromiseDate: string | null;
  totalDemand: number;
  totalSupply: number;
  daily: AtpDayNetting[];
  weekly: AtpDayNetting[];
  monthly: AtpDayNetting[];
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}