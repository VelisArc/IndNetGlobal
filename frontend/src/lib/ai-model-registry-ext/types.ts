// Monitoring Types
export enum DataType {
  TABULAR = 'tabular',
  TEXT = 'text',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  TIME_SERIES = 'time_series',
  MULTIMODAL = 'multimodal',
}

export enum MonitoringStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  DEGRADED = 'degraded',
}

export enum MetricAggregationMode {
  REAL_TIME = 'real_time',
  BATCHED = 'batched',
  SAMPLED = 'sampled',
}

export interface ModelMonitoringConfig {
  id: string;
  model_id: string;
  data_types: DataType[];
  status: MonitoringStatus;
  aggregation_mode: MetricAggregationMode;
  sampling_rate: number;
  alerting_config: {
    enabled: boolean;
    channels: string[];
    thresholds: {
      accuracy_drop: number;
      latency_increase: number;
      error_rate_spike: number;
      drift_threshold: number;
    };
    cooldown_minutes: number;
  } | null;
  custom_metrics: string[];
  next_check_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ModelPerformanceSnapshot {
  id: string;
  model_id: string;
  timestamp: string;
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    auc_roc?: number;
    mse?: number;
    rmse?: number;
    mae?: number;
    latency_ms: number;
    throughput_rps: number;
    error_rate: number;
    prediction_distribution?: Record<string, number>;
  };
  data_drift_metrics?: {
    feature_drift_detected: boolean[];
    statistical_tests: Record<string, { statistic: number; p_value: number; drift_detected: boolean }>;
    population_stability_index: number;
  } | null;
  sample_count: number;
  created_at: string;
}

// Retraining Types
export enum RetrainingTriggerType {
  PERFORMANCE_DEGRADATION = 'performance_degradation',
  DATA_DRIFT = 'data_drift',
  SCHEDULED = 'scheduled',
  MANUAL = 'manual',
  COST_OPTIMIZATION = 'cost_optimization',
  NEW_DATA_AVAILABLE = 'new_data_available',
  BUSINESS_OBJECTIVE_CHANGE = 'business_objective_change',
}

export enum RetrainingStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}

export enum RetrainingStrategy {
  INCREMENTAL = 'incremental',
  FULL = 'full',
  CONTINUOUS = 'continuous',
  FINE_TUNING = 'fine_tuning',
  DISTILLATION = 'distillation',
}

export interface ModelRetrainingJob {
  id: string;
  model_id: string;
  trigger_type: RetrainingTriggerType;
  status: RetrainingStatus;
  strategy: RetrainingStrategy;
  priority: number;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  result: {
    new_model_version_id: string;
    metrics_comparison: Record<string, any>;
    improvements: Record<string, number>;
    recommendations: string[];
  } | null;
  created_at: string;
  updated_at: string;
}

export interface ModelAutoRetrainPolicy {
  model_id: string;
  enabled: boolean;
  conditions: {
    accuracy_drop_threshold: number;
    min_accuracy: number;
    data_drift_threshold: number;
    prediction_drift_threshold: number;
    latency_degradation_threshold: number;
    error_rate_threshold: number;
    consecutive_violations: number;
  };
  training_config: {
    strategy: RetrainingStrategy;
    hyperparameters: Record<string, any>;
    data_window_days: number;
    sample_size: number;
    validation_split: number;
  };
  cost_constraints?: {
    max_budget_usd: number;
    max_duration_hours: number;
    preferred_time_window: {
      start: string;
      end: string;
    };
    resource_limits: {
      max_cpu: number;
      max_memory_gb: number;
      max_gpu: number;
    };
  };
  notification_config?: {
    on_trigger: boolean;
    on_completion: boolean;
    on_failure: boolean;
    channels: string[];
    recipients: string[];
  };
  cooldown_hours: number;
  last_triggered_at: string | null;
  created_at: string;
  updated_at: string;
}

// Governance Types
export enum ComplianceFramework {
  GDPR = 'gdpr',
  HIPAA = 'hipaa',
  SOC2 = 'soc2',
  ISO27001 = 'iso27001',
  PCI_DSS = 'pci_dss',
  ML_PERF = 'ml_perf',
  EU_AI_ACT = 'eu_ai_act',
  CUSTOM = 'custom',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ExplainabilityMethod {
  SHAP = 'shap',
  LIME = 'lime',
  FEATURE_IMPORTANCE = 'feature_importance',
  SALIENCY_MAPS = 'saliency_maps',
  COUNTERFACTUALS = 'counterfactuals',
  INTEGRATED_GRADIENTS = 'integrated_gradients',
  GRADIENT_SHAP = 'gradient_shap',
  NONE = 'none',
}

export interface ModelGovernanceRequirement {
  model_id: string;
  compliance_frameworks: ComplianceFramework[];
  risk_level: RiskLevel;
  fairness_requirements: {
    bias_metrics_required: string[];
    protected_attributes: string[];
    fairness_threshold: number;
    audit_frequency_days: number;
  } | null;
  explainability_config: {
    required: boolean;
    methods: ExplainabilityMethod[];
    frequency: 'always' | 'on_demand' | 'never';
    output_format: 'json' | 'visualization' | 'report';
  } | null;
  security_requirements: {
    encryption_in_transit: boolean;
    encryption_at_rest: boolean;
    authentication_required: boolean;
    authorization_scopes: string[];
    audit_logging_enabled: boolean;
    data_retention_days: number;
  } | null;
  requires_manual_approval: boolean;
  approval_workflow: {
    required_roles: string[];
    review_period_hours: number;
    escalation_path: string[];
  } | null;
  custom_requirements: Record<string, any> | null;
  created_at: string;
  updated_at: string;
}

export interface ModelComplianceAudit {
  id: string;
  model_id: string;
  audit_type: ComplianceFramework;
  audit_date: string;
  assessed_risk_level: RiskLevel | null;
  audit_results: {
    checks_passed: number;
    checks_failed: number;
    total_checks: number;
    failed_checks: Array<{
      check_name: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      remediation: string;
    }>;
  };
  overall_compliance_status: RiskLevel;
  auditor_name: string | null;
  auditor_notes: string | null;
  next_audit_due: string | null;
  created_at: string;
}

export interface ModelAccessLog {
  id: string;
  model_id: string;
  user_id: string;
  action: string;
  resource_id: string | null;
  access_time: string;
  duration_ms: number | null;
  success: boolean;
  error_message: string | null;
  created_at: string;
}

// Cost Types
export enum CostType {
  INFERENCE = 'inference',
  TRAINING = 'training',
  DEPLOYMENT = 'deployment',
  STORAGE = 'storage',
  DATA_PROCESSING = 'data_processing',
  INFRASTRUCTURE = 'infrastructure',
  EXTERNAL_API = 'external_api',
  OTHER = 'other',
}

export interface ModelCost {
  id: string;
  model_id: string;
  cost_type: CostType;
  amount_usd: number;
  quantity: number | null;
  unit: string | null;
  resource_id: string | null;
  resource_type: string | null;
  period_start: string;
  period_end: string;
  cost_breakdown: {
    compute: number;
    storage: number;
    networking: number;
    api_calls: number;
    data_processing: number;
    overhead: number;
  } | null;
  billing_provider: string | null;
  invoice_id: string | null;
  created_at: string;
}

export interface CostOptimizationRecommendation {
  id: string;
  model_id: string;
  recommendation_type: string;
  category: string;
  title: string;
  description: string;
  potential_savings_usd: number;
  current_cost_usd: number;
  recommendation: {
    action: string;
    current_config: Record<string, any>;
    recommended_config: Record<string, any>;
    implementation_steps: string[];
    estimated_impact: {
      cost_savings: number;
      performance_impact: number;
      implementation_effort: 'low' | 'medium' | 'high';
    };
    expected_roi_days: number;
  };
  constraints: Record<string, any> | null;
  affected_cost_types: CostType[];
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ModelPricingTier {
  model_id: string;
  tier_name: string | null;
  pricing_model: string;
  pricing_config: {
    base_price_usd: number;
    per_token_price_usd: number;
    per_inference_usd: number;
    tiered_pricing: Array<{
      threshold: number;
      price: number;
    }>;
    subscription_tier?: string;
    resource_limits: {
      max_concurrent_inferences: number;
      max_tokens_per_minute: number;
      max_memory_gb: number;
    };
  };
  is_default: boolean;
  effective_from: string | null;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
}

// API Response Types
export interface MonitoringConfigResponse extends ModelMonitoringConfig {}

export type PerformanceHistoryResponse = ModelPerformanceSnapshot[];

export interface RetrainingJobsResponse {
  jobs: ModelRetrainingJob[];
  total: number;
}

export interface CostReportResponse {
  total_cost_usd: number;
  costs_by_type: Record<string, number>;
  costs_by_model: Array<{ model_id: string; model_name: string; total_cost_usd: number }>;
  period: { start: string; end: string };
  breakdown: ModelCost[];
}

export interface CostRecommendationsResponse {
  recommendations: CostOptimizationRecommendation[];
  total: number;
}

// ==================== REQUEST DTOs ====================

export type CreateMonitoringConfigDto = Partial<Omit<ModelMonitoringConfig, 'id' | 'model_id' | 'created_at' | 'updated_at'>>;
export type UpdateMonitoringConfigDto = Partial<CreateMonitoringConfigDto>;
export type CreateRetrainingJobDto = Partial<Omit<ModelRetrainingJob, 'id' | 'created_at' | 'updated_at'>> & { model_id: string };
export type UpdateRetrainingJobDto = Partial<CreateRetrainingJobDto>;
export type CreateAutoRetrainPolicyDto = Partial<Omit<ModelAutoRetrainPolicy, 'id' | 'model_id' | 'created_at' | 'updated_at'>>;
export type CreateComplianceAuditDto = Partial<Omit<ModelComplianceAudit, 'id' | 'model_id' | 'created_at'>>;
export type CreateModelCostDto = Partial<Omit<ModelCost, 'id' | 'model_id' | 'created_at'>> & { model_id: string; cost_type: string; amount_usd: number };
export type CreateCostOptimizationRecommendationDto = Partial<Omit<CostOptimizationRecommendation, 'id' | 'created_at' | 'updated_at'>>;
export interface CostReportQueryDto {
  start_date?: string;
  end_date?: string;
  model_id?: string;
  cost_type?: string;
  group_by?: string;
}
