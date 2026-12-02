import { DeviceStatus } from '../entities';

export interface UpdateEdgeDeviceDto {
  name?: string;
  description?: string;
  status?: DeviceStatus;
  endpoint_url?: string;
  capabilities?: string[];
  configuration?: Record<string, unknown>;
  firmware_version?: string;
  software_version?: string;
  hardware_model?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}
