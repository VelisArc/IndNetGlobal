import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsUUID,
  IsNumber,
  Min,
  Max,
  ValidateNested,
  IsBoolean,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ModelStatus,
  RiskLevel,
  ComplianceFramework,
  AuditType,
  PolicyType,
  IncidentSeverity,
  IncidentStatus,
} from '../entities/ai-governance.entity';

export class ModelSpecificationsDto {
  @ApiProperty()
  @IsNumber()
  parameters: number;

  @ApiProperty()
  @IsNumber()
  layers: number;

  @ApiProperty()
  @IsNumber()
  hiddenSize: number;

  @ApiProperty()
  @IsNumber()
  attentionHeads: number;

  @ApiProperty()
  @IsNumber()
  contextLength: number;

  @ApiProperty()
  @IsNumber()
  vocabularySize: number;

  @ApiProperty()
  @IsString()
  quantization: string;

  @ApiProperty()
  @IsString()
  dtype: string;

  @ApiProperty()
  @IsNumber()
  modelSizeMB: number;

  @ApiProperty()
  @IsObject()
  computeRequirements: {
    minGpuMemoryGB: number;
    recommendedGpuMemoryGB: number;
    cpuCores: number;
    ramGB: number;
  };

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  supportedHardware: string[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  optimizationTechniques: string[];
}

export class TrainingConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  datasetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  datasetName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  datasetSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  hyperparameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class EvaluationBenchmarkDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  dataset: string;

  @ApiProperty()
  @IsObject()
  metrics: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  baselineComparison?: Record<string, number>;
}

export class CustomTestDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;
}

export class EvaluationConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  biasAssessment?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvaluationBenchmarkDto)
  benchmarks?: EvaluationBenchmarkDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  explainability?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  robustness?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  privacy?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomTestDto)
  customTests?: CustomTestDto[];
}

export class ModelCardDto {
  @ApiProperty()
  @IsString()
  intendedUse: string;

  @ApiProperty()
  @IsString()
  limitations: string;

  @ApiProperty()
  @IsString()
  ethicalConsiderations: string;

  @ApiProperty()
  @IsString()
  trainingDataDescription: string;

  @ApiProperty()
  @IsString()
  evaluationDataDescription: string;

  @ApiProperty()
  @IsObject()
  performanceMetrics: Record<string, number>;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  caveats: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  maintainers?: Array<{ name: string; email: string; role: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class DataLineageDto {
  @ApiProperty()
  @IsArray()
  sources: Array<{
    name: string;
    type: string;
    location: string;
    license: string;
    collectedAt: string;
    piiPresent: boolean;
    consentObtained: boolean;
  }>;

  @ApiProperty()
  @IsArray()
  transformations: Array<{
    step: string;
    description: string;
    code?: string;
    author: string;
    timestamp: string;
  }>;

  @ApiProperty()
  @IsArray()
  qualityChecks: Array<{
    check: string;
    result: string;
    details: Record<string, any>;
    timestamp: string;
  }>;
}

export class ComplianceAssessmentDto {
  @ApiProperty()
  @IsEnum(ComplianceFramework)
  framework: ComplianceFramework;

  @ApiProperty()
  @IsEnum(['compliant', 'non_compliant', 'partial', 'not_assessed'])
  status: string;

  @ApiProperty()
  @IsString()
  assessedAt: string;

  @ApiProperty()
  @IsString()
  assessedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  findings?: Array<{
    requirement: string;
    status: 'pass' | 'fail' | 'warning';
    evidence: string;
    remediation: string | null;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nextAssessmentDue?: string;
}

export class ComplianceDto {
  @ApiProperty()
  @IsArray()
  @IsEnum(ComplianceFramework, { each: true })
  frameworks: ComplianceFramework[];

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComplianceAssessmentDto)
  assessments?: ComplianceAssessmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  certifications?: Array<{
    name: string;
    issuer: string;
    issuedAt: string;
    expiresAt?: string;
    certificateUrl?: string;
  }>;
}

export class RiskAssessmentDto {
  @ApiProperty()
  @IsEnum(RiskLevel)
  overallRisk: RiskLevel;

  @ApiProperty()
  @IsArray()
  riskFactors: Array<{
    category: string;
    factor: string;
    likelihood: 'low' | 'medium' | 'high';
    impact: 'low' | 'medium' | 'high';
    riskLevel: RiskLevel;
    mitigation: string;
    residualRisk: RiskLevel;
  }>;

  @ApiProperty()
  @IsString()
  assessedAt: string;

  @ApiProperty()
  @IsString()
  assessedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nextAssessmentDue?: string;
}

export class GovernanceConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ModelCardDto)
  modelCard?: ModelCardDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DataLineageDto)
  dataLineage?: DataLineageDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ComplianceDto)
  compliance?: ComplianceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => RiskAssessmentDto)
  riskAssessment?: RiskAssessmentDto;
}

export class DeploymentConfigDto {
  @ApiProperty()
  @IsEnum(['development', 'staging', 'production', 'canary', 'shadow'])
  environment: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(10)
  replicas: number;

  @ApiProperty()
  @IsObject()
  autoscaling: {
    enabled: boolean;
    minReplicas: number;
    maxReplicas: number;
    targetCPUUtilization: number;
    targetMemoryUtilization: number;
    customMetrics: Array<{ name: string; target: number }>;
  };

  @ApiProperty()
  @IsObject()
  resources: {
    cpuLimit: string;
    memoryLimit: string;
    gpuLimit: number;
    storageLimit: string;
  };

  @ApiProperty()
  @IsObject()
  networking: {
    ingressEnabled: boolean;
    egressEnabled: boolean;
    allowedDomains: string[];
    tlsEnabled: boolean;
    mutualTLS: boolean;
  };

  @ApiProperty()
  @IsObject()
  monitoring: {
    healthCheckPath: string;
    healthCheckInterval: number;
    metricsPort: number;
    logLevel: string;
    tracingEnabled: boolean;
    profilingEnabled: boolean;
  };

  @ApiProperty()
  @IsObject()
  rollout: {
    strategy: 'blue_green' | 'rolling' | 'canary' | 'recreate';
    trafficSplit: number;
    analysisDurationMinutes: number;
    successCriteria: Record<string, number>;
    rollbackCriteria: Record<string, number>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class MonitoringConfigDto {
  @ApiProperty()
  @IsObject()
  driftDetection: {
    enabled: boolean;
    method: 'ks_test' | 'psi' | 'wasserstein' | 'custom';
    features: string[];
    threshold: number;
    checkIntervalHours: number;
    referenceDataset?: string;
  };

  @ApiProperty()
  @IsObject()
  performanceMonitoring: {
    enabled: boolean;
    metrics: string[];
    alertThresholds: Record<string, number>;
    evaluationDataset?: string;
    evaluationIntervalHours: number;
  };

  @ApiProperty()
  @IsObject()
  costTracking: {
    enabled: boolean;
    budgetUsd?: number;
    alertThresholdUsd?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SecurityConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  accessControl?: {
    allowedRoles: string[];
    allowedUsers: string[];
    allowedIPs: string[];
    requireMFA: boolean;
    sessionTimeoutMinutes: number;
    apiKeyRotationDays: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  encryption?: {
    atRest: boolean;
    inTransit: boolean;
    algorithm: string;
    keyRotationDays: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  contentFiltering?: {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== CREATE DTOS ====================

export class CreateModelDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  modelType: string;

  @ApiProperty()
  @IsString()
  architecture: string;

  @ApiProperty()
  @IsString()
  framework: string;

  @ApiProperty()
  @IsString()
  frameworkVersion: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ModelSpecificationsDto)
  specifications?: ModelSpecificationsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TrainingConfigDto)
  training?: TrainingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => EvaluationConfigDto)
  evaluation?: EvaluationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GovernanceConfigDto)
  governance?: GovernanceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DeploymentConfigDto)
  deployment?: DeploymentConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SecurityConfigDto)
  security?: SecurityConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateModelDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ModelSpecificationsDto)
  specifications?: ModelSpecificationsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => GovernanceConfigDto)
  governance?: GovernanceConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DeploymentConfigDto)
  deployment?: DeploymentConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => MonitoringConfigDto)
  monitoring?: MonitoringConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SecurityConfigDto)
  security?: SecurityConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== AUDIT DTOS ====================

export class CreateAuditDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsEnum(AuditType)
  type: AuditType;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsObject()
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class PolicyRuleDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty()
  @IsEnum(['allow', 'deny', 'log', 'alert', 'transform', 'redirect'])
  action: 'allow' | 'deny' | 'log' | 'alert' | 'transform' | 'redirect';

  @ApiProperty()
  @IsObject()
  parameters: Record<string, any>;

  @ApiProperty()
  @IsNumber()
  priority: number;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

// ==================== POLICY DTOS ====================

export class CreatePolicyDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(PolicyType)
  type: PolicyType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PolicyRuleDto)
  rules: PolicyRuleDto[];

  @ApiProperty()
  @IsObject()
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

  @ApiProperty()
  @IsObject()
  scope: {
    models?: string[];
    modelTypes?: string[];
    environments?: string[];
    users?: string[];
    roles?: string[];
    ipRanges?: string[];
    timeWindows?: Array<{
      days: number[];
      startTime: string;
      endTime: string;
      timezone: string;
    }>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== INCIDENT DTOS ====================

export class CreateIncidentDto {
  @ApiProperty()
  @IsUUID()
  modelId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiProperty()
  @IsEnum(IncidentSeverity)
  severity: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  impact?: {
    affectedUsers: number;
    affectedRequests: number;
    dataExposed: boolean;
    piiExposed: boolean;
    financialImpactUsd: number | null;
    reputationalImpact: 'low' | 'medium' | 'high' | null;
    regulatoryImpact: 'low' | 'medium' | 'high' | null;
    servicesAffected: string[];
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== PROMPT TEMPLATE DTOS ====================

export class CreatePromptTemplateDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  template: string;

  @ApiProperty()
  @IsString()
  category: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiProperty()
  @IsObject()
  variables: Array<{
    name: string;
    type: 'string' | 'number' | 'boolean' | 'array' | 'object';
    description: string;
    required: boolean;
    defaultValue?: any;
  }>;

  @ApiProperty()
  @IsObject()
  modelConfig: Record<string, any>;

  @ApiProperty()
  @IsArray()
  examples: Array<{ input: Record<string, any>; output: string; description?: string }>;

  @ApiProperty()
  @IsObject()
  guardrails: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== COST OPTIMIZATION DTOS ====================

export class CreateCostOptimizationDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiProperty()
  @IsObject()
  strategy: {
    type: 'model_selection' | 'prompt_optimization' | 'caching' | 'batching' | 'quantization' | 'distillation' | 'routing' | 'custom';
    config: Record<string, any>;
    expectedSavingsPercent: number;
    riskLevel: 'low' | 'medium' | 'high';
    implementationEffort: 'low' | 'medium' | 'high';
  };

  @ApiProperty()
  @IsObject()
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

  @ApiProperty()
  @IsArray()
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== REGISTRY DTOS ====================

export class CreateRegistryDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsObject()
  artifact: {
    storageUrl: string;
    checksum: string;
    sizeBytes: number;
    format: string;
    metadata: Record<string, any>;
  };

  @ApiProperty()
  @IsObject()
  lineage: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  signatures?: Array<{
    algorithm: string;
    signature: string;
    publicKey: string;
    signedBy: string;
    signedAt: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

// ==================== QUERY DTOS ====================

export class ModelQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ModelStatus)
  status?: ModelStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  modelType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deploymentStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(RiskLevel)
  riskLevel?: RiskLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}

export class AuditQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AuditType)
  type?: AuditType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}

export class PolicyQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(PolicyType)
  type?: PolicyType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}

export class IncidentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}

export class PromptTemplateQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}

export class CostOptimizationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class RegistryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// ==================== RESPONSE DTOS ====================

export class ModelResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  version: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  modelType: string;

  @ApiProperty()
  architecture: string;

  @ApiProperty()
  framework: string;

  @ApiProperty()
  frameworkVersion: string;

  @ApiProperty()
  status: ModelStatus;

  @ApiProperty()
  deploymentStatus: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  specifications: ModelSpecificationsDto;

  @ApiProperty()
  training: TrainingConfigDto;

  @ApiProperty()
  evaluation: EvaluationConfigDto;

  @ApiProperty()
  governance: GovernanceConfigDto;

  @ApiProperty()
  deployment: DeploymentConfigDto;

  @ApiProperty()
  monitoring: MonitoringConfigDto;

  @ApiProperty()
  security: SecurityConfigDto;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class AuditResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  modelId: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  initiatedById?: string;

  @ApiPropertyOptional()
  assignedToId?: string;

  @ApiProperty()
  type: AuditType;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  scope: any;

  @ApiProperty()
  findings: any[];

  @ApiProperty()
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

  @ApiProperty()
  configuration: Record<string, any>;

  @ApiProperty()
  progressPercent: number;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiPropertyOptional()
  dueDate?: Date;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PolicyResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  modelId?: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  type: PolicyType;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  rules: PolicyRuleDto[];

  @ApiProperty()
  enforcement: any;

  @ApiProperty()
  scope: any;

  @ApiProperty()
  enabled: boolean;

  @ApiProperty()
  priority: number;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  effectiveFrom?: Date;

  @ApiPropertyOptional()
  effectiveUntil?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class IncidentResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  modelId?: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  reportedById?: string;

  @ApiPropertyOptional()
  assignedToId?: string;

  @ApiProperty()
  title: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  severity: IncidentSeverity;

  @ApiProperty()
  status: IncidentStatus;

  @ApiProperty()
  impact: any;

  @ApiProperty()
  rootCause: any;

  @ApiProperty()
  timeline: Array<{
    timestamp: string;
    event: string;
    author: string;
    details: Record<string, any>;
  }>;

  @ApiProperty()
  actions: Array<{
    id: string;
    type: string;
    description: string;
    assignee: string;
    status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
    dueDate: string | null;
    completedAt: string | null;
    outcome: string | null;
  }>;

  @ApiProperty()
  resolution: any;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  detectedAt?: Date;

  @ApiPropertyOptional()
  resolvedAt?: Date;

  @ApiPropertyOptional()
  closedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PromptTemplateResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  organizationId?: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  category: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  template: string;

  @ApiProperty()
  variables: any[];

  @ApiProperty()
  modelConfig: Record<string, any>;

  @ApiProperty()
  examples: Array<{ input: Record<string, any>; output: string; description?: string }>;

  @ApiProperty()
  evaluation: Record<string, any>;

  @ApiProperty()
  guardrails: Record<string, any>;

  @ApiProperty()
  version: number;

  @ApiProperty()
  isPublic: boolean;

  @ApiProperty()
  usageCount: number;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  isActive: boolean;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class CostOptimizationResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  modelId?: string;

  @ApiProperty()
  organizationId: string;

  @ApiPropertyOptional()
  createdById?: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  strategy: any;

  @ApiProperty()
  baseline: any;

  @ApiProperty()
  optimization: any;

  @ApiProperty()
  recommendations: any[];

  @ApiProperty()
  monitoring: any;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class RegistryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  version: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  artifact: any;

  @ApiProperty()
  lineage: any;

  @ApiProperty()
  signatures: any[];

  @ApiProperty()
  verification: any;

  @ApiProperty()
  deployment: any;

  @ApiPropertyOptional()
  metadata?: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaginatedResponseDto<T> {
  @ApiProperty({ isArray: true })
  data: T[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
