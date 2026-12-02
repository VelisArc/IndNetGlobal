import { RoundStatus } from '../entities';

export interface TrainingRoundQueryDto {
  page?: number;
  limit?: number;
  status?: RoundStatus;
  model_id?: string;
  search?: string;
}
