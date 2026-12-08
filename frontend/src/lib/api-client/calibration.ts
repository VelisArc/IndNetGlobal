import type { AxiosInstance } from 'axios';
import { apiClient } from '@/lib/api';
import type { PaginatedResponse } from './client';

export const CAL_INSTRUMENT_CATEGORIES = [
  'dimensional',
  'pressure',
  'temperature',
  'electrical',
  'mass',
  'torque',
  'flow',
  'humidity',
  'force',
  'other',
] as const;
export type CalInstrumentCategory = (typeof CAL_INSTRUMENT_CATEGORIES)[number];

export const CAL_INSTRUMENT_STATUSES = [
  'active',
  'in_calibration',
  'quarantined',
  'retired',
] as const;
export type CalInstrumentStatus = (typeof CAL_INSTRUMENT_STATUSES)[number];

export const CAL_EVENT_TYPES = [
  'initial',
  'periodic',
  'after_repair',
  'after_adjustment',
  'verification',
] as const;
export type CalEventType = (typeof CAL_EVENT_TYPES)[number];

export const CAL_EVENT_RESULTS = ['pass', 'conditional', 'fail'] as const;
export type CalEventResult = (typeof CAL_EVENT_RESULTS)[number];

export const CAL_RISK_CLASSES = ['A', 'B', 'C'] as const;
export type CalRiskClass = (typeof CAL_RISK_CLASSES)[number];

export const CAL_OOT_STATUSES = ['open', 'in_review', 'closed'] as const;
export type CalOotStatus = (typeof CAL_OOT_STATUSES)[number];

export type CalDueStatus = 'overdue' | 'due_soon' | 'on_track' | 'not_scheduled';

export interface CalPoint {
  reference: number;
  as_found?: number | null;
  as_left?: number | null;
  tolerance?: number | null;
}

export interface CalInstrument {
  id: string;
  organization_id: string;
  instrument_code: string;
  name: string;
  category: CalInstrumentCategory;
  manufacturer: string;
  model: string;
  serial_number: string;
  asset_id: string | null;
  location: string;
  department: string;
  range_min: number | null;
  range_max: number | null;
  unit: string;
  tolerance_pct: number | null;
  tolerance_abs: number | null;
  expanded_uncertainty: number | null;
  calibration_interval_days: number;
  risk_class: CalRiskClass;
  status: CalInstrumentStatus;
  provider: string;
  last_calibration_date: string | null;
  next_due_date: string | null;
  due_status?: CalDueStatus;
  event_count: number;
  oot_count: number;
  owner_id: string | null;
  owner_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CalEvent {
  id: string;
  organization_id: string;
  instrument_id: string;
  event_no: string;
  event_type: CalEventType;
  performed_date: string;
  performed_by: string;
  provider: string;
  certificate_no: string;
  points: CalPoint[];
  result: CalEventResult;
  oot: boolean;
  max_deviation: number | null;
  max_deviation_pct: number | null;
  tur: number | null;
  cost: number | null;
  currency: string;
  next_due_date: string | null;
  notes: string;
  created_at: string;
}

export interface CalOotAssessment {
  id: string;
  organization_id: string;
  assessment_no: string;
  instrument_id: string;
  triggered_by_event_id: string;
  ncr_id: string | null;
  detected_date: string;
  affected_since: string | null;
  affected_until: string;
  affected_days: number | null;
  impacted_items: string[];
  status: CalOotStatus;
  root_cause: string;
  disposition: string;
  capa_ref: string;
  reviewed_by: string | null;
  reviewed_by_name: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CalSummaryResponse {
  summary: {
    total: number;
    active: number;
    quarantined: number;
    retired: number;
    overdue: number;
    due_soon: number;
    on_track: number;
    not_scheduled: number;
    open_oot_assessments: number;
    average_tur: number | null;
  };
  attention_instruments: Array<{
    id: string;
    instrument_code: string;
    name: string;
    risk_class: CalRiskClass;
    status: CalInstrumentStatus;
    next_due_date: string | null;
    due_status: CalDueStatus;
  }>;
  recent_events: CalEvent[];
}

export interface CalInstrumentDetail {
  instrument: CalInstrument;
  due_status: CalDueStatus;
  drift_trend: { slope_per_day: number | null; points: number };
  interval_recommendation: { interval_days: number; reason: string };
  latest_tur: number | null;
  tur_verdict: 'ok' | 'guard_band' | 'unreliable' | 'unknown';
  events: CalEvent[];
  oot_assessments: CalOotAssessment[];
}

export interface CreateCalInstrumentDto {
  instrument_code: string;
  name: string;
  category: CalInstrumentCategory;
  manufacturer?: string;
  model?: string;
  serial_number?: string;
  location?: string;
  department?: string;
  range_min?: number;
  range_max?: number;
  unit?: string;
  tolerance_pct?: number;
  tolerance_abs?: number;
  expanded_uncertainty?: number;
  calibration_interval_days?: number;
  risk_class?: CalRiskClass;
  provider?: string;
  last_calibration_date?: string;
  next_due_date?: string;
  notes?: string;
}

export interface RecordCalEventDto {
  event_type: CalEventType;
  performed_date?: string;
  performed_by?: string;
  provider?: string;
  certificate_no?: string;
  points: CalPoint[];
  result?: CalEventResult;
  cost?: number;
  currency?: string;
  notes?: string;
  apply_interval_recommendation?: boolean;
  impacted_items?: string[];
  auto_open_ncr?: boolean;
}

export interface ReviewOotAssessmentDto {
  status?: CalOotStatus;
  root_cause?: string;
  disposition?: string;
  capa_ref?: string;
  impacted_items?: string[];
  release_instrument?: boolean;
}

export class CalibrationAPI {
  private base = '/private/calibration';

  constructor(private readonly client: AxiosInstance = apiClient) {}

  async getSummary() {
    const res = await this.client.get<CalSummaryResponse>(`${this.base}/summary`);
    return res.data;
  }

  async scanOverdue() {
    const res = await this.client.post<{ overdue: number; due_soon: number }>(
      `${this.base}/scan-overdue`,
      {},
    );
    return res.data;
  }

  async listInstruments(params?: {
    search?: string;
    category?: CalInstrumentCategory;
    status?: CalInstrumentStatus;
    risk_class?: CalRiskClass;
    due_status?: CalDueStatus;
    page?: number;
    limit?: number;
  }) {
    const res = await this.client.get<PaginatedResponse<CalInstrument>>(
      `${this.base}/instruments`,
      { params },
    );
    return res.data;
  }

  async createInstrument(dto: CreateCalInstrumentDto) {
    const res = await this.client.post<CalInstrument>(`${this.base}/instruments`, dto);
    return res.data;
  }

  async getInstrument(id: string) {
    const res = await this.client.get<CalInstrumentDetail>(
      `${this.base}/instruments/${id}`,
    );
    return res.data;
  }

  async updateInstrument(
    id: string,
    dto: Partial<CreateCalInstrumentDto> & { status?: CalInstrumentStatus },
  ) {
    const res = await this.client.put<CalInstrument>(
      `${this.base}/instruments/${id}`,
      dto,
    );
    return res.data;
  }

  async recordEvent(instrumentId: string, dto: RecordCalEventDto) {
    const res = await this.client.post<{
      event: CalEvent;
      instrument: CalInstrument;
      oot_assessment: CalOotAssessment | null;
      interval_recommendation: { interval_days: number; reason: string };
    }>(`${this.base}/instruments/${instrumentId}/events`, dto);
    return res.data;
  }

  async listOotAssessments(params?: {
    status?: CalOotStatus;
    instrument_id?: string;
    page?: number;
    limit?: number;
  }) {
    const res = await this.client.get<PaginatedResponse<CalOotAssessment>>(
      `${this.base}/oot-assessments`,
      { params },
    );
    return res.data;
  }

  async reviewOotAssessment(id: string, dto: ReviewOotAssessmentDto) {
    const res = await this.client.put<CalOotAssessment>(
      `${this.base}/oot-assessments/${id}/review`,
      dto,
    );
    return res.data;
  }
}

export const calibrationAPI = new CalibrationAPI();
export function getCalibrationAPI(client?: AxiosInstance) {
  return client ? new CalibrationAPI(client) : calibrationAPI;
}
