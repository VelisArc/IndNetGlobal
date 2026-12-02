import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, IsNumber, IsArray, ValidateNested, IsDate, Type } from 'class-validator';
import { Type as TransformType } from 'class-transformer';
import { WorkOrderStatus, WorkOrderType, OperationStatus, ResourceType, MaterialTransactionType, QualityCheckType } from '../entities/manufacturing.entity';

export class CreateWorkOrderDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsEnum(WorkOrderType)
  workOrderType?: WorkOrderType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  priority?: number;

  @IsNumber()
  @Min(0.001)
  plannedQuantity: number;

  @IsOptional()
  @Type(() => Date)
  scheduledStartDate?: Date;

  @IsOptional()
  @Type(() => Date)
  scheduledEndDate?: Date;

  @IsOptional()
  @IsUUID()
  bomId?: string;

  @IsOptional()
  @IsUUID()
  routingId?: string;

  @IsOptional()
  @IsObject()
  workInstructions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateOperationDto {
  @IsString()
  operationName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  plannedQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  setupTimeMinutes?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  runTimeMinutes?: number;

  @IsOptional()
  @Type(() => Date)
  scheduledStartDate?: Date;

  @IsOptional()
  @Type(() => Date)
  scheduledEndDate?: Date;

  @IsOptional()
  @IsObject()
  workInstructions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateResourceDto {
  @IsString()
  resourceCode: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ResourceType)
  resourceType: ResourceType;

  @IsOptional()
  @IsEnum(['active', 'inactive', 'maintenance', 'retired'])
  status?: string;

  @IsOptional()
  @IsObject()
  capabilities?: Record<string, any>;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  location?: Record<string, any>;

  @IsOptional()
  @IsObject()
  maintenanceSchedule?: Record<string, any>;

  @IsOptional()
  @IsObject()
  calibrationSchedule?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateMaterialTransactionDto {
  @IsUUID()
  workOrderId: string;

  @IsOptional()
  @IsUUID()
  operationId?: string;

  @IsUUID()
  productId: string;

  @IsEnum(MaterialTransactionType)
  transactionType: MaterialTransactionType;

  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @IsString()
  unitOfMeasure?: string;

  @IsOptional()
  @IsUUID()
  fromLocationId?: string;

  @IsOptional()
  @IsUUID()
  toLocationId?: string;

  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsOptional()
  @IsUUID()
  serialNumberId?: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateQualityCheckDto {
  @IsUUID()
  workOrderId: string;

  @IsOptional()
  @IsUUID()
  operationId?: string;

  @IsEnum(QualityCheckType)
  checkType: QualityCheckType;

  @IsString()
  checkName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateProductionScheduleDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Type(() => Date)
  scheduledDate: Date;

  @IsOptional()
  @IsObject()
  scheduleData?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateDowntimeEventDto {
  @IsUUID()
  resourceId: string;

  @IsOptional()
  @IsUUID()
  workOrderId?: string;

  @IsOptional()
  @IsUUID()
  operationId?: string;

  @IsString()
  reasonCode: string;

  @IsOptional()
  @IsString()
  reasonDescription?: string;

  @IsEnum(['planned', 'unplanned', 'changeover', 'maintenance', 'breakdown', 'setup', 'quality', 'material', 'other'])
  category: string;

  @Type(() => Date)
  startTime: Date;

  @IsOptional()
  @Type(() => Date)
  endTime?: Date;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RecordQualityCheckResultDto {
  @IsObject()
  actualResults: Record<string, any>;

  @IsObject()
  measuredValues: Record<string, any>;

  @IsEnum(['passed', 'failed', 'waived'])
  status: string;

  @IsOptional()
  @IsObject()
  nonconformances?: Record<string, any>;
}