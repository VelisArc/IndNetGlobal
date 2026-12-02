import { apiGet, apiPatch, apiPost } from './api';

/**
 * Client for the Yard & Dock scheduling backend
 * (`api/v1/private/yard-dock`).
 *
 * Every helper mirrors one controller route so a page never has to hand-build
 * a URL. The endpoints are organisation-scoped server side; the browser only
 * supplies filters.
 */

export interface YardDockSummary {
  appointment_status_counts: Record<string, number>;
  check_in_status_counts: Record<string, number>;
  move_status_counts: Record<string, number>;
  door_status_counts: Record<string, number>;
  spot_status_counts: Record<string, number>;
  detention_status_counts: Record<string, number>;
  yard_occupancy_pct: number;
  occupied_spots: number;
  total_spots: number;
  door_utilization_pct: number;
  scheduled_minutes: number;
  occupied_minutes: number;
  average_dwell_minutes: number;
  dwell_buckets: Array<{ bucket: string; count: number }>;
  no_show_rate: number;
  detention_exposure: {
    event_count: number;
    billable_hours: number;
    total_exposure: number;
    pending_exposure: number;
    approved_exposure: number;
    invoiced_exposure: number;
    disputed_exposure: number;
    waived_exposure: number;
    paid_exposure: number;
  };
  trailers_over_dwell_limit: number;
  upcoming_appointments: Array<{
    id: string;
    appointment_number: string;
    door_id: string | null;
    carrier: string;
    direction: string;
    status: string;
    window_start: string;
    window_end: string;
  }>;
  window_days: number;
}

export interface DockDoor {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  door_type: string;
  status: string;
  supports_cold_chain: boolean;
  max_trailer_length_ft: number;
  temperature_zone: string;
  trailer_no: string;
  notes: string;
  created_at: string;
}

export interface YardSpot {
  id: string;
  warehouse_id: string;
  code: string;
  zone: string;
  spot_type: string;
  status: string;
  trailer_no: string;
  asset_ref: string;
  temperature_zone: string;
  supports_cold_chain: boolean;
  max_trailer_length_ft: number;
  occupied_since: string | null;
  notes: string;
}

export interface DockAppointment {
  id: string;
  appointment_number: string;
  warehouse_id: string;
  door_id: string | null;
  carrier: string;
  carrier_code: string;
  direction: string;
  bol_number: string;
  po_number: string;
  asn_number: string;
  so_number: string;
  trailer_no: string;
  driver_name: string;
  driver_phone: string;
  window_start: string;
  window_end: string;
  priority: string;
  status: string;
  confirmed_at: string | null;
  arrived_at: string | null;
  departed_at: string | null;
  reschedule_count: number;
  notes: string;
}

export interface YardCheckIn {
  id: string;
  check_in_number: string;
  warehouse_id: string;
  appointment_id: string | null;
  trailer_no: string;
  chassis_no: string;
  seal_no: string;
  driver_name: string;
  driver_phone: string;
  carrier: string;
  direction: string;
  check_in_at: string;
  check_out_at: string | null;
  assigned_spot_id: string | null;
  status: string;
  dwell_minutes: number;
  detention_flag: boolean;
  temperature_zone: string;
  supports_cold_chain: boolean;
  notes: string;
}

export interface YardMove {
  id: string;
  move_number: string;
  warehouse_id: string;
  check_in_id: string | null;
  trailer_no: string;
  from_spot_id: string | null;
  to_spot_id: string | null;
  from_spot_code: string;
  to_spot_code: string;
  move_type: string;
  status: string;
  assigned_to: string | null;
  assigned_name: string;
  reason: string;
  requested_at: string;
  assigned_at: string | null;
  completed_at: string | null;
  dwell_avoided_minutes: number;
  notes: string;
}

export interface DetentionEvent {
  id: string;
  detention_number: string;
  warehouse_id: string;
  carrier: string;
  trailer_no: string;
  container_no: string;
  bol_number: string;
  free_time_hours: number;
  started_at: string;
  ended_at: string | null;
  billable_hours: number;
  minimum_hours: number;
  rate: number;
  currency: string;
  amount: number;
  status: string;
  waiver_reason: string;
  decided_by: string | null;
  decided_at: string | null;
  notes: string;
}

const BASE = '/private/yard-dock';

export const yardDockApi = {
  summary: () => apiGet<YardDockSummary>(`${BASE}/summary`),

  // ---- doors ----
  listDoors: (params?: { status?: string; warehouse_id?: string; door_type?: string }) =>
    apiGet<DockDoor[]>(`${BASE}/doors`, { params }),
  getDoor: (id: string) => apiGet<DockDoor>(`${BASE}/doors/${id}`),
  createDoor: (body: any) => apiPost<DockDoor>(`${BASE}/doors`, body),
  updateDoor: (id: string, body: any) => apiPatch<DockDoor>(`${BASE}/doors/${id}`, body),
  setDoorStatus: (id: string, body: any) => apiPost<DockDoor>(`${BASE}/doors/${id}/status`, body),
  doorUtilization: (id: string, days?: number) =>
    apiGet<any>(`${BASE}/doors/${id}/utilization`, { params: { days } }),

  // ---- spots ----
  listSpots: (params?: { status?: string; warehouse_id?: string; zone?: string; spot_type?: string }) =>
    apiGet<YardSpot[]>(`${BASE}/spots`, { params }),
  spotOccupancy: (params?: { warehouse_id?: string }) =>
    apiGet<any>(`${BASE}/spots/occupancy`, { params }),
  getSpot: (id: string) => apiGet<YardSpot>(`${BASE}/spots/${id}`),
  createSpot: (body: any) => apiPost<YardSpot>(`${BASE}/spots`, body),
  updateSpot: (id: string, body: any) => apiPatch<YardSpot>(`${BASE}/spots/${id}`, body),
  setSpotStatus: (id: string, body: any) => apiPost<YardSpot>(`${BASE}/spots/${id}/status`, body),

  // ---- appointments ----
  listAppointments: (params?: { status?: string; direction?: string; warehouse_id?: string; door_id?: string }) =>
    apiGet<DockAppointment[]>(`${BASE}/appointments`, { params }),
  upcomingAppointments: (params?: { warehouse_id?: string; hours?: number }) =>
    apiGet<DockAppointment[]>(`${BASE}/appointments/upcoming`, { params }),
  getAppointment: (id: string) => apiGet<DockAppointment>(`${BASE}/appointments/${id}`),
  createAppointment: (body: any) => apiPost<DockAppointment>(`${BASE}/appointments`, body),
  updateAppointment: (id: string, body: any) => apiPatch<DockAppointment>(`${BASE}/appointments/${id}`, body),
  setAppointmentStatus: (id: string, body: any) =>
    apiPost<DockAppointment>(`${BASE}/appointments/${id}/status`, body),
  rescheduleAppointment: (id: string, body: any) =>
    apiPost<DockAppointment>(`${BASE}/appointments/${id}/reschedule`, body),
  assignDoor: (id: string, body: any) => apiPost<DockAppointment>(`${BASE}/appointments/${id}/assign-door`, body),

  // ---- check-ins ----
  listCheckIns: (params?: { status?: string; warehouse_id?: string; trailer_no?: string }) =>
    apiGet<YardCheckIn[]>(`${BASE}/check-ins`, { params }),
  getCheckIn: (id: string) => apiGet<YardCheckIn>(`${BASE}/check-ins/${id}`),
  createCheckIn: (body: any) => apiPost<YardCheckIn>(`${BASE}/check-ins`, body),
  refreshDwell: (body?: any) => apiPost<any>(`${BASE}/check-ins/dwell/refresh`, body || {}),
  assignSpot: (id: string, body: any) => apiPost<YardCheckIn>(`${BASE}/check-ins/${id}/assign-spot`, body),
  checkOut: (id: string, body?: any) => apiPost<YardCheckIn>(`${BASE}/check-ins/${id}/check-out`, body || {}),
  setCheckInStatus: (id: string, body: any) => apiPost<YardCheckIn>(`${BASE}/check-ins/${id}/status`, body),

  // ---- moves ----
  listMoves: (params?: { status?: string; warehouse_id?: string; trailer_no?: string }) =>
    apiGet<YardMove[]>(`${BASE}/moves`, { params }),
  getMove: (id: string) => apiGet<YardMove>(`${BASE}/moves/${id}`),
  createMove: (body: any) => apiPost<YardMove>(`${BASE}/moves`, body),
  assignMove: (id: string, body: any) => apiPost<YardMove>(`${BASE}/moves/${id}/assign`, body),
  setMoveStatus: (id: string, body: any) => apiPost<YardMove>(`${BASE}/moves/${id}/status`, body),

  // ---- detentions ----
  listDetentions: (params?: { status?: string; warehouse_id?: string; carrier?: string }) =>
    apiGet<DetentionEvent[]>(`${BASE}/detentions`, { params }),
  detentionExposure: (params?: { warehouse_id?: string }) =>
    apiGet<any>(`${BASE}/detentions/exposure`, { params }),
  getDetention: (id: string) => apiGet<DetentionEvent>(`${BASE}/detentions/${id}`),
  createDetention: (body: any) => apiPost<DetentionEvent>(`${BASE}/detentions`, body),
  updateDetention: (id: string, body: any) => apiPatch<DetentionEvent>(`${BASE}/detentions/${id}`, body),
  closeDetention: (id: string, body?: any) => apiPost<DetentionEvent>(`${BASE}/detentions/${id}/close`, body || {}),
  setDetentionStatus: (id: string, body: any) =>
    apiPost<DetentionEvent>(`${BASE}/detentions/${id}/status`, body),
};
