import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsPositive,
  IsNumber,
  Min,
  Max,
  IsDateString,
  IsBoolean,
  IsArray,
  IsObject,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TimeEntryStatus, TimeEntryType, TimesheetStatus, TimeOffType, TimeOffStatus } from '../entities/time-entry.entity';

export class CreateTimeEntryDto {
  @IsUUID()
  userId: string;

  @IsDateString()
  entryDate: string;

  @IsDateString()
  startTime: string;

  @IsDateString()
  endTime?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  breakMinutes?: number;

  @IsEnum(TimeEntryType)
  type: TimeEntryType;

  @IsOptional()
  @IsString()
  projectCode?: string;

  @IsOptional()
  @IsString()
  taskCode?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsBoolean()
  isClockIn?: boolean;

  @IsOptional()
  @IsString()
  clockInLocation?: string;

  @IsOptional()
  @IsString()
  clockInIp?: string;
}

export class UpdateTimeEntryDto {
  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsDateString()
  endTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  breakMinutes?: number;

  @IsOptional()
  @IsEnum(TimeEntryType)
  type?: TimeEntryType;

  @IsOptional()
  @IsString()
  projectCode?: string;

  @IsOptional()
  @IsString()
  taskCode?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isClockIn?: boolean;

  @IsOptional()
  @IsString()
  clockInLocation?: string;

  @IsOptional()
  @IsString()
  clockInIp?: string;
}

export class ListTimeEntriesQuery {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsEnum(TimeEntryStatus)
  status?: TimeEntryStatus;

  @IsOptional()
  @IsEnum(TimeEntryType)
  type?: TimeEntryType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SubmitTimesheetDto {
  @IsUUID()
  userId: string;

  @IsDateString()
  weekStart: string;

  @IsDateString()
  weekEnd: string;
}

export class ApproveTimesheetDto {
  @IsString()
  notes?: string;
}

export class CreateTimeOffRequestDto {
  @IsEnum(TimeOffType)
  type: TimeOffType;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalDays: number;

  @IsString()
  reason: string;
}

export class ApproveTimeOffDto {
  @IsEnum(TimeOffStatus)
  status: TimeOffStatus;

  @IsOptional()
  @IsString()
  comments?: string;
}

export interface TimeTrackingStats {
  totalEntries: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  pendingEntries: number;
  approvedEntries: number;
  rejectedEntries: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
}

export interface UserTimeSummary {
  userId: string;
  userName: string;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  entryCount: number;
}
