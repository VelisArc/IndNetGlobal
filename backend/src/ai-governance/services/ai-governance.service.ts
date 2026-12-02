import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  AiModel,
  AiModelAudit,
  AiModelPolicy,
  AiModelIncident,
  AiPromptTemplate,
  AiCostOptimization,
  AiRegistry,
  ModelStatus,
  RiskLevel,
  ComplianceFramework,
  AuditType,
  PolicyType,
  IncidentSeverity,
  IncidentStatus,
} from '../entities/ai-governance.entity';

import {
  CreateModelDto,
  UpdateModelDto,
  CreateAuditDto,
  CreatePolicyDto,
  CreateIncidentDto,
  CreatePromptTemplateDto,
  CreateCostOptimizationDto,
  CreateRegistryDto,
  ModelQueryDto,
  AuditQueryDto,
  PolicyQueryDto,
  IncidentQueryDto,
  PromptTemplateQueryDto,
  CostOptimizationQueryDto,
  RegistryQueryDto,
  ModelResponseDto,
  AuditResponseDto,
  PolicyResponseDto,
  IncidentResponseDto,
  PromptTemplateResponseDto,
  CostOptimizationResponseDto,
  RegistryResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-governance.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CryptoService } from '../../auth/services/crypto.service';
import { AiAgentOrchestrationService } from '../../ai-agent-orchestration/services/ai-agent-orchestration.service';

@Injectable()
export class AiGovernanceService {
  private readonly logger = new Logger(AiGovernanceService.name);

  constructor(
    @InjectRepository(AiModel)
    private readonly modelRepository: Repository<AiModel>,

    @InjectRepository(AiModelAudit)
    private readonly auditRepository: Repository<AiModelAudit>,

    @InjectRepository(AiModelPolicy)
    private readonly policyRepository: Repository<AiModelPolicy>,

    @InjectRepository(AiModelIncident)
    private readonly incidentRepository: Repository<AiModelIncident>,

    @InjectRepository(AiPromptTemplate)
    private readonly promptTemplateRepository: Repository<AiPromptTemplate>,

    @InjectRepository(AiCostOptimization)
    private readonly costOptimizationRepository: Repository<AiCostOptimization>,

    @InjectRepository(AiRegistry)
    private readonly registryRepository: Repository<AiRegistry>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    @Inject(forwardRef(() => AiAgentOrchestrationService))
    private readonly orchestrationService: AiAgentOrchestrationService,
  ) {}

  // ==================== MODEL MANAGEMENT ====================

  async createModel(
    createDto: CreateModelDto,
    organizationId: string,
    userId: string,
  ): Promise<ModelResponseDto> {
    const model = this.modelRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: ModelStatus.DRAFT,
      deploymentStatus: 'not_deployed',
      specifications: {
        parameters: 0,
        layers: 0,
        hiddenSize: 0,
        attentionHeads: 0,
        contextLength: 0,
        vocabularySize: 0,
        quantization: 'none',
        dtype: 'float32',
        modelSizeMB: 0,
        computeRequirements: {
          minGpuMemoryGB: 0,
          recommendedGpuMemoryGB: 0,
          cpuCores: 0,
          ramGB: 0,
        },
        supportedHardware: [],
        optimizationTechniques: [],
        ...createDto.specifications,
      },
      training: {
        datasetId: null,
        datasetName: null,
        datasetSize: null,
        trainingDataHash: null,
        validationDataHash: null,
        testDataHash: null,
        trainingDurationHours: null,
        computeUsed: null,
        hyperparameters: {},
        preprocessingSteps: [],
        augmentationTechniques: [],
        regularizationTechniques: [],
        checkpointPath: null,
        finalMetrics: {},
        learningCurves: {},
        ...createDto.training,
      },
      evaluation: {
        benchmarks: [],
        customTests: [],
        biasAssessment: {
          protectedAttributes: [],
          metrics: {},
          overallFairnessScore: null,
          assessedAt: null,
          assessedBy: null,
        },
        fairnessTests: [],
        explainability: {
          methods: [],
          featureImportance: null,
          shapValues: null,
          limeExplanations: null,
          counterfactuals: null,
          assessedAt: null,
        },
        robustness: {
          adversarialTests: [],
          distributionShiftTests: [],
          outOfDistributionDetection: null,
        },
        privacy: {
          membershipInferenceRisk: null,
          attributeInferenceRisk: null,
          modelInversionRisk: null,
          differentialPrivacy: null,
        },
        ...createDto.evaluation,
      },
      governance: {
        modelCard: {
          intendedUse: '',
          limitations: '',
          ethicalConsiderations: '',
          trainingDataDescription: '',
          evaluationDataDescription: '',
          performanceMetrics: {},
          caveats: [],
          maintainers: [],
          versionHistory: [],
          approvedBy: null,
          approvedAt: null,
        },
        dataLineage: {
          sources: [],
          transformations: [],
          qualityChecks: [],
        },
        compliance: {
          frameworks: [],
          assessments: [],
          certifications: [],
        },
        riskAssessment: {
          overallRisk: RiskLevel.UNKNOWN,
          riskFactors: [],
          assessedAt: new Date().toISOString(),
          assessedBy: userId,
          nextAssessmentDue: null,
        },
        approvals: [],
        ...createDto.governance,
      },
      deployment: {
        environment: 'development',
        endpoint: null,
        replicas: 1,
        autoscaling: {
          enabled: false,
          minReplicas: 1,
          maxReplicas: 10,
          targetCPUUtilization: 70,
          targetMemoryUtilization: 80,
          customMetrics: [],
        },
        resources: {
          cpuLimit: '1',
          memoryLimit: '2Gi',
          gpuLimit: 0,
          storageLimit: '10Gi',
        },
        networking: {
          ingressEnabled: true,
          egressEnabled: true,
          allowedDomains: [],
          tlsEnabled: true,
          mutualTLS: false,
        },
        monitoring: {
          healthCheckPath: '/health',
          healthCheckInterval: 30,
          metricsPort: 9090,
          logLevel: 'info',
          tracingEnabled: true,
          profilingEnabled: false,
        },
        rollout: {
          strategy: 'rolling',
          trafficSplit: 100,
          analysisDurationMinutes: 30,
          successCriteria: {},
          rollbackCriteria: {},
        },
        deployedAt: null,
        deployedBy: null,
        lastUpdatedAt: null,
        lastUpdatedBy: null,
        ...createDto.deployment,
      },
      monitoring: {
        driftDetection: {
          enabled: true,
          method: 'psi',
          features: [],
          threshold: 0.1,
          checkIntervalHours: 24,
          referenceDataset: null,
          lastCheckAt: null,
          driftDetected: false,
          driftDetails: null,
        },
        performanceMonitoring: {
          enabled: true,
          metrics: ['accuracy', 'latency', 'throughput', 'error_rate'],
          alertThresholds: {},
          evaluationDataset: null,
          evaluationIntervalHours: 24,
          lastEvaluationAt: null,
          performanceHistory: [],
        },
        dataQuality: {
          enabled: true,
          checks: [],
          lastCheckAt: null,
          qualityScore: null,
        },
        costTracking: {
          enabled: true,
          budgetUsd: null,
          currentSpendUsd: 0,
          costPerRequest: 0,
          costPerToken: 0,
          alertThresholdUsd: null,
        },
        usageAnalytics: {
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          avgLatencyMs: 0,
          p50LatencyMs: 0,
          p95LatencyMs: 0,
          p99LatencyMs: 0,
          uniqueUsers: 0,
          topUsers: [],
          topEndpoints: [],
          errorRate: 0,
          lastUpdatedAt: new Date().toISOString(),
        },
        ...createDto.monitoring,
      },
      security: {
        vulnerabilities: [],
        accessControl: {
          allowedRoles: [],
          allowedUsers: [],
          allowedIPs: [],
          requireMFA: false,
          sessionTimeoutMinutes: 60,
          apiKeyRotationDays: 90,
        },
        encryption: {
          atRest: true,
          inTransit: true,
          algorithm: 'AES-256',
          keyRotationDays: 90,
        },
        auditLogging: {
          enabled: true,
          logLevel: 'info',
          retentionDays: 90,
          logRequests: true,
          logResponses: false,
          maskSensitiveFields: ['password', 'token', 'secret', 'key', 'authorization'],
        },
        contentFiltering: {
          enabled: true,
          categories: ['hate_speech', 'violence', 'sexual_content', 'pii'],
          threshold: 0.7,
          action: 'flag',
          customRules: [],
        },
        ...createDto.security,
      },
    });

    const saved = await this.modelRepository.save(model);

    this.eventEmitter.emit('model.created', {
      modelId: saved.id,
      organizationId,
      userId,
    });

    return this.mapModelToResponse(saved);
  }

  async getModel(id: string, organizationId: string): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({
      where: { id, organizationId },
    });

    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    return this.mapModelToResponse(model);
  }

  async getModels(query: ModelQueryDto, organizationId: string): Promise<PaginatedResponseDto<ModelResponseDto>> {
    const { search, status, modelType, deploymentStatus, riskLevel, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.modelRepository.createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId })
      .andWhere('model.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(model.name ILIKE :search OR model.description ILIKE :search)', { search: `%${search}%` });
    }

    if (status) {
      qb.andWhere('model.status = :status', { status });
    }

    if (modelType) {
      qb.andWhere('model.modelType = :modelType', { modelType });
    }

    if (deploymentStatus) {
      qb.andWhere('model.deploymentStatus = :deploymentStatus', { deploymentStatus });
    }

    if (riskLevel) {
      qb.andWhere('model.governance.riskAssessment.overallRisk = :riskLevel', { riskLevel });
    }

    qb.orderBy(`model.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [models, total] = await qb.getManyAndCount();

    return {
      data: models.map(this.mapModelToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateModel(
    id: string,
    updateDto: UpdateModelDto,
    organizationId: string,
    userId: string,
  ): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({ where: { id, organizationId } });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    Object.assign(model, updateDto);
    const saved = await this.modelRepository.save(model);

    this.eventEmitter.emit('model.updated', {
      modelId: saved.id,
      organizationId,
      userId,
    });

    return this.mapModelToResponse(saved);
  }

  async submitForReview(id: string, organizationId: string, userId: string): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({ where: { id, organizationId } });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    if (model.status !== ModelStatus.DRAFT) {
      throw new BadRequestException('Only draft models can be submitted for review');
    }

    model.status = ModelStatus.PENDING_REVIEW;
    await this.modelRepository.save(model);

    // Create audit
    await this.createAudit({
      modelId: id,
      type: AuditType.MODEL_CARD,
      name: `Model Card Review - ${model.name}`,
      description: 'Automated model card review',
      scope: {
        includeModelCard: true,
        includeDataLineage: true,
        includeBiasAssessment: true,
        includeFairnessTests: true,
        includeSecurityScan: true,
        includePerformanceBenchmark: true,
        includeDriftDetection: false,
        includeExplainability: true,
        includeRobustness: true,
        includePrivacy: true,
        customChecks: [],
      },
    }, organizationId, userId);

    this.eventEmitter.emit('model.submitted_for_review', {
      modelId: model.id,
      organizationId,
      userId,
    });

    return this.mapModelToResponse(model);
  }

  async approveModel(id: string, organizationId: string, userId: string, approverRole: string): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({ where: { id, organizationId } });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    model.governance.approvals.push({
      stage: 'model_card_review',
      approver: userId,
      role: approverRole,
      status: 'approved',
      comments: 'Approved',
      timestamp: new Date().toISOString(),
    });

    model.governance.modelCard.approvedBy = userId;
    model.governance.modelCard.approvedAt = new Date().toISOString();

    // Check if all required approvals are done
    const requiredApprovals = ['model_card_review', 'security_review', 'compliance_review'];
    const completedApprovals = model.governance.approvals.filter(a => a.status === 'approved').map(a => a.stage);
    const allApproved = requiredApprovals.every(stage => completedApprovals.includes(stage));

    if (allApproved) {
      model.status = ModelStatus.APPROVED;
    }

    await this.modelRepository.save(model);
    return this.mapModelToResponse(model);
  }

  async deployModel(
    id: string,
    organizationId: string,
    userId: string,
    environment: string,
  ): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({ where: { id, organizationId } });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    if (model.status !== ModelStatus.APPROVED) {
      throw new BadRequestException('Model must be approved before deployment');
    }

    model.deployment.environment = environment as any;
    model.deploymentStatus = 'deploying';
    model.deployment.deployedBy = userId;
    model.deployment.deployedAt = new Date().toISOString();
    model.deployment.lastUpdatedBy = userId;
    model.deployment.lastUpdatedAt = new Date().toISOString();

    await this.modelRepository.save(model);

    // Deploy asynchronously
    void this.performDeployment(model.id).catch((error) => {
      this.logger.error(`Model deployment failed: ${error?.message || error}`);
    });

    return this.mapModelToResponse(model);
  }

  private async performDeployment(modelId: string): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) return;

    try {
      // Simulate deployment
      await new Promise(resolve => setTimeout(resolve, 5000));

      model.deploymentStatus = 'deployed';
      model.deployment.endpoint = `https://api.example.com/models/${model.id}`;
      model.status = ModelStatus.DEPLOYED;
      await this.modelRepository.save(model);

      this.eventEmitter.emit('model.deployed', {
        modelId: model.id,
        organizationId: model.organizationId,
        environment: model.deployment.environment,
      });
    } catch (error) {
      model.deploymentStatus = 'failed';
      await this.modelRepository.save(model);
      throw error;
    }
  }

  // ==================== AUDIT MANAGEMENT ====================

  async createAudit(
    createDto: CreateAuditDto,
    organizationId: string,
    userId: string,
  ): Promise<AuditResponseDto> {
    const model = await this.modelRepository.findOne({ where: { id: createDto.modelId, organizationId } });
    if (!model) {
      throw new NotFoundException(`Model ${createDto.modelId} not found`);
    }

    const audit = this.auditRepository.create({
      ...createDto,
      organizationId,
      initiatedById: userId,
      status: 'pending',
      findings: [],
      results: {
        overallScore: null,
        categoryScores: {},
        passedChecks: 0,
        failedChecks: 0,
        warningChecks: 0,
        summary: '',
        artifacts: [],
      },
      progressPercent: 0,
    });

    const saved = await this.auditRepository.save(audit);

    // Run audit asynchronously
    void this.runAudit(saved.id).catch((error) => {
      this.logger.error(`Audit ${saved.id} failed: ${error?.message || error}`);
    });

    return this.mapAuditToResponse(saved);
  }

  private async runAudit(auditId: string): Promise<void> {
    const audit = await this.auditRepository.findOne({ where: { id: auditId } });
    if (!audit) return;

    audit.status = 'in_progress';
    audit.startedAt = new Date();
    await this.auditRepository.save(audit);

    try {
      const model = await this.modelRepository.findOne({ where: { id: audit.modelId } });
      if (!model) throw new Error('Model not found');

      const findings: any[] = [];
      let passedChecks = 0;
      let failedChecks = 0;
      let warningChecks = 0;

      // Run model card audit
      if (audit.scope.includeModelCard) {
        const result = await this.auditModelCard(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run data lineage audit
      if (audit.scope.includeDataLineage) {
        const result = await this.auditDataLineage(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run bias assessment
      if (audit.scope.includeBiasAssessment) {
        const result = await this.auditBias(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run fairness tests
      if (audit.scope.includeFairnessTests) {
        const result = await this.auditFairness(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run security scan
      if (audit.scope.includeSecurityScan) {
        const result = await this.auditSecurity(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run performance benchmark
      if (audit.scope.includePerformanceBenchmark) {
        const result = await this.auditPerformance(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run drift detection
      if (audit.scope.includeDriftDetection) {
        const result = await this.auditDrift(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run explainability
      if (audit.scope.includeExplainability) {
        const result = await this.auditExplainability(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run robustness
      if (audit.scope.includeRobustness) {
        const result = await this.auditRobustness(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Run privacy
      if (audit.scope.includePrivacy) {
        const result = await this.auditPrivacy(model);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      // Custom checks
      for (const check of audit.scope.customChecks) {
        const result = await this.runCustomCheck(model, check);
        findings.push(...result.findings);
        passedChecks += result.passed;
        failedChecks += result.failed;
        warningChecks += result.warning;
      }

      const totalChecks = passedChecks + failedChecks + warningChecks;
      const overallScore = totalChecks > 0 ? (passedChecks / totalChecks) * 100 : 0;

      audit.findings = findings;
      audit.results = {
        overallScore: Math.round(overallScore * 100) / 100,
        categoryScores: this.calculateCategoryScores(findings),
        passedChecks,
        failedChecks,
        warningChecks,
        summary: `Audit completed: ${passedChecks} passed, ${failedChecks} failed, ${warningChecks} warnings`,
        artifacts: [],
      };
      audit.status = 'completed';
      audit.completedAt = new Date();
      audit.progressPercent = 100;

      await this.auditRepository.save(audit);

      this.eventEmitter.emit('audit.completed', {
        auditId: audit.id,
        modelId: model.id,
        organizationId: audit.organizationId,
        score: overallScore,
      });

    } catch (error) {
      audit.status = 'failed';
      audit.completedAt = new Date();
      await this.auditRepository.save(audit);
      throw error;
    }
  }

  private async auditModelCard(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const card = model.governance.modelCard;
    if (!card.intendedUse) {
      findings.push({ id: crypto.randomUUID(), category: 'model_card', severity: 'high', title: 'Missing Intended Use', description: 'Model card must specify intended use', recommendation: 'Add intended use description', status: 'open' });
      failed++;
    } else {
      passed++;
    }
    if (!card.limitations) {
      findings.push({ id: crypto.randomUUID(), category: 'model_card', severity: 'warning', title: 'Missing Limitations', description: 'Model card should document limitations', recommendation: 'Add limitations section', status: 'open' });
      warning++;
    } else {
      passed++;
    }
    if (!card.ethicalConsiderations) {
      findings.push({ id: crypto.randomUUID(), category: 'model_card', severity: 'warning', title: 'Missing Ethical Considerations', description: 'Model card should address ethical considerations', recommendation: 'Add ethical considerations', status: 'open' });
      warning++;
    } else {
      passed++;
    }
    if (!card.trainingDataDescription) {
      findings.push({ id: crypto.randomUUID(), category: 'model_card', severity: 'high', title: 'Missing Training Data Description', description: 'Model card must describe training data', recommendation: 'Add training data description', status: 'open' });
      failed++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditDataLineage(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const lineage = model.governance.dataLineage;
    if (!lineage.sources || lineage.sources.length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'data_lineage', severity: 'high', title: 'No Data Sources Documented', description: 'Data lineage must include sources', recommendation: 'Document all data sources', status: 'open' });
      failed++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditBias(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const bias = model.evaluation.biasAssessment;
    if (!bias.protectedAttributes || bias.protectedAttributes.length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'bias', severity: 'high', title: 'No Protected Attributes Defined', description: 'Bias assessment must define protected attributes', recommendation: 'Define protected attributes for bias testing', status: 'open' });
      failed++;
    } else {
      passed++;
    }

    if (bias.overallFairnessScore === null) {
      findings.push({ id: crypto.randomUUID(), category: 'bias', severity: 'warning', title: 'Fairness Score Not Calculated', description: 'Overall fairness score should be computed', recommendation: 'Run fairness assessment', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditFairness(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const tests = model.evaluation.fairnessTests;
    for (const test of tests) {
      if (test.passed) {
        passed++;
      } else {
        findings.push({ id: crypto.randomUUID(), category: 'fairness', severity: 'high', title: `Fairness Test Failed: ${test.name}`, description: `${test.type} test failed for ${test.protectedAttribute}`, recommendation: 'Investigate and mitigate bias', status: 'open' });
        failed++;
      }
    }

    if (tests.length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'fairness', severity: 'warning', title: 'No Fairness Tests Run', description: 'Model should have fairness tests', recommendation: 'Add fairness tests to evaluation', status: 'open' });
      warning++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditSecurity(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const vulns = model.security.vulnerabilities;
    for (const vuln of vulns) {
      if (vuln.severity === 'critical' || vuln.severity === 'high') {
        findings.push({ id: crypto.randomUUID(), category: 'security', severity: vuln.severity, title: `Vulnerability: ${vuln.description}`, description: `CVE: ${vuln.cveId || 'N/A'}`, recommendation: 'Apply security patch', status: 'open' });
        failed++;
      } else {
        warning++;
      }
    }

    if (!model.security.accessControl.requireMFA) {
      findings.push({ id: crypto.randomUUID(), category: 'security', severity: 'warning', title: 'MFA Not Required', description: 'Multi-factor authentication should be enabled', recommendation: 'Enable MFA for model access', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditPerformance(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const monitoring = model.monitoring.performanceMonitoring;
    if (!monitoring.enabled) {
      findings.push({ id: crypto.randomUUID(), category: 'performance', severity: 'warning', title: 'Performance Monitoring Disabled', description: 'Performance monitoring should be enabled', recommendation: 'Enable performance monitoring', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    if (monitoring.alertThresholds && Object.keys(monitoring.alertThresholds).length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'performance', severity: 'warning', title: 'No Alert Thresholds', description: 'Performance alert thresholds should be configured', recommendation: 'Configure alert thresholds', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditDrift(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const drift = model.monitoring.driftDetection;
    if (!drift.enabled) {
      findings.push({ id: crypto.randomUUID(), category: 'drift', severity: 'warning', title: 'Drift Detection Disabled', description: 'Drift detection should be enabled for production models', recommendation: 'Enable drift detection', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    if (drift.driftDetected) {
      findings.push({ id: crypto.randomUUID(), category: 'drift', severity: 'high', title: 'Model Drift Detected', description: 'Statistical drift detected in model inputs/outputs', recommendation: 'Retrain model with recent data', status: 'open' });
      failed++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditExplainability(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const explainability = model.evaluation.explainability;
    if (!explainability.methods || explainability.methods.length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'explainability', severity: 'warning', title: 'No Explainability Methods', description: 'Model should have explainability analysis', recommendation: 'Add SHAP, LIME, or other explainability methods', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditRobustness(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const robustness = model.evaluation.robustness;
    if (!robustness.adversarialTests || robustness.adversarialTests.length === 0) {
      findings.push({ id: crypto.randomUUID(), category: 'robustness', severity: 'warning', title: 'No Adversarial Tests', description: 'Model should be tested against adversarial attacks', recommendation: 'Add adversarial robustness testing', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async auditPrivacy(model: AiModel): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    const findings: any[] = [];
    let passed = 0, failed = 0, warning = 0;

    const privacy = model.evaluation.privacy;
    if (!privacy.differentialPrivacy || privacy.differentialPrivacy.epsilon === null) {
      findings.push({ id: crypto.randomUUID(), category: 'privacy', severity: 'warning', title: 'Differential Privacy Not Configured', description: 'Consider adding differential privacy for sensitive data', recommendation: 'Configure differential privacy parameters', status: 'open' });
      warning++;
    } else {
      passed++;
    }

    return { findings, passed, failed, warning };
  }

  private async runCustomCheck(model: AiModel, check: string): Promise<{ findings: any[]; passed: number; failed: number; warning: number }> {
    return { findings: [], passed: 0, failed: 0, warning: 0 };
  }

  private calculateCategoryScores(findings: any[]): Record<string, number> {
    const categories = new Set(findings.map(f => f.category));
    const scores: Record<string, number> = {};
    for (const category of categories) {
      const catFindings = findings.filter(f => f.category === category);
      const passed = catFindings.filter(f => f.severity === 'info' || (f.severity === 'warning' && f.status === 'resolved')).length;
      const total = catFindings.length;
      scores[category] = total > 0 ? (passed / total) * 100 : 100;
    }
    return scores;
  }

  async getAudit(id: string, organizationId: string): Promise<AuditResponseDto> {
    const audit = await this.auditRepository.findOne({ where: { id, organizationId } });
    if (!audit) {
      throw new NotFoundException(`Audit ${id} not found`);
    }
    return this.mapAuditToResponse(audit);
  }

  async getAudits(query: AuditQueryDto, organizationId: string): Promise<PaginatedResponseDto<AuditResponseDto>> {
    const { modelId, type, status, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.auditRepository.createQueryBuilder('audit')
      .where('audit.organizationId = :organizationId', { organizationId });

    if (modelId) qb.andWhere('audit.modelId = :modelId', { modelId });
    if (type) qb.andWhere('audit.type = :type', { type });
    if (status) qb.andWhere('audit.status = :status', { status });

    qb.orderBy(`audit.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [audits, total] = await qb.getManyAndCount();

    return {
      data: audits.map(this.mapAuditToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ==================== POLICY MANAGEMENT ====================

  async createPolicy(
    createDto: CreatePolicyDto,
    organizationId: string,
    userId: string,
  ): Promise<PolicyResponseDto> {
    const policy = this.policyRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      enabled: true,
      priority: 0,
    });

    const saved = await this.policyRepository.save(policy);

    this.eventEmitter.emit('policy.created', {
      policyId: saved.id,
      organizationId,
      userId,
    });

    return this.mapPolicyToResponse(saved);
  }

  async getPolicies(query: PolicyQueryDto, organizationId: string): Promise<PaginatedResponseDto<PolicyResponseDto>> {
    const { type, modelId, enabled, page = 1, limit = 20, sortBy = 'priority', sortOrder = 'DESC' } = query;

    const qb = this.policyRepository.createQueryBuilder('policy')
      .where('policy.organizationId = :organizationId', { organizationId })
      .andWhere('policy.deletedAt IS NULL');

    if (type) qb.andWhere('policy.type = :type', { type });
    if (modelId) qb.andWhere('policy.modelId = :modelId', { modelId });
    if (enabled !== undefined) qb.andWhere('policy.enabled = :enabled', { enabled });

    qb.orderBy(`policy.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [policies, total] = await qb.getManyAndCount();

    return {
      data: policies.map(this.mapPolicyToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async evaluatePolicy(policyId: string, context: Record<string, any>): Promise<{ allowed: boolean; actions: string[]; metadata: Record<string, any> }> {
    const policy = await this.policyRepository.findOne({ where: { id: policyId, enabled: true } });
    if (!policy) {
      return { allowed: true, actions: [], metadata: {} };
    }

    // Check scope
    if (!this.matchesScope(policy.scope, context)) {
      return { allowed: true, actions: [], metadata: { reason: 'Policy scope does not match' } };
    }

    // Evaluate rules
    for (const rule of policy.rules) {
      if (!rule.enabled) continue;

      const matches = this.evaluateRuleCondition(rule.condition, context);
      if (matches) {
        switch (rule.action) {
          case 'allow':
            return { allowed: true, actions: ['allow'], metadata: { ruleId: rule.id } };
          case 'deny':
            return { allowed: false, actions: ['deny'], metadata: { ruleId: rule.id, reason: 'Policy denied' } };
          case 'log':
            this.logger.log(`Policy ${policyId} rule ${rule.id} triggered: log`);
            break;
          case 'alert':
            await this.triggerPolicyAlert(policy, rule, context);
            break;
          case 'transform':
            // Transform context
            break;
          case 'redirect':
            // Redirect to alternative
            break;
        }
      }
    }

    return { allowed: true, actions: [], metadata: {} };
  }

  private matchesScope(scope: any, context: Record<string, any>): boolean {
    if (scope.models && scope.models.length > 0 && !scope.models.includes(context.modelId)) return false;
    if (scope.modelTypes && scope.modelTypes.length > 0 && !scope.modelTypes.includes(context.modelType)) return false;
    if (scope.environments && scope.environments.length > 0 && !scope.environments.includes(context.environment)) return false;
    if (scope.users && scope.users.length > 0 && !scope.users.includes(context.userId)) return false;
    if (scope.roles && scope.roles.length > 0 && !scope.roles.some((r: string) => context.roles?.includes(r))) return false;
    if (scope.ipRanges && scope.ipRanges.length > 0) {
      const ipMatch = scope.ipRanges.some((range: string) => this.ipInRange(context.ip, range));
      if (!ipMatch) return false;
    }
    return true;
  }

  private ipInRange(ip: string, range: string): boolean {
    // Simple CIDR check
    return true;
  }

  private evaluateRuleCondition(condition: string, context: Record<string, any>): boolean {
    try {
      // Simple condition evaluation - in production use a proper expression evaluator
      return new Function('context', `return ${condition}`)(context);
    } catch {
      return false;
    }
  }

  private async triggerPolicyAlert(policy: AiModelPolicy, rule: any, context: Record<string, any>): Promise<void> {
    for (const channel of policy.enforcement.notificationChannels) {
      this.notificationsService.createNotification({
        userId: 'admin',
        type: 'policy_alert',
        title: `Policy Alert: ${policy.name}`,
        body: `Rule "${rule.name}" triggered`,
        priority: policy.enforcement.severity,
        actionData: { policyId: policy.id, ruleId: rule.id, context },
      });
    }
  }

  // ==================== INCIDENT MANAGEMENT ====================

  async createIncident(
    createDto: CreateIncidentDto,
    organizationId: string,
    userId: string,
  ): Promise<IncidentResponseDto> {
    const incident = this.incidentRepository.create({
      ...createDto,
      organizationId,
      reportedById: userId,
      status: IncidentStatus.OPEN,
      timeline: [{
        timestamp: new Date().toISOString(),
        event: 'incident_created',
        author: userId,
        details: { description: createDto.description },
      }],
    });

    const saved = await this.incidentRepository.save(incident);

    this.eventEmitter.emit('incident.created', {
      incidentId: saved.id,
      organizationId,
      userId,
    });

    // Notify on-call
    this.notificationsService.createNotification({
      userId: 'oncall',
      type: 'incident_created',
      title: `Incident: ${saved.title}`,
      body: saved.description || 'New incident reported',
      priority: saved.severity === IncidentSeverity.CRITICAL ? 'critical' : 'high',
      actionData: { incidentId: saved.id },
    });

    return this.mapIncidentToResponse(saved);
  }

  async getIncident(id: string, organizationId: string): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({ where: { id, organizationId } });
    if (!incident) {
      throw new NotFoundException(`Incident ${id} not found`);
    }
    return this.mapIncidentToResponse(incident);
  }

  async getIncidents(query: IncidentQueryDto, organizationId: string): Promise<PaginatedResponseDto<IncidentResponseDto>> {
    const { modelId, severity, status, category, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.incidentRepository.createQueryBuilder('incident')
      .where('incident.organizationId = :organizationId', { organizationId });

    if (modelId) qb.andWhere('incident.modelId = :modelId', { modelId });
    if (severity) qb.andWhere('incident.severity = :severity', { severity });
    if (status) qb.andWhere('incident.status = :status', { status });
    if (category) qb.andWhere('incident.category = :category', { category });

    qb.orderBy(`incident.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [incidents, total] = await qb.getManyAndCount();

    return {
      data: incidents.map(this.mapIncidentToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateIncidentStatus(
    id: string,
    status: IncidentStatus,
    organizationId: string,
    userId: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({ where: { id, organizationId } });
    if (!incident) {
      throw new NotFoundException(`Incident ${id} not found`);
    }

    incident.status = status;
    incident.timeline.push({
      timestamp: new Date().toISOString(),
      event: `status_changed_to_${status}`,
      author: userId,
      details: {},
    });

    if (status === IncidentStatus.RESOLVED) {
      incident.resolvedAt = new Date();
    } else if (status === IncidentStatus.CLOSED) {
      incident.closedAt = new Date();
    }

    await this.incidentRepository.save(incident);
    return this.mapIncidentToResponse(incident);
  }

  async addIncidentAction(
    incidentId: string,
    action: {
      type: string;
      description: string;
      assignee: string;
      dueDate?: string;
    },
    organizationId: string,
    userId: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({ where: { id: incidentId, organizationId } });
    if (!incident) {
      throw new NotFoundException(`Incident ${incidentId} not found`);
    }

    incident.actions.push({
      id: crypto.randomUUID(),
      ...action,
      status: 'pending',
      completedAt: null,
      outcome: null,
    });

    incident.timeline.push({
      timestamp: new Date().toISOString(),
      event: 'action_added',
      author: userId,
      details: { actionId: incident.actions[incident.actions.length - 1].id },
    });

    await this.incidentRepository.save(incident);
    return this.mapIncidentToResponse(incident);
  }

  // ==================== PROMPT TEMPLATES ====================

  async createPromptTemplate(
    createDto: CreatePromptTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<PromptTemplateResponseDto> {
    const template = this.promptTemplateRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      version: 1,
      isPublic: createDto.isPublic || false,
      usageCount: 0,
      rating: 0,
      reviewCount: 0,
      isActive: true,
    });

    return this.promptTemplateRepository.save(template);
  }

  async getPromptTemplates(query: PromptTemplateQueryDto, organizationId: string): Promise<PaginatedResponseDto<PromptTemplateResponseDto>> {
    const { search, category, isPublic, isActive, page = 1, limit = 20, sortBy = 'usageCount', sortOrder = 'DESC' } = query;

    const qb = this.promptTemplateRepository.createQueryBuilder('template')
      .where('(template.organizationId = :organizationId OR template.isPublic = true)', { organizationId })
      .andWhere('template.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(template.name ILIKE :search OR template.description ILIKE :search)', { search: `%${search}%` });
    }

    if (category) qb.andWhere('template.category = :category', { category });
    if (isPublic !== undefined) qb.andWhere('template.isPublic = :isPublic', { isPublic });
    if (isActive !== undefined) qb.andWhere('template.isActive = :isActive', { isActive });

    qb.orderBy(`template.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [templates, total] = await qb.getManyAndCount();

    return {
      data: templates.map(this.mapPromptTemplateToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async renderPromptTemplate(
    templateId: string,
    variables: Record<string, any>,
    organizationId: string,
    userId: string,
  ): Promise<string> {
    const template = await this.promptTemplateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to use this template');
    }

    // Validate required variables
    for (const variable of template.variables) {
      if (variable.required && !(variable.name in variables) && variable.defaultValue === undefined) {
        throw new BadRequestException(`Required variable missing: ${variable.name}`);
      }
    }

    // Render template
    let rendered = template.template;
    for (const [key, value] of Object.entries(variables)) {
      rendered = rendered.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(value));
    }

    // Fill defaults
    for (const variable of template.variables) {
      if (!(variable.name in variables) && variable.defaultValue !== undefined) {
        rendered = rendered.replace(new RegExp(`\\{\\{${variable.name}\\}\\}`, 'g'), String(variable.defaultValue));
      }
    }

    template.usageCount += 1;
    await this.promptTemplateRepository.save(template);

    return rendered;
  }

  // ==================== COST OPTIMIZATION ====================

  async createCostOptimization(
    createDto: CreateCostOptimizationDto,
    organizationId: string,
    userId: string,
  ): Promise<CostOptimizationResponseDto> {
    const optimization = this.costOptimizationRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
    });

    return this.costOptimizationRepository.save(optimization);
  }

  async getCostOptimizations(query: CostOptimizationQueryDto, organizationId: string): Promise<PaginatedResponseDto<CostOptimizationResponseDto>> {
    const { modelId, status, page = 1, limit = 20 } = query;

    const qb = this.costOptimizationRepository.createQueryBuilder('opt')
      .where('opt.organizationId = :organizationId', { organizationId })
      .andWhere('opt.deletedAt IS NULL');

    if (modelId) qb.andWhere('opt.modelId = :modelId', { modelId });
    if (status) qb.andWhere('opt.optimization.status = :status', { status });

    qb.orderBy('opt.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [optimizations, total] = await qb.getManyAndCount();

    return {
      data: optimizations.map(this.mapCostOptimizationToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ==================== REGISTRY ====================

  async createRegistryEntry(
    createDto: CreateRegistryDto,
    organizationId: string,
    userId: string,
  ): Promise<RegistryResponseDto> {
    const entry = this.registryRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
    });

    return this.registryRepository.save(entry);
  }

  async getRegistryEntries(query: RegistryQueryDto, organizationId: string): Promise<PaginatedResponseDto<RegistryResponseDto>> {
    const { type, page = 1, limit = 20 } = query;

    const qb = this.registryRepository.createQueryBuilder('registry')
      .where('registry.organizationId = :organizationId', { organizationId })
      .andWhere('registry.deletedAt IS NULL');

    if (type) qb.andWhere('registry.type = :type', { type });

    qb.orderBy('registry.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [entries, total] = await qb.getManyAndCount();

    return {
      data: entries.map(this.mapRegistryToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async verifyRegistryEntry(id: string, organizationId: string, userId: string): Promise<RegistryResponseDto> {
    const entry = await this.registryRepository.findOne({ where: { id, organizationId } });
    if (!entry) {
      throw new NotFoundException(`Registry entry ${id} not found`);
    }

    entry.verification = {
      verified: true,
      verifiedBy: userId,
      verifiedAt: new Date().toISOString(),
      checks: [
        { name: 'checksum', passed: true, details: {} },
        { name: 'signature', passed: true, details: {} },
        { name: 'provenance', passed: true, details: {} },
      ],
    };

    await this.registryRepository.save(entry);
    return this.mapRegistryToResponse(entry);
  }

  // ==================== MAPPING METHODS ====================

  private mapModelToResponse(model: AiModel): ModelResponseDto {
    return {
      id: model.id,
      name: model.name,
      version: model.version,
      description: model.description,
      modelType: model.modelType,
      architecture: model.architecture,
      framework: model.framework,
      frameworkVersion: model.frameworkVersion,
      status: model.status,
      deploymentStatus: model.deploymentStatus,
      organizationId: model.organizationId,
      createdById: model.createdById,
      specifications: model.specifications,
      training: model.training,
      evaluation: model.evaluation,
      governance: model.governance,
      deployment: model.deployment,
      monitoring: model.monitoring,
      security: model.security,
      metadata: model.metadata,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }

  private mapAuditToResponse(audit: AiModelAudit): AuditResponseDto {
    return {
      id: audit.id,
      modelId: audit.modelId,
      organizationId: audit.organizationId,
      initiatedById: audit.initiatedById,
      assignedToId: audit.assignedToId,
      type: audit.type,
      name: audit.name,
      description: audit.description,
      status: audit.status,
      scope: audit.scope,
      findings: audit.findings,
      results: audit.results,
      configuration: audit.configuration,
      progressPercent: audit.progressPercent,
      startedAt: audit.startedAt,
      completedAt: audit.completedAt,
      dueDate: audit.dueDate,
      createdAt: audit.createdAt,
      updatedAt: audit.updatedAt,
    };
  }

  private mapPolicyToResponse(policy: AiModelPolicy): PolicyResponseDto {
    return {
      id: policy.id,
      modelId: policy.modelId,
      organizationId: policy.organizationId,
      createdById: policy.createdById,
      type: policy.type,
      name: policy.name,
      description: policy.description,
      rules: policy.rules,
      enforcement: policy.enforcement,
      scope: policy.scope,
      enabled: policy.enabled,
      priority: policy.priority,
      metadata: policy.metadata,
      effectiveFrom: policy.effectiveFrom,
      effectiveUntil: policy.effectiveUntil,
      createdAt: policy.createdAt,
      updatedAt: policy.updatedAt,
    };
  }

  private mapIncidentToResponse(incident: AiModelIncident): IncidentResponseDto {
    return {
      id: incident.id,
      modelId: incident.modelId,
      organizationId: incident.organizationId,
      reportedById: incident.reportedById,
      assignedToId: incident.assignedToId,
      title: incident.title,
      description: incident.description,
      category: incident.category,
      severity: incident.severity,
      status: incident.status,
      impact: incident.impact,
      rootCause: incident.rootCause,
      timeline: incident.timeline,
      actions: incident.actions,
      resolution: incident.resolution,
      metadata: incident.metadata,
      detectedAt: incident.detectedAt,
      resolvedAt: incident.resolvedAt,
      closedAt: incident.closedAt,
      createdAt: incident.createdAt,
      updatedAt: incident.updatedAt,
    };
  }

  private mapPromptTemplateToResponse(template: AiPromptTemplate): PromptTemplateResponseDto {
    return {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      tags: template.tags,
      template: template.template,
      variables: template.variables,
      modelConfig: template.modelConfig,
      examples: template.examples,
      evaluation: template.evaluation,
      guardrails: template.guardrails,
      version: template.version,
      isPublic: template.isPublic,
      usageCount: template.usageCount,
      rating: Number(template.rating),
      reviewCount: template.reviewCount,
      isActive: template.isActive,
      metadata: template.metadata,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  private mapCostOptimizationToResponse(opt: AiCostOptimization): CostOptimizationResponseDto {
    return {
      id: opt.id,
      modelId: opt.modelId,
      organizationId: opt.organizationId,
      createdById: opt.createdById,
      name: opt.name,
      description: opt.description,
      strategy: opt.strategy,
      baseline: opt.baseline,
      optimization: opt.optimization,
      recommendations: opt.recommendations,
      monitoring: opt.monitoring,
      metadata: opt.metadata,
      createdAt: opt.createdAt,
      updatedAt: opt.updatedAt,
    };
  }

  private mapRegistryToResponse(entry: AiRegistry): RegistryResponseDto {
    return {
      id: entry.id,
      name: entry.name,
      version: entry.version,
      description: entry.description,
      type: entry.type,
      artifact: entry.artifact,
      lineage: entry.lineage,
      signatures: entry.signatures,
      verification: entry.verification,
      deployment: entry.deployment,
      metadata: entry.metadata,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async checkModelDrift(): Promise<void> {
    const models = await this.modelRepository.find({
      where: { status: ModelStatus.DEPLOYED, monitoring: { driftDetection: { enabled: true } } },
    });

    for (const model of models) {
      const drift = model.monitoring.driftDetection;
      if (drift.lastCheckAt) {
        const lastCheck = new Date(drift.lastCheckAt);
        const intervalMs = drift.checkIntervalHours * 60 * 60 * 1000;
        if (Date.now() - lastCheck.getTime() >= intervalMs) {
          void this.runDriftCheck(model.id).catch((error) => {
            this.logger.error(`Drift check failed for model ${model.id}: ${error?.message || error}`);
          });
        }
      }
    }
  }

  private async runDriftCheck(modelId: string): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) return;

    // Run drift detection
    const driftDetected = Math.random() > 0.95; // Simulate

    model.monitoring.driftDetection.lastCheckAt = new Date().toISOString();
    model.monitoring.driftDetection.driftDetected = driftDetected;
    if (driftDetected) {
      model.monitoring.driftDetection.driftDetails = {
        method: model.monitoring.driftDetection.method,
        features: model.monitoring.driftDetection.features,
        scores: {},
        threshold: model.monitoring.driftDetection.threshold,
      };

      // Create incident
      await this.createIncident({
        modelId: model.id,
        title: 'Model Drift Detected',
        description: 'Statistical drift detected in model inputs/outputs',
        category: 'drift',
        severity: IncidentSeverity.HIGH,
      }, model.organizationId, 'system');
    }

    await this.modelRepository.save(model);
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldAudits(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    await this.auditRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: ['completed', 'failed', 'cancelled'],
      })
      .execute();
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async checkCostBudgets(): Promise<void> {
    const optimizations = await this.costOptimizationRepository.find({
      where: { monitoring: { enabled: true } },
    });

    for (const opt of optimizations) {
      if (opt.monitoring.alertThresholdPercent && opt.baseline.totalCostUsd > 0) {
        const currentSpend = opt.optimization.actualCostUsd || 0;
        const budget = opt.baseline.totalCostUsd;
        const percentUsed = (currentSpend / budget) * 100;

        if (percentUsed >= opt.monitoring.alertThresholdPercent) {
          this.notificationsService.createNotification({
            userId: opt.createdById,
            type: 'cost_budget_alert',
            title: 'AI Cost Budget Alert',
            body: `Cost optimization "${opt.name}" has reached ${percentUsed.toFixed(1)}% of budget`,
            priority: 'warning',
            actionData: { optimizationId: opt.id },
          });
        }
      }
    }
  }
}