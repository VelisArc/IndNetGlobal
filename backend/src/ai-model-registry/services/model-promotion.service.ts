import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ModelEntity, ModelStatus } from '../entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus, DeploymentStrategy } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType } from '../entities/model-metrics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelRegistryEventEmitter } from '../events/model-registry.events';
import { AuditService } from '../../audit/audit.service';
import { DomainEventsService } from '../../events/domain-events.service';
import { ModelValidationService, ValidationReport } from './model-validation.service';

export interface PromotionPolicy {
  id: string;
  name: string;
  description: string;
  organization_id: string;
  environments: PromotionEnvironment[];
  auto_promote: boolean;
  validation_required: boolean;
  approval_required: boolean;
  approvers: string[];
  criteria: PromotionCriteria;
  rollback_criteria: RollbackCriteria;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  is_active: boolean;
}

export interface PromotionEnvironment {
  name: string;
  display_name: string;
  order: number;
  target: string;
  required_approvals: number;
  auto_promote_after_hours?: number;
  validation_rules?: string[];
}

export interface PromotionCriteria {
  min_accuracy?: number;
  min_f1?: number;
  max_latency_ms?: number;
  max_error_rate?: number;
  min_throughput_rps?: number;
  max_drift_psi?: number;
  custom_metrics?: Record<string, { min?: number; max?: number }>;
  required_checks: string[];
}

export interface RollbackCriteria {
  error_rate_threshold?: number;
  latency_threshold_ms?: number;
  drift_psi_threshold?: number;
  custom_metric_thresholds?: Record<string, number>;
  evaluation_window_minutes: number;
  min_requests: number;
}

export interface PromotionRequest {
  model_id: string;
  version_id: string;
  from_environment: string;
  to_environment: string;
  policy_id?: string;
  force?: boolean;
  notes?: string;
}

export interface PromotionExecution {
  id: string;
  request: PromotionRequest;
  policy: PromotionPolicy;
  status: 'pending' | 'validating' | 'awaiting_approval' | 'approved' | 'deploying' | 'completed' | 'failed' | 'rolled_back' | 'cancelled';
  current_step: number;
  total_steps: number;
  steps: PromotionStep[];
  validation_report?: ValidationReport;
  approvals: PromotionApproval[];
  deployment_id?: string;
  rollback_deployment_id?: string;
  started_at: Date;
  completed_at?: Date;
  error?: string;
}

export interface PromotionStep {
  name: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  started_at?: Date;
  completed_at?: Date;
  error?: string;
  output?: any;
}

export interface PromotionApproval {
  approver_id: string;
  approver_name: string;
  environment: string;
  status: 'pending' | 'approved' | 'rejected';
  comment?: string;
  timestamp: Date;
}

export interface CanaryConfig {
  traffic_percentage: number;
  duration_minutes: number;
  success_criteria: Record<string, number>;
  auto_promote: boolean;
  auto_rollback: boolean;
}

@Injectable()
export class ModelPromotionService {
  private readonly logger = new Logger(ModelPromotionService.name);
  private readonly policies: Map<string, PromotionPolicy> = new Map();
  private readonly executions: Map<string, PromotionExecution> = new Map();

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly registryEvents: ModelRegistryEventEmitter,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
    private readonly validationService: ModelValidationService,
  ) {
    this.registerDefaultPolicies();
  }

  private registerDefaultPolicies(): void {
    const defaultPolicy: PromotionPolicy = {
      id: 'default',
      name: 'Default Promotion Policy',
      description: 'Standard promotion policy with validation and approval',
      organization_id: '',
      environments: [
        { name: 'development', display_name: 'Development', order: 1, target: 'dev', required_approvals: 0 },
        { name: 'staging', display_name: 'Staging', order: 2, target: 'staging', required_approvals: 1, validation_rules: ['model_performance', 'model_security', 'deployment_readiness'] },
        { name: 'production', display_name: 'Production', order: 3, target: 'prod', required_approvals: 2, auto_promote_after_hours: 24, validation_rules: ['model_performance', 'model_fairness', 'model_security', 'model_privacy', 'deployment_readiness', 'resource_requirements', 'monitoring_coverage', 'regulatory_compliance'] },
      ],
      auto_promote: false,
      validation_required: true,
      approval_required: true,
      approvers: [],
      criteria: {
        min_accuracy: 0.8,
        min_f1: 0.75,
        max_latency_ms: 500,
        max_error_rate: 0.01,
        max_drift_psi: 0.2,
        required_checks: ['model_performance', 'model_security'],
      },
      rollback_criteria: {
        error_rate_threshold: 0.05,
        latency_threshold_ms: 2000,
        drift_psi_threshold: 0.3,
        evaluation_window_minutes: 30,
        min_requests: 100,
      },
      created_at: new Date(),
      updated_at: new Date(),
      created_by: 'system',
      is_active: true,
    };

    this.policies.set('default', defaultPolicy);
  }

  async createPolicy(policy: Omit<PromotionPolicy, 'id' | 'created_at' | 'updated_at'>): Promise<PromotionPolicy> {
    const id = `policy_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newPolicy: PromotionPolicy = {
      ...policy,
      id,
      created_at: new Date(),
      updated_at: new Date(),
    };
    this.policies.set(id, newPolicy);
    return newPolicy;
  }

  async getPolicy(policyId: string): Promise<PromotionPolicy | undefined> {
    return this.policies.get(policyId);
  }

  async listPolicies(organizationId: string): Promise<PromotionPolicy[]> {
    return Array.from(this.policies.values()).filter(p => p.organization_id === organizationId || p.organization_id === '');
  }

  async updatePolicy(policyId: string, updates: Partial<PromotionPolicy>): Promise<PromotionPolicy> {
    const policy = this.policies.get(policyId);
    if (!policy) {
      throw new NotFoundException('Policy not found');
    }
    const updated = { ...policy, ...updates, updated_at: new Date() };
    this.policies.set(policyId, updated);
    return updated;
  }

  async deletePolicy(policyId: string): Promise<void> {
    if (policyId === 'default') {
      throw new BadRequestException('Cannot delete default policy');
    }
    this.policies.delete(policyId);
  }

  async promoteModel(
    organizationId: string,
    userId: string,
    request: PromotionRequest
  ): Promise<PromotionExecution> {
    const model = await this.modelRepo.findOneOrFail({
      where: { id: request.model_id, organization_id: organizationId },
    });
    const version = await this.versionRepo.findOneOrFail({
      where: { id: request.version_id, model_id: request.model_id },
    });

    if (version.status !== ModelVersionStatus.VALIDATED) {
      throw new BadRequestException('Only validated versions can be promoted');
    }

    // Determine policy
    let policy = request.policy_id ? this.policies.get(request.policy_id) : null;
    if (!policy) {
      policy = this.policies.get('default')!;
    }

    // Validate environment order
    const fromEnv = policy.environments.find(e => e.name === request.from_environment);
    const toEnv = policy.environments.find(e => e.name === request.to_environment);
    if (!fromEnv || !toEnv) {
      throw new BadRequestException('Invalid environment specified');
    }
    if (toEnv.order <= fromEnv.order) {
      throw new BadRequestException('Target environment must be higher than source environment');
    }

    // Create execution
    const executionId = `promo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const steps = this.buildPromotionSteps(policy, request.from_environment, request.to_environment);

    const execution: PromotionExecution = {
      id: executionId,
      request,
      policy,
      status: 'pending',
      current_step: 0,
      total_steps: steps.length,
      steps,
      approvals: [],
      started_at: new Date(),
    };

    this.executions.set(executionId, execution);

    // Start execution asynchronously
    this.executePromotion(organizationId, userId, executionId).catch(err => {
      this.logger.error(`Promotion ${executionId} failed`, err);
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_promotion_started',
      resource_type: 'ai_model',
      resource_id: request.model_id,
      metadata: { version_id: request.version_id, from: request.from_environment, to: request.to_environment, policy: policy.id },
    });

    return execution;
  }

  private buildPromotionSteps(policy: PromotionPolicy, fromEnv: string, toEnv: string): PromotionStep[] {
    const envs = policy.environments.filter(e => e.order > policy.environments.find(x => x.name === fromEnv)!.order && e.order <= policy.environments.find(x => x.name === toEnv)!.order);
    const steps: PromotionStep[] = [];

    for (const env of envs) {
      if (policy.validation_required && env.validation_rules && env.validation_rules.length > 0) {
        steps.push({
          name: `validate_${env.name}`,
          description: `Run validation checks for ${env.display_name}`,
          status: 'pending',
        });
      }

      if (policy.approval_required && env.required_approvals > 0) {
        steps.push({
          name: `approve_${env.name}`,
          description: `Obtain ${env.required_approvals} approval(s) for ${env.display_name}`,
          status: 'pending',
        });
      }

      steps.push({
        name: `deploy_${env.name}`,
        description: `Deploy to ${env.display_name} environment`,
        status: 'pending',
      });

      if (env.name !== toEnv) {
        steps.push({
          name: `monitor_${env.name}`,
          description: `Monitor deployment in ${env.display_name}`,
          status: 'pending',
        });
      }
    }

    return steps;
  }

  private async executePromotion(organizationId: string, userId: string, executionId: string): Promise<void> {
    const execution = this.executions.get(executionId);
    if (!execution) return;

    const { request, policy, steps } = execution;
    execution.status = 'validating';

    try {
      for (let i = 0; i < steps.length; i++) {
        execution.current_step = i + 1;
        const step = steps[i];
        step.status = 'running';
        step.started_at = new Date();

        try {
          if (step.name.startsWith('validate_')) {
            await this.runValidationStep(organizationId, execution, step);
          } else if (step.name.startsWith('approve_')) {
            await this.runApprovalStep(organizationId, execution, step);
          } else if (step.name.startsWith('deploy_')) {
            await this.runDeploymentStep(organizationId, userId, execution, step);
          } else if (step.name.startsWith('monitor_')) {
            await this.runMonitoringStep(organizationId, execution, step);
          }

          step.status = 'completed';
          step.completed_at = new Date();
        } catch (error) {
          step.status = 'failed';
          step.error = error.message;
          throw error;
        }
      }

      execution.status = 'completed';
      execution.completed_at = new Date();

      // Update model status
      await this.updateModelStatus(organizationId, request.model_id, ModelStatus.PRODUCTION);

      // Emit promotion event
      this.registryEvents.emitModelPromoted({
        modelId: request.model_id,
        fromVersionId: request.version_id,
        toVersionId: request.version_id,
        organizationId,
        promotedBy: userId,
        environment: request.to_environment,
      });

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'model_promotion_completed',
        resource_type: 'ai_model',
        resource_id: request.model_id,
        metadata: { version_id: request.version_id, to_environment: request.to_environment },
      });
    } catch (error) {
      execution.status = 'failed';
      execution.error = error.message;
      execution.completed_at = new Date();

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'model_promotion_failed',
        resource_type: 'ai_model',
        resource_id: request.model_id,
        metadata: { version_id: request.version_id, error: error.message },
      });
    }
  }

  private async runValidationStep(organizationId: string, execution: PromotionExecution, step: PromotionStep): Promise<void> {
    const envName = step.name.replace('validate_', '');
    const env = execution.policy.environments.find(e => e.name === envName);
    if (!env || !env.validation_rules) return;

    const report = await this.validationService.validateModel(
      execution.request.model_id,
      execution.request.version_id,
      execution.deployment_id,
      env.validation_rules,
      execution.request.notes ? 'promotion' : undefined
    );

    execution.validation_report = report;
    step.output = { report_id: `val_${Date.now()}`, overall_score: report.overallScore, overall_status: report.overallStatus };

    if (report.overallStatus === 'critical' || report.overallStatus === 'failed') {
      throw new Error(`Validation failed: ${report.overallStatus} - ${report.results.filter(r => !r.passed).map(r => r.message).join('; ')}`);
    }
  }

  private async runApprovalStep(organizationId: string, execution: PromotionExecution, step: PromotionStep): Promise<void> {
    const envName = step.name.replace('approve_', '');
    const env = execution.policy.environments.find(e => e.name === envName);
    if (!env) return;

    // In production, this would wait for actual approvals
    // For now, auto-approve if no specific approvers required
    const requiredApprovals = env.required_approvals;
    if (requiredApprovals === 0) {
      step.status = 'completed';
      step.completed_at = new Date();
      return;
    }

    // Check if we have enough approvals
    const approvalsForEnv = execution.approvals.filter(a => a.environment === envName && a.status === 'approved');
    if (approvalsForEnv.length >= requiredApprovals) {
      step.status = 'completed';
      step.completed_at = new Date();
      return;
    }

    // Wait for approvals (in production, this would be event-driven)
    // For now, throw to indicate manual approval needed
    throw new Error(`Awaiting ${requiredApprovals} approval(s) for ${env.display_name}`);
  }

  async addApproval(
    executionId: string,
    approverId: string,
    approverName: string,
    environment: string,
    status: 'approved' | 'rejected',
    comment?: string
  ): Promise<PromotionExecution> {
    const execution = this.executions.get(executionId);
    if (!execution) {
      throw new NotFoundException('Promotion execution not found');
    }

    if (execution.status !== 'awaiting_approval' && execution.status !== 'validating') {
      throw new BadRequestException('Execution is not awaiting approval');
    }

    const approval: PromotionApproval = {
      approver_id: approverId,
      approver_name: approverName,
      environment,
      status,
      comment,
      timestamp: new Date(),
    };

    execution.approvals.push(approval);

    if (status === 'rejected') {
      execution.status = 'cancelled';
      execution.completed_at = new Date();
      execution.error = `Rejected by ${approverName}: ${comment}`;
    }

    return execution;
  }

  private async runDeploymentStep(organizationId: string, userId: string, execution: PromotionExecution, step: PromotionStep): Promise<void> {
    const envName = step.name.replace('deploy_', '');
    const env = execution.policy.environments.find(e => e.name === envName);
    if (!env) return;

    // Check if deployment already exists for this version in this environment
    let deployment = await this.deploymentRepo.findOne({
      where: {
        model_id: execution.request.model_id,
        version_id: execution.request.version_id,
        organization_id: organizationId,
        // Would match by environment tag in real implementation
      },
    });

    if (!deployment) {
      // Create new deployment
      deployment = await this.deploymentRepo.save({
        organization_id: organizationId,
        model_id: execution.request.model_id,
        version_id: execution.request.version_id,
        name: `${execution.request.model_id}-${envName}-${Date.now()}`,
        status: DeploymentStatus.PENDING,
        target: env.target as any,
        strategy: DeploymentStrategy.ROLLING,
        configuration: {
          replicas: envName === 'production' ? 3 : 1,
          min_replicas: envName === 'production' ? 2 : 1,
          max_replicas: envName === 'production' ? 10 : 3,
        },
        created_by: userId,
        tags: [envName],
      });
    }

    execution.deployment_id = deployment.id;
    step.output = { deployment_id: deployment.id };

    // Update deployment status to deploying
    deployment.status = DeploymentStatus.DEPLOYING;
    await this.deploymentRepo.save(deployment);

    // In production, this would trigger actual deployment (K8s, serverless, etc.)
    // For now, simulate deployment
    await this.simulateDeployment(deployment.id);

    deployment.status = DeploymentStatus.RUNNING;
    deployment.deployed_at = new Date();
    deployment.endpoint_url = `https://${env.target}.example.com/models/${execution.request.model_id}`;
    await this.deploymentRepo.save(deployment);
  }

  private async simulateDeployment(deploymentId: string): Promise<void> {
    // Simulate deployment time
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  private async runMonitoringStep(organizationId: string, execution: PromotionExecution, step: PromotionStep): Promise<void> {
    const envName = step.name.replace('monitor_', '');
    const env = execution.policy.environments.find(e => e.name === envName);
    if (!env) return;

    // Check rollback criteria during monitoring window
    const rollbackCriteria = execution.policy.rollback_criteria;
    const windowMs = rollbackCriteria.evaluation_window_minutes * 60 * 1000;
    const startTime = new Date(Date.now() - windowMs);

    const metrics = await this.metricsRepo.find({
      where: {
        deployment_id: execution.deployment_id,
        timestamp: In([startTime, new Date()]),
      },
    });

    // Check error rate
    const errorMetrics = metrics.filter(m => m.metric_type === MetricType.ERROR_RATE);
    if (errorMetrics.length >= rollbackCriteria.min_requests) {
      const avgErrorRate = errorMetrics.reduce((sum, m) => sum + Number(m.value), 0) / errorMetrics.length;
      if (rollbackCriteria.error_rate_threshold && avgErrorRate > rollbackCriteria.error_rate_threshold) {
        throw new Error(`Error rate ${avgErrorRate.toFixed(3)} exceeds threshold ${rollbackCriteria.error_rate_threshold}`);
      }
    }

    // Check latency
    const latencyMetrics = metrics.filter(m => m.metric_type === MetricType.LATENCY);
    if (latencyMetrics.length > 0) {
      const avgLatency = latencyMetrics.reduce((sum, m) => sum + Number(m.value), 0) / latencyMetrics.length;
      if (rollbackCriteria.latency_threshold_ms && avgLatency > rollbackCriteria.latency_threshold_ms) {
        throw new Error(`Latency ${avgLatency.toFixed(0)}ms exceeds threshold ${rollbackCriteria.latency_threshold_ms}ms`);
      }
    }

    // Check drift
    const driftMetrics = metrics.filter(m => m.metric_type === MetricType.DRIFT);
    if (driftMetrics.length > 0) {
      const latestDrift = driftMetrics[driftMetrics.length - 1];
      const psiValue = latestDrift.metadata?.psi_value || 0;
      if (rollbackCriteria.drift_psi_threshold && psiValue > rollbackCriteria.drift_psi_threshold) {
        throw new Error(`Drift PSI ${psiValue.toFixed(3)} exceeds threshold ${rollbackCriteria.drift_psi_threshold}`);
      }
    }

    step.output = { monitoring_passed: true, metrics_checked: metrics.length };
  }

  private async updateModelStatus(organizationId: string, modelId: string, status: ModelStatus): Promise<void> {
    await this.modelRepo.update(
      { id: modelId, organization_id: organizationId },
      { status, updated_at: new Date() }
    );
  }

  async getExecution(executionId: string): Promise<PromotionExecution | undefined> {
    return this.executions.get(executionId);
  }

  async listExecutions(
    organizationId: string,
    filters: { model_id?: string; status?: PromotionExecution['status']; limit?: number } = {}
  ): Promise<PromotionExecution[]> {
    let executions = Array.from(this.executions.values());

    if (filters.model_id) {
      executions = executions.filter(e => e.request.model_id === filters.model_id);
    }
    if (filters.status) {
      executions = executions.filter(e => e.status === filters.status);
    }

    executions.sort((a, b) => b.started_at.getTime() - a.started_at.getTime());

    return filters.limit ? executions.slice(0, filters.limit) : executions;
  }

  async rollbackPromotion(
    organizationId: string,
    userId: string,
    executionId: string,
    reason: string
  ): Promise<PromotionExecution> {
    const execution = this.executions.get(executionId);
    if (!execution) {
      throw new NotFoundException('Promotion execution not found');
    }

    if (execution.status !== 'completed') {
      throw new BadRequestException('Can only rollback completed promotions');
    }

    execution.status = 'rolled_back';
    execution.completed_at = new Date();
    execution.error = `Rolled back: ${reason}`;

    // Create rollback deployment (deploy previous version)
    if (execution.deployment_id) {
      const currentDeployment = await this.deploymentRepo.findOneOrFail({
        where: { id: execution.deployment_id },
      });

      // Find previous version
      const versions = await this.versionRepo.find({
        where: { model_id: execution.request.model_id, organization_id: organizationId },
        order: { version_number: 'DESC' },
      });

      const currentVersionIndex = versions.findIndex(v => v.id === execution.request.version_id);
      if (currentVersionIndex < versions.length - 1) {
        const previousVersion = versions[currentVersionIndex + 1];

        const rollbackDeployment = await this.deploymentRepo.save(
          this.deploymentRepo.create({
            organization_id: organizationId,
            model_id: execution.request.model_id,
            version_id: previousVersion.id,
            name: `rollback-${currentDeployment.name}-${Date.now()}`,
            status: DeploymentStatus.PENDING,
            target: currentDeployment.target,
            strategy: DeploymentStrategy.ROLLING,
            configuration: currentDeployment.configuration,
            rollback_info: {
              previous_deployment_id: currentDeployment.id,
              reason,
              rolled_back_at: new Date(),
              rolled_back_by: userId,
            },
            created_by: userId,
          }),
        );

        execution.rollback_deployment_id = rollbackDeployment.id;

        // Simulate rollback deployment
        rollbackDeployment.status = DeploymentStatus.RUNNING;
        rollbackDeployment.deployed_at = new Date();
        await this.deploymentRepo.save(rollbackDeployment);

        // Stop current deployment
        currentDeployment.status = DeploymentStatus.STOPPED;
        currentDeployment.stopped_at = new Date();
        await this.deploymentRepo.save(currentDeployment);
      }
    }

    // Update model status
    await this.updateModelStatus(organizationId, execution.request.model_id, ModelStatus.STAGING);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_promotion_rolled_back',
      resource_type: 'ai_model',
      resource_id: execution.request.model_id,
      metadata: { version_id: execution.request.version_id, reason },
    });

    return execution;
  }

  async setupCanaryDeployment(
    organizationId: string,
    userId: string,
    modelId: string,
    versionId: string,
    config: CanaryConfig
  ): Promise<ModelDeploymentEntity> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId, organization_id: organizationId } });
    const version = await this.versionRepo.findOneOrFail({ where: { id: versionId, model_id: modelId } });

    // Get current production deployment
    const currentDeployment = await this.deploymentRepo.findOne({
      where: {
        model_id: modelId,
        organization_id: organizationId,
        status: DeploymentStatus.RUNNING,
      },
      order: { deployed_at: 'DESC' },
    });

    if (!currentDeployment) {
      throw new BadRequestException('No current production deployment found for canary');
    }

    // Create canary deployment
    const canaryDeployment = await this.deploymentRepo.save(
      this.deploymentRepo.create({
        organization_id: organizationId,
        model_id: modelId,
        version_id: versionId,
        name: `${model.name}-canary-${Date.now()}`,
        status: DeploymentStatus.PENDING,
        target: currentDeployment.target,
        strategy: DeploymentStrategy.CANARY,
        configuration: {
          ...currentDeployment.configuration,
          traffic_split: {
            [currentDeployment.version_id]: 100 - config.traffic_percentage,
            [versionId]: config.traffic_percentage,
          },
          canary_config: config,
        },
        created_by: userId,
        tags: ['canary'],
      }),
    );

    canaryDeployment.status = DeploymentStatus.DEPLOYING;
    await this.deploymentRepo.save(canaryDeployment);

    // Simulate deployment
    await this.simulateDeployment(canaryDeployment.id);

    canaryDeployment.status = DeploymentStatus.RUNNING;
    canaryDeployment.deployed_at = new Date();
    await this.deploymentRepo.save(canaryDeployment);

    // Start canary evaluation
    this.evaluateCanary(organizationId, canaryDeployment.id, config).catch(err => {
      this.logger.error(`Canary evaluation failed`, err);
    });

    return canaryDeployment;
  }

  private async evaluateCanary(
    organizationId: string,
    canaryDeploymentId: string,
    config: CanaryConfig
  ): Promise<void> {
    const canaryDeployment = await this.deploymentRepo.findOneOrFail({ where: { id: canaryDeploymentId } });
    const modelId = canaryDeployment.model_id;

    const durationMs = config.duration_minutes * 60 * 1000;
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + durationMs);

    // Wait for evaluation window
    await new Promise(resolve => setTimeout(resolve, durationMs));

    // Evaluate metrics
    const metrics = await this.metricsRepo.find({
      where: {
        deployment_id: canaryDeploymentId,
        timestamp: In([startTime, endTime]),
      },
    });

    let success = true;
    const results: Record<string, { expected: number; actual: number }> = {};

    for (const [metricName, threshold] of Object.entries(config.success_criteria)) {
      const metricValues = metrics.filter(m => m.metric_name === metricName);
      if (metricValues.length > 0) {
        const avg = metricValues.reduce((sum, m) => sum + Number(m.value), 0) / metricValues.length;
        results[metricName] = { expected: threshold, actual: avg };
        if (avg > threshold) {
          success = false;
        }
      }
    }

    if (success && config.auto_promote) {
      // Promote canary to full traffic
      await this.promoteCanary(organizationId, canaryDeploymentId);
    } else if (!success && config.auto_rollback) {
      // Rollback canary
      await this.rollbackCanary(organizationId, canaryDeploymentId);
    }
  }

  private async promoteCanary(organizationId: string, canaryDeploymentId: string): Promise<void> {
    const canaryDeployment = await this.deploymentRepo.findOneOrFail({ where: { id: canaryDeploymentId } });

    // Update canary to 100% traffic
    canaryDeployment.configuration.traffic_split = {
      [canaryDeployment.version_id]: 100,
    };
    canaryDeployment.tags = ['production'];
    await this.deploymentRepo.save(canaryDeployment);

    // Update model status
    await this.modelRepo.update(
      { id: canaryDeployment.model_id, organization_id: organizationId },
      { status: ModelStatus.PRODUCTION }
    );
  }

  private async rollbackCanary(organizationId: string, canaryDeploymentId: string): Promise<void> {
    const canaryDeployment = await this.deploymentRepo.findOneOrFail({ where: { id: canaryDeploymentId } });

    // Stop canary deployment
    canaryDeployment.status = DeploymentStatus.STOPPED;
    canaryDeployment.stopped_at = new Date();
    canaryDeployment.rollback_info = {
      reason: 'Canary evaluation failed',
      rolled_back_at: new Date(),
    };
    await this.deploymentRepo.save(canaryDeployment);
  }

  // Scheduled cleanup of old executions
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldExecutions(): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days
    for (const [id, execution] of this.executions.entries()) {
      if (execution.started_at < cutoff && ['completed', 'failed', 'cancelled', 'rolled_back'].includes(execution.status)) {
        this.executions.delete(id);
      }
    }
  }
}