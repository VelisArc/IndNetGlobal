import { apiGet, apiPatch, apiPost } from './api';

/**
 * Client for the Freight Claims backend (`api/v1/private/freight-claims`).
 *
 * Covers cargo claims against carriers (damage, shortage, loss, delay,
 * temperature, refusal, contamination), the evidence file behind each claim,
 * loss reserves, settlements, denials with appeal tracking, and the claim
 * activity timeline.
 *
 * The liability percentage and the claim priority are derived server-side
 * from the claim facts, so this client never sends them.
 */

export interface FreightClaim {
  id: string;
  claim_number: string;
  carrier_name: string;
  carrier_id: string | null;
  carrier_scac: string;
  shipment_ref: string;
  bol_number: string;
  pro_number: string;
  claim_type: string;
  incident_date: string | null;
  filed_date: string | null;
  filing_deadline: string | null;
  claimed_amount: number;
  liability_pct: number;
  status: string;
  priority: string;
  priority_score: number;
  reserve_amount: number;
  recovered_amount: number;
  settled_amount: number;
  currency: string;
  late_filing: boolean;
  late_filing_days: number;
  aging_days: number;
  description: string;
  acknowledged_date: string | null;
  closed_at: string | null;
  assigned_name: string;
  created_at: string;
}

export interface ClaimActivity {
  id: string;
  claim_id: string;
  activity_type: string;
  summary: string;
  detail: string;
  created_at: string;
}

export interface ClaimEvidence {
  id: string;
  claim_id: string;
  evidence_type: string;
  description: string;
  reference_url: string;
  file_name: string;
  collected_by: string;
  collected_at: string | null;
  verified: boolean;
  verified_by_name: string;
  verified_at: string | null;
  notes: string;
  created_at: string;
}

export interface ClaimReserve {
  id: string;
  claim_id: string;
  reserve_number: string;
  sequence_number: number;
  amount: number;
  adequacy_pct: number;
  currency: string;
  reason: string;
  created_at: string;
}

export interface ClaimSettlement {
  id: string;
  claim_id: string;
  settlement_number: string;
  settled_amount: number;
  settlement_date: string | null;
  method: string;
  authority: string;
  reference: string;
  currency: string;
  notes: string;
  created_at: string;
}

export interface ClaimDenial {
  id: string;
  claim_id: string;
  denial_number: string;
  reason_code: string;
  reason_detail: string;
  denial_date: string | null;
  appeal_deadline: string | null;
  appeal_status: string;
  appeal_filed_date: string | null;
  appeal_decided_date: string | null;
  appeal_notes: string;
  created_at: string;
}

export interface FreightClaimDetail {
  claim: FreightClaim;
  evidence: ClaimEvidence[];
  reserves: ClaimReserve[];
  settlements: ClaimSettlement[];
  denials: ClaimDenial[];
  activities: ClaimActivity[];
  analytics: {
    evidence_strength: number;
    liability_pct: number;
    reserve_adequacy: number;
    recovery_rate: number;
    settlement_ratio: number;
    net_exposure: number;
    days_to_deadline: number | null;
    late_filing_risk: string | null;
  };
}

export interface FreightClaimsSummary {
  totals: {
    claims: number;
    open: number;
    late_filings: number;
    denied: number;
    settled: number;
    appeals_open: number;
  };
  money: {
    claimed: number;
    recovered: number;
    settled: number;
    net_exposure: number;
    recovery_rate: number;
    settlement_ratio: number;
  };
  aging: {
    entries: Array<{
      index: number;
      status: string;
      aging_days: number;
      bucket: string;
    }>;
    claim_count: number;
    disputed_count: number;
    claimable_amount: number;
    disputed_amount: number;
    oldest_filed_at: string | null;
  };
  risk: {
    late_filing_counts: Record<string, number>;
    claims_at_risk: number;
  };
  settlements: {
    count: number;
    by_method: Array<{ method: string; count: number; amount: number }>;
  };
  top_carriers: Array<{ carrier_name: string; exposure: number }>;
  damage_ratio: number;
}

const BASE = '/private/freight-claims';

export const freightClaimsApi = {
  summary: () => apiGet<FreightClaimsSummary>(`${BASE}/summary`),

  // ---- claims ----
  listClaims: (params?: {
    status?: string;
    claim_type?: string;
    priority?: string;
    carrier_name?: string;
    assigned_to?: string;
    late_filing?: string;
  }) => apiGet<FreightClaim[]>(`${BASE}/claims`, { params }),
  getClaim: (id: string) => apiGet<FreightClaimDetail>(`${BASE}/claims/${id}`),
  createClaim: (body: any) => apiPost<FreightClaim>(`${BASE}/claims`, body),
  updateClaim: (id: string, body: any) => apiPatch<FreightClaim>(`${BASE}/claims/${id}`, body),
  setClaimStatus: (id: string, body: any) => apiPost<FreightClaim>(`${BASE}/claims/${id}/status`, body),
  submitClaim: (id: string, body?: any) => apiPost<FreightClaim>(`${BASE}/claims/${id}/submit`, body || {}),
  fileClaim: (id: string, body?: any) => apiPost<FreightClaim>(`${BASE}/claims/${id}/file`, body || {}),
  acknowledgeClaim: (id: string, body?: any) =>
    apiPost<FreightClaim>(`${BASE}/claims/${id}/acknowledge`, body || {}),
  claimAging: (params?: { status?: string }) => apiGet<any>(`${BASE}/claims/aging`, { params }),
  claimExposure: () => apiGet<any>(`${BASE}/claims/exposure`),

  // ---- activity timeline ----
  listActivity: (claimId: string) => apiGet<ClaimActivity[]>(`${BASE}/claims/${claimId}/activity`),
  addActivity: (claimId: string, body: any) =>
    apiPost<ClaimActivity>(`${BASE}/claims/${claimId}/activity`, body),

  // ---- evidence ----
  listEvidence: (claimId: string) => apiGet<ClaimEvidence[]>(`${BASE}/claims/${claimId}/evidence`),
  addEvidence: (claimId: string, body: any) =>
    apiPost<ClaimEvidence>(`${BASE}/claims/${claimId}/evidence`, body),
  verifyEvidence: (id: string, body?: { verified?: boolean; verified_by_name?: string }) =>
    apiPost<ClaimEvidence>(`${BASE}/evidence/${id}/verify`, body || {}),

  // ---- reserves ----
  listReserves: (claimId: string) => apiGet<ClaimReserve[]>(`${BASE}/claims/${claimId}/reserves`),
  addReserve: (claimId: string, body: any) =>
    apiPost<ClaimReserve>(`${BASE}/claims/${claimId}/reserves`, body),

  // ---- settlements ----
  listSettlements: (claimId: string) =>
    apiGet<ClaimSettlement[]>(`${BASE}/claims/${claimId}/settlements`),
  addSettlement: (claimId: string, body: any) =>
    apiPost<ClaimSettlement>(`${BASE}/claims/${claimId}/settlements`, body),

  // ---- denials & appeals ----
  listDenials: (claimId: string) => apiGet<ClaimDenial[]>(`${BASE}/claims/${claimId}/denials`),
  addDenial: (claimId: string, body: any) =>
    apiPost<ClaimDenial>(`${BASE}/claims/${claimId}/denials`, body),
  fileAppeal: (id: string, body?: { appeal_notes?: string }) =>
    apiPost<ClaimDenial>(`${BASE}/denials/${id}/appeal`, body || {}),
  decideAppeal: (id: string, body: { decision: 'overturned' | 'upheld'; appeal_notes?: string }) =>
    apiPost<ClaimDenial>(`${BASE}/denials/${id}/appeal/decide`, body),
};
