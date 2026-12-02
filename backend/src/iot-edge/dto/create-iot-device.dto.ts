import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  IotDeviceType,
  IotDeviceStatus,
  IotConnectivityType,
  IotProtocol,
} from '../entities/iot-device.entity';

export class CoordinatesDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  alt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy_m?: number;

  @IsOptional()
  @IsBoolean()
  indoor?: boolean;

  @IsOptional()
  @IsString()
  floor?: string;

  @IsOptional()
  @IsString()
  zone?: string;
}

export class ConnectionConfigDto {
  @IsOptional()
  @IsString()
  host?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  client_id?: string;

  @IsOptional()
  @IsString()
  topic_prefix?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2)
  qos?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  keepalive?: number;

  @IsOptional()
  @IsObject()
  certificates?: {
    ca_cert?: string;
    client_cert?: string;
    client_key?: string;
  };
}

export class HardwareDto {
  @IsOptional()
  @IsString()
  manufacturer?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  serial_number?: string;

  @IsOptional()
  @IsString()
  firmware_version?: string;

  @IsOptional()
  @IsString()
  hardware_version?: string;

  @IsOptional()
  @IsString()
  mac_address?: string;

  @IsOptional()
  @IsString()
  imei?: string;

  @IsOptional()
  @IsString()
  iccid?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  capabilities?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SensorDto)
  sensors?: SensorDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActuatorDto)
  actuators?: ActuatorDto[];
}

export class SensorDto {
  @IsString()
  type: string;

  @IsString()
  unit: string;

  @IsOptional()
  @IsNumber()
  min_value?: number;

  @IsOptional()
  @IsNumber()
  max_value?: number;

  @IsOptional()
  @IsNumber()
  accuracy?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sampling_rate_hz?: number;
}

export class ActuatorDto {
  @IsString()
  type: string;

  @IsString()
  unit: string;

  @IsOptional()
  @IsNumber()
  min_value?: number;

  @IsOptional()
  @IsNumber()
  max_value?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  command_types?: string[];
}

export class SoftwareDto {
  @IsOptional()
  @IsString()
  os?: string;

  @IsOptional()
  @IsString()
  os_version?: string;

  @IsOptional()
  @IsString()
  runtime?: string;

  @IsOptional()
  @IsString()
  runtime_version?: string;

  @IsOptional()
  @IsString()
  application_version?: string;

  @IsOptional()
  @IsString()
  last_ota_update?: string;

  @IsOptional()
  @IsString()
  update_channel?: string;

  @IsOptional()
  @IsBoolean()
  auto_update?: boolean;
}

export class PowerDto {
  @IsOptional()
  @IsEnum(['battery', 'mains', 'solar', 'poe', 'usb', 'energy_harvesting'])
  source?: 'battery' | 'mains' | 'solar' | 'poe' | 'usb' | 'energy_harvesting';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  battery_level_percent?: number;

  @IsOptional()
  @IsNumber()
  battery_voltage_v?: number;

  @IsOptional()
  @IsBoolean()
  charging?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimated_runtime_hours?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  power_consumption_watts?: number;
}

export class SecurityDto {
  @IsOptional()
  @IsString()
  device_certificate?: string;

  @IsOptional()
  @IsString()
  certificate_expires_at?: string;

  @IsOptional()
  @IsBoolean()
  encryption_enabled?: boolean;

  @IsOptional()
  @IsEnum(['certificate', 'token', 'api_key', 'psk', 'none'])
  authentication_method?: 'certificate' | 'token' | 'api_key' | 'psk' | 'none';

  @IsOptional()
  @IsString()
  last_key_rotation?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowed_ips?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  firewall_rules?: string[];
}

export class CalibrationDto {
  @IsOptional()
  @IsString()
  last_calibrated_at?: string;

  @IsOptional()
  @IsString()
  next_calibration_due?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  calibration_interval_days?: number;

  @IsOptional()
  @IsUrl()
  calibration_certificate_url?: string;

  @IsOptional()
  @IsObject()
  calibration_data?: Record<string, any>;
}

export class CreateIotDeviceDto {
  @IsUUID()
  organization_id: string;

  @IsString()
  @Min(1)
  @Max(100)
  device_id: string;

  @IsString()
  @Min(1)
  @Max(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(IotDeviceType)
  device_type: IotDeviceType;

  @IsOptional()
  @IsEnum(IotDeviceStatus)
  status?: IotDeviceStatus;

  @IsOptional()
  @IsUUID()
  gateway_id?: string;

  @IsOptional()
  @IsUUID()
  location_id?: string;

  @IsOptional()
  @IsString()
  @Max(200)
  location_name?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  coordinates?: CoordinatesDto;

  @IsOptional()
  @IsEnum(IotConnectivityType)
  connectivity_type?: IotConnectivityType;

  @IsOptional()
  @IsEnum(IotProtocol)
  protocol?: IotProtocol;

  @IsOptional()
  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connection_config?: ConnectionConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareDto)
  hardware?: HardwareDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SoftwareDto)
  software?: SoftwareDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PowerDto)
  power?: PowerDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SecurityDto)
  security?: SecurityDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => CalibrationDto)
  calibration?: CalibrationDto;
}