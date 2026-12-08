import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsObject,
  IsOptional, IsString, Min, Max, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PayFrequency, PayrollRunStatus } from '../entities/payroll-run.entity';
import { AdjustmentType } from '../entities/payroll-adjustment.entity';

export class CreatePayrollRunDto {
  @IsString() name: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
  @IsOptional() @IsEnum(PayFrequency) payFrequency?: PayFrequency;
  @IsOptional() @IsString() currency?: string;
}

export class UpdatePayrollRunDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
  @IsOptional() @IsEnum(PayFrequency) payFrequency?: PayFrequency;
  @IsOptional() @IsEnum(PayrollRunStatus) status?: PayrollRunStatus;
}

export class ListPayrollRunsDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(PayrollRunStatus) status?: PayrollRunStatus;
  @IsOptional() @IsEnum(PayFrequency) payFrequency?: PayFrequency;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class PayrollEmployeeInputDto {
  @IsString() employeeId: string;
  @IsString() employeeName: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsString() designation?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) basic?: number;
  @IsOptional() @IsObject() allowances?: Record<string, number>;
  @IsOptional() @IsObject() otherDeductions?: Record<string, number>;
}

export class GeneratePayslipsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PayrollEmployeeInputDto)
  employees: PayrollEmployeeInputDto[];
}

export class CreateAdjustmentDto {
  @IsString() employeeId: string;
  @IsOptional() @IsString() employeeName?: string;
  @IsEnum(AdjustmentType) type: AdjustmentType;
  @IsString() category: string;
  @Type(() => Number) @IsNumber() @Min(0) amount: number;
  @IsOptional() @IsString() reason?: string;
}

export class UpdateTaxSlabDto {
  @IsOptional() @IsArray() slabs?: Array<{ upTo: number | null; rate: number }>;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) standardDeduction?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) cessRate?: number;
  @IsOptional() @IsDateString() effectiveFrom?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateTaxSlabDto extends UpdateTaxSlabDto {
  @IsString() financialYear: string;
}

export class MarkPaidDto {
  @IsOptional() @IsString() paymentReference?: string;
}
