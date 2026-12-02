import {
  IsBoolean,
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
import { DESK_STATUSES, DESK_TYPES } from '../entities';
import type { DeskStatus, DeskType } from '../entities';

const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return value;
  });

export class DeskQueryDto {
  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  search?: string;

  @IsOptional()
  @IsIn(DESK_TYPES, { each: true })
  @Type(() => String)
  type?: DeskType[];

  @IsOptional()
  @IsIn(DESK_STATUSES, { each: true })
  @Type(() => String)
  status?: DeskStatus[];

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isAccessible?: boolean;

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

export class CreateDeskDto {
  @IsNotEmpty()
  @IsString()
  roomId!: string;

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
  @IsIn(DESK_TYPES)
  type?: DeskType;

  @IsOptional()
  @IsIn(DESK_STATUSES)
  status?: DeskStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  floorNumber?: number;

  @IsOptional()
  @IsString()
  rowLabel?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasMonitor?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasDockingStation?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasPhone?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isAccessible?: boolean;
}

export class UpdateDeskDto {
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
  @IsIn(DESK_TYPES)
  type?: DeskType;

  @IsOptional()
  @IsIn(DESK_STATUSES)
  status?: DeskStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  floorNumber?: number;

  @IsOptional()
  @IsString()
  rowLabel?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasMonitor?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasDockingStation?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasPhone?: boolean;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isAccessible?: boolean;
}

export class AssignDeskDto {
  @IsNotEmpty()
  @IsString()
  deskId!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  assignedTo!: string;

  @IsNotEmpty()
  @IsString()
  assignedToEmail!: string;
}

export class ReleaseDeskDto {
  @IsNotEmpty()
  @IsString()
  deskId!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
