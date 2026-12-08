import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CAL_EVENT_RESULTS,
  CAL_EVENT_TYPES,
  CAL_INSTRUMENT_CATEGORIES,
  CAL_INSTRUMENT_STATUSES,
  CAL_OOT_STATUSES,
  CAL_RISK_CLASSES,
  type CalEventResult,
  type CalEventType,
  type CalInstrumentCategory,
  type CalInstrumentStatus,
  type CalOotStatus,
  type CalRiskClass,
} from '../calibration-math.util';

export class CalPointDto {
  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsNumber()
  reference: number;

  @ApiPropertyOptional({ example: 100.05 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  as_found?: number;

  @ApiPropertyOptional({ example: 100.01 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  as_left?: number;

  @ApiPropertyOptional({ example: 0.5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.000001)
  tolerance?: number;
}

export class CreateCalInstrumentDto {
  @ApiProperty({ example: 'CAL-MIC-001' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  instrument_code: string;

  @ApiProperty({ example: 'Digital Outside Micrometer 0-25mm' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  name: string;

  @ApiProperty({ enum: CAL_INSTRUMENT_CATEGORIES })
  @IsIn(CAL_INSTRUMENT_CATEGORIES)
  category: CalInstrumentCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  serial_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  asset_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  range_min?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  range_max?: number;

  @ApiPropertyOptional({ example: 'mm' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @ApiPropertyOptional({ example: 0.5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  tolerance_pct?: number;

  @ApiPropertyOptional({ example: 0.01 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  tolerance_abs?: number;

  @ApiPropertyOptional({ example: 0.002 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  expanded_uncertainty?: number;

  @ApiPropertyOptional({ default: 365, minimum: 30, maximum: 3650 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  calibration_interval_days?: number;

  @ApiPropertyOptional({ enum: CAL_RISK_CLASSES, default: 'B' })
  @IsOptional()
  @IsIn(CAL_RISK_CLASSES)
  risk_class?: CalRiskClass;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  provider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  last_calibration_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  next_due_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  owner_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  owner_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCalInstrumentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  name?: string;

  @ApiPropertyOptional({ enum: CAL_INSTRUMENT_CATEGORIES })
  @IsOptional()
  @IsIn(CAL_INSTRUMENT_CATEGORIES)
  category?: CalInstrumentCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  serial_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  asset_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  range_min?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  range_max?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  tolerance_pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  tolerance_abs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  expanded_uncertainty?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  calibration_interval_days?: number;

  @ApiPropertyOptional({ enum: CAL_RISK_CLASSES })
  @IsOptional()
  @IsIn(CAL_RISK_CLASSES)
  risk_class?: CalRiskClass;

  @ApiPropertyOptional({ enum: CAL_INSTRUMENT_STATUSES })
  @IsOptional()
  @IsIn(CAL_INSTRUMENT_STATUSES)
  status?: CalInstrumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  provider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  next_due_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  owner_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  owner_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListCalInstrumentsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CAL_INSTRUMENT_CATEGORIES })
  @IsOptional()
  @IsIn(CAL_INSTRUMENT_CATEGORIES)
  category?: CalInstrumentCategory;

  @ApiPropertyOptional({ enum: CAL_INSTRUMENT_STATUSES })
  @IsOptional()
  @IsIn(CAL_INSTRUMENT_STATUSES)
  status?: CalInstrumentStatus;

  @ApiPropertyOptional({ enum: CAL_RISK_CLASSES })
  @IsOptional()
  @IsIn(CAL_RISK_CLASSES)
  risk_class?: CalRiskClass;

  @ApiPropertyOptional({ enum: ['overdue', 'due_soon', 'on_track', 'not_scheduled'] })
  @IsOptional()
  @IsIn(['overdue', 'due_soon', 'on_track', 'not_scheduled'])
  due_status?: 'overdue' | 'due_soon' | 'on_track' | 'not_scheduled';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class RecordCalEventDto {
  @ApiProperty({ enum: CAL_EVENT_TYPES })
  @IsIn(CAL_EVENT_TYPES)
  event_type: CalEventType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  performed_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  performed_by?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  provider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  certificate_no?: string;

  @ApiProperty({ type: [CalPointDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CalPointDto)
  points: CalPointDto[];

  @ApiPropertyOptional({ enum: CAL_EVENT_RESULTS })
  @IsOptional()
  @IsIn(CAL_EVENT_RESULTS)
  result?: CalEventResult;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  cost?: number;

  @ApiPropertyOptional({ default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  apply_interval_recommendation?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  impacted_items?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  auto_open_ncr?: boolean;
}

export class ReviewOotAssessmentDto {
  @ApiPropertyOptional({ enum: CAL_OOT_STATUSES })
  @IsOptional()
  @IsIn(CAL_OOT_STATUSES)
  status?: CalOotStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  root_cause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  disposition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  capa_ref?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  impacted_items?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  release_instrument?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ncr_id?: string;
}

export class ListOotAssessmentsDto {
  @ApiPropertyOptional({ enum: CAL_OOT_STATUSES })
  @IsOptional()
  @IsIn(CAL_OOT_STATUSES)
  status?: CalOotStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  instrument_id?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
