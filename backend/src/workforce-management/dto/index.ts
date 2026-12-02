import {
  IsString,
  IsOptional,
  IsInt,
  IsNumber,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  Min,
  Max,
  IsArray,
} from 'class-validator';
const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern'];
const EMPLOYEE_STATUSES = ['active', 'on_leave', 'suspended', 'terminated'];
const SHIFT_STATUSES = ['planned', 'published', 'completed', 'cancelled'];
const ENTRY_TYPES = ['automatic', 'manual', 'correction'];
const ENTRY_STATUSES = ['draft', 'approved', 'rejected'];
const LEAVE_TYPES = ['casual', 'sick', 'earned', 'unpaid', 'maternity'];
const LEAVE_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'cancelled'];
const PERIOD_STATUSES = ['draft', 'calculated', 'approved', 'paid', 'locked'];

export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty()
  employee_code!: string;

  @IsString()
  @IsNotEmpty()
  full_name!: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  designation?: string;

  @IsString()
  @IsIn(EMPLOYMENT_TYPES)
  @IsOptional()
  employment_type?: string;

  @IsDateString()
  @IsOptional()
  joining_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_salary?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(0)
  @Max(1440)
  @IsOptional()
  standard_minutes_per_day?: number;

  @IsBoolean()
  @IsOptional()
  overtime_eligible?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  pf_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  professional_tax?: number;

  @IsString()
  @IsOptional()
  bank_reference?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateEmployeeDto {
  @IsString()
  @IsNotEmpty()
  full_name!: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  designation?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  base_salary?: number;

  @IsInt()
  @Min(0)
  @Max(1440)
  @IsOptional()
  standard_minutes_per_day?: number;

  @IsBoolean()
  @IsOptional()
  overtime_eligible?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  pf_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  professional_tax?: number;

  @IsString()
  @IsOptional()
  bank_reference?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ChangeEmployeeStatusDto {
  @IsString()
  @IsIn(EMPLOYEE_STATUSES)
  status!: string;
}

export class CreateShiftDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsDateString()
  shift_date!: string;

  @IsDateString()
  @IsOptional()
  planned_start?: string;

  @IsDateString()
  @IsOptional()
  planned_end?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  break_minutes?: number;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsIn(SHIFT_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ClockEntryDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsOptional()
  shift_id?: string;

  @IsDateString()
  clock_in!: string;

  @IsDateString()
  @IsOptional()
  clock_out?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  break_minutes?: number;

  @IsString()
  @IsIn(ENTRY_TYPES)
  @IsOptional()
  entry_type?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ReviewTimeEntryDto {
  @IsString()
  @IsIn(['approved', 'rejected'])
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateLeaveDto {
  @IsString()
  @IsNotEmpty()
  employee_id!: string;

  @IsString()
  @IsIn(LEAVE_TYPES)
  leave_type!: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  end_date!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  half_days?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  holidays?: string[];

  @IsArray()
  @IsInt({ each: true })
  @IsOptional()
  weekly_off_days?: number[];

  @IsString()
  @IsOptional()
  reason?: string;
}

export class ReviewLeaveDto {
  @IsString()
  @IsIn(['approved', 'rejected', 'cancelled'])
  status!: string;

  @IsString()
  @IsOptional()
  decision_notes?: string;
}

export class CreatePayrollPeriodDto {
  @IsString()
  @IsNotEmpty()
  period_code!: string;

  @IsDateString()
  period_start!: string;

  @IsDateString()
  period_end!: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(1)
  @Max(31)
  working_days!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CalculatePayrollDto {
  @IsInt()
  @Min(1)
  @Max(31)
  working_days!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  pf_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  professional_tax?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  lwf?: number;

  @IsBoolean()
  @IsOptional()
  use_progressive_tax?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  holidays?: string[];
}

export class PeriodStatusDto {
  @IsString()
  @IsIn(PERIOD_STATUSES)
  status!: string;
}

export class PayslipStatusDto {
  @IsString()
  @IsIn(['approved', 'paid'])
  status!: string;
}

export { EMPLOYMENT_TYPES, EMPLOYEE_STATUSES, SHIFT_STATUSES, ENTRY_TYPES, ENTRY_STATUSES, LEAVE_TYPES, LEAVE_STATUSES, PERIOD_STATUSES };
