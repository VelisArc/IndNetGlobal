import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

const COST_TYPES = ['material', 'labour', 'overhead', 'subcontract', 'expense'];

export class CreateJobDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  customer_name?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  revenue_amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overhead_rate_pct?: number;

  @IsDateString()
  @IsOptional()
  start_date?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateProgressDto {
  @IsNumber()
  @Min(0)
  percent_complete!: number;
}

export class CreateEntryDto {
  @IsString()
  period!: string;

  @IsIn(COST_TYPES)
  cost_type!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @IsOptional()
  reference?: string;
}

export class CreateMilestoneDto {
  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  planned_value!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  planned_pct?: number;
}

export class UpdateJobDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  customer_name?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget_amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  revenue_amount?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overhead_rate_pct?: number;

  @IsIn(['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'])
  @IsOptional()
  status?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AddCostDto {
  @IsIn(COST_TYPES)
  type!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsDateString()
  entry_date!: string;

  @IsString()
  @IsOptional()
  reference?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}