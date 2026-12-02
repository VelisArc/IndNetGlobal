import { apiGet, apiPatch, apiPost } from './api';

/**
 * Client for the Packaging Compliance backend
 * (`api/v1/private/packaging-compliance`).
 *
 * Covers substrates, engineered packaging specifications, regulatory rules,
 * distribution tests, per-market artwork approvals and packaging change
 * requests with their cost/weight/recyclability impact.
 */

export interface PackagingSummary {
  totals: {
    specs: number;
    active_specs: number;
    materials: number;
    rules: number;
    mandatory_rules: number;
    tests: number;
    approvals: number;
    changes: number;
  };
  specs_by_status: Record<string, number>;
  rules_by_regulation: Record<string, number>;
  test_summary: Record<string, any>;
  failed_tests: number;
  pending_approvals: number;
  approved_changes: number;
  activated_cost_delta: number;
  activated_weight_delta_g: number;
  recyclability_mix: {
    recyclable_materials: number;
    average_recycled_content_pct: number;
  };
}

export interface PackagingMaterial {
  id: string;
  material_code: string;
  name: string;
  category: string;
  recycled_content_pct: number;
  recyclable: boolean;
  food_contact_grade: boolean;
  disposal_epr_category: string;
  disposal_fee_per_tonne: number;
  supplier: string;
  certifications: string[];
  notes: string;
  created_at: string;
}

export interface PackagingSpec {
  id: string;
  spec_code: string;
  parent_spec_id: string | null;
  product_id: string | null;
  product_name: string;
  product_category: string;
  sku: string;
  level: string;
  material_ids: string[];
  markets: string[];
  length_mm: number;
  width_mm: number;
  height_mm: number;
  net_weight_g: number;
  gross_weight_g: number;
  cost_per_unit: number;
  currency: string;
  units_per_case: number;
  cases_per_pallet: number;
  food_contact: boolean;
  child_resistant: boolean;
  recycled_content_target_pct: number;
  status: string;
  version: number;
  notes: string;
  effective_date: string | null;
  created_at: string;
}

export interface RegulationRule {
  id: string;
  rule_code: string;
  regulation: string;
  jurisdiction: string;
  product_category: string;
  market: string;
  requirement: string;
  mandatory: boolean;
  evidence_required: boolean;
  effective_from: string | null;
  status: string;
  notes: string;
  created_at: string;
}

export interface PackagingTest {
  id: string;
  test_number: string;
  spec_id: string;
  test_type: string;
  standard: string;
  test_date: string;
  result: string;
  measured_value: number;
  threshold: number;
  unit: string;
  lab: string;
  technician: string;
  retest_of: string | null;
  notes: string;
  created_at: string;
}

export interface PackagingApproval {
  id: string;
  approval_number: string;
  spec_id: string;
  artwork_version: string;
  market: string;
  regulations: string[];
  approver_role: string;
  approver_id: string | null;
  approver_name: string;
  decision: string;
  comments: string;
  effective_date: string | null;
  decided_at: string | null;
  notes: string;
  created_at: string;
}

export interface PackagingChange {
  id: string;
  change_number: string;
  spec_id: string;
  title: string;
  change_reason: string;
  cost_delta: number;
  weight_delta: number;
  recyclability_delta: number;
  approval_state: string;
  effective_date: string | null;
  rollback_plan: string;
  decided_by_name: string;
  decided_at: string | null;
  notes: string;
  created_at: string;
}

const BASE = '/private/packaging-compliance';

export const packagingComplianceApi = {
  summary: () => apiGet<PackagingSummary>(`${BASE}/summary`),

  // ---- materials ----
  listMaterials: (params?: { category?: string; supplier?: string }) =>
    apiGet<PackagingMaterial[]>(`${BASE}/materials`, { params }),
  createMaterial: (body: any) => apiPost<PackagingMaterial>(`${BASE}/materials`, body),
  updateMaterial: (id: string, body: any) => apiPatch<PackagingMaterial>(`${BASE}/materials/${id}`, body),

  // ---- specs ----
  listSpecs: (params?: { status?: string; level?: string; product_category?: string }) =>
    apiGet<PackagingSpec[]>(`${BASE}/specs`, { params }),
  createSpec: (body: any) => apiPost<PackagingSpec>(`${BASE}/specs`, body),
  updateSpec: (id: string, body: any) => apiPatch<PackagingSpec>(`${BASE}/specs/${id}`, body),
  setSpecStatus: (id: string, body: any) => apiPost<PackagingSpec>(`${BASE}/specs/${id}/status`, body),
  specCompliance: (id: string) => apiGet<any>(`${BASE}/specs/${id}/compliance`),
  specEngineering: (id: string) => apiGet<any>(`${BASE}/specs/${id}/engineering`),

  // ---- regulation rules ----
  listRules: (params?: { status?: string; regulation?: string }) =>
    apiGet<RegulationRule[]>(`${BASE}/rules`, { params }),
  createRule: (body: any) => apiPost<RegulationRule>(`${BASE}/rules`, body),
  setRuleStatus: (id: string, body: any) => apiPost<RegulationRule>(`${BASE}/rules/${id}/status`, body),

  // ---- tests ----
  listTests: (params?: { spec_id?: string; result?: string }) =>
    apiGet<PackagingTest[]>(`${BASE}/tests`, { params }),
  recordTest: (body: any) => apiPost<PackagingTest>(`${BASE}/tests`, body),

  // ---- approvals ----
  listApprovals: (params?: { spec_id?: string; market?: string; decision?: string }) =>
    apiGet<PackagingApproval[]>(`${BASE}/approvals`, { params }),
  createApproval: (body: any) => apiPost<PackagingApproval>(`${BASE}/approvals`, body),
  decideApproval: (id: string, body: { decision: string; approver_name?: string; comments?: string }) =>
    apiPost<PackagingApproval>(`${BASE}/approvals/${id}/decide`, body),

  // ---- change requests ----
  listChanges: (params?: { spec_id?: string; state?: string; reason?: string }) =>
    apiGet<PackagingChange[]>(`${BASE}/changes`, { params }),
  createChange: (specId: string, body: any) =>
    apiPost<PackagingChange>(`${BASE}/specs/${specId}/changes`, body),
  setChangeStatus: (id: string, body: { state: string; decided_by_name?: string }) =>
    apiPost<PackagingChange>(`${BASE}/changes/${id}/status`, body),
  changeImpact: (id: string) => apiGet<any>(`${BASE}/changes/${id}/impact`),
};
