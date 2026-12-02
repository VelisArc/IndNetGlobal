export interface SubmitModelUpdateDto {
  round_id: string;
  participant_id: string;
  participant_name?: string;
  model_id?: string;
  model_name?: string;
  update_blob_url?: string;
  update_size_bytes?: number;
  local_metrics?: Record<string, unknown>;
  local_accuracy?: number;
  local_loss?: number;
  data_samples?: number;
  dp_noise_added?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}
