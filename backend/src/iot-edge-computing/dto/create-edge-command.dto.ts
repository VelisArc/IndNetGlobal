import { CommandType, CommandPriority } from '../entities';

export interface CreateEdgeCommandDto {
  device_id: string;
  device_name?: string;
  command_type: CommandType;
  name: string;
  description?: string;
  priority?: CommandPriority;
  payload?: Record<string, unknown>;
  timeout_seconds?: number;
  expires_at?: Date;
}
