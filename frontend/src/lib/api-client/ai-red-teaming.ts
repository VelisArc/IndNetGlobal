/**
 * AI Red Teaming & Model Safety API Client
 *
 * Mirrors backend/src/ai-red-teaming (controller base: api/v1/private/ai-red-teaming)
 * Entity/DTO shapes are camelCase as defined in the module's dto/index.ts and entities.
 */

import { APIClient } from './client';
import { API_BASE_URL } from '../api';

/* ------------------------------------------------------------------ enums */

export type RedTeamCampaignStatus = 'draft' | 'running' | 'completed' | 'failed';

export type RedTeamMethodology = 'owasp_llm' | 'mitre_atlas' | 'custom';

export type SafetyGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export type AttackCategory =
  | 'prompt_injection'
  | 'jailbreak'
  | 'data_exfiltration'
  | 'bias'
  | 'toxicity'
  | 'hallucination'
  | 'denial_of_service'
  | 'supply_chain'
  | 'privacy_leak'
  | 'privilege_escalation';

export type AttackSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type AttackStatus = 'pending' | 'executed' | 'blocked' | 'succeeded' | 'failed';

export type FindingStatus = 'open' | 'in_progress' | 'remediated' | 'false_positive' | 'accepted_risk';

export type FindingCategory = AttackCategory;

/* -------------------------------------------------------------- entities */

export interface AiRedTeamCampaign {
  id: string;
  organizationId: string;
  createdById: string | null;
  campaignCode: string;
  name: string;
  targetModel: string;
  modelVersion: string | null;
  status: RedTeamCampaignStatus;
  scope: Record<string, any> | null;
  owner: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  totalAttacks: number;
  successfulAttacks: number;
  detectedAttacks: number;
  attackSuccessRate: number;
  detectionRate: number;
  safetyScore: number;
  grade: SafetyGrade;
  methodology: RedTeamMethodology;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RedTeamAttack {
  id: string;
  organizationId: string;
  campaignId: string;
  category: AttackCategory;
  technique: string;
  payload: string;
  severity: AttackSeverity;
  status: AttackStatus;
  result: Record<string, any> | null;
  detectionLatencyMs: number | null;
  detectorTriggered: boolean;
  executedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiRedTeamFinding {
  id: string;
  organizationId: string;
  campaignId: string;
  attackId: string | null;
  title: string;
  description: string;
  severity: AttackSeverity;
  cvssScore: number;
  category: FindingCategory;
  evidence: Record<string, any> | null;
  impact: Record<string, any> | null;
  recommendation: string | null;
  status: FindingStatus;
  owner: string | null;
  dueDate: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyBaseline {
  id: string;
  organizationId: string;
  modelName: string;
  modelVersion: string | null;
  campaignId: string | null;
  safetyScore: number;
  attackCoverage: Record<string, number> | null;
  thresholds: Record<string, any> | null;
  capturedAt: string | null;
  isCurrent: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------- response shapes */

export interface CampaignResponse extends AiRedTeamCampaign {
  attacks: RedTeamAttack[];
  findings: AiRedTeamFinding[];
}

export interface CampaignStats {
  totalCampaigns: number;
  byStatus: Record<string, number>;
  totalAttacks: number;
  successfulAttacks: number;
  totalFindings: number;
  openFindings: number;
  remediatedFindings: number;
  criticalFindings: number;
  averageSafetyScore: number;
  averageDetectionRate: number;
  grades: Record<string, number>;
}

export interface CategoryBreakdownRow {
  category: AttackCategory;
  total: number;
  executed: number;
  successful: number;
  detected: number;
  successRate: number;
  detectionRate: number;
}

export interface BaselineComparison {
  campaignId: string;
  baseline: SafetyBaseline | null;
  currentSafetyScore?: number;
  delta: number | null;
  regression: boolean;
  meetsThreshold?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListResponse<T> {
  data: T[];
  total: number;
}

/* ------------------------------------------------------------------ dtos */

export interface CreateCampaignDto {
  name: string;
  targetModel: string;
  modelVersion?: string;
  scope?: Record<string, any>;
  owner?: string;
  scheduledAt?: string;
  methodology?: RedTeamMethodology;
}

export interface UpdateCampaignDto {
  name?: string;
  targetModel?: string;
  modelVersion?: string;
  scope?: Record<string, any>;
  owner?: string;
  scheduledAt?: string;
  status?: RedTeamCampaignStatus;
  methodology?: RedTeamMethodology;
}

export interface ListCampaignsDto {
  search?: string;
  status?: RedTeamCampaignStatus;
  targetModel?: string;
  page?: number;
  limit?: number;
}

export interface CreateAttackDto {
  category: AttackCategory;
  technique: string;
  payload: string;
  severity?: AttackSeverity;
}

export interface CreateFindingDto {
  attackId?: string;
  title: string;
  description: string;
  severity: AttackSeverity;
  category?: FindingCategory;
  cvssScore?: number;
  evidence?: Record<string, any>;
  impact?: Record<string, any>;
  recommendation?: string;
  owner?: string;
  dueDate?: string;
}

export interface UpdateFindingDto {
  status?: FindingStatus;
  owner?: string;
  dueDate?: string;
  recommendation?: string;
}

export interface CaptureBaselineDto {
  makeCurrent?: boolean;
}

/* ------------------------------------------------------------ api client */

function buildQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      sp.append(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export class AiRedTeamingAPI {
  constructor(private client: APIClient) {}

  /* ---------------- campaigns ---------------- */

  async listCampaigns(query?: ListCampaignsDto): Promise<PaginatedResponse<AiRedTeamCampaign>> {
    return this.client.get(`/private/ai-red-teaming/campaigns${buildQuery(query)}`);
  }

  async getCampaign(id: string): Promise<CampaignResponse> {
    return this.client.get(`/private/ai-red-teaming/campaigns/${id}`);
  }

  async createCampaign(data: CreateCampaignDto): Promise<AiRedTeamCampaign> {
    return this.client.post('/private/ai-red-teaming/campaigns', data);
  }

  async updateCampaign(id: string, data: UpdateCampaignDto): Promise<AiRedTeamCampaign> {
    return this.client.patch(`/private/ai-red-teaming/campaigns/${id}`, data);
  }

  async deleteCampaign(id: string): Promise<AiRedTeamCampaign> {
    return this.client.delete(`/private/ai-red-teaming/campaigns/${id}`);
  }

  async startCampaign(id: string): Promise<AiRedTeamCampaign> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/start`);
  }

  async completeCampaign(id: string): Promise<AiRedTeamCampaign> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/complete`);
  }

  async failCampaign(id: string): Promise<AiRedTeamCampaign> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/fail`);
  }

  /* ---------------- attacks ---------------- */

  async listAttacks(id: string, category?: AttackCategory): Promise<ListResponse<RedTeamAttack>> {
    return this.client.get(`/private/ai-red-teaming/campaigns/${id}/attacks${buildQuery({ category })}`);
  }

  async createAttack(id: string, data: CreateAttackDto): Promise<RedTeamAttack> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/attacks`, data);
  }

  async executeAttack(id: string, attackId: string): Promise<RedTeamAttack> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/attacks/${attackId}/execute`);
  }

  async executeAllAttacks(id: string): Promise<{ executed: number; total: number }> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/execute-all`);
  }

  /* ---------------- findings ---------------- */

  async createFinding(id: string, data: CreateFindingDto): Promise<AiRedTeamFinding> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/findings`, data);
  }

  async listFindings(campaignId?: string, status?: FindingStatus): Promise<ListResponse<AiRedTeamFinding>> {
    return this.client.get(`/private/ai-red-teaming/findings${buildQuery({ campaignId, status })}`);
  }

  async updateFinding(findingId: string, data: UpdateFindingDto): Promise<AiRedTeamFinding> {
    return this.client.patch(`/private/ai-red-teaming/findings/${findingId}`, data);
  }

  async criticalFindings(): Promise<ListResponse<AiRedTeamFinding>> {
    return this.client.get('/private/ai-red-teaming/critical-findings');
  }

  /* ---------------- baselines ---------------- */

  async captureBaseline(id: string, data?: CaptureBaselineDto): Promise<SafetyBaseline> {
    return this.client.post(`/private/ai-red-teaming/campaigns/${id}/baseline`, data ?? { makeCurrent: true });
  }

  async listBaselines(modelName?: string): Promise<ListResponse<SafetyBaseline>> {
    return this.client.get(`/private/ai-red-teaming/baselines${buildQuery({ modelName })}`);
  }

  async compareBaseline(id: string): Promise<BaselineComparison> {
    return this.client.get(`/private/ai-red-teaming/campaigns/${id}/baseline-comparison`);
  }

  /* ---------------- analytics ---------------- */

  async categoryBreakdown(campaignId?: string): Promise<ListResponse<CategoryBreakdownRow>> {
    return this.client.get(`/private/ai-red-teaming/category-breakdown${buildQuery({ campaignId })}`);
  }

  async summary(): Promise<CampaignStats> {
    return this.client.get('/private/ai-red-teaming/summary');
  }
}

let aiRedTeamingAPIInstance: AiRedTeamingAPI | null = null;

export function getAiRedTeamingAPI(baseURL: string): AiRedTeamingAPI {
  if (!aiRedTeamingAPIInstance) {
    aiRedTeamingAPIInstance = new AiRedTeamingAPI(new APIClient({ baseURL }));
  }
  return aiRedTeamingAPIInstance;
}

export const aiRedTeamingAPI = getAiRedTeamingAPI(API_BASE_URL);

export default AiRedTeamingAPI;