/**
 * Enhanced AI Model Registry Types
 * Industry-Grade Production Implementation
 * 
 * Provides comprehensive type definitions for:
 * - Enhanced model creation with business context
 * - Model health monitoring
 * - Deployment configurations
 * - Model comparison
 * - Cost optimization
 */

import {
  ModelType,
  ModelFramework,
  ModelStatus,
  ModelVisibility,
  DeploymentTarget,
  DeploymentStrategy,
  MetricType,
  MetricAggregation,
  ArtifactType,
  ArtifactStorage,
  LineageType,
  LineageRelation,
} from './types';

// ==================== Health Report Types ====================

export interface ModelHealthReport {
  model_id: string;
  health_status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  last_checked: string;
  metrics_summary: {
    accuracy?: number;
    latency_ms?: number;
    throughput?: number;
    error_rate?: number;
    drift_score?: number;
    data_quality?: number;
  };
  recent_issues: Array<{
    type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: string;
    message: string;
  }>;
  recommendations: string[];
  next_check_due: string;
}

// ==================== Model Comparison Types ====================

export interface ModelComparison {
  models: Array<{
    id: string;
    name: string;
    type: ModelType;
    metrics_comparison: Record<string, {
      current: number;
      baseline?: number;
      trend?: 'improving' | 'declining' | 'stable';
      confidence?: number;
    }>;
    recommendation: 'promote' | 'demote' | 'keep' | 'retire';
  }>;
  summary: {
    best_performing: string;
    slowest: string;
    most_cost_effective: string;
  };
}

// ==================== Enhanced DTO Types ====================

export interface EnhancedCreateModelDto {
  name: string;
  description?: string;
  type: ModelType;
  framework: ModelFramework;
  framework_version?: string;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: any;
  documentation?: any;
  governance?: any;
  
  // Enhanced fields for business context
  use_case?: string; // e.g., 'procurement', 'pricing', 'demand_forecasting', 'risk_assessment'
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  
  // SLA Requirements
  sla_requirements?: {
    max_latency_ms?: number;
    availability_target?: number; // 0-100 percentage
    accuracy_threshold?: number;
    uptime_slo?: number; // percentage
  };
  
  // Cost Structure
  cost_structure?: {
    estimated_monthly_cost?: number;
    billing_model?: 'pay_per_use' | 'subscription' | 'reserved';
    cost_center?: string;
    budget_owner?: string;
  };
  
  // Security Profile
  security_profile?: {
    data_classification?: 'public' | 'internal' | 'confidential' | 'restricted';
    encryption_required?: boolean;
    pii_handling?: boolean;
    compliance_requirements?: string[];
  };
  
  // Performance Targets
  performance_targets?: {
    target_accuracy?: number;
    target_latency_ms?: number;
    target_throughput?: number;
    min_recall?: number;
    max_fpr?: number; // False Positive Rate
  };
  
  // Explainability Configuration
  explainability_config?: {
    required?: boolean;
    methods?: ('shap' | 'lime' | 'attention' | 'embedded')[];
    explainability_latency_budget_ms?: number;
  };
  
  // Fairness Configuration
  fairness_config?: {
    required?: boolean;
    protected_attributes?: string[];
    fairness_threshold?: number;
    bias_mitigation_techniques?: string[];
  };
  
  // Integration Targets
  integration_targets?: {
    module?: string;
    api_endpoint?: string;
    expected_frequency?: string;
    data_format?: string;
  }[];
  
  // Training Configuration
  training_config?: {
    dataset_id?: string;
    hyperparameters?: Record<string, any>;
    validation_split?: number;
    cross_validation_folds?: number;
  };
  
  // Deployment Configuration
  deployment_config?: {
    default_target?: DeploymentTarget;
    autoscaling_enabled?: boolean;
    resource_requirements?: {
      cpu?: string;
      memory?: string;
      gpu?: number;
      gpu_type?: string;
    };
    network_config?: {
      vpc_id?: string;
      subnet_ids?: string[];
      security_groups?: string[];
    };
  };
}

export interface EnhancedModelListFilters {
  status?: ModelStatus | 'all';
  type?: ModelType;
  framework?: ModelFramework;
  visibility?: ModelVisibility;
  created_by?: string;
  tags?: string[];
  search?: string;
  use_case?: string;
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  has_drift_issues?: boolean;
  needs_attention?: boolean;
  health_status?: ModelHealthReport['health_status'];
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'name' | 'version_count' | 'deployment_count' | 'last_monitored_at';
  sortOrder?: 'ASC' | 'DESC';
}

// ==================== Deployment Types ====================

export interface AdvancedDeploymentConfig {
  target: DeploymentTarget;
  region?: string;
  instance_type?: string;
  min_replicas?: number;
  max_replicas?: number;
  autoscale_metrics?: Array<{
    type: 'cpu' | 'memory' | 'custom';
    target_value: number;
    cooldown_seconds?: number;
  }>;
  scaling_policy?: 'cpu' | 'memory' | 'requests_per_second' | 'custom';
  resource_requirements?: {
    cpu?: string;
    memory?: string;
    gpu?: number;
    gpu_type?: string;
    storage?: string;
  };
  network_config?: {
    vpc_id?: string;
    subnet_ids?: string[];
    security_groups?: string[];
    private_endpoint?: boolean;
  };
  cost_optimization?: {
    spot_instances?: boolean;
    reserved_instances?: boolean;
    auto_stop_idle?: boolean;
    idle_timeout_minutes?: number;
    cost_target_monthly?: number;
  };
  monitoring_config?: {
    prometheus_enabled?: boolean;
    grafana_dashboard_uid?: string;
    custom_metrics?: string[];
    tracing_enabled?: boolean;
    log_level?: 'debug' | 'info' | 'warn' | 'error';
  };
  rollback_config?: {
    rollback_on_failure?: boolean;
    rollback_window_hours?: number;
    health_check_timeout_seconds?: number;
  };
  traffic_split?: Record<string, number>; // For canary deployments
}

// ==================== Experiment Types ====================

export interface ExperimentConfig {
  name: string;
  description?: string;
  type: 'hyperparameter_tuning' | 'architecture_search' | 'feature_engineering' | 'ensemble' | 'distillation';
  search_space?: Record<string, any>;
  algorithm?: string;
  algorithm_config?: Record<string, any>;
  max_trials?: number;
  max_parallel_trials?: number;
  max_duration_hours?: number;
  early_stopping?: {
    enabled: boolean;
    metric?: string;
    patience?: number;
    min_delta?: number;
  };
  resource_budget?: {
    cpu_hours?: number;
    gpu_hours?: number;
    memory_gb_hours?: number;
  };
  checkpoint_config?: {
    save_interval?: number;
    best_only?: boolean;
    retention_days?: number;
  };
  logging_config?: {
    verbose?: boolean;
    log_to_file?: boolean;
    log_level?: 'debug' | 'info' | 'warn' | 'error';
  };
}

// ==================== Cost Optimization Types ====================

export interface CostOptimizationSuggestion {
  model_id: string;
  model_name: string;
  status: ModelStatus;
  deployment_count: number;
  current_monthly_cost?: number;
  potential_savings?: number;
  suggestions: string[];
  action_required?: boolean;
}

export interface CostAnalysis {
  model_id: string;
  cost_breakdown: {
    compute?: number;
    storage?: number;
    data_transfer?: number;
    inference?: number;
  };
  optimization_opportunities: Array<{
    type: 'instance_right_sizing' | 'autoscaling' | 'idle_shutdown' | 'reserved_instances';
    potential_savings_percent?: number;
    recommended_action: string;
  }>;
}

// ==================== Model Lineage Enhanced Types ====================

export interface ExtendedLineageNode {
  id: string;
  type: LineageType;
  name: string;
  version?: string;
  metadata?: {
    created_at?: string;
    created_by?: string;
    metrics?: Record<string, number>;
    performance?: Record<string, any>;
  };
}

export interface ExtendedLineageEdge {
  source: string;
  target: string;
  relation: LineageRelation;
  metadata?: {
    transformation?: string;
    weight?: number;
    quality_score?: number;
  };
}

export interface ExtendedLineage {
  nodes: ExtendedLineageNode[];
  edges: ExtendedLineageEdge[];
  depth: number;
  completeness?: number; // 0-100 percentage
}

// ==================== Model Experiment Types ====================

export interface ExperimentResult {
  experiment_id: string;
  model_id: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  best_trial?: {
    trial_id: string;
    parameters: Record<string, any>;
    metrics: Record<string, number>;
    artifacts: string[];
  };
  trials_summary: {
    total: number;
    completed: number;
    failed: number;
    running: number;
  };
  final_metrics: Record<string, number>;
  winner_version_id?: string;
  recommendations?: string[];
}

// ==================== Model Governance Types ====================

export interface GovernanceChecklist {
  model_id: string;
  checks: Array<{
    category: 'data' | 'model' | 'evaluation' | 'deployment' | 'monitoring';
    name: string;
    status: 'pass' | 'fail' | 'warning' | 'not_applicable';
    details?: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
  }>;
  overall_status: 'compliant' | 'non_compliant' | 'review_required';
  compliance_report_url?: string;
}

// ==================== Event Types ====================

export interface ModelRegistryEvent {
  event_type: string;
  model_id?: string;
  version_id?: string;
  deployment_id?: string;
  organization_id: string;
  timestamp: string;
  user_id?: string;
  payload: Record<string, any>;
}

export interface ModelLifecycleEvent extends ModelRegistryEvent {
  event_type: 
    | 'model_created'
    | 'model_updated'
    | 'model_deployed'
    | 'model_retired'
    | 'version_created'
    | 'deployment_started'
    | 'deployment_completed'
    | 'performance_alert'
    | 'drift_detected'
    | 'experiment_completed';
}

// ==================== Health Status Enums ====================

export enum HealthStatusColor {
  HEALTHY = 'green',
  DEGRADED = 'orange',
  CRITICAL = 'red',
  UNKNOWN = 'gray',
}

export enum RecommendationType {
  PROMOTE = 'promote',
  DEMOTE = 'demote',
  KEEP = 'keep',
  RETIRE = 'retire',
}

// ==================== Validation Schemas ====================

export const SLA_REQUIREMENTS_SCHEMA = {
  max_latency_ms: {
    type: 'number',
    minimum: 1,
    maximum: 30000,
  },
  availability_target: {
    type: 'number',
    minimum: 0,
    maximum: 100,
  },
  accuracy_threshold: {
    type: 'number',
    minimum: 0,
    maximum: 1,
  },
};

export const COST_STRUCTURE_SCHEMA = {
  estimated_monthly_cost: {
    type: 'number',
    minimum: 0,
  },
  billing_model: {
    type: 'string',
    enum: ['pay_per_use', 'subscription', 'reserved'],
  },
  cost_center: {
    type: 'string',
    maxLength: 100,
  },
};

export const SECURITY_PROFILE_SCHEMA = {
  data_classification: {
    type: 'string',
    enum: ['public', 'internal', 'confidential', 'restricted'],
  },
  encryption_required: {
    type: 'boolean',
  },
  PII_REQUIRED: {
    type: 'boolean',
  },
};\n\n// ===========================================\n// Re-exports for convenience\n// ===========================================\n\nexport {\n  ModelHealthReport as HealthReport,\n  ModelComparison,\n  EnhancedCreateModelDto,\n  EnhancedModelListFilters,\n  AdvancedDeploymentConfig,\n  ExperimentConfig,\n  CostOptimizationSuggestion,\n  CostAnalysis,\n  ExtendedLineage,\n  ExtendedLineageNode,\n  ExtendedLineageEdge,\n  ExperimentResult,\n  GovernanceChecklist,\n  ModelRegistryEvent,\n  ModelLifecycleEvent,\n};\n