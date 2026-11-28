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
import {
  VehicleType,
  VehicleStatus,
  FuelType,
  DriverStatus,
  LicenseClass,
  TripStatus,
  MaintenanceType,
  MaintenanceStatus,
  FuelTransactionType,
} from '../entities/fleet-management.entity';

// Vehicle DTOs
export class CreateVehicleDto {
  @IsString()
  vehicle_number: string;

  @IsString()
  name: string;

  @IsEnum(VehicleType)
  vehicle_type: VehicleType;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus = VehicleStatus.ACTIVE;

  @IsOptional()
  @IsString()
  vin?: string;

  @IsOptional()
  @IsString()
  license_plate?: string;

  @IsOptional()
  @IsString()
  make?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear() + 1)
  year?: number;

  @IsOptional()
  @IsEnum(FuelType)
  fuel_type?: FuelType = FuelType.DIESEL;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_capacity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_efficiency?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_payload?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_volume?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tare_weight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gross_vehicle_weight?: number;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsUUID()
  assigned_driver_id?: string;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(VehicleType)
  vehicle_type?: VehicleType;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsString()
  vin?: string;

  @IsOptional()
  @IsString()
  license_plate?: string;

  @IsOptional()
  @IsString()
  make?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear() + 1)
  year?: number;

  @IsOptional()
  @IsEnum(FuelType)
  fuel_type?: FuelType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_capacity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_efficiency?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_payload?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  max_volume?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tare_weight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gross_vehicle_weight?: number;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsUUID()
  assigned_driver_id?: string;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class VehicleQueryDto {
  @IsOptional()
  @IsEnum(VehicleType)
  vehicle_type?: VehicleType;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsUUID()
  assigned_driver_id?: string;

  @IsOptional()
  @IsUUID()
  home_base_id?: string;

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

// Driver DTOs
export class CreateDriverDto {
  @IsUUID()
  user_id: string;

  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus = DriverStatus.ACTIVE;

  @IsOptional()
  @IsString()
  employee_id?: string;

  @IsOptional()
  @IsString()
  license_number?: string;

  @IsOptional()
  @IsEnum(LicenseClass)
  license_class?: LicenseClass;

  @IsOptional()
  @IsDateString()
  license_expiry?: Date;

  @IsOptional()
  @IsObject()
  license_endorsements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  certifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  medical_certificate?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  medical_expiry?: Date;

  @IsOptional()
  @IsObject()
  driving_record?: Record<string, any>;

  @IsOptional()
  @IsObject()
  violations?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  safety_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_mile_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_diem_rate?: number;

  @IsOptional()
  @IsObject()
  availability_schedule?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_vehicle_types?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateDriverDto {
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;

  @IsOptional()
  @IsString()
  employee_id?: string;

  @IsOptional()
  @IsString()
  license_number?: string;

  @IsOptional()
  @IsEnum(LicenseClass)
  license_class?: LicenseClass;

  @IsOptional()
  @IsDateString()
  license_expiry?: Date;

  @IsOptional()
  @IsObject()
  license_endorsements?: Record<string, any>;

  @IsOptional()
  @IsObject()
  certifications?: Record<string, any>;

  @IsOptional()
  @IsObject()
  medical_certificate?: Record<string, any>;

  @IsOptional()
  @IsDateString()
  medical_expiry?: Date;

  @IsOptional()
  @IsObject()
  driving_record?: Record<string, any>;

  @IsOptional()
  @IsObject()
  violations?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  safety_score?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourly_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_mile_rate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  per_diem_rate?: number;

  @IsOptional()
  @IsObject()
  availability_schedule?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_vehicle_types?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DriverQueryDto {
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;

  @IsOptional()
  @IsEnum(LicenseClass)
  license_class?: LicenseClass;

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

// Trip DTOs
export class CreateTripDto {
  @IsUUID()
  vehicle_id: string;

  @IsUUID()
  driver_id: string;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;

  @IsOptional()
  @IsUUID()
  route_id?: string;

  @IsOptional()
  @IsObject()
  route?: Record<string, any>;

  @IsDateString()
  planned_start: Date;

  @IsOptional()
  @IsDateString()
  planned_end?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  planned_distance_km?: number;

  @IsOptional()
  @IsObject()
  stops?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateTripDto {
  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @IsOptional()
  @IsDateString()
  planned_start?: Date;

  @IsOptional()
  @IsDateString()
  planned_end?: Date;

  @IsOptional()
  @IsDateString()
  actual_start?: Date;

  @IsOptional()
  @IsDateString()
  actual_end?: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  planned_distance_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_distance_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_consumed?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fuel_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  toll_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_cost?: number;

  @IsOptional()
  @IsObject()
  stops?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TripQueryDto {
  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @IsOptional()
  @IsUUID()
  shipment_id?: string;

  @IsOptional()
  @IsDateString()
  planned_start_from?: Date;

  @IsOptional()
  @IsDateString()
  planned_start_to?: Date;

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

// Maintenance DTOs
export class CreateMaintenanceDto {
  @IsUUID()
  vehicle_id: string;

  @IsEnum(MaintenanceType)
  maintenance_type: MaintenanceType;

  @IsOptional()
  @IsEnum(MaintenanceStatus)
  status?: MaintenanceStatus = MaintenanceStatus.SCHEDULED;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  scheduled_date: Date;

  @IsOptional()
  @IsUUID()
  service_provider_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  odometer_at_service?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateMaintenanceDto {
  @IsOptional()
  @IsEnum(MaintenanceType)
  maintenance_type?: MaintenanceType;

  @IsOptional()
  @IsEnum(MaintenanceStatus)
  status?: MaintenanceStatus;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  scheduled_date?: Date;

  @IsOptional()
  @IsDateString()
  actual_start?: Date;

  @IsOptional()
  @IsDateString()
  actual_end?: Date;

  @IsOptional()
  @IsUUID()
  service_provider_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  parts_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  labor_cost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  odometer_at_service?: number;

  @IsOptional()
  @IsObject()
  parts_used?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  labor_details?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  findings?: Record<string, any>;

  @IsOptional()
  @IsObject()
  recommendations?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class MaintenanceQueryDto {
  @IsOptional()
  @IsEnum(MaintenanceType)
  maintenance_type?: MaintenanceType;

  @IsOptional()
  @IsEnum(MaintenanceStatus)
  status?: MaintenanceStatus;

  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @IsOptional()
  @IsDateString()
  scheduled_date_from?: Date;

  @IsOptional()
  @IsDateString()
  scheduled_date_to?: Date;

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

// Fuel Transaction DTOs
export class CreateFuelTransactionDto {
  @IsUUID()
  vehicle_id: string;

  @IsOptional()
  @IsEnum(FuelTransactionType)
  transaction_type?: FuelTransactionType = FuelTransactionType.PURCHASE;

  @IsDateString()
  transaction_date: Date;

  @IsNumber()
  @Min(0)
  quantity_liters: number;

  @IsNumber()
  @Min(0)
  price_per_liter: number;

  @IsOptional()
  @IsUUID()
  fuel_station_id?: string;

  @IsOptional()
  @IsObject()
  location?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  odometer_reading?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateFuelTransactionDto {
  @IsOptional()
  @IsEnum(FuelTransactionType)
  transaction_type?: FuelTransactionType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity_liters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price_per_liter?: number;

  @IsOptional()
  @IsUUID()
  fuel_station_id?: string;

  @IsOptional()
  @IsObject()
  location?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  odometer_reading?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class FuelTransactionQueryDto {
  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @IsOptional()
  @IsEnum(FuelTransactionType)
  transaction_type?: FuelTransactionType;

  @IsOptional()
  @IsDateString()
  transaction_date_from?: Date;

  @IsOptional()
  @IsDateString()
  transaction_date_to?: Date;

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

// Route DTOs
export class CreateRouteDto {
  @IsString()
  route_number: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
  status?: string = 'ACTIVE';

  @IsOptional()
  @IsObject()
  waypoints?: Record<string, any>[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_distance_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_hours?: number;

  @IsOptional()
  @IsObject()
  restrictions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateRouteDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
  status?: string;

  @IsOptional()
  @IsObject()
  waypoints?: Record<string, any>[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  total_distance_km?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_duration_hours?: number;

  @IsOptional()
  @IsObject()
  restrictions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class RouteQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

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

// Geofence DTOs
export class CreateGeofenceDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['CIRCLE', 'POLYGON', 'RECTANGLE'])
  geometry_type: string;

  @IsObject()
  coordinates: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  radius_meters?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true;
}

export class UpdateGeofenceDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(['CIRCLE', 'POLYGON', 'RECTANGLE'])
  geometry_type?: string;

  @IsOptional()
  @IsObject()
  coordinates?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  radius_meters?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class GeofenceQueryDto {
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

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

// Tracking DTOs
export class VehicleTrackingDto {
  @IsUUID()
  vehicle_id: string;

  @IsDateString()
  timestamp: Date;

  @IsObject()
  location: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  speed_kmh?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  heading?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  altitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fuel_level?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  engine_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  odometer?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class TrackingQueryDto {
  @IsUUID()
  vehicle_id: string;

  @IsOptional()
  @IsDateString()
  timestamp_from?: Date;

  @IsOptional()
  @IsDateString()
  timestamp_to?: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

// Driver Log DTOs
export class CreateDriverLogDto {
  @IsUUID()
  driver_id: string;

  @IsDateString()
  log_date: Date;

  @IsOptional()
  @IsNumber()
  @Min(0)
  driving_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  on_duty_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  off_duty_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sleeper_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  distance_km?: number;

  @IsOptional()
  @IsObject()
  duty_status_changes?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  violations?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DriverLogQueryDto {
  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @IsOptional()
  @IsDateString()
  log_date_from?: Date;

  @IsOptional()
  @IsDateString()
  log_date_to?: Date;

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

// Statistics DTOs
export class FleetStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class VehicleStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class DriverStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class TripStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class MaintenanceStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

export class FuelStatsDto {
  @IsOptional()
  @IsDateString()
  date_from?: Date;

  @IsOptional()
  @IsDateString()
  date_to?: Date;
}

// Export/Import DTOs
export class ExportVehiclesDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => VehicleQueryDto)
  filters?: VehicleQueryDto;
}

export class ExportTripsDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => TripQueryDto)
  filters?: TripQueryDto;
}

export class ExportMaintenanceDto {
  @IsOptional()
  @IsEnum(['CSV', 'EXCEL', 'JSON'])
  format?: 'CSV' | 'EXCEL' | 'JSON' = 'CSV';

  @IsOptional()
  @ValidateNested()
  @Type(() => MaintenanceQueryDto)
  filters?: MaintenanceQueryDto;
}