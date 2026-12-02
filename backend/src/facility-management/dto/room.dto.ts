import {
  IsBoolean,
  IsDateString,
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
import { ROOM_STATUSES, ROOM_TYPES } from '../entities';
import type { RoomStatus, RoomType } from '../entities';

const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return value;
  });

export class RoomQueryDto {
  @IsOptional()
  @IsString()
  facilityId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  search?: string;

  @IsOptional()
  @IsIn(ROOM_TYPES, { each: true })
  @Type(() => String)
  type?: RoomType[];

  @IsOptional()
  @IsIn(ROOM_STATUSES, { each: true })
  @Type(() => String)
  status?: RoomStatus[];

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isBookable?: boolean;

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

export class CreateRoomDto {
  @IsNotEmpty()
  @IsString()
  facilityId!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  code!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(ROOM_TYPES)
  type?: RoomType;

  @IsOptional()
  @IsIn(ROOM_STATUSES)
  status?: RoomStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  capacity?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  floorNumber?: number;

  @IsOptional()
  @IsString()
  wingSection?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasProjector?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasWhiteboard?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasVideoConference?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasPhone?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  airConditioning?: boolean;

  @IsOptional()
  @IsString()
  hourlyRate?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isBookable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  bookingLeadTimeHours?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  bookingMaxHours?: number;
}

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(ROOM_TYPES)
  type?: RoomType;

  @IsOptional()
  @IsIn(ROOM_STATUSES)
  status?: RoomStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  capacity?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  floorNumber?: number;

  @IsOptional()
  @IsString()
  wingSection?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasProjector?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasWhiteboard?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasVideoConference?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasPhone?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  airConditioning?: boolean;

  @IsOptional()
  @IsString()
  hourlyRate?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isBookable?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  bookingLeadTimeHours?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  bookingMaxHours?: number;
}

export class BookRoomDto {
  @IsNotEmpty()
  @IsString()
  roomId!: string;

  @IsNotEmpty()
  @IsDateString()
  startAt!: string;

  @IsNotEmpty()
  @IsDateString()
  endAt!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  bookedBy!: string;

  @IsNotEmpty()
  @IsString()
  bookedByEmail!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  attendeeCount?: number;
}

export class ReleaseRoomDto {
  @IsNotEmpty()
  @IsString()
  bookingId!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RoomBookingQueryDto {
  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  facilityId?: string;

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
