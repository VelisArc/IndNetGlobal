import { apiGet, apiPatch, apiPost } from './api';

/**
 * Client for the Industrial Hygiene backend
 * (`api/v1/private/industrial-hygiene`).
 *
 * Covers hazardous agents with their exposure limits, sampling plans and
 * the samples collected under them, exposure assessments with the control
 * hierarchy, respirator fit tests, and incident exposures.
 */

export interface IhAgent {
  id: string;
  code: string;
  name: string;
  cas_number: string;
  agent_type: string;
  exposure_route: string;
  tlv_twa: number;
  tlv_stel: number;
  tlv_ceiling: number;
  oel_limit: number;
  unit: string;
  is_carcinogen: boolean;
  is_sensitizer: boolean;
  skin_notation: boolean;
  source: string;
  synopsis: string;
  status: string;
  notes: string;
  created_at: string;
}

export interface IhSamplingPlan {
  id: string;
  plan_number: string;
  name: string;
  agent_id: string;
  agent_code: string;
  agent_name: string;
  area: string;
  department: string;
  job_roles: string;
  required_frequency_days: number;
  method: string;
  regulatory_driver: string;
  next_due_date: string | null;
  last_sample_date: string | null;
  sample_count: number;
  status: string;
  assigned_name: string;
  notes: string;
  created_at: string;
}

export interface IhSample {
  id: string;
  sample_number: string;
  plan_id: string;
  plan_number: string;
  worker_name: string;
  role: string;
  area: string;
  agent_id: string;
  agent_code: string;
  agent_name: string;
  tlv_twa: number;
  tlv_stel: number;
  tlv_ceiling: number;
  sampling_start: string | null;
  sampling_end: string | null;
  duration_minutes: number;
  flow_rate_l_min: number;
  target_volume_l: number;
  result_value: number;
  result_unit: string;
  exposure_index: number;
  stel_exceeded: boolean;
  ceiling_exceeded: boolean;
  status: string;
  laboratory: string;
  lab_reference: string;
  method_blank: boolean;
  notes: string;
  created_at: string;
}

export interface IhExposureAssessment {
  id: string;
  assessment_number: string;
  area: string;
  department: string;
  agent_group: string;
  agent_id: string | null;
  agent_code: string;
  worker_count: number;
  highest_sample_number: string;
  highest_result: number;
  result_unit: string;
  exposure_index: number;
  risk_rating: string;
  control_hierarchy: string;
  recommended_controls: string;
  review_due_date: string | null;
  assessed_by_name: string;
  status: string;
  notes: string;
  created_at: string;
}

export interface IhControlMeasure {
  id: string;
  control_number: string;
  assessment_id: string;
  assessment_number: string;
  hierarchy_level: string;
  description: string;
  implemented_date: string | null;
  effectiveness_rating: number;
  verification_date: string | null;
  residual_index: number;
  owner_name: string;
  status: string;
  notes: string;
  created_at: string;
}

export interface IhFitTest {
  id: string;
  fit_test_number: string;
  worker_id: string;
  worker_name: string;
  respirator_make: string;
  respirator_model: string;
  respirator_size: string;
  test_type: string;
  test_date: string;
  passed: boolean;
  exercised_factor: number;
  medical_clearance: boolean;
  clearance_expiry: string | null;
  next_due_date: string | null;
  status: string;
  notes: string;
  created_at: string;
}

export interface IhIncidentExposure {
  id: string;
  incident_number: string;
  worker_id: string;
  worker_name: string;
  agent_id: string | null;
  agent_code: string;
  agent_name: string;
  event_type: string;
  occurred_at: string;
  reported_at: string | null;
  estimated_dose: number;
  dose_unit: string;
  medical_followup: boolean;
  investigation_ref: string;
  status: string;
  location: string;
  notes: string;
  created_at: string;
}

export interface IndustrialHygieneSummary {
  totals: {
    agents: number;
    active_plans: number;
    overdue_plans: number;
    samples: number;
    valid_samples: number;
    assessments: number;
    controls: number;
    fit_tests: number;
    incidents: number;
  };
  exceedances: {
    stel: number;
    ceiling: number;
    above_tlv: number;
  };
  exceedance_by_agent: Array<{
    agent_id: string;
    agent_code: string;
    agent_name: string;
    tlv_twa: number;
    unit: string;
    samples: number;
    mean_exposure: number;
    exposure_index: number;
    exceeded: boolean;
  }>;
  risk_distribution: Record<string, number>;
  controls_pending_verification: number;
  fit_tests_expiring_60d: number;
  open_incidents: number;
  time_weighted_average: number;
}

const BASE = '/private/industrial-hygiene';

export const industrialHygieneApi = {
  summary: () => apiGet<IndustrialHygieneSummary>(`${BASE}/summary`),

  // ---- agents / exposure limits ----
  listAgents: (params?: { status?: string; agent_type?: string }) =>
    apiGet<IhAgent[]>(`${BASE}/agents`, { params }),
  getAgent: (id: string) => apiGet<IhAgent>(`${BASE}/agents/${id}`),
  createAgent: (body: any) => apiPost<IhAgent>(`${BASE}/agents`, body),
  updateAgent: (id: string, body: any) => apiPatch<IhAgent>(`${BASE}/agents/${id}`, body),
  setAgentStatus: (id: string, body: any) => apiPost<IhAgent>(`${BASE}/agents/${id}/status`, body),

  // ---- sampling plans ----
  listPlans: (params?: {
    status?: string;
    agent_id?: string;
    department?: string;
    overdue_only?: string;
  }) => apiGet<IhSamplingPlan[]>(`${BASE}/sampling-plans`, { params }),
  getPlan: (id: string) => apiGet<IhSamplingPlan>(`${BASE}/sampling-plans/${id}`),
  createPlan: (body: any) => apiPost<IhSamplingPlan>(`${BASE}/sampling-plans`, body),
  updatePlan: (id: string, body: any) => apiPatch<IhSamplingPlan>(`${BASE}/sampling-plans/${id}`, body),
  setPlanStatus: (id: string, body: any) => apiPost<IhSamplingPlan>(`${BASE}/sampling-plans/${id}/status`, body),

  // ---- samples ----
  listSamples: (params?: {
    plan_id?: string;
    agent_id?: string;
    status?: string;
    worker_id?: string;
  }) => apiGet<IhSample[]>(`${BASE}/samples`, { params }),
  createSample: (body: any) => apiPost<IhSample>(`${BASE}/samples`, body),
  updateSample: (id: string, body: any) => apiPatch<IhSample>(`${BASE}/samples/${id}`, body),
  reviewSample: (id: string, body?: { decision?: 'accept' | 'void' }) =>
    apiPost<IhSample>(`${BASE}/samples/${id}/review`, body || {}),

  // ---- exposure assessments ----
  listAssessments: (params?: { status?: string; agent_id?: string; department?: string }) =>
    apiGet<IhExposureAssessment[]>(`${BASE}/assessments`, { params }),
  getAssessment: (id: string) => apiGet<IhExposureAssessment>(`${BASE}/assessments/${id}`),
  createAssessment: (body: any) => apiPost<IhExposureAssessment>(`${BASE}/assessments`, body),
  updateAssessment: (id: string, body: any) => apiPatch<IhExposureAssessment>(`${BASE}/assessments/${id}`, body),
  setAssessmentStatus: (id: string, body: any) =>
    apiPost<IhExposureAssessment>(`${BASE}/assessments/${id}/status`, body),

  // ---- control measures ----
  listControls: (params?: { assessment_id?: string; status?: string }) =>
    apiGet<IhControlMeasure[]>(`${BASE}/controls`, { params }),
  createControl: (body: any) => apiPost<IhControlMeasure>(`${BASE}/controls`, body),
  updateControl: (id: string, body: any) => apiPatch<IhControlMeasure>(`${BASE}/controls/${id}`, body),
  setControlStatus: (id: string, body: any) => apiPost<IhControlMeasure>(`${BASE}/controls/${id}/status`, body),

  // ---- respirator fit tests ----
  listFitTests: (params?: { worker_id?: string; status?: string }) =>
    apiGet<IhFitTest[]>(`${BASE}/fit-tests`, { params }),
  createFitTest: (body: any) => apiPost<IhFitTest>(`${BASE}/fit-tests`, body),
  updateFitTest: (id: string, body: any) => apiPatch<IhFitTest>(`${BASE}/fit-tests/${id}`, body),

  // ---- incident exposures ----
  listIncidents: (params?: { status?: string; worker_id?: string }) =>
    apiGet<IhIncidentExposure[]>(`${BASE}/incidents`, { params }),
  createIncident: (body: any) => apiPost<IhIncidentExposure>(`${BASE}/incidents`, body),
  updateIncident: (id: string, body: any) => apiPatch<IhIncidentExposure>(`${BASE}/incidents/${id}`, body),
  setIncidentStatus: (id: string, body: any) =>
    apiPost<IhIncidentExposure>(`${BASE}/incidents/${id}/status`, body),
};
