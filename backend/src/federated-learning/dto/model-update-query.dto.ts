import { UpdateStatus } from '../entities';

export interface ModelUpdateQueryDto {
  page?: number;
  limit?: number;
  status?: UpdateStatus;
  round_id?: string;
  participant_id?: string;
  search?: string;
}
