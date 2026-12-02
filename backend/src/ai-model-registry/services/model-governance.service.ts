import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ModelEntity, ModelStatus, ModelVisibility } from '../entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType } from '../entities/model-metrics.entity';
import { ModelLineageEntity } from '../entities/model-lineage.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ModelValidationService, ValidationReport } from './model-validation.service';

export interface GovernancePolicy {
  id: string;
  name: string;
  description: string;
  organization_id: string;
  version: string;
  rules: GovernanceRule[];
  enforcement_mode: 'advisory' | 'blocking' | 'audit_only';
  applies_to: GovernanceScope;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  is_active: boolean;
}

export interface GovernanceRule {
  id: string;
  name: string;
  description: string;
  category: 'data' | 'model' | 'deployment' | 'monitoring' | 'security' | 'privacy' | 'compliance' | 'ethics' | 'operational';
  severity: 'info' | 'warning' | 'error' | 'critical';
  condition: GovernanceCondition;
  action: GovernanceAction;
  metadata: Record<string, any>;
}

export interface GovernanceCondition {
  type: 'metric_threshold' | 'status_check' | 'tag_check' | 'age_check' | 'custom';
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex';
  value: any;
  time_window?: string; // e.g., '24h', '7d'
}

export interface GovernanceAction {
  type: 'block' | 'warn' | 'notify' | 'require_approval' | 'auto_remediate' | 'quarantine' | 'archive';
  parameters: Record<string, any>;
  notification_channels?: string[];
}

export interface GovernanceScope {
  model_types?: string[];
  frameworks?: string[];
  environments?: string[];
  tags?: string[];
  owners?: string[];
  exclude_tags?: string[];
}

export interface GovernanceCheck {
  id: string;
  policy_id: string;
  rule_id: string;
  model_id: string;
  version_id?: string;
  deployment_id?: string;
  status: 'passed' | 'failed' | 'warning' | 'skipped' | 'error';
  message: string;
  details: Record<string, any>;
  evidence: GovernanceEvidence[];
  checked_at: Date;
  checked_by: string;
}

export interface GovernanceEvidence {
  type: 'metric' | 'log' | 'artifact' | 'document' | 'approval' | 'scan_result';
  reference: string;
  description: string;
  data: any;
}

export interface ComplianceFramework {
  id: string;
  name: string;
  version: string;
  description: string;
  requirements: ComplianceRequirement[];
  organization_id: string;
  is_active: boolean;
}

export interface ComplianceRequirement {
  id: string;
  framework_id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  mandatory: boolean;
  validation_rules: GovernanceRule[];
  evidence_requirements: EvidenceRequirement[];
}

export interface EvidenceRequirement {
  type: string;
  description: string;
  frequency: 'once' | 'per_model' | 'per_version' | 'per_deployment' | 'continuous' | 'monthly' | 'quarterly' | 'annually';
  retention_period_days: number;
}

export interface ModelCard {
  model_id: string;
  version_id: string;
  generated_at: Date;
  generated_by: string;
  sections: ModelCardSection[];
  format: 'html' | 'markdown' | 'json' | 'pdf';
}

export interface ModelCardSection {
  id: string;
  title: string;
  content: any;
  order: number;
  required: boolean;
}

export interface AuditTrailEntry {
  id: string;
  model_id: string;
  version_id?: string;
  deployment_id?: string;
  event_type: string;
  actor: string;
  actor_type: 'user' | 'system' | 'automation';
  action: string;
  before_state?: any;
  after_state?: any;
  metadata: Record<string, any>;
  timestamp: Date;
  ip_address?: string;
  user_agent?: string;
}

export interface RiskAssessment {
  model_id: string;
  version_id: string;
  assessed_at: Date;
  assessed_by: string;
  overall_risk: 'low' | 'medium' | 'high' | 'critical';
  risk_factors: RiskFactor[];
  mitigations: Mitigation[];
  residual_risk: 'low' | 'medium' | 'high' | 'critical';
  review_date: Date;
}

export interface RiskFactor {
  id: string;
  category: 'technical' | 'operational' | 'regulatory' | 'reputational' | 'financial' | 'ethical';
  name: string;
  description: string;
  likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
  impact: 'negligible' | 'minor' | 'moderate' | 'major' | 'severe';
  risk_score: number; // 1-25
  evidence: string[];
}

export interface Mitigation {
  risk_factor_id: string;
  description: string;
  type: 'preventive' | 'detective' | 'corrective' | 'compensating';
  status: 'planned' | 'implemented' | 'verified' | 'effective';
  owner: string;
  due_date?: Date;
  evidence?: string[];
}

@Injectable()
export class ModelGovernanceService {
  private readonly logger = new Logger(ModelGovernanceService.name);
  private readonly policies: Map<string, GovernancePolicy> = new Map();
  private readonly complianceFrameworks: Map<string, ComplianceFramework> = new Map();
  private readonly checkCache: Map<string, GovernanceCheck[]> = new Map();

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    @InjectRepository(ModelLineageEntity)
    private readonly lineageRepo: Repository<ModelLineageEntity>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly validationService: ModelValidationService,
  ) {
    this.registerDefaultPolicies();
    this.registerDefaultFrameworks();
  }

  private registerDefaultPolicies(): void {
    // Pre-deployment governance policy
    const preDeploymentPolicy: GovernancePolicy = {
      id: 'pre-deployment',
      name: 'Pre-Deployment Governance',
      description: 'Checks required before any model deployment',
      organization_id: '',
      version: '1.0.0',
      enforcement_mode: 'blocking',
      applies_to: { environments: ['staging', 'production'] },
      rules: [
        {
          id: 'validation_required',
          name: 'Model Validation Required',
          description: 'Model version must be validated before deployment',
          category: 'model',
          severity: 'critical',
          condition: {
            type: 'status_check',
            field: 'version.status',
            operator: 'eq',
            value: 'validated',
          },
          action: {
            type: 'block',
            parameters: { message: 'Model version must be validated before deployment' },
          },
          metadata: {},
        },
        {
          id: 'performance_threshold',
          name: 'Minimum Performance Threshold',
          description: 'Model must meet minimum accuracy threshold',
          category: 'model',
          severity: 'error',
          condition: {
            type: 'metric_threshold',
            field: 'version.evaluation_results.metrics.accuracy',
            operator: 'gte',
            value: 0.8,
          },
          action: {
            type: 'block',
            parameters: { message: 'Model accuracy below 80% threshold' },
          },
          metadata: {},
        },
        {
          id: 'security_scan',
          name: 'Security Scan Required',
          description: 'Model artifacts must pass security scan',
          category: 'security',
          severity: 'critical',
          condition: {
            type: 'custom',
            field: 'version.security_scan_passed',
            operator: 'eq',
            value: true,
          },
          action: {
            type: 'block',
            parameters: { message: 'Security scan not passed' },
          },
          metadata: {},
        },
        {
          id: 'monitoring_configured',
          name: 'Monitoring Must Be Configured',
          description: 'Deployment must have monitoring configured',
          category: 'monitoring',
          severity: 'error',
          condition: {
            type: 'custom',
            field: 'deployment.monitoring.prometheus_enabled',
            operator: 'eq',
            value: true,
          },
          action: {
            type: 'require_approval',
            parameters: { approvers: ['ml_ops_lead'] },
          },
          metadata: {},
        },
      ],
      created_by: 'system',
      created_at: new Date(),
      updated_at: new Date(),
      is_active: true,
    };

    // Production monitoring policy
    const productionPolicy: GovernancePolicy = {
      id: 'production-monitoring',
      name: 'Production Monitoring Governance',
      description: 'Ongoing checks for models in production',
      organization_id: '',
      version: '1.0.0',
      enforcement_mode: 'advisory',
      applies_to: { environments: ['production'] },
      rules: [
        {
          id: 'drift_detection',
          name: 'Data Drift Alert',
          description: 'Alert when data drift exceeds threshold',
          category: 'monitoring',
          severity: 'warning',
          condition: {
            type: 'metric_threshold',
            field: 'metrics.drift.psi_value',
            operator: 'gt',
            value: 0.2,
            time_window: '24h',
          },
          action: {
            type: 'notify',
            parameters: { channels: ['slack', 'email'], template: 'drift_alert' },
            notification_channels: ['slack', 'email'],
          },
          metadata: {},
        },
        {
          id: 'performance_degradation',
          name: 'Performance Degradation Alert',
          description: 'Alert when model performance degrades',
          category: 'monitoring',
          severity: 'warning',
          condition: {
            type: 'metric_threshold',
            field: 'metrics.accuracy',
            operator: 'lt',
            value: 0.75,
            time_window: '1h',
          },
          action: {
            type: 'notify',
            parameters: { channels: ['slack', 'pagerduty'], template: 'performance_alert' },
            notification_channels: ['slack', 'pagerduty'],
          },
          metadata: {},
        },
        {
          id: 'stale_model',
          name: 'Stale Model Detection',
          description: 'Flag models not retrained within policy period',
          category: 'operational',
          severity: 'info',
          condition: {
            type: 'age_check',
            field: 'version.completed_at',
            operator: 'lt',
            value: '90d',
          },
          action: {
            type: 'notify',
            parameters: { channels: ['email'], template: 'retraining_reminder' },
            notification_channels: ['email'],
          },
          metadata: {},
        },
      ],
      created_by: 'system',
      created_at: new Date(),
      updated_at: new Date(),
      is_active: true,
    };

    // Compliance policy
    const compliancePolicy: GovernancePolicy = {
      id: 'compliance',
      name: 'Regulatory Compliance',
      description: 'Ensure models comply with regulations',
      organization_id: '',
      version: '1.0.0',
      enforcement_mode: 'blocking',
      applies_to: {},
      rules: [
        {
          id: 'gdpr_compliance',
          name: 'GDPR Compliance',
          description: 'Model must comply with GDPR requirements',
          category: 'compliance',
          severity: 'critical',
          condition: {
            type: 'custom',
            field: 'model.governance.compliance_checks.gdpr',
            operator: 'eq',
            value: true,
          },
          action: {
            type: 'block',
            parameters: { message: 'GDPR compliance check not passed' },
          },
          metadata: { regulation: 'GDPR' },
        },
        {
          id: 'ai_act_risk_classification',
          name: 'EU AI Act Risk Classification',
          description: 'High-risk AI systems must be classified',
          category: 'compliance',
          severity: 'error',
          condition: {
            type: 'custom',
            field: 'model.governance.ai_act_risk_level',
            operator: 'in',
            value: ['high', 'unacceptable'],
          },
          action: {
            type: 'require_approval',
            parameters: { approvers: ['legal', 'compliance_officer'] },
          },
          metadata: { regulation: 'EU AI Act' },
        },
        {
          id: 'bias_assessment',
          name: 'Bias Assessment Required',
          description: 'Models affecting protected groups must have bias assessment',
          category: 'ethics',
          severity: 'error',
          condition: {
            type: 'custom',
            field: 'model.metadata.fairness.assessed',
            operator: 'eq',
            value: true,
          },
          action: {
            type: 'warn',
            parameters: { message: 'Bias assessment not completed for this model' },
          },
          metadata: {},
        },
      ],
      created_by: 'system',
      created_at: new Date(),
      updated_at: new Date(),
      is_active: true,
    };

    this.policies.set(preDeploymentPolicy.id, preDeploymentPolicy);
    this.policies.set(productionPolicy.id, productionPolicy);
    this.policies.set(compliancePolicy.id, compliancePolicy);
  }

  private registerDefaultFrameworks(): void {
    // EU AI Act
    this.complianceFrameworks.set('eu-ai-act', {
      id: 'eu-ai-act',
      name: 'EU AI Act',
      version: '2024',
      description: 'European Union Artificial Intelligence Act compliance',
      organization_id: '',
      is_active: true,
      requirements: [
        {
          id: 'risk_classification',
          framework_id: 'eu-ai-act',
          code: 'ART-6',
          title: 'Risk Classification',
          description: 'Classify AI system as unacceptable, high, limited, or minimal risk',
          category: 'classification',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'risk_assessment', description: 'Documented risk classification with justification', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
        {
          id: 'data_governance',
          framework_id: 'eu-ai-act',
          code: 'ART-10',
          title: 'Data Governance',
          description: 'Training, validation, and testing data must meet quality criteria',
          category: 'data',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'data_quality_report', description: 'Data quality assessment report', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
        {
          id: 'technical_documentation',
          framework_id: 'eu-ai-act',
          code: 'ART-11',
          title: 'Technical Documentation',
          description: 'Maintain up-to-date technical documentation',
          category: 'documentation',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'technical_docs', description: 'Complete technical documentation', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
        {
          id: 'record_keeping',
          framework_id: 'eu-ai-act',
          code: 'ART-12',
          title: 'Record Keeping',
          description: 'Automatic logging of events for traceability',
          category: 'audit',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'audit_logs', description: 'Automated audit trail', frequency: 'continuous', retention_period_days: 2555 },
          ],
        },
        {
          id: 'transparency',
          framework_id: 'eu-ai-act',
          code: 'ART-13',
          title: 'Transparency and Information Provision',
          description: 'Provide instructions for use and system capabilities',
          category: 'transparency',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'user_guide', description: 'User instructions and system documentation', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
        {
          id: 'human_oversight',
          framework_id: 'eu-ai-act',
          code: 'ART-14',
          title: 'Human Oversight',
          description: 'High-risk AI systems must allow human oversight',
          category: 'oversight',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'oversight_design', description: 'Human oversight mechanism design', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
      ],
    });

    // GDPR
    this.complianceFrameworks.set('gdpr', {
      id: 'gdpr',
      name: 'GDPR',
      version: '2016/679',
      description: 'General Data Protection Regulation compliance',
      organization_id: '',
      is_active: true,
      requirements: [
        {
          id: 'lawful_basis',
          framework_id: 'gdpr',
          code: 'ART-6',
          title: 'Lawful Basis for Processing',
          description: 'Identify and document lawful basis for personal data processing',
          category: 'legal_basis',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'legal_basis_assessment', description: 'Documented lawful basis', frequency: 'per_model', retention_period_days: 2555 },
          ],
        },
        {
          id: 'data_minimization',
          framework_id: 'gdpr',
          code: 'ART-5',
          title: 'Data Minimization',
          description: 'Process only data necessary for the purpose',
          category: 'data_minimization',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'data_inventory', description: 'Data inventory and necessity assessment', frequency: 'per_version', retention_period_days: 2555 },
          ],
        },
        {
          id: 'dpia',
          framework_id: 'gdpr',
          code: 'ART-35',
          title: 'Data Protection Impact Assessment',
          description: 'Conduct DPIA for high-risk processing',
          category: 'assessment',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'dpia_report', description: 'Completed DPIA report', frequency: 'per_model', retention_period_days: 2555 },
          ],
        },
        {
          id: 'rights_compliance',
          framework_id: 'gdpr',
          code: 'ART-12-22',
          title: 'Data Subject Rights',
          description: 'Implement mechanisms for data subject rights',
          category: 'rights',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'rights_implementation', description: 'Technical implementation of rights', frequency: 'per_model', retention_period_days: 2555 },
          ],
        },
      ],
    });

    // ISO 42001
    this.complianceFrameworks.set('iso-42001', {
      id: 'iso-42001',
      name: 'ISO/IEC 42001',
      version: '2023',
      description: 'AI Management System standard',
      organization_id: '',
      is_active: true,
      requirements: [
        {
          id: 'ai_policy',
          framework_id: 'iso-42001',
          code: '4.2',
          title: 'AI Policy',
          description: 'Establish AI policy aligned with organizational objectives',
          category: 'policy',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'policy_document', description: 'Documented AI policy', frequency: 'annually', retention_period_days: 2555 },
          ],
        },
        {
          id: 'risk_management',
          framework_id: 'iso-42001',
          code: '6.1',
          title: 'AI Risk Management',
          description: 'Systematic approach to AI risk assessment and treatment',
          category: 'risk',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'risk_register', description: 'AI risk register with treatments', frequency: 'per_model', retention_period_days: 2555 },
          ],
        },
        {
          id: 'lifecycle_management',
          framework_id: 'iso-42001',
          code: '8.1',
          title: 'AI System Lifecycle Management',
          description: 'Manage AI system from design to decommissioning',
          category: 'lifecycle',
          mandatory: true,
          validation_rules: [],
          evidence_requirements: [
            { type: 'lifecycle_plan', description: 'Lifecycle management plan', frequency: 'per_model', retention_period_days: 2555 },
          ],
        },
      ],
    });
  }

  // ==================== Policy Management ====================

  async createPolicy(policy: Omit<GovernancePolicy, 'id' | 'created_at' | 'updated_at'>): Promise<GovernancePolicy> {
    const id = `policy_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newPolicy: GovernancePolicy = {
      ...policy,
      id,
      created_at: new Date(),
      updated_at: new Date(),
    };
    this.policies.set(id, newPolicy);
    return newPolicy;
  }

  async getPolicy(policyId: string): Promise<GovernancePolicy | undefined> {
    return this.policies.get(policyId);
  }

  async listPolicies(organizationId: string, activeOnly = true): Promise<GovernancePolicy[]> {
    return Array.from(this.policies.values()).filter(p =>
      (p.organization_id === organizationId || p.organization_id === '') &&
      (!activeOnly || p.is_active)
    );
  }

  async updatePolicy(policyId: string, updates: Partial<GovernancePolicy>): Promise<GovernancePolicy> {
    const policy = this.policies.get(policyId);
    if (!policy) {
      throw new Error('Policy not found');
    }
    const updated = { ...policy, ...updates, updated_at: new Date() };
    this.policies.set(policyId, updated);
    return updated;
  }

  // ==================== Governance Checks ====================

  async runGovernanceChecks(
    modelId: string,
    versionId?: string,
    deploymentId?: string,
    policyIds?: string[],
    userId = 'system'
  ): Promise<GovernanceCheck[]> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId } });
    const version = versionId ? await this.versionRepo.findOneOrFail({ where: { id: versionId } }) : null;
    const deployment = deploymentId ? await this.deploymentRepo.findOneOrFail({ where: { id: deploymentId } }) : null;

    const policies = policyIds
      ? policyIds.map(id => this.policies.get(id)).filter((p): p is GovernancePolicy => p !== undefined && p.is_active)
      : Array.from(this.policies.values()).filter(p => p.is_active && this.policyApplies(p, model, version, deployment));

    const checks: GovernanceCheck[] = [];

    for (const policy of policies) {
      for (const rule of policy.rules) {
        const check = await this.evaluateRule(policy, rule, model, version, deployment, userId);
        checks.push(check);

        // Take action if needed
        if (check.status === 'failed' && policy.enforcement_mode === 'blocking') {
          await this.executeAction(rule.action, model, version, deployment, check);
        } else if (check.status === 'failed' && policy.enforcement_mode === 'advisory') {
          await this.executeAction(rule.action, model, version, deployment, check);
        }
      }
    }

    // Cache results
    const cacheKey = `${modelId}_${versionId || 'latest'}_${deploymentId || 'none'}`;
    this.checkCache.set(cacheKey, checks);

    return checks;
  }

  private policyApplies(
    policy: GovernancePolicy,
    model: ModelEntity,
    version: ModelVersionEntity | null,
    deployment: ModelDeploymentEntity | null
  ): boolean {
    const scope = policy.applies_to;

    if (scope.model_types?.length && !scope.model_types.includes(model.type)) return false;
    if (scope.frameworks?.length && !scope.frameworks.includes(model.framework)) return false;
    if (scope.tags?.length && !scope.tags.some(t => model.tags?.includes(t))) return false;
    if (scope.exclude_tags?.length && scope.exclude_tags.some(t => model.tags?.includes(t))) return false;
    if (deployment && scope.environments?.length) {
      const envTag = deployment.tags?.find(t => ['development', 'staging', 'production'].includes(t));
      if (envTag && !scope.environments.includes(envTag)) return false;
    }

    return true;
  }

  private async evaluateRule(
    policy: GovernancePolicy,
    rule: GovernanceRule,
    model: ModelEntity,
    version: ModelVersionEntity | null,
    deployment: ModelDeploymentEntity | null,
    userId: string
  ): Promise<GovernanceCheck> {
    let status: GovernanceCheck['status'] = 'passed';
    let message = 'Check passed';
    const details: Record<string, any> = {};
    const evidence: GovernanceEvidence[] = [];

    try {
      const result = await this.evaluateCondition(rule.condition, model, version, deployment);

      if (!result.passed) {
        status = rule.severity === 'critical' || rule.severity === 'error' ? 'failed' : 'warning';
        message = result.message || `Rule ${rule.name} failed`;
        details.expected = result.expected;
        details.actual = result.actual;
      }

      if (result.evidence) {
        evidence.push(...result.evidence);
      }
    } catch (error) {
      status = 'error';
      message = `Rule evaluation error: ${error.message}`;
      details.error = error.message;
    }

    return {
      id: `check_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      policy_id: policy.id,
      rule_id: rule.id,
      model_id: model.id,
      version_id: version?.id,
      deployment_id: deployment?.id,
      status,
      message,
      details,
      evidence,
      checked_at: new Date(),
      checked_by: userId,
    };
  }

  private async evaluateCondition(
    condition: GovernanceCondition,
    model: ModelEntity,
    version: ModelVersionEntity | null,
    deployment: ModelDeploymentEntity | null
  ): Promise<{ passed: boolean; message?: string; expected?: any; actual?: any; evidence?: GovernanceEvidence[] }> {
    let actualValue: any;

    switch (condition.type) {
      case 'status_check': {
        if (condition.field === 'version.status') {
          actualValue = version?.status;
        } else if (condition.field === 'model.status') {
          actualValue = model.status;
        } else if (condition.field === 'deployment.status') {
          actualValue = deployment?.status;
        }
        break;
      }
      case 'metric_threshold': {
        if (condition.field.startsWith('version.evaluation_results')) {
          const path = condition.field.replace('version.evaluation_results.', '');
          actualValue = this.getNestedValue(version?.evaluation_results, path);
        } else if (condition.field.startsWith('metrics.')) {
          // Query latest metric
          const metricName = condition.field.replace('metrics.', '');
          const latestMetric = await this.metricsRepo.findOne({
            where: { model_id: model.id, metric_name: metricName, deployment_id: deployment?.id },
            order: { timestamp: 'DESC' },
          });
          actualValue = latestMetric ? Number(latestMetric.value) : null;
        }
        break;
      }
      case 'tag_check': {
        if (condition.field === 'model.tags') {
          actualValue = model.tags || [];
        } else if (condition.field === 'deployment.tags') {
          actualValue = deployment?.tags || [];
        }
        break;
      }
      case 'age_check': {
        if (condition.field === 'version.completed_at') {
          actualValue = version?.completed_at ? new Date().getTime() - version.completed_at.getTime() : null;
        }
        break;
      }
      case 'custom': {
        actualValue = this.getNestedValue({ model, version, deployment }, condition.field);
        break;
      }
    }

    const passed = this.compareValues(actualValue, condition.operator, condition.value);
    const timeWindow = condition.time_window ? ` (${condition.time_window})` : '';

    return {
      passed,
      message: passed ? undefined : `${condition.field} ${condition.operator} ${condition.value} failed${timeWindow}. Actual: ${actualValue}`,
      expected: condition.value,
      actual: actualValue,
      evidence: actualValue !== null ? [{
        type: 'metric',
        reference: condition.field,
        description: `Value used for ${condition.field} check`,
        data: { value: actualValue, condition },
      }] : [],
    };
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private compareValues(actual: any, operator: string, expected: any): boolean {
    if (actual === null || actual === undefined) return false;

    switch (operator) {
      case 'eq': return actual === expected;
      case 'neq': return actual !== expected;
      case 'gt': return actual > expected;
      case 'gte': return actual >= expected;
      case 'lt': return actual < expected;
      case 'lte': return actual <= expected;
      case 'in': return Array.isArray(expected) && expected.includes(actual);
      case 'nin': return Array.isArray(expected) && !expected.includes(actual);
      case 'contains': return Array.isArray(actual) && actual.includes(expected);
      case 'regex': return new RegExp(expected).test(actual);
      default: return false;
    }
  }

  private async executeAction(
    action: GovernanceAction,
    model: ModelEntity,
    version: ModelVersionEntity | null,
    deployment: ModelDeploymentEntity | null,
    check: GovernanceCheck
  ): Promise<void> {
    switch (action.type) {
      case 'block': {
        // In production, would throw exception or prevent operation
        this.logger.error(`BLOCKED: ${action.parameters.message} for model ${model.id}`);
        break;
      }
      case 'warn': {
        this.logger.warn(`WARNING: ${action.parameters.message} for model ${model.id}`);
        break;
      }
      case 'notify': {
        await this.notificationsService.sendNotification({
          organization_id: model.organization_id,
          type: action.parameters.template || 'governance_alert',
          title: `Governance Alert: ${model.name}`,
          message: check.message,
          resource_type: 'ai_model',
          resource_id: model.id,
          action_data: {
            channels: action.notification_channels || ['email'],
            model_id: model.id,
            model_name: model.name,
            check: check.message,
          },
        });
        break;
      }
      case 'require_approval': {
        // Would create approval request
        this.logger.log(`APPROVAL REQUIRED: ${action.parameters.message} for model ${model.id}, approvers: ${action.parameters.approvers?.join(', ')}`);
        break;
      }
      case 'quarantine': {
        if (deployment) {
          deployment.status = DeploymentStatus.STOPPED;
          await this.deploymentRepo.save(deployment);
        }
        break;
      }
      case 'archive': {
        model.status = ModelStatus.ARCHIVED;
        await this.modelRepo.save(model);
        break;
      }
    }
  }

  // ==================== Model Cards ====================

  async generateModelCard(
    modelId: string,
    versionId: string,
    userId: string,
    format: ModelCard['format'] = 'markdown'
  ): Promise<ModelCard> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId }, relations: ['organization'] });
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId, model_id: modelId } });

    const sections: ModelCardSection[] = [
      {
        id: 'overview',
        title: 'Model Overview',
        content: {
          name: model.name,
          version: version.version,
          type: model.type,
          framework: model.framework,
          framework_version: model.framework_version,
          description: model.description,
          created_at: model.created_at,
          updated_at: model.updated_at,
        },
        order: 1,
        required: true,
      },
      {
        id: 'intended_use',
        title: 'Intended Use',
        content: {
          primary_use: model.metadata?.intended_use?.primary || 'Not specified',
          out_of_scope: model.metadata?.intended_use?.out_of_scope || [],
          limitations: model.metadata?.intended_use?.limitations || [],
        },
        order: 2,
        required: true,
      },
      {
        id: 'training_data',
        title: 'Training Data',
        content: {
          datasets: version.data_lineage?.dataset_ids || [],
          preprocessing: version.data_lineage?.preprocessing_steps || [],
          feature_engineering: version.data_lineage?.feature_engineering || [],
          data_quality: version.data_lineage?.data_quality_checks || {},
        },
        order: 3,
        required: true,
      },
      {
        id: 'hyperparameters',
        title: 'Hyperparameters',
        content: version.hyperparameters || {},
        order: 4,
        required: true,
      },
      {
        id: 'training_config',
        title: 'Training Configuration',
        content: version.training_config || {},
        order: 5,
        required: true,
      },
      {
        id: 'evaluation_results',
        title: 'Evaluation Results',
        content: {
          metrics: version.evaluation_results?.metrics || {},
          confusion_matrix: version.evaluation_results?.confusion_matrix,
          feature_importance: version.evaluation_results?.feature_importance,
          fairness_metrics: version.evaluation_results?.fairness_metrics,
          bias_metrics: version.evaluation_results?.bias_metrics,
          robustness_metrics: version.evaluation_results?.robustness_metrics,
        },
        order: 6,
        required: true,
      },
      {
        id: 'performance',
        title: 'Performance Characteristics',
        content: {
          latency: model.metadata?.resource_requirements?.latency,
          throughput: model.metadata?.resource_requirements?.throughput,
          resource_requirements: model.metadata?.resource_requirements,
        },
        order: 7,
        required: false,
      },
      {
        id: 'explainability',
        title: 'Explainability',
        content: {
          supported: model.metadata?.explainability?.supported || false,
          methods: model.metadata?.explainability?.methods || [],
        },
        order: 8,
        required: false,
      },
      {
        id: 'fairness_bias',
        title: 'Fairness and Bias',
        content: {
          assessed: model.metadata?.fairness?.assessed || false,
          metrics: model.metadata?.fairness?.metrics || {},
          bias_mitigation: model.metadata?.bias_mitigation || {},
        },
        order: 9,
        required: false,
      },
      {
        id: 'governance',
        title: 'Governance and Compliance',
        content: {
          approval_required: model.governance?.approval_required,
          compliance_checks: model.governance?.compliance_checks,
          risk_level: model.governance?.risk_level,
          data_classification: model.governance?.data_classification,
        },
        order: 10,
        required: true,
      },
      {
        id: 'deployment',
        title: 'Deployment Information',
        content: {
          environments: [],
          monitoring: {},
          security: {},
        },
        order: 11,
        required: false,
      },
      {
        id: 'monitoring_maintenance',
        title: 'Monitoring and Maintenance',
        content: {
          monitoring_plan: model.metadata?.monitoring_plan,
          retraining_schedule: model.metadata?.retraining_schedule,
          drift_detection: model.metadata?.drift_detection,
        },
        order: 12,
        required: false,
      },
      {
        id: 'ethical_considerations',
        title: 'Ethical Considerations',
        content: {
          societal_impact: model.metadata?.ethical?.societal_impact,
          misuse_potential: model.metadata?.ethical?.misuse_potential,
          mitigation_measures: model.metadata?.ethical?.mitigation_measures,
        },
        order: 13,
        required: false,
      },
    ];

    // Filter out empty optional sections
    const filteredSections = sections.filter(s => s.required || Object.keys(s.content).some(k => s.content[k] != null));

    const modelCard: ModelCard = {
      model_id: modelId,
      version_id: versionId,
      generated_at: new Date(),
      generated_by: userId,
      sections: filteredSections,
      format,
    };

    return modelCard;
  }

  async exportModelCard(modelCard: ModelCard): Promise<string> {
    switch (modelCard.format) {
      case 'markdown':
        return this.exportMarkdown(modelCard);
      case 'html':
        return this.exportHtml(modelCard);
      case 'json':
        return JSON.stringify(modelCard, null, 2);
      case 'pdf':
        // Would use a PDF generation library
        return 'PDF export not implemented';
      default:
        return this.exportMarkdown(modelCard);
    }
  }

  private exportMarkdown(card: ModelCard): string {
    let md = `# Model Card: ${card.sections[0]?.content?.name || 'Unknown'}\n\n`;
    md += `**Version:** ${card.sections[0]?.content?.version || 'Unknown'}  \n`;
    md += `**Generated:** ${card.generated_at.toISOString()}  \n`;
    md += `**Generated by:** ${card.generated_by}  \n\n`;

    for (const section of card.sections) {
      md += `## ${section.title}\n\n`;
      md += this.objectToMarkdown(section.content);
      md += '\n\n';
    }

    return md;
  }

  private objectToMarkdown(obj: any, indent = 0): string {
    const prefix = '  '.repeat(indent);
    if (obj === null || obj === undefined) return '';
    if (Array.isArray(obj)) {
      return obj.map(item => `${prefix}- ${this.objectToMarkdown(item, indent + 1)}`).join('\n');
    }
    if (typeof obj === 'object') {
      return Object.entries(obj)
        .filter(([, v]) => v != null)
        .map(([k, v]) => `${prefix}**${k}:** ${typeof v === 'object' ? '' : v}\n${typeof v === 'object' ? this.objectToMarkdown(v, indent + 1) : ''}`)
        .join('\n');
    }
    return String(obj);
  }

  private exportHtml(card: ModelCard): string {
    let html = `<!DOCTYPE html><html><head><title>Model Card</title><style>
      body { font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
      h1 { color: #333; } h2 { color: #666; border-bottom: 1px solid #eee; padding-bottom: 10px; }
      pre { background: #f5f5f5; padding: 10px; border-radius: 4px; overflow-x: auto; }
      table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
      th { background: #f5f5f5; }
    </style></head><body>`;

    html += `<h1>Model Card: ${card.sections[0]?.content?.name || 'Unknown'}</h1>`;
    html += `<p><strong>Version:</strong> ${card.sections[0]?.content?.version || 'Unknown'}<br>`;
    html += `<strong>Generated:</strong> ${card.generated_at.toISOString()}<br>`;
    html += `<strong>Generated by:</strong> ${card.generated_by}</p>`;

    for (const section of card.sections) {
      html += `<h2>${section.title}</h2>`;
      html += this.objectToHtml(section.content);
    }

    html += '</body></html>';
    return html;
  }

  private objectToHtml(obj: any): string {
    if (obj === null || obj === undefined) return '';
    if (Array.isArray(obj)) {
      return `<ul>${obj.map(item => `<li>${this.objectToHtml(item)}</li>`).join('')}</ul>`;
    }
    if (typeof obj === 'object') {
      const entries = Object.entries(obj).filter(([, v]) => v != null);
      if (entries.length === 0) return '';
      return `<table><tbody>${entries.map(([k, v]) => `<tr><th>${k}</th><td>${typeof v === 'object' ? this.objectToHtml(v) : v}</td></tr>`).join('')}</tbody></table>`;
    }
    return String(obj);
  }

  // ==================== Audit Trail ====================

  async logAuditEntry(entry: Omit<AuditTrailEntry, 'id' | 'timestamp'>): Promise<AuditTrailEntry> {
    const auditEntry: AuditTrailEntry = {
      ...entry,
      id: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
    };

    // In production, would store in audit log table
    this.logger.log(`Audit: ${auditEntry.event_type} - ${auditEntry.action} on ${auditEntry.model_id}`);

    return auditEntry;
  }

  async getAuditTrail(
    modelId: string,
    filters: { version_id?: string; deployment_id?: string; event_type?: string; from?: Date; to?: Date; limit?: number } = {}
  ): Promise<AuditTrailEntry[]> {
    // In production, would query audit log table
    // For now, return mock data
    return [];
  }

  // ==================== Risk Assessment ====================

  async createRiskAssessment(
    modelId: string,
    versionId: string,
    userId: string,
    riskFactors: Omit<RiskFactor, 'id' | 'risk_score'>[],
    mitigations: Omit<Mitigation, 'risk_factor_id'>[]
  ): Promise<RiskAssessment> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId } });
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId, model_id: modelId } });

    const factorsWithScores = riskFactors.map((rf, index) => ({
      ...rf,
      id: `rf_${index + 1}`,
      risk_score: this.calculateRiskScore(rf.likelihood, rf.impact),
    }));

    const mitigationMap = new Map(mitigations.map((m, i) => [factorsWithScores[i]?.id, m]));
    const mitigationsWithIds = factorsWithScores.map(f => ({
      ...mitigationMap.get(f.id),
      risk_factor_id: f.id,
    })).filter(m => m !== undefined);

    const overallRisk = this.calculateOverallRisk(factorsWithScores);
    const residualRisk = this.calculateResidualRisk(factorsWithScores, mitigationsWithIds);

    const assessment: RiskAssessment = {
      model_id: modelId,
      version_id: versionId,
      assessed_at: new Date(),
      assessed_by: userId,
      overall_risk: overallRisk,
      risk_factors: factorsWithScores,
      mitigations: mitigationsWithIds,
      residual_risk: residualRisk,
      review_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
    };

    await this.auditService.log({
      organization_id: model.organization_id,
      userId,
      action: 'risk_assessment_created',
      resource_type: 'ai_model',
      resource_id: modelId,
      metadata: { version_id: versionId, overall_risk: overallRisk },
    });

    return assessment;
  }

  private calculateRiskScore(likelihood: RiskFactor['likelihood'], impact: RiskFactor['impact']): number {
    const likelihoodMap = { rare: 1, unlikely: 2, possible: 3, likely: 4, almost_certain: 5 };
    const impactMap = { negligible: 1, minor: 2, moderate: 3, major: 4, severe: 5 };
    return likelihoodMap[likelihood] * impactMap[impact];
  }

  private calculateOverallRisk(factors: RiskFactor[]): RiskAssessment['overall_risk'] {
    const maxScore = Math.max(...factors.map(f => f.risk_score));
    if (maxScore >= 20) return 'critical';
    if (maxScore >= 12) return 'high';
    if (maxScore >= 6) return 'medium';
    return 'low';
  }

  private calculateResidualRisk(factors: RiskFactor[], mitigations: Mitigation[]): RiskAssessment['residual_risk'] {
    // Simplified: reduce score based on mitigation effectiveness
    let maxResidual = 0;
    for (const factor of factors) {
      const mitigation = mitigations.find(m => m.risk_factor_id === factor.id);
      let reduction = 0;
      if (mitigation?.status === 'effective') reduction = 0.7;
      else if (mitigation?.status === 'verified') reduction = 0.5;
      else if (mitigation?.status === 'implemented') reduction = 0.3;
      else if (mitigation?.status === 'planned') reduction = 0.1;

      const residualScore = factor.risk_score * (1 - reduction);
      maxResidual = Math.max(maxResidual, residualScore);
    }

    if (maxResidual >= 20) return 'critical';
    if (maxResidual >= 12) return 'high';
    if (maxResidual >= 6) return 'medium';
    return 'low';
  }

  // ==================== Compliance ====================

  async assessCompliance(
    modelId: string,
    versionId: string,
    frameworkId: string
  ): Promise<{ framework: ComplianceFramework; requirements: Array<{ requirement: ComplianceRequirement; status: 'compliant' | 'non_compliant' | 'partial' | 'not_assessed'; evidence: string[] }>; overall_status: 'compliant' | 'non_compliant' | 'partial' }> {
    const framework = this.complianceFrameworks.get(frameworkId);
    if (!framework) {
      throw new Error('Compliance framework not found');
    }

    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId } });
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId, model_id: modelId } });

    const results = [];
    for (const req of framework.requirements) {
      // In production, would check evidence and validation rules
      const status = this.assessRequirement(req, model, version);
      results.push({ requirement: req, status, evidence: [] });
    }

    const nonCompliant = results.filter(r => r.status === 'non_compliant').length;
    const partial = results.filter(r => r.status === 'partial').length;

    let overallStatus: 'compliant' | 'non_compliant' | 'partial' = 'compliant';
    if (nonCompliant > 0) overallStatus = 'non_compliant';
    else if (partial > 0) overallStatus = 'partial';

    return { framework, requirements: results, overall_status: overallStatus };
  }

  private assessRequirement(
    req: ComplianceRequirement,
    model: ModelEntity,
    version: ModelVersionEntity
  ): 'compliant' | 'non_compliant' | 'partial' | 'not_assessed' {
    // Check if evidence exists in model/version metadata
    const evidenceKey = `compliance_evidence_${req.id}`;
    const hasEvidence = !!model.metadata?.[evidenceKey] || !!version.metadata?.[evidenceKey];

    if (!hasEvidence) return req.mandatory ? 'non_compliant' : 'not_assessed';

    // In production, would validate evidence quality
    return 'compliant';
  }

  // ==================== Scheduled Tasks ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runScheduledGovernanceChecks(): Promise<void> {
    this.logger.log('Running scheduled governance checks');

    // Get all production models
    const models = await this.modelRepo.find({
      where: { status: ModelStatus.PRODUCTION },
    });

    for (const model of models) {
      try {
        await this.runGovernanceChecks(model.id);
      } catch (error) {
        this.logger.error(`Governance check failed for model ${model.id}`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async checkStaleModels(): Promise<void> {
    this.logger.log('Checking for stale models');

    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const staleModels = await this.modelRepo
      .createQueryBuilder('m')
      .innerJoin('m.versions', 'v')
      .where('m.status = :status', { status: ModelStatus.PRODUCTION })
      .andWhere('v.completed_at < :cutoff', { cutoff })
      .andWhere('v.status = :vstatus', { vstatus: ModelVersionStatus.VALIDATED })
      .getMany();

    for (const model of staleModels) {
      await this.notificationsService.sendNotification({
        organization_id: model.organization_id,
        type: 'stale_model_warning',
        title: `Stale Model Warning: ${model.name}`,
        message: `Model ${model.name} has not been retrained within the policy period.`,
        resource_type: 'ai_model',
        resource_id: model.id,
        action_data: { channels: ['email'], model_id: model.id, model_name: model.name },
      });
    }
  }
}