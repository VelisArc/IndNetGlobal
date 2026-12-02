import {
  IsString,
  IsUUID,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsObject,
  IsBoolean,
  IsIn,
  IsDateString,
} from 'class-validator';
import { Transform } from 'class-transformer';

export interface EnergyMeterView {
  id: string;
  name: string;
  description?: string;
  meter_type: string;
  unit: string;
  site?: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface EnergyConsumptionView {
  id: string;
  meter_id: string;
  meter_name?: string;
  period_start: Date;
  period_end: Date;
  quantity: number;
  cost?: number;
  is_estimated: boolean;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export interface CarbonEmissionView {
  id: string;
  scope: number;
  period_start: Date;
  period_end: Date;
  co2e_kg: number;
  emission_factor?: number;
  fuel_type: string;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export interface SustainabilityTargetView {
  id: string;
  name: string;
  description?: string;
  target_type: string;
  target_value: number;
  unit: string;
  baseline_start: Date;
  baseline_end: Date;
  target_date: Date;
  status: string;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export class CreateEnergyMeterDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(['electricity', 'gas', 'water', 'diesel', 'solar', 'other'])
  meter_type: string;

  @IsString()
  @IsIn(['kWh', 'MWh', 'therm', 'm3', 'gallon', 'liters'])
  unit: string;

  @IsString()
  @IsOptional()
  site?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class RecordConsumptionDto {
  @IsUUID('4')
  meter_id: string;

  @IsDateString()
  period_start: Date;

  @IsDateString()
  period_end: Date;

  @Transform(({ value }) => (value !== undefined ? Number(value) : undefined))
  @IsNumber()
  quantity: number;

  @Transform(({ value }) => (value !== undefined ? Number(value) : undefined))
  @IsNumber()
  @IsOptional()
  cost?: number;

  @IsBoolean()
  @IsOptional()
  is_estimated?: boolean;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class CalculateEmissionsDto {
  @IsUUID('4')
  organization_id: string;

  @IsDateString()
  period_start: Date;

  @IsDateString()
  period_end: Date;
}

export class CreateSustainabilityTargetDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(['carbon_reduction', 'energy_reduction', 'renewable_share'])
  target_type: string;

  @Transform(({ value }) => Number(value))
  @IsNumber()
  target_value: number;

  @IsString()
  @IsIn(['percent', 'tons_co2e', 'mwh'])
  unit: string;

  @IsDateString()
  baseline_start: Date;

  @IsDateString()
  baseline_end: Date;

  @IsDateString()
  target_date: Date;
}

export interface EnergyAnalytics {
  total_meters: number;
  active_meters: number;
  total_consumption: number;
  total_cost: number;
  total_co2e_kg: number;
  co2e_by_scope: Record<number, number>;
  consumption_by_meter_type: Record<string, number>;
  monthly_consumption: Array<{ month: string; quantity: number; co2e_kg: number }>;
  targets_on_track: number;
  targets_total: number;
}
