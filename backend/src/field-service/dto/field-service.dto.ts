import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  IsBoolean,
  IsInt,
} from 'class-validator';

import { Type } from 'class-transformer';
import { WorkOrderType, WorkOrderStatus, WorkOrderPriority } from '../entities/work-order.entity';
import { SkillLevel } from '../entities/technician-skill.entity';
import { TechnicianStatus } from '../entities/technician.entity';
import { ScheduleStatus } from '../entities/schedule.entity';

export class CreateWorkOrderDto {
  @IsEnum(WorkOrderType)
  work_order_type: WorkOrderType;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority = WorkOrderPriority.MEDIUM;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  customer_name?: string;

  @IsOptional()
  @IsString()
  customer_address?: string;

  @IsOptional()
  @IsString()
  customer_contact_name?: string;

  @IsOptional()
  @IsString()
  customer_contact_phone?: string;

  @IsOptional()
  @IsUUID()
  site_id?: string;

  @IsOptional()
  @IsString()
  site_name?: string;

  @IsOptional()
  @IsString()
  site_address?: string;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  product_serial_number?: string;

  @IsOptional()
  @IsUUID()
  asset_id?: string;

  @IsOptional()
  @IsString()
  asset_tag?: string;

  @IsOptional()
  @IsString()
  problem_description?: string;

  @IsOptional()
  @IsDateString()
  scheduled_start?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_hours?: number;

  @IsOptional()
  @IsUUID()
  assigned_technician_id?: string;

  @IsOptional()
  @IsUUID()
  backup_technician_id?: string;

  @IsOptional()
  @IsObject()
  required_skills?: Record<string, any>;

  @IsOptional()
  @IsObject()
  required_parts?: Record<string, any>;

  @IsOptional()
  @IsObject()
  required_tools?: Record<string, any>;

  @IsOptional()
  @IsObject()
  safety_requirements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkOrderTaskDto)
  tasks?: CreateWorkOrderTaskDto[];
}

export class CreateWorkOrderTaskDto {
  @IsInt()
  @Min(0)
  sequence: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  task_type?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_minutes?: number;

  @IsOptional()
  @IsObject()
  instructions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  acceptance_criteria?: Record<string, any>;
}

export class UpdateWorkOrderDto {
  @IsOptional()
  @IsEnum(WorkOrderType)
  work_order_type?: WorkOrderType;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  customer_name?: string;

  @IsOptional()
  @IsString()
  customer_address?: string;

  @IsOptional()
  @IsString()
  customer_contact_name?: string;

  @IsOptional()
  @IsString()
  customer_contact_phone?: string;

  @IsOptional()
  @IsUUID()
  site_id?: string;

  @IsOptional()
  @IsString()
  site_name?: string;

  @IsOptional()
  @IsString()
  site_address?: string;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsString()
  product_serial_number?: string;

  @IsOptional()
  @IsUUID()
  asset_id?: string;

  @IsOptional()
  @IsString()
  asset_tag?: string;

  @IsOptional()
  @IsString()
  problem_description?: string;

  @IsOptional()
  @IsString()
  resolution_description?: string;

  @IsOptional()
  @IsDateString()
  scheduled_start?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end?: Date;

  @IsOptional()
  @IsDateString()
  actual_start?: Date;

  @IsOptional()
  @IsDateString()
  actual_end?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_duration_hours?: number;

  @IsOptional()
  @IsUUID()
  assigned_technician_id?: string;

  @IsOptional()
  @IsUUID()
  backup_technician_id?: string;

  @IsOptional()
  @IsObject()
  required_skills?: Record<string, any>;

  @IsOptional()
  @IsObject()
  required_parts?: Record<string, any>;

  @IsOptional()
  @IsObject()
  required_tools?: Record<string, any>;

  @IsOptional()
  @IsObject()
  safety_requirements?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  labor_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  parts_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  travel_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_cost?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class WorkOrderQueryDto {
  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  site_id?: string;

  @IsOptional()
  @IsUUID()
  product_id?: string;

  @IsOptional()
  @IsUUID()
  asset_id?: string;

  @IsOptional()
  @IsUUID()
  assigned_technician_id?: string;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsEnum(WorkOrderType)
  work_order_type?: WorkOrderType;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsDateString()
  scheduled_start_from?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_start_to?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end_from?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end_to?: Date;

  @IsOptional()
  @IsBoolean()
  is_overdue?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sort_by?: string = 'scheduled_start';

  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sort_order?: 'ASC' | 'DESC' = 'ASC';
}

export class CreateWorkOrderTaskDto2 {
  @IsInt()
  @Min(0)
  sequence: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  task_type?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_minutes?: number;

  @IsOptional()
  @IsObject()
  instructions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  acceptance_criteria?: Record<string, any>;
}

export class UpdateWorkOrderTaskDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  task_type?: string;

  @IsOptional()
  @IsEnum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'SKIPPED', 'NOT_APPLICABLE'])
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_minutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_duration_minutes?: number;

  @IsOptional()
  @IsObject()
  instructions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  acceptance_criteria?: Record<string, any>;

  @IsOptional()
  @IsObject()
  results?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  completed_by_id?: string;

  @IsOptional()
  @IsDateString()
  completed_at?: Date;
}

export class CreateTimeEntryDto {
  @IsUUID()
  work_order_id: string;

  @IsUUID()
  technician_id: string;

  @IsDateString()
  date: Date;

  @IsNumber()
  @Min(0)
  hours: number;

  @IsOptional()
  @IsEnum(['REGULAR', 'OVERTIME', 'DOUBLE_TIME', 'TRAVEL', 'STANDBY'])
  time_type?: string = 'REGULAR';

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateTimeEntryDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  hours?: number;

  @IsOptional()
  @IsEnum(['REGULAR', 'OVERTIME', 'DOUBLE_TIME', 'TRAVEL', 'STANDBY'])
  time_type?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreatePartDto {
  @IsUUID()
  work_order_id: string;

  @IsUUID()
  product_id: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsString()
  unit_of_measure?: string = 'EA';

  @IsNumber()
  @Min(0)
  unit_cost: number;

  @IsOptional()
  @IsUUID()
  warehouse_id?: string;

  @IsOptional()
  @IsEnum(['CONSUMED', 'RETURNED', 'DAMAGED', 'WRONG_PART'])
  disposition?: string = 'CONSUMED';

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdatePartDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsString()
  unit_of_measure?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unit_cost?: number;

  @IsOptional()
  @IsUUID()
  warehouse_id?: string;

  @IsOptional()
  @IsEnum(['CONSUMED', 'RETURNED', 'DAMAGED', 'WRONG_PART'])
  disposition?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateSignatureDto {
  @IsUUID()
  work_order_id: string;

  @IsUUID()
  signed_by_id: string;

  @IsEnum(['TECHNICIAN', 'CUSTOMER', 'SUPERVISOR', 'WITNESS'])
  signer_role: string;

  @IsString()
  signature_data: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateTechnicianDto {
  @IsUUID()
  user_id: string;

  @IsString()
  employee_id: string;

  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus = TechnicianStatus.ACTIVE;

  @IsOptional()
  @IsObject()
  skills?: Record<string, any>;

  @IsOptional()
  @IsObject()
  certifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  licenses?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

  @IsOptional()
  @IsObject()
  service_territories?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  overtime_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_diem_rate?: number;

  @IsOptional()
  @IsObject()
  availability_schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  vehicle_info?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateTechnicianDto {
  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus;

  @IsOptional()
  @IsObject()
  skills?: Record<string, any>;

  @IsOptional()
  @IsObject()
  certifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  licenses?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

  @IsOptional()
  @IsObject()
  service_territories?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  overtime_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_diem_rate?: number;

  @IsOptional()
  @IsObject()
  availability_schedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  current_location?: Record<string, any>;

  @IsOptional()
  @IsObject()
  vehicle_info?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateScheduleDto {
  @IsDateString()
  date: Date;

  @IsOptional()
  @IsUUID()
  technician_id?: string;

  @IsOptional()
  @IsDateString()
  shift_start?: Date;

  @IsOptional()
  @IsDateString()
  shift_end?: Date;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  work_order_ids?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateScheduleDto {
  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;

  @IsOptional()
  @IsUUID()
  technician_id?: string;

  @IsOptional()
  @IsDateString()
  shift_start?: Date;

  @IsOptional()
  @IsDateString()
  shift_end?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_scheduled_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_actual_hours?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  work_orders_count?: number;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  work_order_ids?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ScheduleQueryDto {
  @IsOptional()
  @IsUUID()
  technician_id?: string;

  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;

  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class DispatchWorkOrderDto {
  @IsUUID()
  assigned_technician_id: string;

  @IsOptional()
  @IsUUID()
  backup_technician_id?: string;

  @IsOptional()
  @IsDateString()
  scheduled_start?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end?: Date;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CompleteWorkOrderDto {
  @IsOptional()
  @IsString()
  resolution_description?: string;

  @IsOptional()
  @IsDateString()
  actual_end?: Date;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => UpdateWorkOrderTaskDto)
  task_updates?: UpdateWorkOrderTaskDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateTimeEntryDto)
  time_entries?: CreateTimeEntryDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreatePartDto)
  parts_used?: CreatePartDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateSignatureDto)
  signatures?: CreateSignatureDto[];
}

export class TechnicianQueryDto {
  @IsOptional()
  @IsEnum(TechnicianStatus)
  status?: TechnicianStatus;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

  @IsOptional()
  @IsString()
  skill?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class TechnicianAvailabilityDto {
  @IsUUID()
  technician_id: string;

  @IsDateString()
  date_from: Date;

  @IsDateString()
  date_to: Date;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  excluded_work_order_ids?: string[];
}

export class WorkOrderStatsDto {
  @IsOptional()
  @IsUUID()
  technician_id?: string;

  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class BulkDispatchDto {
  @IsArray()
  @IsUUID('4', { each: true })
  work_order_ids: string[];

  @IsUUID()
  assigned_technician_id: string;

  @IsOptional()
  @IsDateString()
  scheduled_start?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_end?: Date;
}

export class BulkScheduleDto {
  @IsDateString()
  date: Date;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduleAssignmentDto)
  assignments: ScheduleAssignmentDto[];
}

export class ScheduleAssignmentDto {
  @IsUUID()
  technician_id: string;

  @IsArray()
  @IsUUID('4', { each: true })
  work_order_ids: string[];

  @IsOptional()
  @IsDateString()
  shift_start?: Date;

  @IsOptional()
  @IsDateString()
  shift_end?: Date;
}

export class WorkOrderExportDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'PDF'])
  format?: 'CSV' | 'EXCEL' | 'PDF' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkOrderQueryDto)
  filters?: WorkOrderQueryDto;
}
