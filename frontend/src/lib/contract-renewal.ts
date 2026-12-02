import { apiGet, apiPost, apiPut, apiDelete } from './api';

/* =====================================================================
   Contract Renewal & Expiry Management API
   ===================================================================== */

export interface ContractRenewal {
  id: string;
  organization_id: string;
  source_contract_id?: string | null;
  contract_name: string;
  counter_party?: string | null;
  current_expiry_date?: string | null;
  renewal_date?: string | null;
  renewal_status: 'draft' | 'under_review' | 'quoted' | 'approved' | 'renewed' | 'expired' | 'cancelled' | 'auto_renewed';
  renewal_type: 'auto' | 'manual' | 'negotiate';
  notice_period_days?: number | null;
  current_value?: number | null;
  renewal_value?: number | null;
  currency: string;
  terms_changes?: Record<string, any>;
  renewal_notes?: string | null;
  notified_user_ids?: string[];
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractRenewalListResponse {
  data: ContractRenewal[];
  total: number;
}

export interface ExpiryAlert {
  id: string;
  organization_id: string;
  contract_renewal_id?: string | null;
  contract_id?: string | null;
  contract_name?: string | null;
  alert_type: 'expiry_90d' | 'expiry_60d' | 'expiry_30d' | 'expiry_7d' | 'expired' | 'renewal_due';
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed';
  message?: string | null;
  expiry_date?: string | null;
  notified_to?: string[];
  sent_at?: string | null;
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
  resolution_note?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpiryAlertListResponse {
  data: ExpiryAlert[];
  total: number;
}

export interface RenewalQuote {
  id: string;
  organization_id: string;
  contract_renewal_id?: string | null;
  contract_id?: string | null;
  supplier_reference?: string | null;
  quoted_by?: string | null;
  quoted_value?: number | null;
  currency: string;
  quoted_at?: string | null;
  valid_until?: string | null;
  status: 'submitted' | 'accepted' | 'rejected' | 'expired';
  terms?: string | null;
  line_items?: any[];
  comparison?: Record<string, any>;
  decided_by?: string | null;
  decided_at?: string | null;
  decision_note?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RenewalQuoteListResponse {
  data: RenewalQuote[];
  total: number;
}

export interface ContractRenewalDashboard {
  total_renewals: number;
  by_status: Array<{ status: string; count: string }>;
  open_alerts: number;
  critical_alerts: number;
  expiring_soon: number;
  generated_at: string;
}

export async function crListRenewals(
  orgId: string,
  params?: { status?: string; renewal_type?: string; q?: string; page?: number; limit?: number },
): Promise<ContractRenewalListResponse> {
  const response = await apiGet(
    `/private/contract-renewals?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function crCreateRenewal(
  orgId: string,
  data: {
    contract_name: string;
    counter_party?: string;
    current_expiry_date?: string;
    renewal_date?: string;
    renewal_type?: 'auto' | 'manual' | 'negotiate';
    notice_period_days?: number;
    current_value?: number;
    renewal_value?: number;
    currency?: string;
    terms_changes?: Record<string, any>;
    renewal_notes?: string;
    notified_user_ids?: string[];
  },
): Promise<ContractRenewal> {
  const response = await apiPost(
    `/private/contract-renewals?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crGetRenewal(
  orgId: string,
  id: string,
): Promise<ContractRenewal> {
  const response = await apiGet(
    `/private/contract-renewals/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function crUpdateRenewal(
  orgId: string,
  id: string,
  data: Partial<ContractRenewal>,
): Promise<ContractRenewal> {
  const response = await apiPut(
    `/private/contract-renewals/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crDeleteRenewal(
  orgId: string,
  id: string,
): Promise<{ success: boolean }> {
  const response = await apiDelete(
    `/private/contract-renewals/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}

export async function crTransitionRenewal(
  orgId: string,
  id: string,
  data: { status: string; note?: string },
): Promise<ContractRenewal> {
  const response = await apiPost(
    `/private/contract-renewals/${encodeURIComponent(id)}/transition?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crListExpiryAlerts(
  orgId: string,
  params?: { status?: string; severity?: string; alert_type?: string; page?: number; limit?: number },
): Promise<ExpiryAlertListResponse> {
  const response = await apiGet(
    `/private/contract-renewals/expiry-alerts?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function crRecordExpiryAlert(
  orgId: string,
  data: {
    alert_type: string;
    severity: string;
    status?: string;
    contract_renewal_id?: string;
    contract_id?: string;
    contract_name?: string;
    message?: string;
    expiry_date?: string;
    notified_to?: string[];
  },
): Promise<ExpiryAlert> {
  const response = await apiPost(
    `/private/contract-renewals/expiry-alerts?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crAcknowledgeAlert(
  orgId: string,
  id: string,
): Promise<ExpiryAlert> {
  const response = await apiPost(
    `/private/contract-renewals/expiry-alerts/${encodeURIComponent(id)}/acknowledge?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response;
}

export async function crResolveAlert(
  orgId: string,
  id: string,
  data: { note?: string },
): Promise<ExpiryAlert> {
  const response = await apiPost(
    `/private/contract-renewals/expiry-alerts/${encodeURIComponent(id)}/resolve?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crCreateRenewalQuote(
  orgId: string,
  data: {
    contract_renewal_id: string;
    supplier_reference?: string;
    quoted_value: number;
    currency?: string;
    quoted_at?: string;
    valid_until?: string;
    terms?: string;
    line_items?: any[];
    comparison?: Record<string, any>;
  },
): Promise<RenewalQuote> {
  const response = await apiPost(
    `/private/contract-renewals/quotes?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crListRenewalQuotes(
  orgId: string,
  params?: { contract_renewal_id?: string; status?: string; page?: number; limit?: number },
): Promise<RenewalQuoteListResponse> {
  const response = await apiGet(
    `/private/contract-renewals/quotes?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response;
}

export async function crDecideRenewalQuote(
  orgId: string,
  id: string,
  data: { decision: 'accepted' | 'rejected'; note?: string },
): Promise<RenewalQuote> {
  const response = await apiPost(
    `/private/contract-renewals/quotes/${encodeURIComponent(id)}/decide?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response;
}

export async function crScanExpiries(
  orgId: string,
  lookaheadDays?: number,
): Promise<{ scanned: number; alerts_created: number }> {
  const response = await apiPost(
    `/private/contract-renewals/scan-expiries?orgId=${encodeURIComponent(orgId)}`,
    { lookahead_days: lookaheadDays },
  );
  return response;
}

export async function crGetDashboard(
  orgId: string,
): Promise<ContractRenewalDashboard> {
  const response = await apiGet(
    `/private/contract-renewals/dashboard-summary?orgId=${encodeURIComponent(orgId)}`,
  );
  return response;
}
