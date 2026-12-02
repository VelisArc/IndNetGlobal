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
import {
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  WORK_ORDER_TYPES,
} from '../entities';
import type {
  WorkOrderPriority,
  WorkOrderStatus,
  WorkOrderType,
} from '../entities';

const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    return value;
  });

export class WorkOrderQueryDto {
  @IsOptional()
  @IsString()
  facilityId?: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  deskId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  search?: string;

  @IsOptional()
  @IsIn(WORK_ORDER_TYPES, { each: true })
  @Type(() => String)
  type?: WorkOrderType[];

  @IsOptional()
  @IsIn(WORK_ORDER_PRIORITIES, { each: true })
  @Type(() => String)
  priority?: WorkOrderPriority[];

  @IsOptional()
  @IsIn(WORK_ORDER_STATUSES, { each: true })
  @Type(() => String)
  status?: WorkOrderStatus[];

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

export class CreateWorkOrderDto {
  @IsNotEmpty()
  @IsString()
  facilityId!: string;

  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  deskId?: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(WORK_ORDER_TYPES)
  type?: WorkOrderType;

  @IsOptional()
  @IsIn(WORK_ORDER_PRIORITIES)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsIn(WORK_ORDER_STATUSES)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsString()
  reportedBy?: string;

  @IsOptional()
  @IsString()
  reportedByEmail?: string;

  @IsOptional()
  @IsString()
  assignedTo?: string;

  @IsOptional()
  @IsString()
  assignedToEmail?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsString()
  estimatedHours?: string;

  @IsOptional()
  @IsString()
  costEstimate?: string;

  @IsOptional()
  @IsString()
  partsRequired?: string;

  @IsOptional()
  @IsString()
  vendorName?: string;

  @IsOptional()
  @IsString()
  vendorContact?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsString()
  recurrenceCron?: string;
}

export class UpdateWorkOrderDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(WORK_ORDER_TYPES)
  type?: WorkOrderType;

  @IsOptional()
  @IsIn(WORK_ORDER_PRIORITIES)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsIn(WORK_ORDER_STATUSES)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsString()
  assignedTo?: string;

  @IsOptional()
  @IsString()
  assignedToEmail?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsDateString()
  resolvedAt?: string;

  @IsOptional()
  @IsDateString()
  closedAt?: string;

  @IsOptional()
  @IsString()
  estimatedHours?: string;

  @IsOptional()
  @IsString()
  actualHours?: string;

  @IsOptional()
  @IsString()
  costEstimate?: string;

  @IsOptional()
  @IsString()
  costActual?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @IsOptional()
  @IsString()
  partsRequired?: string;

  @IsOptional()
  @IsString()
  vendorName?: string;

  @IsOptional()
  @IsString()
  vendorContact?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsString()
  recurrenceCron?: string;
}

export class AssignWorkOrderDto {
  @IsNotEmpty()
  @IsString()
  workOrderId!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  assignedTo!: string;

  @IsNotEmpty()
  @IsString()
  assignedToEmail!: string;
}

export class TransitionWorkOrderDto {
  @IsNotEmpty()
  @IsIn(WORK_ORDER_STATUSES)
  status!: WorkOrderStatus;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}
