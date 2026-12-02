export interface CreateTrainingRoundDto {
  model_id: string;
  configuration?: Record<string, unknown>;
  participant_count?: number;
  deadline_at?: Date;
}
