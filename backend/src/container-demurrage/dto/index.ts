import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const CONTAINER_TYPES = ['20GP', '40GP', '40HC', '20RF', '40RF', '45HC', 'LCL', 'custom'];
const EVENT_TYPES = ['discharge', 'gate_in', 'gate_out', 'empty_return', 'hold', 'available'];

export class CreateContainerDto {
  @IsString()
  number!: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  booking_ref?: string;

  @IsString()
  @IsOptional()
  shipment_ref?: string;

  @IsString()
  @IsOptional()
  port?: string;

  @IsString()
  @IsOptional()
  terminal?: string;

  @IsInt()
  @Min(0)
  @Max(60)
  @IsOptional()
  free_time_days?: number;

  @IsDateString()
  @IsOptional()
  last_free_day?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  demurrage_rate_per_day?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  detention_rate_per_day?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateContainerDto {
  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  booking_ref?: string;

  @IsString()
  @IsOptional()
  shipment_ref?: string;

  @IsString()
  @IsOptional()
  port?: string;

  @IsString()
  @IsOptional()
  terminal?: string;

  @IsInt()
  @Min(0)
  @Max(60)
  @IsOptional()
  free_time_days?: number;

  @IsDateString()
  @IsOptional()
  last_free_day?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  demurrage_rate_per_day?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  detention_rate_per_day?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class ContainerStatusDto {
  @IsIn(['in_transit', 'discharged', 'on_dwell', 'gate_out', 'returned', 'closed'])
  status!: string;
}

export class ContainerEventDto {
  @IsIn(EVENT_TYPES)
  event_type!: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsDateString()
  occurred_at!: string;

  @IsString()
  @IsOptional()
  note?: string;
}

export class RateTierDto {
  @IsInt()
  @Min(1)
  from_day!: number;

  @IsInt()
  @Min(1)
  to_day!: number;

  @IsNumber()
  @Min(0)
  rate!: number;
}

export class AccrueDto {
  @IsIn(['demurrage', 'detention'])
  charge_type!: string;

  @IsDateString()
  @IsOptional()
  as_of?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RateTierDto)
  @IsOptional()
  tiers?: RateTierDto[];
}

export class AccrualStatusDto {
  @IsIn(['accrued', 'waived', 'billed'])
  status!: string;

  @IsString()
  @IsOptional()
  note?: string;
}