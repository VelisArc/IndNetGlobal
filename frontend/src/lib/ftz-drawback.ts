import { apiGet, apiPost } from './api';

/**
 * Client for the FTZ & Duty Drawback backend
 * (`api/v1/private/ftz-drawback`).
 *
 * Covers zone sites, customs admissions and releases across the zone
 * boundary, in-zone inventory balances and CBP drawback claims with their
 * export lines and effective-duty rates.
 *
 * Every monetary figure on a claim line is derived server-side from the
 * effective rate in force on the export date, so this client never sends a
 * recovery amount.
 */

export interface FtzSite {
  id: string;
  zone_number: string;
  site_code: string;
  site_name: string;
  address: string;
  activated_date: string | null;
  status: string;
  bonded_warehouse: boolean;
  annual_throughput: number;
  currency: string;
  notes: string;
  created_at: string;
}

export interface FtzAdmission {
  id: string;
  site_id: string;
  admission_number: string;
  entry_type: string;
  entry_number: string;
  entry_date: string;
  hts_code: string;
  hts_description: string;
  quantity: number;
  unit_value: number;
  entered_value: number;
  duty_rate_pct: number;
  inventory_status: string;
  status: string;
  removed_quantity: number;
  removed_value: number;
  removal_date: string | null;
  removal_duty_rate_pct: number;
  duty_deferred: number;
  duty_paid: number;
  duty_saved: number;
  inverted_tariff_benefit: number;
  notes: string;
  created_at: string;
}

export interface FtzInventory {
  id: string;
  site_id: string;
  hts_code: string;
  hts_description: string;
  admitted_quantity: number;
  admitted_value: number;
  removed_quantity: number;
  removed_value: number;
  exported_quantity: number;
  exported_value: number;
  scrapped_quantity: number;
  scrapped_value: number;
  in_zone_quantity: number;
  in_zone_value: number;
  weighted_average_cost: number;
  duty_deferred: number;
  duty_paid: number;
  duty_relief_removal: number;
  duty_free_exit_savings: number;
  last_admission_date: string | null;
  currency: string;
}

export interface DrawbackClaim {
  id: string;
  claim_number: string;
  claim_type: string;
  statute_ref: string;
  claim_period_start: string;
  claim_period_end: string;
  filing_week: string;
  claimed_amount: number;
  status: string;
  filed_date: string | null;
  filing_deadline: string | null;
  late_filing: boolean;
  cbp_paid_date: string | null;
  broker_fee: number;
  broker_fee_pct: number;
  net_recovery: number;
  liquidation_reserve_pct: number;
  liquidation_reserve_amount: number;
  denied_reason: string;
  import_date: string | null;
  notes: string;
  created_at: string;
}

export interface DrawbackLine {
  id: string;
  claim_id: string;
  entry_number: string;
  export_date: string;
  hts_code: string;
  hts_description: string;
  exported_quantity: number;
  export_value: number;
  drawback_rate_pct: number;
  drawback_amount: number;
  notes: string;
}

export interface DrawbackRate {
  id: string;
  hts_code: string;
  hts_description: string;
  rate_pct: number;
  effective_from: string;
  effective_to: string | null;
  source: string;
  is_active: boolean;
  notes: string;
}

export interface FtzSummary {
  sites: { total: number; active: number };
  inventory: {
    in_zone_value: number;
    duty_deferred: number;
    duty_relief: number;
    duty_free_exit_savings: number;
  };
  duty: {
    admitted_value: number;
    duty_deferred: number;
    duty_saved: number;
    inverted_tariff_benefit: number;
  };
  drawback: {
    claimed: number;
    paid_or_liquidated_net: number;
    pending_claims: number;
    late_filings: number;
  };
  utilisation_pct: number;
  comparison: {
    direct_duty: number;
    ftz_duty: number;
    savings: number;
    duty_free_exit_savings: number;
    total_savings: number;
    savings_pct: number;
    break_even_value: number;
    inverted_benefit: number;
  };
  claim_aging: Array<{
    index: number;
    claim_number: string;
    status: string;
    aging_days: number;
    bucket: string;
  }>;
}

export interface DrawbackClaimDetail {
  claim: DrawbackClaim;
  lines: DrawbackLine[];
}

const BASE = '/private/ftz-drawback';

export const ftzDrawbackApi = {
  summary: () => apiGet<FtzSummary>(`${BASE}/summary`),

  // ---- zone sites ----
  listSites: (params?: { status?: string }) => apiGet<FtzSite[]>(`${BASE}/sites`, { params }),
  createSite: (body: any) => apiPost<FtzSite>(`${BASE}/sites`, body),
  setSiteStatus: (id: string, body: { status: string }) =>
    apiPost<FtzSite>(`${BASE}/sites/${id}/status`, body),

  // ---- admissions / releases ----
  listAdmissions: (params?: {
    status?: string;
    site_id?: string;
    hts_code?: string;
    entry_type?: string;
  }) => apiGet<FtzAdmission[]>(`${BASE}/admissions`, { params }),
  admit: (body: any) => apiPost<FtzAdmission>(`${BASE}/admissions`, body),
  moveAdmission: (id: string, body: any) => apiPost<FtzAdmission>(`${BASE}/admissions/${id}/move`, body),

  // ---- in-zone inventory ----
  listInventory: (params?: { site_id?: string; hts_code?: string }) =>
    apiGet<FtzInventory[]>(`${BASE}/inventory`, { params }),

  // ---- drawback rates ----
  listRates: (params?: { hts_code?: string; active_only?: string }) =>
    apiGet<DrawbackRate[]>(`${BASE}/rates`, { params }),
  createRate: (body: any) => apiPost<DrawbackRate>(`${BASE}/rates`, body),

  // ---- drawback claims ----
  listClaims: (params?: { status?: string; claim_type?: string }) =>
    apiGet<DrawbackClaim[]>(`${BASE}/claims`, { params }),
  getClaim: (id: string) => apiGet<DrawbackClaimDetail>(`${BASE}/claims/${id}`),
  createClaim: (body: any) => apiPost<DrawbackClaim>(`${BASE}/claims`, body),
  setClaimStatus: (id: string, body: any) => apiPost<DrawbackClaim>(`${BASE}/claims/${id}/status`, body),

  // ---- claim lines ----
  createClaimLine: (claimId: string, body: any) =>
    apiPost<DrawbackLine>(`${BASE}/claims/${claimId}/lines`, body),
};
