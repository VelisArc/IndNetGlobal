import { apiGet, apiPatch, apiPost } from './api';

/**
 * Client for the Supplier Corrective Action backend
 * (`api/v1/private/supplier-corrective-action`).
 *
 * The module drives supplier nonconformance from detection through
 * containment, an 8D-driven corrective action request, verification and
 * closure, and keeps quality agreements and supplier scorecards alongside.
 */

export interface ScaSummary {
  as_of: string;
  ncr_status_counts: Record<string, number>;
  open_ncrs: number;
  critical_ncrs: number;
  severity_counts: Record<string, number>;
  scarring_status_counts: Record<string, number>;
  overdue_responses: number;
  verification_pending: number;
  containment_open: number;
  agreements_expiring_90d: number;
  agreements: {
    total: number;
    by_status: Array<{ status: string; count: number }>;
    expiring: Array<{
      id: string;
      agreement_number: string;
      supplier_name: string;
      expiry_date: string | null;
      days_remaining: number;
      renewal_reminder: boolean;
    }>;
  };
  grade_distribution: Record<string, number>;
  ppm_trend: Array<{
    period_start: string;
    period_end: string;
    ppm: number;
    composite_score: number;
    grade: string;
    trend: string;
  }>;
  avg_scar_cycle_time_days: number;
}

export interface SupplierNcr {
  id: string;
  ncr_number: string;
  supplier_id: string;
  supplier_name: string;
  po_number: string;
  receipt_number: string;
  inspection_number: string;
  part_number: string;
  part_description: string;
  defect_category: string;
  severity: string;
  detection_stage: string;
  quantity_affected: number;
  quantity_received: number;
  cost_of_poor_quality: number;
  status: string;
  detected_date: string | null;
  description: string;
  supplier_contact: string;
  supplier_contact_email: string;
  assigned_name: string;
  closed_date: string | null;
  closure_notes: string;
  created_at: string;
}

export interface CorrectiveAction {
  id: string;
  scar_number: string;
  ncr_id: string;
  supplier_id: string;
  supplier_name: string;
  issued_date: string;
  due_date: string;
  response_due_days: number;
  status: string;
  responded_at: string | null;
  sqe_review_date: string | null;
  approved_date: string | null;
  verification_method: string | null;
  effectiveness_score: number;
  verified_date: string | null;
  closed_date: string | null;
  escalated_date: string | null;
  escalation_reason: string;
  assigned_name: string;
  notes: string;
  d1_team: string;
  d2_problem_description: string;
  d3_containment_id: string | null;
  d4_root_cause: string;
  d5_planned_corrective_action: string;
  d6_implemented_date: string | null;
  d7_prevention: string;
  d8_closure_validation: string;
  created_at: string;
}

/** The supplier's 8D response; D4, D5 and D7 are mandatory server-side. */
export interface Supplier8DResponse {
  d1_team?: string;
  d2_problem_description?: string;
  d4_root_cause: string;
  d5_planned_corrective_action: string;
  d7_prevention: string;
}

export interface ContainmentAction {
  id: string;
  containment_number: string;
  ncr_id: string;
  supplier_id: string;
  supplier_name: string;
  sort_at_supplier: boolean;
  sort_in_house: boolean;
  hundred_percent_inspection: boolean;
  certificate_of_conformance: boolean;
  sorted_qty: number;
  defective_qty: number;
  due_date: string;
  completed_date: string | null;
  status: string;
  notes: string;
}

export interface ScaTask {
  id: string;
  task_number: string;
  scar_id: string;
  ncr_id: string;
  milestone: string;
  title: string;
  description: string;
  assigned_name: string;
  due_date: string;
  status: string;
  sort_order: number;
  completed_date: string | null;
  completion_notes: string;
}

export interface QualityAgreement {
  id: string;
  agreement_number: string;
  supplier_id: string;
  supplier_name: string;
  scope_of_supply: string;
  spec_revisions: string;
  ppap_level: number;
  certificate_requirements: string;
  audit_frequency_months: number;
  effective_date: string;
  expiry_date: string | null;
  renewal_notice_days: number;
  clauses: string;
  status: string;
  renewal_reminder: boolean;
  last_audit_date: string | null;
  notes: string;
}

export interface SupplierScorecard {
  id: string;
  supplier_id: string;
  supplier_name: string;
  period_start: string;
  period_end: string;
  parts_received: number;
  parts_defective: number;
  ppm: number;
  otif_pct: number;
  scar_count: number;
  ncr_count: number;
  avg_response_hours: number;
  sla_compliance_pct: number;
  agreement_compliance_pct: number;
  composite_score: number;
  grade: string;
  trend: string;
  notes: string;
}

const BASE = '/private/supplier-corrective-action';

export const supplierCorrectiveActionApi = {
  summary: () => apiGet<ScaSummary>(`${BASE}/summary`),

  // ---- NCRs ----
  listNcrs: (params?: {
    status?: string;
    severity?: string;
    defect_category?: string;
    detection_stage?: string;
    supplier_id?: string;
    overdue?: string;
    q?: string;
  }) => apiGet<SupplierNcr[]>(`${BASE}/ncrs`, { params }),
  getNcr: (id: string) => apiGet<SupplierNcr>(`${BASE}/ncrs/${id}`),
  createNcr: (body: any) => apiPost<SupplierNcr>(`${BASE}/ncrs`, body),
  updateNcr: (id: string, body: any) => apiPatch<SupplierNcr>(`${BASE}/ncrs/${id}`, body),
  setNcrStatus: (id: string, body: any) => apiPost<SupplierNcr>(`${BASE}/ncrs/${id}/status`, body),
  closeNcr: (id: string, body?: any) => apiPost<SupplierNcr>(`${BASE}/ncrs/${id}/close`, body || {}),

  // ---- containment ----
  listContainments: (params?: { ncr_id?: string; status?: string; supplier_id?: string }) =>
    apiGet<ContainmentAction[]>(`${BASE}/containments`, { params }),
  createContainment: (ncrId: string, body: any) =>
    apiPost<ContainmentAction>(`${BASE}/ncrs/${ncrId}/containment`, body),
  updateContainment: (id: string, body: any) =>
    apiPatch<ContainmentAction>(`${BASE}/containments/${id}`, body),
  completeContainment: (id: string, body?: { defective_qty?: number }) =>
    apiPost<ContainmentAction>(`${BASE}/containments/${id}/complete`, body || {}),
  verifyContainment: (id: string, body?: { notes?: string }) =>
    apiPost<ContainmentAction>(`${BASE}/containments/${id}/verify`, body || {}),

  // ---- corrective actions (SCAR) ----
  listCorrectiveActions: (params?: {
    status?: string;
    supplier_id?: string;
    ncr_id?: string;
    overdue?: string;
    q?: string;
  }) => apiGet<CorrectiveAction[]>(`${BASE}/corrective-actions`, { params }),
  getCorrectiveAction: (id: string) => apiGet<CorrectiveAction>(`${BASE}/corrective-actions/${id}`),
  issueScar: (ncrId: string, body: any) =>
    apiPost<CorrectiveAction>(`${BASE}/ncrs/${ncrId}/corrective-action`, body),
  updateCorrectiveAction: (id: string, body: any) =>
    apiPatch<CorrectiveAction>(`${BASE}/corrective-actions/${id}`, body),
  /** D4 root cause, D5 planned action and D7 prevention are all required. */
  respondScar: (id: string, body: Supplier8DResponse) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/respond`, body),
  reviewScar: (id: string, body?: { notes?: string }) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/review`, body || {}),
  approveScar: (id: string, body?: { notes?: string }) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/approve`, body || {}),
  verifyScar: (id: string, body: { verification_method: string; effectiveness_score: number }) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/verify`, body),
  escalateScar: (id: string, body?: { reason?: string }) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/escalate`, body || {}),
  closeScar: (id: string, body?: { d8_closure_validation?: string }) =>
    apiPost<CorrectiveAction>(`${BASE}/corrective-actions/${id}/close`, body || {}),

  // ---- SCAR tasks (8D milestones) ----
  listTasks: (scarId: string) => apiGet<ScaTask[]>(`${BASE}/corrective-actions/${scarId}/tasks`),
  createTask: (scarId: string, body: any) =>
    apiPost<ScaTask>(`${BASE}/corrective-actions/${scarId}/tasks`, body),
  updateTask: (id: string, body: any) => apiPatch<ScaTask>(`${BASE}/tasks/${id}`, body),
  completeTask: (id: string, body?: any) => apiPost<ScaTask>(`${BASE}/tasks/${id}/complete`, body || {}),

  // ---- quality agreements ----
  listQualityAgreements: (params?: {
    status?: string;
    supplier_id?: string;
    expiring_within_days?: string;
    q?: string;
  }) => apiGet<QualityAgreement[]>(`${BASE}/quality-agreements`, { params }),
  getQualityAgreement: (id: string) => apiGet<QualityAgreement>(`${BASE}/quality-agreements/${id}`),
  createQualityAgreement: (body: any) => apiPost<QualityAgreement>(`${BASE}/quality-agreements`, body),
  updateQualityAgreement: (id: string, body: any) =>
    apiPatch<QualityAgreement>(`${BASE}/quality-agreements/${id}`, body),
  activateQualityAgreement: (id: string, body?: any) =>
    apiPost<QualityAgreement>(`${BASE}/quality-agreements/${id}/activate`, body || {}),
  terminateQualityAgreement: (id: string, body?: any) =>
    apiPost<QualityAgreement>(`${BASE}/quality-agreements/${id}/terminate`, body || {}),
  refreshRenewals: () =>
    apiPost<any>(`${BASE}/quality-agreements/refresh-renewals`, {}),

  // ---- scorecards ----
  listScorecards: (params?: { supplier_id?: string; grade?: string; period_start?: string }) =>
    apiGet<SupplierScorecard[]>(`${BASE}/scorecards`, { params }),
  getScorecard: (id: string) => apiGet<SupplierScorecard>(`${BASE}/scorecards/${id}`),
  createScorecard: (body: any) => apiPost<SupplierScorecard>(`${BASE}/scorecards`, body),
  supplierScorecardTrend: (supplierId: string) =>
    apiGet<any>(`${BASE}/suppliers/${supplierId}/scorecards`),
};
