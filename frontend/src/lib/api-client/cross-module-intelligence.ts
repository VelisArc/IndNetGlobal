import { apiClient } from './client';

export interface IntelligenceQuery {
  tenantId: string;
  queryType: 'cross_module_correlation' | 'predictive_insight' | 'anomaly_detection' |
    'trend_analysis' | 'feature_importance' | 'what_if_simulation' | 'root_cause_analysis' |
    'optimization_recommendation';
  modules?: string[];
  timeRange?: { start: string; end: string };
  minCorrelation?: number;
  anomalySensitivity?: number;
  algorithms?: string[];
  anomalyConfig?: any;
  modelId?: string;
  topFeatures?: number;
  simulationConfig?: {
    scenario: string;
    parameters: Record<string, any>;
    modelId?: string;
  };
  rootCauseConfig?: {
    eventId: string;
    eventType: string;
    modules?: string[];
  };
}

export interface IntelligenceResponse {
  correlationId: string;
  queryType: string;
  data: any;
  metadata: {
    processingTimeMs: number;
    modulesQueried: string[];
    timestamp: string;
    confidence: number;
  };
}

export interface PredictiveInsight {
  insightId: string;
  modelId: string;
  tenantId: string;
  title: string;
  description: string;
  prediction: any;
  confidence: number;
  impactScore: number;
  timeHorizon: string;
  module: string;
  recommendedActions: string[];
  metadata: any;
  createdAt: string;
}

export interface AnomalyEvent {
  anomalyId: string;
  tenantId: string;
  module: string;
  entityId: string;
  anomalyType: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  confidence: number;
  expectedValue?: number;
  actualValue?: number;
  deviation?: number;
  description: string;
  context?: any;
  remediationSteps?: string[];
  estimatedImpact?: number;
  status: string;
  detectedAt: string;
}

export interface CrossModuleCorrelation {
  correlationId: string;
  moduleA: string;
  moduleB: string;
  strength: number;
  type: 'linear' | 'non_linear' | 'causal';
  businessImpact: number;
  businessInsight: string;
  recommendedActions: string[];
  statisticalSignificance: number;
  sampleSize: number;
  timeWindow: { start: string; end: string };
  metadata: any;
}

export interface IntelligenceSubscription {
  subscriptionId: string;
  tenantId: string;
  subscriptionType: 'realtime' | 'batch' | 'scheduled' | 'webhook';
  name: string;
  description?: string;
  filters: any;
  modules?: string[];
  insightTypes?: string[];
  deliveryMode?: 'realtime' | 'batch' | 'webhook';
  webhookUrl?: string;
  notificationConfig?: any;
  isActive: boolean;
  lastDeliveredAt?: string;
  deliveryCount: number;
  createdAt: string;
}

export interface ModelRegistry {
  modelId: string;
  tenantId: string;
  name: string;
  description?: string;
  modelType: string;
  algorithm: string;
  module: string;
  scenarios?: string[];
  targetUnit?: string;
  configuration: any;
  hyperparameters?: any;
  features?: any[];
  status: string;
  deploymentStatus: string;
  version: string;
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1Score?: number;
  trainedAt?: string;
  deployedAt?: string;
  trainedBy?: string;
  trainingMetrics?: any;
  driftMetrics?: any;
  predictionCount: number;
  lastPredictionAt?: string;
  createdAt: string;
}

export interface IntelligenceHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  modules: Record<string, string>;
  metrics: {
    activeModels: number;
    totalModels: number;
    activeSubscriptions: number;
    queuedJobs: number;
    processingJobs: number;
    completedJobsLastHour: number;
    failedJobsLastHour: number;
  };
  dataSources: Array<{
    name: string;
    status: string;
    lastRefresh: string;
    featureCount: number;
  }>;
}

export interface RealTimeInsight {
  insightId: string;
  tenantId: string;
  type: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  message: string;
  data: any;
  sourceModule: string;
  relatedModules: string[];
  timestamp: string;
  expiresAt?: string;
}

export const crossModuleIntelligenceApi = {
  async queryIntelligence(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/query', query);
  },

  async analyzeCorrelation(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/correlation', { ...query, queryType: 'cross_module_correlation' });
  },

  async generatePredictions(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/predict', { ...query, queryType: 'predictive_insight' });
  },

  async detectAnomalies(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/anomalies/detect', { ...query, queryType: 'anomaly_detection' });
  },

  async analyzeTrends(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/trends', { ...query, queryType: 'trend_analysis' });
  },

  async runSimulation(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/simulate', { ...query, queryType: 'what_if_simulation' });
  },

  async rootCauseAnalysis(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/root-cause', { ...query, queryType: 'root_cause_analysis' });
  },

  async generateOptimizations(query: IntelligenceQuery): Promise<IntelligenceResponse> {
    return apiClient.post('/api/v1/intelligence/optimize', { ...query, queryType: 'optimization_recommendation' });
  },

  async createSubscription(subscription: IntelligenceSubscription): Promise<IntelligenceSubscription> {
    return apiClient.post('/api/v1/intelligence/subscriptions', subscription);
  },

  async getSubscriptions(): Promise<IntelligenceSubscription[]> {
    return apiClient.get('/api/v1/intelligence/subscriptions');
  },

  async updateSubscription(subscriptionId: string, updates: Partial<IntelligenceSubscription>): Promise<IntelligenceSubscription> {
    return apiClient.put(`/api/v1/intelligence/subscriptions/${subscriptionId}`, updates);
  },

  async deleteSubscription(subscriptionId: string): Promise<void> {
    return apiClient.delete(`/api/v1/intelligence/subscriptions/${subscriptionId}`);
  },

  async registerModel(model: ModelRegistry): Promise<ModelRegistry> {
    return apiClient.post('/api/v1/intelligence/models', model);
  },

  async deployModel(modelId: string): Promise<ModelRegistry> {
    return apiClient.post(`/api/v1/intelligence/models/${modelId}/deploy`);
  },

  async retrainModel(modelId: string, trainingData?: any): Promise<any> {
    return apiClient.post(`/api/v1/intelligence/models/${modelId}/retrain`, { trainingData });
  },

  async getModels(): Promise<ModelRegistry[]> {
    return apiClient.get('/api/v1/intelligence/models');
  },

  async computeFeatures(request: any): Promise<any> {
    return apiClient.post('/api/v1/intelligence/features/compute', request);
  },

  async getFeatures(entityType: string, entityId: string): Promise<any> {
    return apiClient.get(`/api/v1/intelligence/features/${entityType}/${entityId}`);
  },

  async getHealth(): Promise<IntelligenceHealth> {
    return apiClient.get('/api/v1/intelligence/health');
  },

  async getRecentInsights(limit: number = 50, module?: string): Promise<{ insights: PredictiveInsight[] }> {
    return apiClient.get('/api/v1/intelligence/insights/recent', { params: { limit, module } });
  },

  async getRecentAnomalies(limit: number = 50, severity?: string, module?: string): Promise<{ anomalies: AnomalyEvent[] }> {
    return apiClient.get('/api/v1/intelligence/anomalies/recent', { params: { limit, severity, module } });
  },

  async getRecentCorrelations(limit: number = 50, minStrength: number = 0.5): Promise<{ correlations: CrossModuleCorrelation[] }> {
    return apiClient.get('/api/v1/intelligence/correlations/recent', { params: { limit, minStrength } });
  },
};