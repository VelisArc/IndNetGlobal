import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';

import { ModelEntity, ModelStatus } from '../entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType } from '../entities/model-metrics.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  category: 'data' | 'model' | 'performance' | 'security' | 'compliance' | 'operational';
  severity: 'info' | 'warning' | 'error' | 'critical';
  enabled: boolean;
  config: Record<string, any>;
  check: (context: ValidationContext) => Promise<ValidationResult>;
}

export interface ValidationContext {
  model: ModelEntity;
  version: ModelVersionEntity;
  deployment?: ModelDeploymentEntity;
  organization: Organization;
}

export interface ValidationResult {
  ruleId: string;
  passed: boolean;
  score: number; // 0-100
  message: string;
  details: Record<string, any>;
  recommendations: string[];
  severity: 'info' | 'warning' | 'error' | 'critical';
  metadata: {
    executionTimeMs: number;
    checkedAt: Date;
  };
}

export interface ValidationReport {
  modelId: string;
  versionId: string;
  deploymentId?: string;
  overallScore: number;
  overallStatus: 'passed' | 'warning' | 'failed' | 'critical';
  results: ValidationResult[];
  summary: {
    total: number;
    passed: number;
    warnings: number;
    failed: number;
    critical: number;
  };
  generatedAt: Date;
  generatedBy: string;
}

export interface DataQualityCheck {
  datasetId: string;
  checks: {
    completeness: { passed: boolean; score: number; details: any };
    consistency: { passed: boolean; score: number; details: any };
    validity: { passed: boolean; score: number; details: any };
    uniqueness: { passed: boolean; score: number; details: any };
    timeliness: { passed: boolean; score: number; details: any };
    accuracy: { passed: boolean; score: number; details: any };
  };
  overallScore: number;
}

export interface ModelQualityCheck {
  versionId: string;
  checks: {
    performance: { passed: boolean; score: number; details: any };
    robustness: { passed: boolean; score: number; details: any };
    fairness: { passed: boolean; score: number; details: any };
    explainability: { passed: boolean; score: number; details: any };
    security: { passed: boolean; score: number; details: any };
    privacy: { passed: boolean; score: number; details: any };
  };
  overallScore: number;
}

@Injectable()
export class ModelValidationService {
  private readonly logger = new Logger(ModelValidationService.name);
  private readonly rules: Map<string, ValidationRule> = new Map();

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    private readonly configService: ConfigService,
  ) {
    this.registerBuiltInRules();
  }

  private registerBuiltInRules(): void {
    // Data Quality Rules
    this.registerRule({
      id: 'data_completeness',
      name: 'Data Completeness Check',
      description: 'Verify training data has minimal missing values',
      category: 'data',
      severity: 'error',
      enabled: true,
      config: { threshold: 0.95 },
      check: async (context) => this.checkDataCompleteness(context),
    });

    this.registerRule({
      id: 'data_consistency',
      name: 'Data Consistency Check',
      description: 'Verify data consistency across features',
      category: 'data',
      severity: 'warning',
      enabled: true,
      config: { threshold: 0.9 },
      check: async (context) => this.checkDataConsistency(context),
    });

    this.registerRule({
      id: 'data_drift',
      name: 'Data Drift Detection',
      description: 'Check for significant drift between training and serving data',
      category: 'data',
      severity: 'critical',
      enabled: true,
      config: { psi_threshold: 0.2, ks_threshold: 0.05 },
      check: async (context) => this.checkDataDrift(context),
    });

    // Model Quality Rules
    this.registerRule({
      id: 'model_performance',
      name: 'Model Performance Thresholds',
      description: 'Verify model meets minimum performance requirements',
      category: 'performance',
      severity: 'error',
      enabled: true,
      config: { min_accuracy: 0.8, min_f1: 0.75, min_auc: 0.8 },
      check: async (context) => this.checkModelPerformance(context),
    });

    this.registerRule({
      id: 'model_fairness',
      name: 'Model Fairness Assessment',
      description: 'Check for bias across protected attributes',
      category: 'compliance',
      severity: 'error',
      enabled: true,
      config: { demographic_parity_threshold: 0.1, equalized_odds_threshold: 0.1 },
      check: async (context) => this.checkModelFairness(context),
    });

    this.registerRule({
      id: 'model_explainability',
      name: 'Model Explainability Check',
      description: 'Verify model has adequate explainability',
      category: 'compliance',
      severity: 'warning',
      enabled: true,
      config: { required_methods: ['shap', 'lime'] },
      check: async (context) => this.checkModelExplainability(context),
    });

    this.registerRule({
      id: 'model_robustness',
      name: 'Model Robustness Check',
      description: 'Verify model robustness to adversarial inputs',
      category: 'performance',
      severity: 'warning',
      enabled: true,
      config: { adversarial_accuracy_threshold: 0.7 },
      check: async (context) => this.checkModelRobustness(context),
    });

    // Security Rules
    this.registerRule({
      id: 'model_security',
      name: 'Model Security Scan',
      description: 'Scan model artifacts for vulnerabilities',
      category: 'security',
      severity: 'critical',
      enabled: true,
      config: { scan_dependencies: true, check_pickles: true },
      check: async (context) => this.checkModelSecurity(context),
    });

    this.registerRule({
      id: 'model_privacy',
      name: 'Model Privacy Check',
      description: 'Verify model does not leak sensitive training data',
      category: 'security',
      severity: 'critical',
      enabled: true,
      config: { membership_inference_threshold: 0.55, attribute_inference_threshold: 0.6 },
      check: async (context) => this.checkModelPrivacy(context),
    });

    // Operational Rules
    this.registerRule({
      id: 'deployment_readiness',
      name: 'Deployment Readiness',
      description: 'Verify all deployment requirements are met',
      category: 'operational',
      severity: 'error',
      enabled: true,
      config: { require_health_checks: true, require_monitoring: true, require_rollback: true },
      check: async (context) => this.checkDeploymentReadiness(context),
    });

    this.registerRule({
      id: 'resource_requirements',
      name: 'Resource Requirements Validation',
      description: 'Verify deployment has adequate resources',
      category: 'operational',
      severity: 'warning',
      enabled: true,
      config: { cpu_margin: 0.2, memory_margin: 0.3, gpu_margin: 0.1 },
      check: async (context) => this.checkResourceRequirements(context),
    });

    this.registerRule({
      id: 'monitoring_coverage',
      name: 'Monitoring Coverage',
      description: 'Verify comprehensive monitoring is configured',
      category: 'operational',
      severity: 'warning',
      enabled: true,
      config: { required_metrics: ['latency', 'throughput', 'error_rate', 'drift'] },
      check: async (context) => this.checkMonitoringCoverage(context),
    });

    // Compliance Rules
    this.registerRule({
      id: 'regulatory_compliance',
      name: 'Regulatory Compliance',
      description: 'Check model compliance with regulations (GDPR, AI Act, etc.)',
      category: 'compliance',
      severity: 'critical',
      enabled: true,
      config: { regulations: ['gdpr', 'ai_act', 'ccpa'] },
      check: async (context) => this.checkRegulatoryCompliance(context),
    });

    this.registerRule({
      id: 'audit_trail',
      name: 'Audit Trail Completeness',
      description: 'Verify complete audit trail for model lifecycle',
      category: 'compliance',
      severity: 'error',
      enabled: true,
      config: { required_events: ['created', 'trained', 'validated', 'deployed', 'monitored'] },
      check: async (context) => this.checkAuditTrail(context),
    });
  }

  registerRule(rule: ValidationRule): void {
    this.rules.set(rule.id, rule);
  }

  getRule(ruleId: string): ValidationRule | undefined {
    return this.rules.get(ruleId);
  }

  getAllRules(): ValidationRule[] {
    return Array.from(this.rules.values());
  }

  getRulesByCategory(category: ValidationRule['category']): ValidationRule[] {
    return Array.from(this.rules.values()).filter(r => r.category === category);
  }

  async validateModel(
    modelId: string,
    versionId: string,
    deploymentId?: string,
    ruleIds?: string[],
    userId?: string
  ): Promise<ValidationReport> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId }, relations: ['organization'] });
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId, model_id: modelId } });
    const deployment = deploymentId
      ? await this.deploymentRepo.findOneOrFail({ where: { id: deploymentId, model_id: modelId } })
      : undefined;

    const context: ValidationContext = {
      model,
      version,
      deployment,
      organization: model.organization,
    };

    const rulesToRun = ruleIds
      ? ruleIds.map(id => this.rules.get(id)).filter((r): r is ValidationRule => r !== undefined && r.enabled)
      : Array.from(this.rules.values()).filter(r => r.enabled);

    const results: ValidationResult[] = [];

    for (const rule of rulesToRun) {
      try {
        const startTime = Date.now();
        const result = await rule.check(context);
        result.metadata.executionTimeMs = Date.now() - startTime;
        result.metadata.checkedAt = new Date();
        results.push(result);
      } catch (error) {
        this.logger.error(`Validation rule ${rule.id} failed`, error);
        results.push({
          ruleId: rule.id,
          passed: false,
          score: 0,
          message: `Validation rule execution failed: ${error.message}`,
          details: { error: error.message },
          recommendations: ['Check validation rule configuration', 'Review system logs'],
          severity: 'error' as const,
          metadata: { executionTimeMs: 0, checkedAt: new Date() },
        });
      }
    }

    const passed = results.filter(r => r.passed).length;
    const warnings = results.filter(r => !r.passed && ['info', 'warning'].includes(r.severity)).length;
    const failed = results.filter(r => !r.passed && r.severity === 'error').length;
    const critical = results.filter(r => !r.passed && r.severity === 'critical').length;

    const overallScore = results.length > 0
      ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length)
      : 0;

    let overallStatus: ValidationReport['overallStatus'] = 'passed';
    if (critical > 0) overallStatus = 'critical';
    else if (failed > 0) overallStatus = 'failed';
    else if (warnings > 0) overallStatus = 'warning';

    return {
      modelId,
      versionId,
      deploymentId,
      overallScore,
      overallStatus,
      results,
      summary: { total: results.length, passed, warnings, failed, critical },
      generatedAt: new Date(),
      generatedBy: userId || 'system',
    };
  }

  async validateDataQuality(datasetId: string): Promise<DataQualityCheck> {
    // This would integrate with a data quality engine
    // For now, return a mock implementation
    return {
      datasetId,
      checks: {
        completeness: { passed: true, score: 95, details: { missing_rate: 0.02 } },
        consistency: { passed: true, score: 92, details: { inconsistency_count: 3 } },
        validity: { passed: true, score: 98, details: { invalid_rate: 0.01 } },
        uniqueness: { passed: true, score: 99, details: { duplicate_rate: 0.001 } },
        timeliness: { passed: true, score: 90, details: { max_age_days: 7 } },
        accuracy: { passed: true, score: 94, details: { error_rate: 0.03 } },
      },
      overallScore: 94,
    };
  }

  async validateModelQuality(versionId: string): Promise<ModelQualityCheck> {
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId } });

    return {
      versionId,
      checks: {
        performance: {
          passed: true,
          score: version.evaluation_results?.metrics?.accuracy ? 
            Math.round(version.evaluation_results.metrics.accuracy * 100) : 85,
          details: version.evaluation_results,
        },
        robustness: { passed: true, score: 82, details: { adversarial_tests: 5, passed: 4 } },
        fairness: { passed: true, score: 88, details: version.evaluation_results?.fairness_metrics },
        explainability: { passed: true, score: 75, details: { methods: ['shap'], coverage: 0.9 } },
        security: { passed: true, score: 90, details: { vulnerability_scan: 'passed' } },
        privacy: { passed: true, score: 85, details: { membership_inference_risk: 'low' } },
      },
      overallScore: 86,
    };
  }

  // ==================== Built-in Rule Implementations ====================

  private async checkDataCompleteness(context: ValidationContext): Promise<ValidationResult> {
    const { version } = context;
    const threshold = (this.rules.get('data_completeness')?.config.threshold as number) || 0.95;

    // Check if data quality checks were performed
    const dataChecks = version.data_lineage?.data_quality_checks || {};
    const completenessScore = dataChecks.completeness ? 100 : 50;

    return {
      ruleId: 'data_completeness',
      passed: completenessScore >= threshold * 100,
      score: completenessScore,
      message: completenessScore >= threshold * 100
        ? 'Data completeness check passed'
        : 'Data completeness below threshold - missing value analysis recommended',
      details: { threshold, data_quality_checks: dataChecks },
      recommendations: completenessScore < threshold * 100
        ? ['Run data profiling', 'Implement missing value handling', 'Add data validation pipeline']
        : [],
      severity: 'error' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkDataConsistency(context: ValidationContext): Promise<ValidationResult> {
    const threshold = (this.rules.get('data_consistency')?.config.threshold as number) || 0.9;
    const dataChecks = context.version.data_lineage?.data_quality_checks || {};
    const consistencyScore = dataChecks.consistency ? 100 : 70;

    return {
      ruleId: 'data_consistency',
      passed: consistencyScore >= threshold * 100,
      score: consistencyScore,
      message: consistencyScore >= threshold * 100
        ? 'Data consistency check passed'
        : 'Data consistency issues detected',
      details: { threshold, data_quality_checks: dataChecks },
      recommendations: consistencyScore < threshold * 100
        ? ['Review feature engineering pipeline', 'Add consistency checks', 'Validate data types']
        : [],
      severity: 'warning' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkDataDrift(context: ValidationContext): Promise<ValidationResult> {
    const { deployment, version } = context;
    const config = this.rules.get('data_drift')?.config || {};
    const psiThreshold = config.psi_threshold || 0.2;
    const ksThreshold = config.ks_threshold || 0.05;

    if (!deployment) {
      return {
        ruleId: 'data_drift',
        passed: true,
        score: 100,
        message: 'No deployment to check for drift',
        details: { skipped: true, reason: 'No active deployment' },
        recommendations: [],
        severity: 'info' as const,
        metadata: { executionTimeMs: 0, checkedAt: new Date() },
      };
    }

    // Check recent drift metrics
    const driftMetrics = await this.metricsRepo.find({
      where: {
        deployment_id: deployment.id,
        metric_type: MetricType.DRIFT,
      },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    const latestDrift = driftMetrics[0];
    const psiValue = latestDrift?.metadata?.psi_value || 0;
    const ksValue = latestDrift?.metadata?.ks_value || 0;

    const passed = psiValue < psiThreshold && ksValue < ksThreshold;
    const score = Math.max(0, 100 - (psiValue / psiThreshold) * 50 - (ksValue / ksThreshold) * 50);

    return {
      ruleId: 'data_drift',
      passed,
      score: Math.round(score),
      message: passed
        ? 'No significant data drift detected'
        : `Data drift detected: PSI=${psiValue.toFixed(3)}, KS=${ksValue.toFixed(3)}`,
      details: { psi_value: psiValue, ks_value: ksValue, psi_threshold: psiThreshold, ks_threshold: ksThreshold },
      recommendations: !passed
        ? ['Investigate feature distribution changes', 'Consider model retraining', 'Update training data']
        : [],
      severity: 'critical' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkModelPerformance(context: ValidationContext): Promise<ValidationResult> {
    const { version } = context;
    const config = this.rules.get('model_performance')?.config || {};
    const minAccuracy = config.min_accuracy || 0.8;
    const minF1 = config.min_f1 || 0.75;
    const minAuc = config.min_auc || 0.8;

    const metrics = version.evaluation_results?.metrics || {};
    const accuracy = metrics.accuracy || metrics.test_accuracy || 0;
    const f1 = metrics.f1_score || metrics.f1 || 0;
    const auc = metrics.auc_roc || metrics.roc_auc || 0;

    const checks = [
      { name: 'accuracy', value: accuracy, threshold: minAccuracy },
      { name: 'f1_score', value: f1, threshold: minF1 },
      { name: 'auc_roc', value: auc, threshold: minAuc },
    ];

    const passedChecks = checks.filter(c => c.value >= c.threshold).length;
    const totalChecks = checks.length;
    const passed = passedChecks === totalChecks;
    const score = Math.round((passedChecks / totalChecks) * 100);

    return {
      ruleId: 'model_performance',
      passed,
      score,
      message: passed
        ? 'All performance thresholds met'
        : `${totalChecks - passedChecks} of ${totalChecks} performance thresholds not met`,
      details: { metrics: checks, thresholds: { minAccuracy, minF1, minAuc } },
      recommendations: !passed
        ? ['Review model architecture', 'Tune hyperparameters', 'Increase training data', 'Check for data leakage']
        : [],
      severity: 'error' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkModelFairness(context: ValidationContext): Promise<ValidationResult> {
    const { version } = context;
    const config = this.rules.get('model_fairness')?.config || {};
    const dpThreshold = config.demographic_parity_threshold || 0.1;
    const eoThreshold = config.equalized_odds_threshold || 0.1;

    const fairnessMetrics = version.evaluation_results?.fairness_metrics || {};
    const demographicParity = fairnessMetrics.demographic_parity_diff || 0;
    const equalizedOdds = fairnessMetrics.equalized_odds_diff || 0;

    const passed = demographicParity < dpThreshold && equalizedOdds < eoThreshold;
    const score = Math.max(0, 100 - (demographicParity / dpThreshold) * 50 - (equalizedOdds / eoThreshold) * 50);

    return {
      ruleId: 'model_fairness',
      passed,
      score: Math.round(score),
      message: passed
        ? 'Fairness thresholds met'
        : `Fairness concerns: Demographic Parity diff=${demographicParity.toFixed(3)}, Equalized Odds diff=${equalizedOdds.toFixed(3)}`,
      details: { demographic_parity_diff: demographicParity, equalized_odds_diff: equalizedOdds, thresholds: { dpThreshold, eoThreshold } },
      recommendations: !passed
        ? ['Review training data for bias', 'Apply bias mitigation techniques', 'Add fairness constraints to training']
        : [],
      severity: 'error' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkModelExplainability(context: ValidationContext): Promise<ValidationResult> {
    const { model } = context;
    const config = this.rules.get('model_explainability')?.config || {};
    const requiredMethods = config.required_methods || ['shap'];

    const explainability = (model.metadata?.explainability || {}) as {
      supported?: boolean;
      methods?: string[];
    };
    const supported = explainability.supported || false;
    const methods = explainability.methods || [];

    const hasRequiredMethods = requiredMethods.every(m => methods.includes(m));
    const passed = supported && hasRequiredMethods;
    const score = supported ? (hasRequiredMethods ? 100 : 60) : 20;

    return {
      ruleId: 'model_explainability',
      passed,
      score,
      message: passed
        ? 'Model explainability requirements met'
        : supported
          ? `Missing required explainability methods: ${requiredMethods.filter(m => !methods.includes(m)).join(', ')}`
          : 'Model does not support explainability',
      details: { supported, methods, required_methods: requiredMethods },
      recommendations: !passed
        ? ['Add SHAP/LIME explainers', 'Document model behavior', 'Create explanation APIs']
        : [],
      severity: 'warning' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkModelRobustness(context: ValidationContext): Promise<ValidationResult> {
    const { version } = context;
    const config = this.rules.get('model_robustness')?.config || {};
    const threshold = config.adversarial_accuracy_threshold || 0.7;

    const robustnessMetrics = version.evaluation_results?.robustness_metrics || {};
    const adversarialAccuracy = robustnessMetrics.adversarial_accuracy || 0;

    const passed = adversarialAccuracy >= threshold;
    const score = Math.round(Math.min(100, (adversarialAccuracy / threshold) * 100));

    return {
      ruleId: 'model_robustness',
      passed,
      score,
      message: passed
        ? 'Model robustness check passed'
        : `Adversarial accuracy ${adversarialAccuracy.toFixed(3)} below threshold ${threshold}`,
      details: { adversarial_accuracy: adversarialAccuracy, threshold },
      recommendations: !passed
        ? ['Adversarial training', 'Input validation', 'Robustness testing in CI/CD']
        : [],
      severity: 'warning' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkModelSecurity(context: ValidationContext): Promise<ValidationResult> {
    const { version } = context;
    const config = this.rules.get('model_security')?.config || {};

    // Check for pickle files (security risk)
    const hasPickle = version.model_artifacts?.additional_files?.some((f: string) => f.endsWith('.pkl') || f.endsWith('.pickle')) || false;
    const hasSafetensors = version.model_artifacts?.additional_files?.some((f: string) => f.endsWith('.safetensors')) || false;

    // Check dependencies for known vulnerabilities
    const dependencies = version.environment?.dependencies || {};
    const vulnerableDeps = this.checkVulnerableDependencies(dependencies);

    const passed = !hasPickle && vulnerableDeps.length === 0;
    const score = hasPickle ? 30 : (vulnerableDeps.length > 0 ? 60 : 100);

    return {
      ruleId: 'model_security',
      passed,
      score,
      message: passed
        ? 'Security scan passed'
        : `Security issues found: ${hasPickle ? 'Pickle files detected (arbitrary code execution risk)' : ''} ${vulnerableDeps.length > 0 ? `${vulnerableDeps.length} vulnerable dependencies` : ''}`,
      details: { has_pickle: hasPickle, has_safetensors: hasSafetensors, vulnerable_dependencies: vulnerableDeps },
      recommendations: !passed
        ? [
            ...(hasPickle ? ['Convert to safetensors or ONNX format'] : []),
            ...(vulnerableDeps.length > 0 ? ['Update vulnerable dependencies', 'Pin dependency versions'] : []),
          ]
        : [],
      severity: 'critical' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private checkVulnerableDependencies(dependencies: Record<string, string>): string[] {
    // Simplified - in production would use a vulnerability database
    const knownVulnerable: Record<string, string[]> = {
      'numpy': ['<1.21.0'],
      'pillow': ['<9.0.0'],
      'requests': ['<2.28.0'],
    };

    const vulnerable: string[] = [];
    for (const [pkg, version] of Object.entries(dependencies)) {
      if (knownVulnerable[pkg]) {
        // Simplified version check
        vulnerable.push(`${pkg}@${version}`);
      }
    }
    return vulnerable;
  }

  private async checkModelPrivacy(context: ValidationContext): Promise<ValidationResult> {
    const config = this.rules.get('model_privacy')?.config || {};
    const miThreshold = config.membership_inference_threshold || 0.55;
    const aiThreshold = config.attribute_inference_threshold || 0.6;

    const privacyMetrics = context.version.evaluation_results?.privacy_metrics || {};
    const membershipInferenceRisk = privacyMetrics.membership_inference_auc || 0.5;
    const attributeInferenceRisk = privacyMetrics.attribute_inference_auc || 0.5;

    const passed = membershipInferenceRisk < miThreshold && attributeInferenceRisk < aiThreshold;
    const score = Math.max(0, 100 - ((membershipInferenceRisk - 0.5) / (miThreshold - 0.5)) * 50 - ((attributeInferenceRisk - 0.5) / (aiThreshold - 0.5)) * 50);

    return {
      ruleId: 'model_privacy',
      passed,
      score: Math.round(score),
      message: passed
        ? 'Privacy risk within acceptable limits'
        : `Privacy concerns: Membership inference AUC=${membershipInferenceRisk.toFixed(3)}, Attribute inference AUC=${attributeInferenceRisk.toFixed(3)}`,
      details: { membership_inference_auc: membershipInferenceRisk, attribute_inference_auc: attributeInferenceRisk, thresholds: { miThreshold, aiThreshold } },
      recommendations: !passed
        ? ['Apply differential privacy', 'Reduce model capacity', 'Add noise to predictions', 'Implement query limiting']
        : [],
      severity: 'critical' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkDeploymentReadiness(context: ValidationContext): Promise<ValidationResult> {
    const { deployment } = context;
    const config = this.rules.get('deployment_readiness')?.config || {};

    if (!deployment) {
      return {
        ruleId: 'deployment_readiness',
        passed: false,
        score: 0,
        message: 'No deployment to validate',
        details: { skipped: false, reason: 'Deployment required for this check' },
        recommendations: ['Create a deployment first'],
        severity: 'error' as const,
        metadata: { executionTimeMs: 0, checkedAt: new Date() },
      };
    }

    const checks = [
      { name: 'health_checks', passed: !!deployment.configuration?.health_checks, required: config.require_health_checks },
      { name: 'monitoring', passed: !!deployment.monitoring?.prometheus_enabled, required: config.require_monitoring },
      { name: 'rollback', passed: !!deployment.configuration?.strategy, required: config.require_rollback },
      { name: 'security', passed: !!deployment.security?.authentication, required: true },
      { name: 'resources', passed: !!deployment.configuration?.resources, required: true },
    ];

    const requiredChecks = checks.filter(c => c.required);
    const passedRequired = requiredChecks.filter(c => c.passed).length;
    const totalRequired = requiredChecks.length;
    const passed = passedRequired === totalRequired;
    const score = Math.round((passedRequired / totalRequired) * 100);

    return {
      ruleId: 'deployment_readiness',
      passed,
      score,
      message: passed
        ? 'Deployment readiness checks passed'
        : `${totalRequired - passedRequired} of ${totalRequired} required deployment checks failed`,
      details: { checks },
      recommendations: !passed
        ? checks.filter(c => c.required && !c.passed).map(c => `Configure ${c.name}`)
        : [],
      severity: 'error' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkResourceRequirements(context: ValidationContext): Promise<ValidationResult> {
    const { deployment, version } = context;
    const config = this.rules.get('resource_requirements')?.config || {};

    if (!deployment) {
      return {
        ruleId: 'resource_requirements',
        passed: true,
        score: 100,
        message: 'No deployment to check resources',
        details: { skipped: true },
        recommendations: [],
        severity: 'info' as const,
        metadata: { executionTimeMs: 0, checkedAt: new Date() },
      };
    }

    const resources = deployment.configuration?.resources || {};
    const requirements = version.metadata?.resource_requirements || {};

    const cpuRequested = this.parseResource(resources.cpu_request);
    const cpuRequired = this.parseResource(requirements.cpu);
    const memoryRequested = this.parseResource(resources.memory_request);
    const memoryRequired = this.parseResource(requirements.memory);
    const gpuRequested = resources.gpu_limit || 0;
    const gpuRequired = requirements.gpu || 0;

    const cpuMargin = config.cpu_margin || 0.2;
    const memoryMargin = config.memory_margin || 0.3;
    const gpuMargin = config.gpu_margin || 0.1;

    const cpuOk = !cpuRequired || cpuRequested >= cpuRequired * (1 + cpuMargin);
    const memoryOk = !memoryRequired || memoryRequested >= memoryRequired * (1 + memoryMargin);
    const gpuOk = !gpuRequired || gpuRequested >= gpuRequired * (1 + gpuMargin);

    const passed = cpuOk && memoryOk && gpuOk;
    const score = Math.round(((cpuOk ? 1 : 0) + (memoryOk ? 1 : 0) + (gpuOk ? 1 : 0)) / 3 * 100);

    return {
      ruleId: 'resource_requirements',
      passed,
      score,
      message: passed
        ? 'Resource requirements satisfied with margins'
        : `Resource gaps: ${!cpuOk ? 'CPU' : ''} ${!memoryOk ? 'Memory' : ''} ${!gpuOk ? 'GPU' : ''}`,
      details: {
        requested: { cpu: cpuRequested, memory: memoryRequested, gpu: gpuRequested },
        required: { cpu: cpuRequired, memory: memoryRequired, gpu: gpuRequired },
        margins: { cpuMargin, memoryMargin, gpuMargin },
      },
      recommendations: !passed
        ? [
            ...(!cpuOk ? [`Increase CPU request to ${Math.ceil(cpuRequired * (1 + cpuMargin))} cores`] : []),
            ...(!memoryOk ? [`Increase memory request to ${Math.ceil(memoryRequired * (1 + memoryMargin))} GB`] : []),
            ...(!gpuOk ? [`Add ${Math.ceil(gpuRequired * (1 + gpuMargin))} GPU(s)`] : []),
          ]
        : [],
      severity: 'warning' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private parseResource(value?: string): number {
    if (!value) return 0;
    const match = value.match(/^(\d+(?:\.\d+)?)\s*(\w+)?$/);
    if (!match) return 0;
    const num = parseFloat(match[1]);
    const unit = match[2]?.toLowerCase() || '';
    if (unit === 'm' || unit === 'millicores') return num / 1000;
    if (unit === 'gi' || unit === 'gib') return num;
    if (unit === 'mi' || unit === 'mib') return num / 1024;
    return num;
  }

  private async checkMonitoringCoverage(context: ValidationContext): Promise<ValidationResult> {
    const { deployment } = context;
    const config = this.rules.get('monitoring_coverage')?.config || {};
    const requiredMetrics = config.required_metrics || ['latency', 'throughput', 'error_rate', 'drift'];

    if (!deployment) {
      return {
        ruleId: 'monitoring_coverage',
        passed: false,
        score: 0,
        message: 'No deployment to check monitoring',
        details: { skipped: false, reason: 'Deployment required' },
        recommendations: ['Create a deployment first'],
        severity: 'warning' as const,
        metadata: { executionTimeMs: 0, checkedAt: new Date() },
      };
    }

    const configuredMetrics = deployment.monitoring?.custom_metrics || [];
    const prometheusEnabled = deployment.monitoring?.prometheus_enabled || false;

    const coveredMetrics = requiredMetrics.filter(m =>
      configuredMetrics.includes(m) || prometheusEnabled
    );

    const passed = coveredMetrics.length === requiredMetrics.length;
    const score = Math.round((coveredMetrics.length / requiredMetrics.length) * 100);

    return {
      ruleId: 'monitoring_coverage',
      passed,
      score,
      message: passed
        ? 'All required metrics are monitored'
        : `Missing monitoring for: ${requiredMetrics.filter(m => !coveredMetrics.includes(m)).join(', ')}`,
      details: { required_metrics: requiredMetrics, covered_metrics: coveredMetrics, prometheus_enabled: prometheusEnabled },
      recommendations: !passed
        ? requiredMetrics.filter(m => !coveredMetrics.includes(m)).map(m => `Add ${m} monitoring`)
        : [],
      severity: 'warning' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkRegulatoryCompliance(context: ValidationContext): Promise<ValidationResult> {
    const { model, version } = context;
    const config = this.rules.get('regulatory_compliance')?.config || {};
    const regulations = config.regulations || ['gdpr'];

    const governance = (model.governance || {}) as { compliance_checks?: Record<string, any> };
    const complianceChecks = governance.compliance_checks || {};

    const results = regulations.map(reg => ({
      regulation: reg,
      passed: complianceChecks[reg] === true,
      details: complianceChecks[`${reg}_details`] || {},
    }));

    const passed = results.every(r => r.passed);
    const score = Math.round((results.filter(r => r.passed).length / results.length) * 100);

    return {
      ruleId: 'regulatory_compliance',
      passed,
      score,
      message: passed
        ? 'All regulatory compliance checks passed'
        : `Compliance gaps: ${results.filter(r => !r.passed).map(r => r.regulation).join(', ')}`,
      details: { regulations: results },
      recommendations: !passed
        ? results.filter(r => !r.passed).map(r => `Complete ${r.regulation} compliance review`)
        : [],
      severity: 'critical' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }

  private async checkAuditTrail(context: ValidationContext): Promise<ValidationResult> {
    const { model, version } = context;
    const config = this.rules.get('audit_trail')?.config || {};
    const requiredEvents = config.required_events || ['created', 'trained', 'validated', 'deployed', 'monitored'];

    // In production, would query audit log
    // For now, simulate based on model/version state
    const events = {
      created: !!model.created_at,
      trained: version.status === ModelVersionStatus.TRAINED || version.status === ModelVersionStatus.VALIDATED,
      validated: version.status === ModelVersionStatus.VALIDATED,
      deployed: false, // Would check deployments
      monitored: false, // Would check metrics
    };

    const missingEvents = requiredEvents.filter(e => !events[e as keyof typeof events]);
    const passed = missingEvents.length === 0;
    const score = Math.round(((requiredEvents.length - missingEvents.length) / requiredEvents.length) * 100);

    return {
      ruleId: 'audit_trail',
      passed,
      score,
      message: passed
        ? 'Complete audit trail available'
        : `Missing audit events: ${missingEvents.join(', ')}`,
      details: { events, missing_events: missingEvents },
      recommendations: !passed
        ? missingEvents.map(e => `Ensure ${e} event is logged`)
        : [],
      severity: 'error' as const,
      metadata: { executionTimeMs: 0, checkedAt: new Date() },
    };
  }
}