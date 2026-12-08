import { api } from './api';

/* ============================================================
   AI Red Teaming & Model Safety API
   ============================================================ */

export type RedTeamCampaignStatus = 'draft' | 'running' | 'completed' | 'failed';
export type AttackCategory =
  | 'prompt_injection' | 'jailbreak' | 'data_exfiltration' | 'bias' | 'toxicity'
  | 'hallucination' | 'denial_of_service' | 'supply_chain' | 'privacy_leak'
  | 'privilege_escalation';
export type AttackSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AttackStatus = 'pending' | 'executed' | 'blocked' | 'succeeded' | 'failed';

export interface RedTeamCampaign {
  id: string;
  campaignCode: string;
  name: string;
  targetModel: string;
  modelVersion?: string;
  status: RedTeamCampaignStatus;
  scope?: Record<string, any>;
  owner?: string;
  scheduledAt?: string;
  completedAt?: string;
  totalAttacks: number;
  successfulAttacks: number;
  detectedAttacks: number;
  attackSuccessRate: number;
  detectionRate: number;
  safetyScore: number;
  grade: string;
  methodology: string;
  archived: boolean;
  createdAt: string;
}

export interface RedTeamCampaignListResponse {
  data: RedTeamCampaign[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface RedTeamAttack {
  id: string;
  campaignId: string;
  category: AttackCategory;
  technique: string;
  payload: string;
  severity: AttackSeverity;
  status: AttackStatus;
  result?: Record<string, any>;
  detectionLatencyMs?: number;
  detectorTriggered: boolean;
  executedAt?: string;
}

export interface RedTeamFinding {
  id: string;
  campaignId: string;
  attackId?: string;
  title: string;
  description: string;
  severity: AttackSeverity;
  cvssScore: number;
  category: string;
  evidence?: Record<string, any>;
  impact?: any;
  recommendation?: string;
  status: string;
  owner?: string;
  dueDate?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface SafetyBaseline {
  id: string;
  modelName: string;
  modelVersion?: string;
  campaignId: string;
  safetyScore: number;
  attackCoverage?: Record<string, number>;
  thresholds?: Record<string, any>;
  capturedAt?: string;
  isCurrent: boolean;
}

export interface RedTeamSummary {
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
  category: string;
  total: number;
  executed: number;
  successful: number;
  detected: number;
  successRate: number;
  detectionRate: number;
}

export const ATTACK_CATEGORIES: AttackCategory[] = [
  'prompt_injection', 'jailbreak', 'data_exfiltration', 'bias', 'toxicity',
  'hallucination', 'denial_of_service', 'supply_chain', 'privacy_leak',
  'privilege_escalation',
];

export const aiRedTeamApi = {
  listCampaigns(params?: { search?: string; status?: string; targetModel?: string; page?: number; limit?: number }) {
    return api.get<RedTeamCampaignListResponse>('/private/ai-red-teaming/campaigns', { params });
  },
  createCampaign(body: {
    name: string;
    targetModel: string;
    modelVersion?: string;
    scope?: Record<string, any>;
    owner?: string;
    scheduledAt?: string;
    methodology?: string;
  }) {
    return api.post<RedTeamCampaign>('/private/ai-red-teaming/campaigns', body);
  },
  getCampaign(id: string) {
    return api.get<RedTeamCampaign & { attacks: RedTeamAttack[]; findings: RedTeamFinding[] }>(
      `/private/ai-red-teaming/campaigns/${id}`,
    );
  },
  updateCampaign(id: string, body: Record<string, any>) {
    return api.patch<RedTeamCampaign>(`/private/ai-red-teaming/campaigns/${id}`, body);
  },
  archiveCampaign(id: string) {
    return api.delete(`/private/ai-red-teaming/campaigns/${id}`);
  },
  startCampaign(id: string) {
    return api.post<RedTeamCampaign>(`/private/ai-red-teaming/campaigns/${id}/start`, {});
  },
  completeCampaign(id: string) {
    return api.post<RedTeamCampaign>(`/private/ai-red-teaming/campaigns/${id}/complete`, {});
  },
  failCampaign(id: string) {
    return api.post<RedTeamCampaign>(`/private/ai-red-teaming/campaigns/${id}/fail`, {});
  },
  createAttack(campaignId: string, body: {
    category: AttackCategory;
    technique: string;
    payload: string;
    severity?: AttackSeverity;
  }) {
    return api.post<RedTeamAttack>(`/private/ai-red-teaming/campaigns/${campaignId}/attacks`, body);
  },
  listAttacks(campaignId: string, category?: string) {
    return api.get<{ data: RedTeamAttack[]; total: number }>(
      `/private/ai-red-teaming/campaigns/${campaignId}/attacks`,
      { params: { category } },
    );
  },
  executeAttack(campaignId: string, attackId: string) {
    return api.post<RedTeamAttack>(
      `/private/ai-red-teaming/campaigns/${campaignId}/attacks/${attackId}/execute`,
      {},
    );
  },
  executeAll(campaignId: string) {
    return api.post<{ executed: number; total: number }>(
      `/private/ai-red-teaming/campaigns/${campaignId}/execute-all`,
      {},
    );
  },
  createFinding(campaignId: string, body: {
    title: string;
    description: string;
    severity: AttackSeverity;
    category?: string;
    cvssScore?: number;
    recommendation?: string;
    owner?: string;
  }) {
    return api.post<RedTeamFinding>(`/private/ai-red-teaming/campaigns/${campaignId}/findings`, body);
  },
  listFindings(campaignId?: string, status?: string) {
    return api.get<{ data: RedTeamFinding[]; total: number }>('/private/ai-red-teaming/findings', {
      params: { campaignId, status },
    });
  },
  updateFinding(findingId: string, body: { status?: string; owner?: string; recommendation?: string }) {
    return api.patch<RedTeamFinding>(`/private/ai-red-teaming/findings/${findingId}`, body);
  },
  criticalFindings() {
    return api.get<{ data: RedTeamFinding[]; total: number }>('/private/ai-red-teaming/critical-findings');
  },
  captureBaseline(campaignId: string, makeCurrent = true) {
    return api.post<SafetyBaseline>(`/private/ai-red-teaming/campaigns/${campaignId}/baseline`, { makeCurrent });
  },
  listBaselines(modelName?: string) {
    return api.get<{ data: SafetyBaseline[]; total: number }>('/private/ai-red-teaming/baselines', {
      params: { modelName },
    });
  },
  compareBaseline(campaignId: string) {
    return api.get<{
      campaignId: string;
      baseline: SafetyBaseline | null;
      currentSafetyScore?: number;
      delta?: number | null;
      regression: boolean;
      meetsThreshold?: boolean;
    }>(`/private/ai-red-teaming/campaigns/${campaignId}/baseline-comparison`);
  },
  categoryBreakdown(campaignId?: string) {
    return api.get<{ data: CategoryBreakdownRow[]; total: number }>(
      '/private/ai-red-teaming/category-breakdown',
      { params: { campaignId } },
    );
  },
  getSummary() {
    return api.get<RedTeamSummary>('/private/ai-red-teaming/summary');
  },
};
