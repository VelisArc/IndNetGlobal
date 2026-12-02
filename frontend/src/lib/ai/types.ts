export type BatchJobStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type BatchJobPriority = 'high' | 'medium' | 'low';

export interface BatchJob {
  id: string;
  organization_id: string;
  job_type: string;
  status: BatchJobStatus;
  priority: BatchJobPriority;
  input_ids: string[];
  total_items: number;
  processed_items: number;
  progress: number;
  created_at: string;
  completed_at?: string;
  error?: string;
}
