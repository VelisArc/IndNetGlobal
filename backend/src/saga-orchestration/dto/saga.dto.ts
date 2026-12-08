import {
  SagaStatus,
  StepStatus,
  SagaTriggerType,
  SagaStepDefinition,
} from '../saga-orchestration-enums';

export interface CreateSagaDto {
  definition_key: string;
  name?: string;
  description?: string;
  entity_type?: string;
  entity_id?: string;
  entity_label?: string;
  context?: Record<string, unknown>;
  variables?: Record<string, unknown>;
  trigger_type?: SagaTriggerType;
  auto_compensate?: boolean;
  max_duration_seconds?: number;
  created_by?: string;
}

export interface SagaQuery {
  status?: SagaStatus | 'all';
  definition_key?: string;
  entity_type?: string;
  entity_id?: string;
  trigger_type?: SagaTriggerType;
  search?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'ASC' | 'DESC';
}

export interface SagaStepCompleteDto {
  saga_id: string;
  step_name: string;
  result?: Record<string, unknown>;
  http_status?: number;
  skip_compensation_on_failure?: boolean;
}

export interface SagaStepFailDto {
  saga_id: string;
  step_name: string;
  error: Record<string, unknown>;
  http_status?: number;
  force_compensate?: boolean;
}

export interface CompensateSagaDto {
  saga_id: string;
  from_step?: string;
  reason?: string;
  created_by?: string;
}

export interface RetryStepDto {
  saga_id: string;
  step_name: string;
  created_by?: string;
}

export interface SagaDefinitionDto {
  key: string;
  name: string;
  description?: string;
  version: number;
  steps: SagaStepDefinition[];
  default_timeout_seconds?: number;
  auto_compensate_on_failure?: boolean;
  max_overall_duration_seconds?: number;
  trigger_type?: SagaTriggerType;
  event_topic?: string;
  tags?: string[];
}

export interface SagaSummary {
  totals: Record<SagaStatus, number>;
  byDefinition: Record<string, number>;
  averageDurationMs: number;
  failedSagas: number;
  compensatingSagas: number;
  recentFailures: Array<{
    id: string;
    definition_key: string;
    name: string;
    current_step: string;
    failed_at: Date;
    error: string;
  }>;
}

export interface SagaInstanceView {
  id: string;
  definition_key: string;
  definition_version: number;
  name: string;
  status: SagaStatus;
  trigger_type: SagaTriggerType;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  current_step: string;
  completed_step_count: number;
  failed_step_count: number;
  compensated_step_count: number;
  context: Record<string, unknown>;
  variables: Record<string, unknown>;
  started_at: Date;
  completed_at: Date;
  error: Record<string, unknown>;
  history: Array<{
    at: Date;
    action: string;
    actor?: string;
    from?: SagaStatus;
    to: SagaStatus;
    note?: string;
  }>;
  created_at: Date;
  updated_at: Date;
  steps: SagaStepView[];
}

export interface SagaStepView {
  id: string;
  step_name: string;
  display_name: string;
  status: StepStatus;
  action_module: string;
  action_endpoint: string;
  action_method: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  error: Record<string, unknown>;
  retry_count: number;
  max_retries: number;
  http_status: number;
  duration_ms: number;
  compensation_triggered: boolean;
  compensated_at: Date;
  started_at: Date;
  completed_at: Date;
  idempotency_key: string;
  created_at: Date;
  updated_at: Date;
}
