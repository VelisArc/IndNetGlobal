import {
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
} from 'class-validator';

const PROGRAM_TYPES = ['referral', 'affiliate'];
const REWARD_TYPES = ['credit', 'cash', 'gift_card', 'percentage'];

export class CreateProgramDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(PROGRAM_TYPES)
  @IsOptional()
  type?: string;

  @IsIn(REWARD_TYPES)
  @IsOptional()
  reward_type?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  reward_amount?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  min_qualifying_amount?: number;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  attribution_days?: number;

  @IsBoolean()
  @IsOptional()
  block_self_referral?: boolean;

  @IsInt()
  @Min(0)
  @IsOptional()
  max_rewards?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateProgramDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsIn(REWARD_TYPES)
  @IsOptional()
  reward_type?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  reward_amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  min_qualifying_amount?: number;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  attribution_days?: number;

  @IsBoolean()
  @IsOptional()
  block_self_referral?: boolean;

  @IsInt()
  @Min(0)
  @IsOptional()
  max_rewards?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ProgramStatusDto {
  @IsIn(['draft', 'active', 'paused', 'closed'])
  status!: string;
}

export class CreateReferralDto {
  @IsUUID()
  program_id!: string;

  @IsString()
  referrer_ref!: string;

  @IsString()
  @IsOptional()
  referrer_name?: string;

  @IsString()
  @IsOptional()
  referred_ref?: string;

  @IsString()
  @IsOptional()
  referred_name?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class QualifyDto {
  @IsString()
  qualifying_order_ref!: string;

  @IsNumber()
  @Min(0)
  qualifying_amount!: number;
}

export class RejectDto {
  @IsString()
  reason!: string;
}