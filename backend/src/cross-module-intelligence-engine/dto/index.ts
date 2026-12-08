export interface IntelligenceQueryDto {
  tenantId: string;
  queryType: 'cross_module_correlation' | 'predictive_insight' | 'anomaly_detection' |
    'trend_analysis' | 'feature_importance' | 'what_if_simulation' | 'root_cause_analysis' |
    'optimization_recommendation';
  modules?: string[];
  timeRange?: { start: Date; end: Date };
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

export interface IntelligenceResponseDto {
  correlationId: string;
  queryType: string;
  data: any;
  metadata: {
    processingTimeMs: number;
    modulesQueried: string[];
    timestamp: Date;
    confidence: number;
  };
}

export interface PredictiveInsightDto {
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
  createdAt: Date;
}

export interface AnomalyEventDto {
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
  detectedAt: Date;
}

export interface CorrelationAnalysisDto {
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
  timeWindow: { start: Date; end: Date };
  metadata: any;
}

export interface CrossModuleCorrelationDto extends CorrelationAnalysisDto {}

export interface ModelTrainingRequestDto {
  modelId: string;
  tenantId: string;
  trainingData?: any;
  hyperparameters?: any;
  validationSplit?: number;
  crossValidation?: boolean;
}

export interface FeatureComputationRequestDto {
  tenantId: string;
  entityType: string;
  entityIds: string[];
  featureGroups: string[];
  modelId?: string;
}

export interface IntelligenceSubscriptionDto {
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
}

export interface RealTimeInsightDto {
  insightId: string;
  tenantId: string;
  type: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  message: string;
  data: any;
  sourceModule: string;
  relatedModules: string[];
  timestamp: Date;
  expiresAt?: Date;
}

export interface AnomalyDetectionConfigDto {
  sensitivity: number;
  algorithms: string[];
  timeWindow: { start: Date; end: Date };
  modules?: string[];
  [key: string]: any;
}

export interface ModelRegistryDto {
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
}

export interface IntelligenceHealthDto {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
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
    lastRefresh: Date;
    featureCount: number;
  }>;
}