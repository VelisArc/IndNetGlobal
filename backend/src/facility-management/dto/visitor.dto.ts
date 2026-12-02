import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ID_TYPES, VISIT_STATUSES, VISITOR_TYPES } from '../entities';
import type { IdType, VisitStatus, VisitorType } from '../entities';

const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return value;
  });

export class VisitorQueryDto {
  @IsOptional()
  @IsString()
  facilityId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  search?: string;

  @IsOptional()
  @IsIn(VISITOR_TYPES, { each: true })
  @Type(() => String)
  type?: VisitorType[];

  @IsOptional()
  @IsIn(VISIT_STATUSES, { each: true })
  @Type(() => String)
  status?: VisitStatus[];

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}

export class CreateVisitorDto {
  @IsNotEmpty()
  @IsString()
  facilityId!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(VISITOR_TYPES)
  type?: VisitorType;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsOptional()
  @IsString()
  hostName?: string;

  @IsOptional()
  @IsString()
  hostEmail?: string;

  @IsOptional()
  @IsString()
  hostPhone?: string;

  @IsOptional()
  @IsIn(ID_TYPES)
  idType?: IdType;

  @IsOptional()
  @IsString()
  idNumber?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  expectedDurationMinutes?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateVisitorDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(VISITOR_TYPES)
  type?: VisitorType;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsOptional()
  @IsString()
  hostName?: string;

  @IsOptional()
  @IsString()
  hostEmail?: string;

  @IsOptional()
  @IsString()
  hostPhone?: string;

  @IsOptional()
  @IsIn(ID_TYPES)
  idType?: IdType;

  @IsOptional()
  @IsString()
  idNumber?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  expectedDurationMinutes?: number;

  @IsOptional()
  @IsIn(VISIT_STATUSES)
  status?: VisitStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CheckInVisitorDto {
  @IsNotEmpty()
  @IsString()
  visitorId!: string;

  @IsOptional()
  @IsString()
  checkInBy?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  badgeIssued?: boolean;

  @IsOptional()
  @IsString()
  badgeNumber?: string;
}

export class CheckOutVisitorDto {
  @IsNotEmpty()
  @IsString()
  visitorId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
