import { DeviceStatus, DeviceType } from '../entities';

export interface EdgeDeviceQueryDto {
  page?: number;
  limit?: number;
  status?: DeviceStatus;
  device_type?: DeviceType;
  connection_type?: string;
  search?: string;
  tag?: string;
  is_active?: boolean;
}
