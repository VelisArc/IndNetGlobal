export enum EventStoreStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum SnapshotStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum ProjectionStatus {
  IDLE = 'idle',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PAUSED = 'paused',
}

export enum ReplayStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum ReplayDirection {
  FORWARD = 'forward',
  BACKWARD = 'backward',
}

export interface StoredEvent {
  id: string;
  stream_id: string;
  stream_version: number;
  event_type: string;
  event_name: string;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  organization_id: string;
  user_id?: string;
  correlation_id?: string;
  causation_id?: string;
  occurred_at: Date;
}

export interface Snapshot {
  id: string;
  stream_id: string;
  stream_version: number;
  aggregate_type: string;
  aggregate_id: string;
  state: Record<string, unknown>;
  organization_id: string;
  created_at: Date;
}

export interface ProjectionDefinition {
  key: string;
  name: string;
  aggregate_type: string;
  event_types: string[];
  handler_module: string;
  handler_endpoint: string;
  organization_id?: string;
  is_active: boolean;
}

export interface ReplayJob {
  id: string;
  organization_id: string;
  stream_id?: string;
  aggregate_type?: string;
  from_version: number;
  to_version: number;
  direction: ReplayDirection;
  status: ReplayStatus;
  events_processed: number;
  events_failed: number;
  started_at?: Date;
  completed_at?: Date;
  error?: Record<string, unknown>;
}

export interface TemporalQuery {
  stream_id?: string;
  aggregate_type?: string;
  event_type?: string;
  as_of?: Date;
  from_version?: number;
  to_version?: number;
  organization_id: string;
  page?: number;
  limit?: number;
}
