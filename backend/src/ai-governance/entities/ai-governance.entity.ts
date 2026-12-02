import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgent } from '../../ai-agent-orchestration/entities/ai-agent.entity';

export enum ModelStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  QUARANTINED = 'quarantined',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown',
}

export enum ComplianceFramework {
  EU_AI_ACT = 'eu_ai_act',
  NIST_AI_RMF = 'nist_ai_rmf',
  ISO_42001 = 'iso_42001',
  GDPR = 'gdpr',
  CCPA = 'ccpa',
  HIPAA = 'hipaa',
  SOX = 'sox',
  PCI_DSS = 'pci_dss',
  CUSTOM = 'custom',
}

export enum AuditType {
  MODEL_CARD = 'model_card',
  DATA_LINEAGE = 'data_lineage',
  BIAS_ASSESSMENT = 'bias_assessment',
  FAIRNESS_TEST = 'fairness_test',
  SECURITY_SCAN = 'security_scan',
  PERFORMANCE_BENCHMARK = 'performance_benchmark',
  DRIFT_DETECTION = 'drift_detection',
  EXPLAINABILITY = 'explainability',
  ROBUSTNESS = 'robustness',
  PRIVACY = 'privacy',
  CUSTOM = 'custom',
}

export enum PolicyType {
  ACCESS_CONTROL = 'access_control',
  DATA_USAGE = 'data_usage',
  MODEL_DEPLOYMENT = 'model_deployment',
  COST_CONTROL = 'cost_control',
  RATE_LIMITING = 'rate_limiting',
  CONTENT_FILTER = 'content_filter',
  PII_PROTECTION = 'pii_protection',
  AUDIT_LOGGING = 'audit_logging',
  RETENTION = 'retention',
  CUSTOM = 'custom',
}

export enum IncidentSeverity {
  INFO = 'info',
  WARNING = 'warning',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum IncidentStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  MITIGATED = 'mitigated',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export interface TimeWindow {
  days: number[];
  startTime: string;
  endTime: string;
  timezone: string;
}

export interface PolicyScope {
  models: string[] | null;
  modelTypes: string[] | null;
  environments: string[] | null;
  users: string[] | null;
  roles: string[] | null;
  ipRanges: string[] | null;
  timeWindows: TimeWindow[] | null;
}

export interface ModelSpecifications {
  parameters: number;
  layers: number;
  hiddenSize: number;
  attentionHeads: number;
  contextLength: number;
  vocabularySize: number;
  quantization: string;
  dtype: string;
  modelSizeMB: number;
  computeRequirements: {
    minGpuMemoryGB: number;
    recommendedGpuMemoryGB: number;
    cpuCores: number;
    ramGB: number;
  };
  supportedHardware: string[];
  optimizationTechniques: string[];
}

export interface TrainingConfig {
  datasetId: string | null;
  datasetName: string | null;
  datasetSize: number | null;
  trainingDataHash: string | null;
  validationDataHash: string | null;
  testDataHash: string | null;
  trainingDurationHours: number | null;
  computeUsed: {
    gpuHours: number;
    cpuHours: number;
    memoryGB: number;
    estimatedCostUsd: number;
  } | null;
  hyperparameters: Record<string, any>;
  preprocessingSteps: Array<{
    step: string;
    config: Record<string, any>;
  }>;
  augmentationTechniques: string[];
  regularizationTechniques: string[];
  checkpointPath: string | null;
  finalMetrics: Record<string, number>;
  learningCurves: Record<string, Array<{ step: number; value: number }>>;
}

export interface EvaluationConfig {
  benchmarks: Array<{
    name: string;
    dataset: string;
    metrics: Record<string, number>;
    baselineComparison: Record<string, number> | null;
    date: string;
  }>;
  customTests: Array<{
    name: string;
    description: string;
    results: Record<string, any>;
    passed: boolean;
    date: string;
  }>;
  biasAssessment: {
    protectedAttributes: string[];
    metrics: Record<string, Record<string, number>>;
    overallFairnessScore: number | null;
    assessedAt: string | null;
    assessedBy: string | null;
  };
  fairnessTests: Array<{
    name: string;
    type: 'demographic_parity' | 'equalized_odds' | 'equal_opportunity' | 'calibration' | 'individual_fairness' | 'custom';
    protectedAttribute: string;
    threshold: number;
    result: number;
    passed: boolean;
    details: Record<string, any>;
  }>;
  explainability: {
    methods: string[];
    featureImportance: Array<{ feature: string; importance: number }> | null;
    shapValues: any | null;
    limeExplanations: any | null;
    counterfactuals: any | null;
    assessedAt: string | null;
  };
  robustness: {
    adversarialTests: Array<{
      attackType: string;
      epsilon: number;
      successRate: number;
      details: Record<string, any>;
    }>;
    distributionShiftTests: Array<{
      shiftType: string;
      performanceDrop: number;
      details: Record<string, any>;
    }>;
    outOfDistributionDetection: {
      method: string;
      auc: number | null;
      details: Record<string, any>;
    } | null;
  };
  privacy: {
    membershipInferenceRisk: number | null;
    attributeInferenceRisk: number | null;
    modelInversionRisk: number | null;
    differentialPrivacy: {
      epsilon: number | null;
      delta: number | null;
      mechanism: string | null;
    } | null;
  };
}

export interface GovernanceConfig {
  modelCard: {
    intendedUse: string;
    limitations: string;
    ethicalConsiderations: string;
    trainingDataDescription: string;
    evaluationDataDescription: string;
    performanceMetrics: Record<string, number>;
    caveats: string[];
    maintainers: Array<{ name: string; email: string; role: string }>;
    versionHistory: Array<{
      version: string;
      date: string;
      changes: string;
      author: string;
    }>;
    approvedBy: string | null;
    approvedAt: string | null;
  };
  dataLineage: {
    sources: Array<{
      name: string;
      type: string;
      location: string;
      license: string;
      collectedAt: string;
      preprocessing: string[];
      piiPresent: boolean;
      consentObtained: boolean;
      retentionPolicy: string;
    }>;
    transformations: Array<{
      step: string;
      description: string;
      code: string | null;
      author: string;
      timestamp: string;
    }>;
    qualityChecks: Array<{
      check: string;
      result: string;
      details: Record<string, any>;
      timestamp: string;
    }>;
  };
  compliance: {
    frameworks: ComplianceFramework[];
    assessments: Array<{
      framework: ComplianceFramework;
      status: 'compliant' | 'non_compliant' | 'partial' | 'not_assessed';
      assessedAt: string;
      assessedBy: string;
      findings: Array<{
        requirement: string;
        status: 'pass' | 'fail' | 'warning';
        evidence: string;
        remediation: string | null;
      }>;
      nextAssessmentDue: string | null;
    }>;
    certifications: Array<{
      name: string;
      issuer: string;
      issuedAt: string;
      expiresAt: string | null;
      certificateUrl: string | null;
    }>;
  };
  riskAssessment: {
    overallRisk: RiskLevel;
    riskFactors: Array<{
      category: string;
      factor: string;
      likelihood: 'low' | 'medium' | 'high';
      impact: 'low' | 'medium' | 'high';
      riskLevel: RiskLevel;
      mitigation: string;
      residualRisk: RiskLevel;
    }>;
    assessedAt: string;
    assessedBy: string;
    nextAssessmentDue: string;
  };
  approvals: Array<{
    stage: string;
    approver: string;
    role: string;
    status: 'pending' | 'approved' | 'rejected';
    comments: string;
    timestamp: string;
  }>;
}

export interface DeploymentConfig {
  environment: 'development' | 'staging' | 'production' | 'canary' | 'shadow';
  endpoint: string | null;
  replicas: number;
  autoscaling: {
    enabled: boolean;
    minReplicas: number;
    maxReplicas: number;
    targetCPUUtilization: number;
    targetMemoryUtilization: number;
    customMetrics: Array<{ name: string; target: number }>;
  };
  resources: {
    cpuLimit: string;
    memoryLimit: string;
    gpuLimit: number;
    storageLimit: string;
  };
  networking: {
    ingressEnabled: boolean;
    egressEnabled: boolean;
    allowedDomains: string[];
    tlsEnabled: boolean;
    mutualTLS: boolean;
  };
  monitoring: {
    healthCheckPath: string;
    healthCheckInterval: number;
    metricsPort: number;
    logLevel: string;
    tracingEnabled: boolean;
    profilingEnabled: boolean;
  };
  rollout: {
    strategy: 'blue_green' | 'rolling' | 'canary' | 'recreate';
    trafficSplit: number;
    analysisDurationMinutes: number;
    successCriteria: Record<string, number>;
    rollbackCriteria: Record<string, number>;
  };
  deployedAt: string | null;
  deployedBy: string | null;
  lastUpdatedAt: string | null;
  lastUpdatedBy: string | null;
}

export interface MonitoringConfig {
  driftDetection: {
    enabled: boolean;
    method: 'ks_test' | 'psi' | 'wasserstein' | 'custom';
    features: string[];
    threshold: number;
    checkIntervalHours: number;
    referenceDataset: string | null;
    lastCheckAt: string | null;
    driftDetected: boolean;
    driftDetails: Record<string, any> | null;
  };
  performanceMonitoring: {
    enabled: boolean;
    metrics: string[];
    alertThresholds: Record<string, number>;
    evaluationDataset: string | null;
    evaluationIntervalHours: number;
    lastEvaluationAt: string | null;
    performanceHistory: Array<{
      timestamp: string;
      metrics: Record<string, number>;
    }>;
  };
  dataQuality: {
    enabled: boolean;
    checks: Array<{
      name: string;
      type: 'completeness' | 'validity' | 'consistency' | 'uniqueness' | 'timeliness' | 'custom';
      field: string | null;
      condition: string;
      threshold: number;
    }>;
    lastCheckAt: string | null;
    qualityScore: number | null;
  };
  costTracking: {
    enabled: boolean;
    budgetUsd: number | null;
    currentSpendUsd: number;
    costPerRequest: number;
    costPerToken: number;
    alertThresholdUsd: number | null;
  };
  usageAnalytics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    avgLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    uniqueUsers: number;
    topUsers: Array<{ userId: string; requestCount: number }>;
    topEndpoints: Array<{ endpoint: string; requestCount: number }>;
    errorRate: number;
    lastUpdatedAt: string;
  };
}

export interface SecurityConfig {
  vulnerabilities: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    cvssScore: number;
    description: string;
    affectedComponent: string;
    discoveredAt: string;
    patchedAt: string | null;
    patchVersion: string | null;
    cveId: string | null;
  }>;
  accessControl: {
    allowedRoles: string[];
    allowedUsers: string[];
    allowedIPs: string[];
    requireMFA: boolean;
    sessionTimeoutMinutes: number;
    apiKeyRotationDays: number;
  };
  encryption: {
    atRest: boolean;
    inTransit: boolean;
    algorithm: string;
    keyRotationDays: number;
  };
  auditLogging: {
    enabled: boolean;
    logLevel: string;
    retentionDays: number;
    logRequests: boolean;
    logResponses: boolean;
    maskSensitiveFields: string[];
  };
  contentFiltering: {
    enabled: boolean;
    categories: string[];
    threshold: number;
    action: 'block' | 'flag' | 'log';
    customRules: Array<{
      pattern: string;
      action: string;
      description: string;
    }>;
  };
}

@Entity('ai_models')
@Index('IDX_ai_models_org_status', ['organizationId', 'status'])
@Index('IDX_ai_models_org_type', ['organizationId', 'modelType'])
@Index('IDX_ai_models_deployment', ['deploymentStatus'])
export class AiModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'agent_id', type: 'uuid', nullable: true })
  agentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100, name: 'model_type' })
  modelType: string;

  @Column({ length: 100, name: 'architecture' })
  architecture: string;

  @Column({ length: 100, name: 'framework' })
  framework: string;

  @Column({ length: 50, name: 'framework_version' })
  frameworkVersion: string;

  @Column({
    type: 'simple-enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: string;

  @Column({ name: 'deployment_status', length: 50, default: 'not_deployed' })
  deploymentStatus: string;

  @Column({ type: 'simple-json', default: '{}' })
  specifications: ModelSpecifications;

  @Column({ type: 'simple-json', default: '{}' })
  training: TrainingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: EvaluationConfig;

  @Column({ type: 'simple-json', default: '{}' })
  governance: GovernanceConfig;

  @Column({ type: 'simple-json', default: '{}' })
  deployment: DeploymentConfig;

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: MonitoringConfig;

  @Column({ type: 'simple-json', default: '{}' })
  security: SecurityConfig;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AiModelAudit, (audit) => audit.model)
  audits: AiModelAudit[];

  @OneToMany(() => AiModelPolicy, (policy) => policy.model)
  policies: AiModelPolicy[];

  @OneToMany(() => AiModelIncident, (incident) => incident.model)
  incidents: AiModelIncident[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_model_audits')
@Index('IDX_ai_model_audits_model', ['modelId'])
@Index('IDX_ai_model_audits_type', ['type'])
@Index('IDX_ai_model_audits_status', ['status'])
export class AiModelAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'model_id', type: 'uuid' })
  modelId: string;

  @ManyToOne(() => AiModel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'initiated_by_id', type: 'uuid', nullable: true })
  initiatedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'initiated_by_id' })
  initiatedBy: User;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ length: 100 })
  type: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ['pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  scope: {
    includeModelCard: boolean;
    includeDataLineage: boolean;
    includeBiasAssessment: boolean;
    includeFairnessTests: boolean;
    includeSecurityScan: boolean;
    includePerformanceBenchmark: boolean;
    includeDriftDetection: boolean;
    includeExplainability: boolean;
    includeRobustness: boolean;
    includePrivacy: boolean;
    customChecks: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  findings: Array<{
    id: string;
    category: string;
    severity: 'info' | 'warning' | 'high' | 'critical';
    title: string;
    description: string;
    evidence: string;
    recommendation: string;
    status: 'open' | 'in_progress' | 'resolved' | 'accepted_risk' | 'false_positive';
    assignee: string | null;
    dueDate: string | null;
    resolvedAt: string | null;
    resolvedBy: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  results: {
    overallScore: number | null;
    categoryScores: Record<string, number>;
    passedChecks: number;
    failedChecks: number;
    warningChecks: number;
    summary: string;
    artifacts: Array<{
      name: string;
      type: string;
      url: string;
      size: number;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'progress_percent' })
  progressPercent: number;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: Date, nullable: true, name: 'due_date' })
  dueDate: Date;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_model_policies')
@Index('IDX_ai_model_policies_org_type', ['organizationId', 'type'])
@Index('IDX_ai_model_policies_model', ['modelId'])
export class AiModelPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => AiModel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 100 })
  type: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  rules: Array<{
    id: string;
    name: string;
    condition: string;
    action: 'allow' | 'deny' | 'log' | 'alert' | 'transform' | 'redirect';
    parameters: Record<string, any>;
    priority: number;
    enabled: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  enforcement: {
    mode: 'blocking' | 'monitoring' | 'advisory';
    severity: 'low' | 'medium' | 'high' | 'critical';
    notificationChannels: string[];
    autoRemediation: boolean;
    remediationActions: Array<{
      trigger: string;
      action: string;
      config: Record<string, any>;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  scope: PolicyScope;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'effective_from' })
  effectiveFrom: Date;

  @Column({ type: Date, nullable: true, name: 'effective_until' })
  effectiveUntil: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_model_incidents')
@Index('IDX_ai_model_incidents_model', ['modelId'])
@Index('IDX_ai_model_incidents_severity', ['severity'])
@Index('IDX_ai_model_incidents_status', ['status'])
@Index('IDX_ai_model_incidents_created', ['createdAt'])
export class AiModelIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => AiModel, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'reported_by_id', type: 'uuid', nullable: true })
  reportedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reported_by_id' })
  reportedBy: User;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({
    type: 'simple-enum',
    enum: IncidentSeverity,
    default: IncidentSeverity.WARNING,
  })
  severity: string;

  @Column({
    type: 'simple-enum',
    enum: IncidentStatus,
    default: IncidentStatus.OPEN,
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  impact: {
    affectedUsers: number;
    affectedRequests: number;
    dataExposed: boolean;
    piiExposed: boolean;
    financialImpactUsd: number | null;
    reputationalImpact: 'low' | 'medium' | 'high' | null;
    regulatoryImpact: 'low' | 'medium' | 'high' | null;
    servicesAffected: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  rootCause: {
    identified: boolean;
    category: string | null;
    description: string | null;
    contributingFactors: string[] | null;
    identifiedAt: string | null;
    identifiedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '[]' })
  timeline: Array<{
    timestamp: string;
    event: string;
    author: string;
    details: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  actions: Array<{
    id: string;
    type: 'investigation' | 'mitigation' | 'remediation' | 'communication' | 'prevention';
    description: string;
    assignee: string;
    status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
    dueDate: string | null;
    completedAt: string | null;
    outcome: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  resolution: {
    summary: string | null;
    rootCauseFixed: boolean;
    preventiveMeasures: string[] | null;
    verifiedAt: string | null;
    verifiedBy: string | null;
    lessonsLearned: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'detected_at' })
  detectedAt: Date;

  @Column({ type: Date, nullable: true, name: 'resolved_at' })
  resolvedAt: Date;

  @Column({ type: Date, nullable: true, name: 'closed_at' })
  closedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_prompt_templates')
@Index('IDX_ai_prompt_templates_org', ['organizationId'])
@Index('IDX_ai_prompt_templates_category', ['category'])
@Index('IDX_ai_prompt_templates_public', ['isPublic'])
export class AiPromptTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'text' })
  template: string;

  @Column({ type: 'simple-json', default: '[]' })
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    description: string;
    required: boolean;
    defaultValue: any;
    validation: {
      pattern: string | null;
      minLength: number | null;
      maxLength: number | null;
      enum: string[] | null;
      customValidator: string | null;
    };
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  modelConfig: {
    model: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    stopSequences: string[];
    responseFormat: 'text' | 'json' | 'structured' | null;
    structuredOutputSchema: Record<string, any> | null;
  };

  @Column({ type: 'simple-json', default: '[]' })
  examples: Array<{
    input: Record<string, any>;
    output: string;
    description: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: {
    testCases: Array<{
      input: Record<string, any>;
      expectedOutput: string;
      criteria: string[];
    }>;
    metrics: Record<string, number>;
    lastEvaluatedAt: string | null;
    evaluatedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  guardrails: {
    contentFilter: boolean;
    piiDetection: boolean;
    toxicityThreshold: number;
    allowedTopics: string[];
    blockedTopics: string[];
    maxTokens: number | null;
    costLimitUsd: number | null;
    customRules: Array<{
      name: string;
      condition: string;
      action: 'block' | 'flag' | 'transform';
      transformation: string | null;
    }>;
  };

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'boolean', default: false, name: 'is_public' })
  isPublic: boolean;

  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_cost_optimization')
@Index('IDX_ai_cost_opt_org', ['organizationId'])
@Index('IDX_ai_cost_opt_model', ['modelId'])
export class AiCostOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => AiModel, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  strategy: {
    type: 'model_selection' | 'prompt_optimization' | 'caching' | 'batching' | 'quantization' | 'distillation' | 'routing' | 'custom';
    config: Record<string, any>;
    expectedSavingsPercent: number;
    riskLevel: 'low' | 'medium' | 'high';
    implementationEffort: 'low' | 'medium' | 'high';
  };

  @Column({ type: 'simple-json', default: '{}' })
  baseline: {
    periodStart: string;
    periodEnd: string;
    totalCostUsd: number;
    totalRequests: number;
    totalTokens: number;
    avgCostPerRequest: number;
    avgCostPerToken: number;
    costByModel: Record<string, number>;
    costByUser: Record<string, number>;
    costByFeature: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  optimization: {
    appliedAt: string | null;
    appliedBy: string | null;
    configChanges: Record<string, any>;
    actualSavingsPercent: number | null;
    actualCostUsd: number | null;
    performanceImpact: {
      latencyChangePercent: number | null;
      qualityChangePercent: number | null;
      errorRateChangePercent: number | null;
    } | null;
    status: 'planned' | 'testing' | 'deployed' | 'rolled_back' | 'abandoned';
    rollbackReason: string | null;
  };

  @Column({ type: 'simple-json', default: '[]' })
  recommendations: Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    estimatedSavingsUsd: number;
    estimatedSavingsPercent: number;
    implementationSteps: string[];
    risks: string[];
    priority: 'low' | 'medium' | 'high';
    status: 'pending' | 'approved' | 'implementing' | 'implemented' | 'rejected';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    checkIntervalHours: number;
    alertThresholdPercent: number;
    lastCheckAt: string | null;
    trends: Array<{
      timestamp: string;
      costUsd: number;
      requests: number;
      tokens: number;
      avgLatencyMs: number;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_registry')
@Index('IDX_ai_registry_org', ['organizationId'])
@Index('IDX_ai_registry_name_version', ['name', 'version'])
export class AiRegistry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  type: 'model' | 'prompt' | 'agent' | 'workflow' | 'dataset' | 'tool' | 'connector' | 'evaluation' | 'policy' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  artifact: {
    storageUrl: string;
    checksum: string;
    sizeBytes: number;
    format: string;
    metadata: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  lineage: {
    parentArtifacts: Array<{
      registryId: string;
      relationship: string;
    }>;
    derivedArtifacts: Array<{
      registryId: string;
      relationship: string;
    }>;
    sourceCode: {
      repository: string | null;
      commit: string | null;
      branch: string | null;
    } | null;
    buildInfo: {
      pipeline: string | null;
      buildNumber: string | null;
      timestamp: string | null;
    } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  signatures: Array<{
    algorithm: string;
    signature: string;
    publicKey: string;
    signedBy: string;
    signedAt: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  verification: {
    verified: boolean;
    verifiedBy: string | null;
    verifiedAt: string | null;
    checks: Array<{
      name: string;
      passed: boolean;
      details: Record<string, any>;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    environments: Array<{
      name: string;
      endpoint: string | null;
      status: string;
      deployedAt: string | null;
      deployedBy: string | null;
      config: Record<string, any>;
    }>;
    currentEnvironment: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}