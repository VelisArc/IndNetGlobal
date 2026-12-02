/**
 * AI Decision Intelligence API Client
 */

import { APIClient } from './client';
import type { APIClientConfig } from './client';

export interface DecisionInsight {
  id: string;
  createdAt: string;
  insightType: 'procurement' | 'inventory' | 'finance' | 'risk' | 'supply_chain' | 'sales';
  confidenceScore: number;
  predictedImpact: number;
  actionRequired: boolean;
  recommendedAction: string;
  evidenceSummary: string[];
  dataSources: string[];
}

export interface ModelPerformance {
  modelId: string;
  modelName: string;
  version: string;
  lastRun: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  isActive: boolean;
}

export interface DecisionRequest {
  id: string;
  createdAt: string;
  decisionType: string;
  inputs: Record<string, any>;
  predictedOutcome: string;
  confidence: number;
  alternativeOptions: AlternativeOption[];
  explanation: string;
  similarHistoricalDecisions: string[];
}

export interface AlternativeOption {
  optionId: string;
  label: string;
  predictedOutcome: string;
  confidence: number;
  expectedValue: number;
}

export interface AIInsightRequest {
  decisionType: string;
  data: Record<string, any>;
  parameters?: Record<string, any>;
  urgency?: 'low' | 'medium' | 'high' | 'critical';
}

export interface AIInsightResponse {
  insight: DecisionInsight;
  alternatives: AlternativeOption[];
  confidenceFactors: string[];
  limitations: string[];
}

export interface ModelExecutionResult {
  modelId: string;
  input: any;
  output: any;
  executionTime: number;
  success: boolean;
  error?: string;
}

export class AIDecisionIntelligenceAPI {
  private client: APIClient;

  constructor(baseURL: string, config?: Partial<APIClientConfig>) {
    this.client = new APIClient({
      baseURL,
      ...config,
    });
  }

  // Get decision insights
  async getInsights(type?: string, limit: number = 50, offset: number = 0): Promise<DecisionInsight[]> {
    const params = { type, limit, offset };
    return this.client.get<DecisionInsight[]>('/private/ai-decision-intelligence/insights', { params });
  }

  // Get single insight
  async getInsight(id: string): Promise<DecisionInsight> {
    return this.client.get<DecisionInsight>(`/private/ai-decision-intelligence/insights/${id}`);
  }

  // Get model performance
  async getModelPerformance(modelId?: string): Promise<ModelPerformance | ModelPerformance[]> {
    if (modelId) {
      return this.client.get<ModelPerformance>(`/private/ai-decision-intelligence/models/${modelId}`);
    }
    return this.client.get<ModelPerformance[]>('/private/ai-decision-intelligence/models');
  }

  // Get decision requests
  async getRequests(status?: string, limit: number = 100): Promise<DecisionRequest[]> {
    const params = { status, limit };
    return this.client.get<DecisionRequest[]>('/private/ai-decision-intelligence/requests', { params });
  }

  // Create decision request
  async createDecisionRequest(request: AIInsightRequest): Promise<DecisionRequest> {
    return this.client.post<DecisionRequest>('/private/ai-decision-intelligence/requests', request);
  }

  // Generate insight from data
  async generateInsight(request: AIInsightRequest): Promise<AIInsightResponse> {
    return this.client.post<AIInsightResponse>('/private/ai-decision-intelligence/insights/generate', request);
  }

  // Execute model
  async executeModel(modelId: string, input: any): Promise<ModelExecutionResult> {
    return this.client.post<ModelExecutionResult>(`/private/ai-decision-intelligence/models/${modelId}/execute`, { input });
  }

  // Get AI recommendations for procurement
  async getProcurementRecommendations(itemId?: string, supplierIds?: string[]): Promise<DecisionInsight[]> {
    const params: Record<string, any> = {};
    if (itemId) params.itemId = itemId;
    if (supplierIds?.length) params.supplierIds = supplierIds.join(',');
    return this.client.get<DecisionInsight[]>('/private/ai-decision-intelligence/procurement/recommendations', { params });
  }

  // Get supplier risk score
  async getSupplierRisk(supplierId: string): Promise<DecisionInsight> {
    return this.client.get<DecisionInsight>(`/private/ai-decision-intelligence/suppliers/${supplierId}/risk`);
  }

  // Get inventory optimization recommendation
  async getInventoryOptimization(itemId: string): Promise<DecisionInsight> {
    return this.client.get<DecisionInsight>(`/private/ai-decision-intelligence/inventory/${itemId}/optimize`);
  }

  // Calculate cost savings opportunity
  async getCostSavingsOpportunity(): Promise<{ totalOpportunity: number; categories: any[] }> {
    return this.client.get<{ totalOpportunity: number; categories: any[] }>('/private/ai-decision-intelligence/cost-savings');
  }
}

// Export singleton instance
export const aiDecisionIntelligenceAPI = new AIDecisionIntelligenceAPI(
  typeof window !== 'undefined' 
    ? window.location.origin 
    : 'http://localhost:3001',
  {
    credentials: {
      accessToken: typeof window !== 'undefined' ? localStorage.getItem('accessToken') || undefined : undefined,
    },
  }
);

export default AIDecisionIntelligenceAPI;