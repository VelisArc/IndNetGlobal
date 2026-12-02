import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const METHODS = ['straight_line', 'declining_balance'];
const FUEL_TYPES = ['diesel', 'petrol', 'cng', 'electric', 'hybrid'];

export class CreateVehicleDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  registration_number!: string;

  @IsString()
  @IsOptional()
  vin?: string;

  @IsString()
  @IsOptional()
  vehicle_type?: string;

  @IsIn(FUEL_TYPES)
  @IsOptional()
  fuel_type?: string;

  @IsNumber()
  @Min(0)
  acquisition_cost!: number;

  @IsDateString()
  acquisition_date!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  salvage_value?: number;

  @IsNumber()
  @Min(1)
  @Max(600)
  @IsOptional()
  useful_life_months?: number;

  @IsIn(METHODS)
  @IsOptional()
  depreciation_method?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  declining_rate_pct?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  odometer_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  avg_monthly_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  service_interval_km?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateVehicleDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  odometer_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  avg_monthly_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  service_interval_km?: number;

  @IsIn(['active', 'idle', 'maintenance', 'retired'])
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateDriverDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  license_number!: string;

  @IsString()
  @IsOptional()
  phone?: string;
}

export class CreateTripDto {
  @IsString()
  vehicle_id!: string;

  @IsString()
  @IsOptional()
  driver_id?: string;

  @IsDateString()
  start_date!: string;

  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  distance_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fuel_liters?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fuel_cost?: number;
}

export class CompleteTripDto {
  @IsDateString()
  @IsOptional()
  end_date?: string;

  @IsNumber()
  @Min(0)
  distance_km!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fuel_liters?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fuel_cost?: number;
}

export class CreateMaintenanceDto {
  @IsString()
  vehicle_id!: string;

  @IsString()
  description!: string;

  @IsDateString()
  due_date!: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  due_odometer_km?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  cost?: number;
}

export class CompleteMaintenanceDto {
  @IsDateString()
  @IsOptional()
  completed_date?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  cost?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  odometer_km?: number;
}