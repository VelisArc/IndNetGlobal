import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  Min,
  MaxLength,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BudgetType, BudgetStatus, BudgetPeriodType } from '../entities/budget.entity';

export class CreateBudgetLineDto {
  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  @Min(1)
  period: number;

  @IsDateString()
  period_start_date: string;

  @IsDateString()
  period_end_date: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Type(() => Number)
  budgeted_amount: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUUID()
  account_id: string;
}

export class CreateBudgetDto {
  @IsString()
  @MaxLength(50)
  code: string;

  @IsString()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(BudgetType)
  type: BudgetType;

  @IsOptional()
  @IsEnum(BudgetPeriodType)
  period_type?: BudgetPeriodType = BudgetPeriodType.ANNUAL;

  @IsNumber()
  @Type(() => Number)
  fiscal_year: number;

  @IsDateString()
  start_date: string;

  @IsDateString()
  end_date: string;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'USD';

  @IsOptional()
  @IsUUID()
  parent_budget_id?: string;

  @IsOptional()
  @IsUUID()
  department_id?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsString()
  assumptions?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateBudgetLineDto)
  lines: CreateBudgetLineDto[];
}

export class UpdateBudgetDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(BudgetPeriodType)
  period_type?: BudgetPeriodType;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;

  @IsOptional()
  @IsUUID()
  parent_budget_id?: string;

  @IsOptional()
  @IsUUID()
  department_id?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsString()
  assumptions?: string;
}

export class BudgetQueryDto {
  @IsOptional()
  @IsEnum(BudgetType)
  type?: BudgetType;

  @IsOptional()
  @IsEnum(BudgetStatus)
  status?: BudgetStatus;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  fiscal_year?: number;

  @IsOptional()
  @IsEnum(BudgetPeriodType)
  period_type?: BudgetPeriodType;

  @IsOptional()
  @IsUUID()
  department_id?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  limit?: number = 50;
}

export class SubmitBudgetDto {
  @IsOptional()
  @IsString()
  submission_notes?: string;
}

export class ApproveBudgetDto {
  @IsOptional()
  @IsString()
  approval_notes?: string;
}

export class BudgetVarianceReportDto {
  @IsUUID()
  budget_id: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  period?: number;
}