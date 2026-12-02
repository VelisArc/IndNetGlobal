export enum SagaStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated',
  TIMEOUT = 'timeout',
  PAUSED = 'paused',
}

export enum StepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  COMPENSATED = 'compensated',
  RETRYING = 'retrying',
}

export enum CompensationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum SagaStepResult {
  SUCCESS = 'success',
  FAILURE = 'failure',
  SKIPPED = 'skipped',
}

export enum SagaTriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  API = 'api',
}

export interface SagaContextVariable {
  path: string;
  value: unknown;
  sensitive?: boolean;
}

export interface SagaRetryPolicy {
  maxAttempts: number;
  baseBackoffSeconds: number;
  maxBackoffSeconds: number;
  retryableErrors?: string[];
}

export interface SagaStepDefinition {
  stepName: string;
  displayName?: string;
  actionModule: string;
  actionEndpoint: string;
  actionMethod: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  dependsOn?: string[];
  compensationModule?: string;
  compensationEndpoint?: string;
  compensationMethod?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  timeoutSeconds?: number;
  maxRetries?: number;
  retryBackoffSeconds?: number;
  optional?: boolean;
  condition?: string;
  inputMapping?: Record<string, string>;
  outputMapping?: Record<string, string>;
  idempotencyKeyPath?: string;
}

export interface SagaDefinition {
  key: string;
  name: string;
  description?: string;
  version: number;
  organization_id?: string;
  steps: SagaStepDefinition[];
  defaultTimeoutSeconds?: number;
  autoCompensateOnFailure?: boolean;
  maxOverallDurationSeconds?: number;
  triggerType?: SagaTriggerType;
  eventTopic?: string;
  tags?: string[];
}

export interface SagaStepExecutionInput {
  stepName: string;
  input: Record<string, unknown>;
  context: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface SagaStepExecutionOutput {
  stepName: string;
  status: StepStatus;
  result?: Record<string, unknown>;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
  durationMs?: number;
  retryCount: number;
  httpStatus?: number;
  compensationTriggered: boolean;
}
