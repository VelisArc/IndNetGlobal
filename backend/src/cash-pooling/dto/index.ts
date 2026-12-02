import {
  IsArray,
  IsBoolean,
  IsCurrency,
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

export const POOL_TYPES = ['physical', 'notional'] as const;
export const POOL_STATUSES = ['active', 'suspended', 'closed'] as const;
export const ACCOUNT_ROLES = ['header', 'participant'] as const;
export const SWEEP_STATUSES = ['pending', 'approved', 'executed', 'rejected', 'cancelled'] as const;
export const SWEEP_DIRECTIONS = ['to_header', 'from_header'] as const;
export const SWEEP_FREQUENCIES = ['daily', 'weekly', 'monthly', 'on_demand'] as const;

export class CreateCashPoolDto {
  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(POOL_TYPES)
  @IsOptional()
  poolType?: 'physical' | 'notional';

  @IsString()
  @IsNotEmpty()
  baseCurrency!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  targetBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minimumBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maximumBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  sweepThreshold?: number;

  @IsIn(SWEEP_FREQUENCIES)
  @IsOptional()
  sweepFrequency?: 'daily' | 'weekly' | 'monthly' | 'on_demand';

  @IsBoolean()
  @IsOptional()
  autoSweep?: boolean;

  @IsBoolean()
  @IsOptional()
  interestAllocation?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateCashPoolDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsIn(POOL_TYPES)
  @IsOptional()
  poolType?: 'physical' | 'notional';

  @IsIn(POOL_STATUSES)
  @IsOptional()
  status?: 'active' | 'suspended' | 'closed';

  @IsString()
  @IsOptional()
  baseCurrency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  targetBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minimumBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maximumBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  sweepThreshold?: number;

  @IsIn(SWEEP_FREQUENCIES)
  @IsOptional()
  sweepFrequency?: 'daily' | 'weekly' | 'monthly' | 'on_demand';

  @IsBoolean()
  @IsOptional()
  autoSweep?: boolean;

  @IsBoolean()
  @IsOptional()
  interestAllocation?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PoolStatusDto {
  @IsIn(POOL_STATUSES)
  status!: 'active' | 'suspended' | 'closed';
}

export class AddPoolAccountDto {
  @IsString()
  @IsNotEmpty()
  bankName!: string;

  @IsString()
  @IsNotEmpty()
  accountNumber!: string;

  @IsString()
  @IsOptional()
  iban?: string;

  @IsString()
  @IsOptional()
  swiftBic?: string;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsIn(ACCOUNT_ROLES)
  @IsOptional()
  accountRole?: 'header' | 'participant';

  @IsNumber()
  @Min(0)
  @IsOptional()
  targetBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  availableBalance?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdatePoolAccountDto {
  @IsString()
  @IsOptional()
  bankName?: string;

  @IsString()
  @IsOptional()
  accountNumber?: string;

  @IsString()
  @IsOptional()
  iban?: string;

  @IsString()
  @IsOptional()
  swiftBic?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsIn(ACCOUNT_ROLES)
  @IsOptional()
  accountRole?: 'header' | 'participant';

  @IsNumber()
  @Min(0)
  @IsOptional()
  currentBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  targetBalance?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  availableBalance?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateSweepInstructionDto {
  @IsUUID()
  poolId!: string;

  @IsUUID()
  fromAccountId!: string;

  @IsUUID()
  toAccountId!: string;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsIn(SWEEP_DIRECTIONS)
  @IsOptional()
  direction?: 'to_header' | 'from_header';

  @IsDate()
  @IsOptional()
  scheduledAt?: Date;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class ApproveSweepDto {
  @IsIn(SWEEP_STATUSES)
  status!: 'approved' | 'rejected';

  @IsString()
  @IsOptional()
  reference?: string;
}

export class ExecuteSweepDto {
  @IsString()
  @IsNotEmpty()
  bankReference!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fees?: number;

  @IsString()
  @IsOptional()
  confirmationNotes?: string;
}

export class SnapshotLiquidityDto {
  @IsDate()
  @IsOptional()
  snapshotDate?: Date;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateLiquidityForecastDto {
  @IsDate()
  forecastDate!: Date;

  @IsString()
  @IsNotEmpty()
  currency!: string;

  @IsNumber()
  @Min(0)
  projectedBalance!: number;

  @IsNumber()
  @Min(0)
  projectedInflow!: number;

  @IsNumber()
  @Min(0)
  projectedOutflow!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  confidence?: number;

  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  assumptions?: string;
}

export class ListPoolDto {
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
