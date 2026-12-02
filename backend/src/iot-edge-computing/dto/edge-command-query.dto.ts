import { CommandStatus, CommandType } from '../entities';

export interface EdgeCommandQueryDto {
  page?: number;
  limit?: number;
  status?: CommandStatus;
  command_type?: CommandType;
  device_id?: string;
  search?: string;
}
