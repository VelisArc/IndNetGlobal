import { api } from './api';

/* ============================================================
   Third-Party Risk Management (TPRM) API
   ============================================================ */

export type ThirdPartyCategory =
  | 'supplier' | 'vendor' | 'partner' | 'contractor'
  | 'cloud_provider' | 'outsourced_service' | 'distributor' | 'agent';

export type ThirdPartyTier = 'critical' | 'high' | 'medium' | 'low';

export type ThirdPartyStatus =
  | 'draft' | 'screening' | 'due_diligence' | 'approved'
  | 'active' | 'suspended' | 'rejected';

export interface ThirdParty {
  id: string;
  partyCode: string;
  legalName: string;
  category: ThirdPartyCategory;
  tier: ThirdPartyTier;
  status: ThirdPartyStatus;
  country?: string;
  annualSpend: number;
  owner?: string;
  contactEmail?: string;
  servicesDescription?: string;
  dataAccessLevel?: string;
  inherentRiskScore: number;
  residualRiskScore: number;
  riskScore: number;
  riskBreakdown?: Record<string, number>;
  lastAssessedAt?: string;
  nextReviewDue?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ThirdPartyListResponse {
  data: ThirdParty[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ThirdPartyAssessment {
  id: string;
  partyId: string;
  assessmentType: string;
  status: string;
  dimensionScores?: Record<string, number>;
  overallScore: number;
  riskLevel: string;
  findings?: any[];
  assessor?: string;
  dueDate?: string;
  completedAt?: string;
  notes?: string;
  createdAt: string;
}

export interface ThirdPartyMonitoringEvent {
  id: string;
  partyId: string;
  eventType: string;
  severity: string;
  source?: string;
  title: string;
  description?: string;
  eventDate?: string;
  status: string;
  riskDelta: number;
  createdAt: string;
}

export interface ThirdPartyRemediation {
  id: string;
  partyId: string;
  action: string;
  owner?: string;
  dueDate?: string;
  priority: string;
  status: string;
  verificationNotes?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface ThirdPartySummary {
  total: number;
  byStatus: Record<string, number>;
  byTier: Record<string, number>;
  highRisk: number;
  averageRiskScore: string;
  openRemediations: number;
  openMonitoringEvents: number;
}

export interface CreateThirdPartyInput {
  legalName: string;
  category?: ThirdPartyCategory;
  tier?: ThirdPartyTier;
  country?: string;
  annualSpend?: number;
  owner?: string;
  contactEmail?: string;
  servicesDescription?: string;
  dataAccessLevel?: string;
}

export const RISK_DIMENSIONS = [
  'financial', 'operational', 'compliance', 'cybersecurity',
  'privacy', 'esg', 'geopolitical', 'concentration',
];

export const thirdPartyRiskApi = {
  listParties(params?: {
    search?: string;
    status?: string;
    tier?: string;
    category?: string;
    page?: number;
    limit?: number;
  }) {
    return api.get<ThirdPartyListResponse>('/private/third-party-risk-management/parties', { params });
  },
  createParty(body: CreateThirdPartyInput) {
    return api.post<ThirdParty>('/private/third-party-risk-management/parties', body);
  },
  getParty(id: string) {
    return api.get<ThirdParty & { assessments: ThirdPartyAssessment[]; monitoringEvents: ThirdPartyMonitoringEvent[]; remediations: ThirdPartyRemediation[] }>(
      `/private/third-party-risk-management/parties/${id}`,
    );
  },
  updateParty(id: string, body: Partial<CreateThirdPartyInput>) {
    return api.patch<ThirdParty>(`/private/third-party-risk-management/parties/${id}`, body);
  },
  archiveParty(id: string) {
    return api.delete(`/private/third-party-risk-management/parties/${id}`);
  },
  transition(id: string, status: ThirdPartyStatus) {
    return api.post(`/private/third-party-risk-management/parties/${id}/transition`, { status });
  },
  assignTier(id: string, tier: ThirdPartyTier) {
    return api.post(`/private/third-party-risk-management/parties/${id}/tier`, { tier });
  },
  createAssessment(id: string, body: {
    assessmentType?: string;
    dimensionScores?: Record<string, number>;
    assessor?: string;
    notes?: string;
    dueDate?: string;
  }) {
    return api.post<ThirdPartyAssessment>(`/private/third-party-risk-management/parties/${id}/assessments`, body);
  },
  listAssessments(id: string) {
    return api.get<{ data: ThirdPartyAssessment[]; total: number }>(
      `/private/third-party-risk-management/parties/${id}/assessments`,
    );
  },
  completeAssessment(id: string, assessmentId: string) {
    return api.post<ThirdPartyAssessment>(
      `/private/third-party-risk-management/parties/${id}/assessments/${assessmentId}/complete`,
      {},
    );
  },
  ingestMonitoringEvent(id: string, body: {
    eventType: string;
    severity?: string;
    source?: string;
    title: string;
    description?: string;
  }) {
    return api.post<ThirdPartyMonitoringEvent>(
      `/private/third-party-risk-management/parties/${id}/monitoring-events`,
      body,
    );
  },
  listMonitoringEvents(partyId?: string) {
    return api.get<{ data: ThirdPartyMonitoringEvent[]; total: number }>(
      '/private/third-party-risk-management/monitoring-events',
      { params: { partyId } },
    );
  },
  updateMonitoringEvent(eventId: string, status: string) {
    return api.patch(`/private/third-party-risk-management/monitoring-events/${eventId}`, { status });
  },
  createRemediation(id: string, body: {
    action: string;
    owner?: string;
    priority?: string;
    dueDate?: string;
    assessmentId?: string;
    monitoringEventId?: string;
  }) {
    return api.post<ThirdPartyRemediation>(
      `/private/third-party-risk-management/parties/${id}/remediations`,
      body,
    );
  },
  listRemediations(partyId?: string) {
    return api.get<{ data: ThirdPartyRemediation[]; total: number }>(
      '/private/third-party-risk-management/remediations',
      { params: { partyId } },
    );
  },
  updateRemediation(remediationId: string, body: {
    status?: string;
    owner?: string;
    priority?: string;
    verificationNotes?: string;
  }) {
    return api.patch<ThirdPartyRemediation>(
      `/private/third-party-risk-management/remediations/${remediationId}`,
      body,
    );
  },
  highRisk() {
    return api.get<{ data: ThirdParty[]; total: number }>(
      '/private/third-party-risk-management/parties/high-risk',
    );
  },
  dueForReview() {
    return api.get<{ data: ThirdParty[]; total: number }>(
      '/private/third-party-risk-management/parties/due-for-review',
    );
  },
  getSummary() {
    return api.get<ThirdPartySummary>('/private/third-party-risk-management/summary');
  },
};
