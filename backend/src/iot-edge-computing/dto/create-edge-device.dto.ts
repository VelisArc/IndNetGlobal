import { DeviceType, ConnectionType } from '../entities';

export interface CreateEdgeDeviceDto {
  device_id: string;
  name: string;
  description?: string;
  device_type: DeviceType;
  connection_type: ConnectionType;
  endpoint_url?: string;
  capabilities?: string[];
  configuration?: Record<string, unknown>;
  location?: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
    address?: string;
    site?: string;
    floor?: string;
    zone?: string;
  };
  firmware_version?: string;
  software_version?: string;
  hardware_model?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}
