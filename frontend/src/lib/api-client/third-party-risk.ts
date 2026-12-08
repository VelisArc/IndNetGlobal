/**
 * Third-Party Risk Management API client.
 *
 * The backend derives the tenant from the authenticated user, so no
 * `organizationId` is sent by this client. Endpoints mirror
 * `backend/src/third-party-risk-management/controllers`.
 */

import { API_BASE_URL } from '../api';
import { APIClient } from './client';

/**
 * Backend routes are mounted at `api/v1/private/third-party-risk-management`.
 * `APIClient` is created with `API_BASE_URL` (already ending in `/api/v1`),
 * so the client path must include the `private` segment.
 */
const BASE = '/private/third-party-risk-management';

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ThirdParty {
  id: string;
  partyCode?: string;
  legalName: string;
  category: string;
  tier: string;
  status: string;
  riskScore: number;
  inherentRisk?: number;
  residualRisk?: number;
  country?: string | null;
  annualSpend?: number;
  owner?: string | null;
  contact?: string | null;
  contactEmail?: string | null;
  servicesDescription?: string | null;
  dataAccessLevel?: string;
  metadata?: Record<string, any>;
  archived?: boolean;
  onboardedAt?: string | null;
  lastReviewedAt?: string | null;
  nextReviewDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Assessment {
  id: string;
  partyId: string;
  assessmentType?: string;
  type?: string;
  status: string;
  overallScore?: number;
  riskLevel?: string;
  assessor?: string | null;
  dueDate?: string | null;
  completedDate?: string | null;
  createdAt?: string;
  party?: { partyCode?: string; legalName?: string };
}

export interface MonitoringEvent {
  id: string;
  partyId: string;
  eventId?: string;
  eventType: string;
  type?: string;
  severity: string;
  source?: string | null;
  title: string;
  description?: string | null;
  eventDate?: string;
  status: string;
  riskDelta?: number | null;
  evidence?: Record<string, any>;
  createdAt?: string;
}

export interface Remediation {
  id: string;
  partyId: string;
  assessmentId?: string | null;
  eventId?: string | null;
  monitoringEventId?: string | null;
  action: string;
  title?: string;
  owner?: string | null;
  ownerId?: string;
  dueDate?: string | null;
  dueAt?: string;
  priority: string;
  status: string;
  verificationNotes?: string | null;
  createdAt?: string;
}

export interface TPRMDashboard {
  overview: {
    totalParties: number;
    activeParties: number;
    criticalTier: number;
    highTier: number;
    overdueAssessments: number;
    openRemediations: number;
    criticalEvents: number;
    averageRiskScore: number;
  };
  topRisks: ThirdParty[];
  upcomingReviews: ThirdParty[];
  recentEvents: MonitoringEvent[];
  riskDistribution: Record<string, number>;
  statusDistribution: Record<string, number>;
  categoryDistribution: Record<string, number>;
}

export interface ThirdPartyFilters {
  search?: string;
  status?: string;
  tier?: string;
  category?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface CreateThirdPartyDto {
  partyCode?: string;
  legalName: string;
  category?: string;
  tier?: string;
  country?: string | null;
  annualSpend?: number | null;
  owner?: string | null;
  contact?: string | null;
  servicesDescription?: string | null;
  dataAccessLevel?: string;
  metadata?: Record<string, any>;
}

export type UpdateThirdPartyDto = Partial<CreateThirdPartyDto> & {
  status?: string;
};

export interface CreateAssessmentDto {
  partyId: string;
  assessmentType?: string;
  assessor?: string | null;
  dueDate?: string | null;
  dimensions?: Array<{ dimension: string; score: number; weight: number; findings?: string[] }>;
  notes?: string;
}

export interface CreateMonitoringEventDto {
  partyId: string;
  eventType: string;
  severity?: string;
  source?: string | null;
  title: string;
  description?: string | null;
  eventDate?: string | null;
  riskDelta?: number | null;
  evidence?: Record<string, any>;
}

export interface CreateRemediationDto {
  partyId: string;
  assessmentId?: string | null;
  eventId?: string | null;
  action: string;
  owner?: string | null;
  dueDate?: string | null;
  priority?: string;
  verificationNotes?: string | null;
}

/** Convert the legacy list-with-filters call shape into backend query params. */
function queryString(params?: Record<string, any> | ThirdPartyFilters): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key === 'organizationId' || value === undefined || value === null || value === '') continue;
    query.append(key, String(value));
  }
  return query.toString();
}

/** Backend list endpoints return arrays; expose the paginated contract the UI uses. */
function paginate<T>(rows: T[], page: number, limit: number): PaginatedResponse<T> {
  const total = rows.length;
  return {
    data: rows.slice((page - 1) * limit, page * limit),
    total,
    page,
    limit,
    hasNext: page * limit < total,
    hasPrev: page > 1,
  };
}

export class ThirdPartyRiskAPI {
  constructor(private readonly client: APIClient = new APIClient({ baseURL: API_BASE_URL })) {}

  async getParties(params?: Record<string, any> | ThirdPartyFilters): Promise<PaginatedResponse<ThirdParty>> {
    const query = queryString(params);
    return this.client.get(`${BASE}/parties${query ? `?${query}` : ''}`);
  }

  async getParty(id: string): Promise<ThirdParty> {
    return this.client.get(`${BASE}/parties/${id}`);
  }

  async createParty(data: CreateThirdPartyDto): Promise<ThirdParty> {
    const { partyCode, contact, metadata, ...rest } = data;
    void partyCode;
    void metadata;
    return this.client.post(`${BASE}/parties`, { ...rest, contactEmail: contact ?? undefined });
  }

  async updateParty(id: string, data: UpdateThirdPartyDto): Promise<ThirdParty> {
    const { partyCode, contact, metadata, ...rest } = data;
    void partyCode;
    void metadata;
    const body: Record<string, any> = { ...rest };
    if (contact !== undefined) body.contactEmail = contact ?? undefined;
    return this.client.patch(`${BASE}/parties/${id}`, body);
  }

  /** Transition a party through its lifecycle. `note` is a UI annotation only. */
  async updatePartyStatus(id: string, status: string, _note?: string): Promise<ThirdParty> {
    return this.client.post(`${BASE}/parties/${id}/transition`, { status });
  }

  async deleteParty(id: string): Promise<void> {
    await this.client.delete(`${BASE}/parties/${id}`);
  }

  async getAssessments(params?: Record<string, any>): Promise<PaginatedResponse<Assessment>> {
    const partyId = params?.partyId;
    if (!partyId) return paginate<Assessment>([], params?.page ?? 1, params?.limit ?? 20);
    const rows = await this.client.get<Assessment[]>(`${BASE}/parties/${partyId}/assessments`);
    let filtered = rows;
    if (params?.status) filtered = filtered.filter((row) => row.status === params.status);
    return paginate(filtered, params?.page ?? 1, params?.limit ?? 20);
  }

  async createAssessment(data: CreateAssessmentDto): Promise<Assessment> {
    const { partyId, dimensions, ...rest } = data;
    const dimensionScores: Record<string, number> = {};
    for (const dimension of dimensions ?? []) dimensionScores[dimension.dimension] = dimension.score;
    return this.client.post(`${BASE}/parties/${partyId}/assessments`, {
      ...rest,
      assessmentType: rest.assessmentType ?? 'periodic',
      dimensionScores,
      findings: dimensions ?? [],
    });
  }

  async getEvents(params?: Record<string, any>): Promise<PaginatedResponse<MonitoringEvent>> {
    const query = queryString({ partyId: params?.partyId });
    const rows = await this.client.get<MonitoringEvent[]>(`${BASE}/monitoring-events${query ? `?${query}` : ''}`);
    let filtered = rows;
    if (params?.severity) filtered = filtered.filter((row) => row.severity === params.severity);
    if (params?.status) filtered = filtered.filter((row) => row.status === params.status);
    return paginate(filtered, params?.page ?? 1, params?.limit ?? 20);
  }

  async createEvent(data: CreateMonitoringEventDto): Promise<MonitoringEvent> {
    const { partyId, riskDelta, ...rest } = data;
    void riskDelta;
    return this.client.post(`${BASE}/parties/${partyId}/monitoring-events`, rest);
  }

  async getRemediations(params?: Record<string, any>): Promise<PaginatedResponse<Remediation>> {
    const query = queryString({ partyId: params?.partyId });
    const rows = await this.client.get<Remediation[]>(`${BASE}/remediations${query ? `?${query}` : ''}`);
    let filtered = rows;
    if (params?.status) filtered = filtered.filter((row) => row.status === params.status);
    return paginate(filtered, params?.page ?? 1, params?.limit ?? 20);
  }

  async createRemediation(data: CreateRemediationDto): Promise<Remediation> {
    const { partyId, eventId, verificationNotes, ...rest } = data;
    void verificationNotes;
    return this.client.post(`${BASE}/parties/${partyId}/remediations`, {
      ...rest,
      monitoringEventId: eventId ?? undefined,
    });
  }

  async updateRemediation(id: string, data: Partial<CreateRemediationDto> & { status?: string }): Promise<Remediation> {
    const { partyId, eventId, assessmentId, ...rest } = data;
    void partyId;
    void eventId;
    void assessmentId;
    return this.client.patch(`${BASE}/remediations/${id}`, rest);
  }

  /** Adapt the backend summary into the dashboard model consumed by the page. */
  async getDashboard(): Promise<TPRMDashboard> {
    const [summary, highRisk, dueForReview, events] = await Promise.all([
      this.client.get<any>(`${BASE}/summary`),
      this.client.get<ThirdParty[]>(`${BASE}/parties/high-risk`),
      this.client.get<ThirdParty[]>(`${BASE}/parties/due-for-review`),
      this.client.get<MonitoringEvent[]>(`${BASE}/monitoring-events`),
    ]);

    return {
      overview: {
        totalParties: Number(summary?.total ?? 0),
        activeParties: Number(summary?.byStatus?.active ?? 0),
        criticalTier: Number(summary?.byTier?.critical ?? 0),
        highTier: Number(summary?.byTier?.high ?? 0),
        overdueAssessments: dueForReview.length,
        openRemediations: Number(summary?.openRemediations ?? 0),
        criticalEvents: events.filter((event) => event.severity === 'critical').length,
        averageRiskScore: Number(summary?.averageRiskScore ?? 0),
      },
      topRisks: highRisk,
      upcomingReviews: dueForReview,
      recentEvents: events,
      riskDistribution: summary?.byTier ?? {},
      statusDistribution: summary?.byStatus ?? {},
      categoryDistribution: summary?.byCategory ?? {},
    };
  }
}

let instance: ThirdPartyRiskAPI | null = null;

export function getThirdPartyRiskAPI(baseURL: string = API_BASE_URL): ThirdPartyRiskAPI {
  if (!instance || baseURL !== API_BASE_URL) {
    const client = new APIClient({ baseURL });
    instance = new ThirdPartyRiskAPI(client);
  }
  return instance;
}

export const thirdPartyRiskAPI = getThirdPartyRiskAPI();
