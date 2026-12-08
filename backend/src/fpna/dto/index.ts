import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsObject,
  IsOptional, IsString, Min, Max, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FpnaPlanStatus, FpnaPlanType } from '../entities/fpna-plan.entity';
import { FpnaCategory } from '../entities/fpna-budget-line.entity';
import { FpnaScenarioType } from '../entities/fpna-scenario.entity';
import { VarianceAlertStatus } from '../entities/fpna-variance-alert.entity';

export class CreateFpnaPlanDto {
  @IsString() name: string;
  @IsString() fiscalYear: string;
  @IsOptional() @IsEnum(FpnaPlanType) planType?: FpnaPlanType;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
}

export class UpdateFpnaPlanDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEnum(FpnaPlanType) planType?: FpnaPlanType;
  @IsOptional() @IsEnum(FpnaPlanStatus) status?: FpnaPlanStatus;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
}

export class ListFpnaPlansDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(FpnaPlanStatus) status?: FpnaPlanStatus;
  @IsOptional() @IsEnum(FpnaPlanType) planType?: FpnaPlanType;
  @IsOptional() @IsString() fiscalYear?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class CreateBudgetLineDto {
  @IsEnum(FpnaCategory) category: FpnaCategory;
  @IsString() costCenter: string;
  @IsOptional() @IsString() accountCode?: string;
  @IsString() period: string;
  @Type(() => Number) @IsNumber() @Min(0) budgetAmount: number;
  @IsOptional() @Type(() => Number) @IsNumber() actualAmount?: number;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateBudgetLineDto {
  @IsOptional() @IsEnum(FpnaCategory) category?: FpnaCategory;
  @IsOptional() @IsString() costCenter?: string;
  @IsOptional() @IsString() period?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) budgetAmount?: number;
  @IsOptional() @Type(() => Number) @IsNumber() actualAmount?: number;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() notes?: string;
}

export class ActualsInputDto {
  @IsString() costCenter: string;
  @IsString() period: string;
  @Type(() => Number) @IsNumber() actualAmount: number;
  @IsOptional() @IsString() accountCode?: string;
}

export class SubmitActualsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActualsInputDto)
  lines: ActualsInputDto[];
}

export class CreateScenarioDto {
  @IsString() name: string;
  @IsOptional() @IsEnum(FpnaScenarioType) scenarioType?: FpnaScenarioType;
  @IsOptional() @IsObject() assumptions?: Record<string, number>;
  @IsOptional() @Type(() => Number) @IsNumber() probabilityWeight?: number;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class UpdateScenarioDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsObject() assumptions?: Record<string, number>;
  @IsOptional() @Type(() => Number) @IsNumber() probabilityWeight?: number;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class UpdateVarianceAlertDto {
  @IsOptional() @IsEnum(VarianceAlertStatus) status?: VarianceAlertStatus;
}

export class RollingForecastDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(36) periods?: number;
}
