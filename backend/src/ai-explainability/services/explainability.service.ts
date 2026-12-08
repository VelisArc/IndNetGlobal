import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

import {
  ModelExplanationEntity,
  BiasAssessmentEntity,
  ModelDriftDetectionEntity,
  ExplanationTemplateEntity,
  CounterfactualExplanationEntity,
  ExplanationMethod,
  ExplanationScope,
  ExplanationStatus,
  BiasMetric,
  DriftType,
  ExplainabilityEntities,
} from '../entities/explainability.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelEntity } from '../../ai-model-registry/entities/model.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface ExplanationProgress {
  explanationId: string;
  progress: number;
  currentSample: number;
  totalSamples: number;
  estimatedTimeRemaining: number;
}

export interface ExplanationFilters {
  modelId?: string;
  method?: ExplanationMethod;
  scope?: ExplanationScope;
  status?: ExplanationStatus;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ExplainabilityService {
  private readonly pythonServiceUrl: string;
  private readonly maxConcurrentExplanations: number;
  private activeExplanations: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    @InjectRepository(ModelExplanationEntity)
    private readonly explanationRepository: Repository<ModelExplanationEntity>,
    @InjectRepository(BiasAssessmentEntity)
    private readonly biasRepository: Repository<BiasAssessmentEntity>,
    @InjectRepository(ModelDriftDetectionEntity)
    private readonly driftRepository: Repository<ModelDriftDetectionEntity>,
    @InjectRepository(ExplanationTemplateEntity)
    private readonly templateRepository: Repository<ExplanationTemplateEntity>,
    @InjectRepository(CounterfactualExplanationEntity)
    private readonly counterfactualRepository: Repository<CounterfactualExplanationEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ModelEntity)
    private readonly modelRegistryRepository: Repository<ModelEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {
    this.pythonServiceUrl = this.configService.get('EXPLAINABILITY_PYTHON_SERVICE_URL') || 'http://localhost:8002';
    this.maxConcurrentExplanations = this.configService.get('EXPLAINABILITY_MAX_CONCURRENT') || 5;
  }

  async createExplanation(
    organizationId: string,
    userId: string,
    dto: any,
  ): Promise<ModelExplanationEntity> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id: dto.modelId, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const explanation = this.explanationRepository.create({
      organizationId,
      modelId: dto.modelId,
      name: dto.name,
      description: dto.description,
      method: dto.method,
      scope: dto.scope,
      methodConfig: dto.methodConfig,
      inputDataConfig: dto.inputDataConfig,
      outputConfig: dto.outputConfig || {
        format: 'json',
        includeVisualizations: true,
        includeRawValues: true,
      },
      status: ExplanationStatus.PENDING,
      createdBy: userId,
      isScheduled: dto.isScheduled || false,
      scheduleCron: dto.scheduleCron,
      nextRunAt: dto.scheduleCron ? this.calculateNextRun(dto.scheduleCron) : null,
    });

    const savedExplanation = await this.explanationRepository.save(explanation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.explanation.create',
      resourceType: 'model_explanation',
      resourceId: savedExplanation.id,
      metadata: { name: dto.name, method: dto.method, scope: dto.scope, modelId: dto.modelId },
    });

    this.eventEmitter.emit('explainability.explanation.created', {
      explanationId: savedExplanation.id,
      organizationId,
      userId,
    });

    await this.queueExplanation(savedExplanation.id);

    return savedExplanation;
  }

  async getExplanation(organizationId: string, explanationId: string): Promise<ModelExplanationEntity> {
    const explanation = await this.explanationRepository.findOne({
      where: { id: explanationId, organizationId },
      relations: ['model', 'organization', 'creator'],
    });
    if (!explanation) {
      throw new NotFoundException('Explanation not found');
    }
    return explanation;
  }

  async listExplanations(organizationId: string, filters: ExplanationFilters): Promise<PaginatedResult<ModelExplanationEntity>> {
    const {
      modelId,
      method,
      scope,
      status,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = filters;

    const queryBuilder = this.explanationRepository.createQueryBuilder('explanation')
      .where('explanation.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('explanation.model', 'model')
      .leftJoinAndSelect('explanation.creator', 'creator');

    if (modelId) {
      queryBuilder.andWhere('explanation.modelId = :modelId', { modelId });
    }

    if (method) {
      queryBuilder.andWhere('explanation.method = :method', { method });
    }

    if (scope) {
      queryBuilder.andWhere('explanation.scope = :scope', { scope });
    }

    if (status) {
      queryBuilder.andWhere('explanation.status = :status', { status });
    }

    if (search) {
      queryBuilder.andWhere(
        '(explanation.name ILIKE :search OR explanation.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'status', 'method', 'scope', 'startedAt', 'completedAt'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`explanation.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async cancelExplanation(organizationId: string, explanationId: string, userId: string): Promise<ModelExplanationEntity> {
    const explanation = await this.getExplanation(organizationId, explanationId);

    if (![ExplanationStatus.PENDING, ExplanationStatus.RUNNING].includes(explanation.status)) {
      throw new BadRequestException('Can only cancel pending or running explanations');
    }

    explanation.status = ExplanationStatus.CANCELLED;
    explanation.completedAt = new Date();
    explanation.errorMessage = 'Cancelled by user';

    const timeout = this.activeExplanations.get(explanationId);
    if (timeout) {
      clearTimeout(timeout);
      this.activeExplanations.delete(explanationId);
    }

    const updatedExplanation = await this.explanationRepository.save(explanation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.explanation.cancel',
      resourceType: 'model_explanation',
      resourceId: explanationId,
    });

    this.eventEmitter.emit('explainability.explanation.cancelled', {
      explanationId,
      organizationId,
      userId,
    });

    return updatedExplanation;
  }

  async deleteExplanation(organizationId: string, explanationId: string, userId: string): Promise<void> {
    const explanation = await this.getExplanation(organizationId, explanationId);

    if (explanation.status === ExplanationStatus.RUNNING) {
      throw new BadRequestException('Cannot delete running explanation');
    }

    await this.explanationRepository.remove(explanation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.explanation.delete',
      resourceType: 'model_explanation',
      resourceId: explanationId,
    });
  }

  async getExplanationProgress(organizationId: string, explanationId: string): Promise<any> {
    const explanation = await this.getExplanation(organizationId, explanationId);
    return {
      explanationId: explanation.id,
      status: explanation.status,
      progress: explanation.progress,
      results: explanation.results,
      metadata: explanation.metadata,
    };
  }

  async getExplanationResults(organizationId: string, explanationId: string): Promise<any> {
    const explanation = await this.getExplanation(organizationId, explanationId);
    
    if (explanation.status !== ExplanationStatus.COMPLETED) {
      throw new BadRequestException('Explanation not completed yet');
    }

    return explanation.results;
  }

  async getExplanationVisualizations(organizationId: string, explanationId: string): Promise<any> {
    const explanation = await this.getExplanation(organizationId, explanationId);
    
    if (!explanation.results?.visualizations) {
      throw new NotFoundException('No visualizations available for this explanation');
    }

    return explanation.results.visualizations;
  }

  async createBiasAssessment(
    organizationId: string,
    userId: string,
    dto: any,
  ): Promise<BiasAssessmentEntity> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id: dto.modelId, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Model not found');
    }

    let explanation: ModelExplanationEntity | null = null;
    if (dto.explanationId) {
      explanation = await this.explanationRepository.findOne({
        where: { id: dto.explanationId, organizationId },
      });
      if (!explanation) {
        throw new NotFoundException('Explanation not found');
      }
    }

    const assessment = this.biasRepository.create({
      organizationId,
      modelId: dto.modelId,
      explanationId: dto.explanationId,
      name: dto.name,
      description: dto.description,
      protectedAttributes: dto.protectedAttributes,
      targetVariable: dto.targetVariable,
      favorableOutcome: dto.favorableOutcome,
      metrics: dto.metrics.map((m: any) => ({
        ...m,
        value: 0,
        passed: false,
      })),
      overallScore: 0,
      overallPassed: false,
      datasetConfig: dto.datasetConfig,
      mitigationConfig: dto.mitigationConfig,
      status: 'pending',
      createdBy: userId,
      isScheduled: dto.isScheduled || false,
      scheduleCron: dto.scheduleCron,
    });

    const savedAssessment = await this.biasRepository.save(assessment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.bias_assessment.create',
      resourceType: 'bias_assessment',
      resourceId: savedAssessment.id,
      metadata: { name: dto.name, modelId: dto.modelId, protectedAttributes: dto.protectedAttributes.map((a: any) => a.name) },
    });

    this.eventEmitter.emit('explainability.bias_assessment.created', {
      assessmentId: savedAssessment.id,
      organizationId,
      userId,
    });

    this.runBiasAssessment(savedAssessment.id).catch(err => {
      console.error(`Bias assessment ${savedAssessment.id} failed:`, err);
    });

    return savedAssessment;
  }

  private async runBiasAssessment(assessmentId: string): Promise<void> {
    const assessment = await this.biasRepository.findOne({ where: { id: assessmentId } });
    if (!assessment) return;

    assessment.status = 'running';
    assessment.startedAt = new Date();
    await this.biasRepository.save(assessment);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/bias/assess`, {
          assessmentId,
          modelId: assessment.modelId,
          protectedAttributes: assessment.protectedAttributes,
          targetVariable: assessment.targetVariable,
          favorableOutcome: assessment.favorableOutcome,
          metrics: assessment.metrics.map((m: any) => m.name),
          datasetConfig: assessment.datasetConfig,
          mitigationConfig: assessment.mitigationConfig,
        }),
      );

      const results = response.data.results;
      
      assessment.metrics = assessment.metrics.map((m: any, idx: number) => ({
        ...m,
        value: results.metrics[m.name]?.value || 0,
        passed: results.metrics[m.name]?.passed || false,
        confidenceInterval: results.metrics[m.name]?.confidenceInterval,
        details: results.metrics[m.name]?.details,
      }));

      assessment.overallScore = results.overallScore;
      assessment.overallPassed = results.overallPassed;
      assessment.mitigationResults = results.mitigationResults;
      assessment.status = 'completed';
      assessment.completedAt = new Date();

      await this.biasRepository.save(assessment);

      this.eventEmitter.emit('explainability.bias_assessment.completed', {
        assessmentId,
        organizationId: assessment.organizationId,
        overallScore: assessment.overallScore,
        overallPassed: assessment.overallPassed,
      });

      if (!assessment.overallPassed) {
        await this.notificationsService.createNotification({
          userId: assessment.createdBy,
          type: 'bias_assessment_failed',
          title: 'Bias Assessment Failed',
          body: `Bias assessment "${assessment.name}" detected bias issues. Overall score: ${assessment.overallScore.toFixed(2)}`,
          action_data: { assessmentId, overallScore: assessment.overallScore },
        });
      }
    } catch (error) {
      assessment.status = 'failed';
      assessment.errorMessage = error.message;
      assessment.completedAt = new Date();
      await this.biasRepository.save(assessment);

      this.eventEmitter.emit('explainability.bias_assessment.failed', {
        assessmentId,
        organizationId: assessment.organizationId,
        error: error.message,
      });
    }
  }

  async getBiasAssessment(organizationId: string, assessmentId: string): Promise<BiasAssessmentEntity> {
    const assessment = await this.biasRepository.findOne({
      where: { id: assessmentId, organizationId },
      relations: ['model', 'explanation', 'organization', 'creator'],
    });
    if (!assessment) {
      throw new NotFoundException('Bias assessment not found');
    }
    return assessment;
  }

  async listBiasAssessments(organizationId: string, filters: any): Promise<PaginatedResult<BiasAssessmentEntity>> {
    const { modelId, protectedAttribute, status, page = 1, limit = 20 } = filters;

    const queryBuilder = this.biasRepository.createQueryBuilder('assessment')
      .where('assessment.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('assessment.model', 'model')
      .leftJoinAndSelect('assessment.explanation', 'explanation')
      .leftJoinAndSelect('assessment.creator', 'creator');

    if (modelId) {
      queryBuilder.andWhere('assessment.modelId = :modelId', { modelId });
    }

    if (protectedAttribute) {
      queryBuilder.andWhere('EXISTS (SELECT 1 FROM jsonb_array_elements(assessment.protectedAttributes) attr WHERE attr->>\'name\' = :protectedAttribute)', { protectedAttribute });
    }

    if (status) {
      queryBuilder.andWhere('assessment.status = :status', { status });
    }

    queryBuilder.orderBy('assessment.createdAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async detectDrift(organizationId: string, userId: string, dto: any): Promise<ModelDriftDetectionEntity> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id: dto.modelId, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const drift = this.driftRepository.create({
      organizationId,
      modelId: dto.modelId,
      driftType: dto.driftType,
      detectionMethod: dto.detectionMethod,
      referenceWindow: dto.referenceWindow,
      currentWindow: dto.currentWindow,
      driftScore: 0,
      threshold: dto.threshold,
      driftDetected: false,
      severity: 'low',
      status: 'detected',
      detectedAt: new Date(),
    });

    const savedDrift = await this.driftRepository.save(drift);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.drift.detect',
      resourceType: 'model_drift_detection',
      resourceId: savedDrift.id,
      metadata: { modelId: dto.modelId, driftType: dto.driftType },
    });

    this.runDriftDetection(savedDrift.id, dto.autoAcknowledge).catch(err => {
      console.error(`Drift detection ${savedDrift.id} failed:`, err);
    });

    return savedDrift;
  }

  private async runDriftDetection(driftId: string, autoAcknowledge?: boolean): Promise<void> {
    const drift = await this.driftRepository.findOne({ where: { id: driftId } });
    if (!drift) return;

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/drift/detect`, {
          driftId,
          driftType: drift.driftType,
          detectionMethod: drift.detectionMethod,
          referenceWindow: drift.referenceWindow,
          currentWindow: drift.currentWindow,
        }),
      );

      const results = response.data.results;

      drift.driftScore = results.driftScore;
      drift.threshold = results.threshold || drift.threshold;
      drift.driftDetected = results.driftDetected;
      drift.severity = results.severity;
      drift.affectedFeatures = results.affectedFeatures;
      drift.details = results.details;

      if (autoAcknowledge && drift.driftDetected) {
        drift.status = 'acknowledged';
        drift.acknowledgedAt = new Date();
      }

      await this.driftRepository.save(drift);

      this.eventEmitter.emit('explainability.drift.detected', {
        driftId,
        organizationId: drift.organizationId,
        driftDetected: drift.driftDetected,
        severity: drift.severity,
        driftType: drift.driftType,
      });

      if (drift.driftDetected && drift.severity === 'critical') {
        await this.notificationsService.createNotification({
          userId: drift.organizationId, // Send to org admins
          type: 'critical_drift_detected',
          title: 'Critical Model Drift Detected',
          body: `Critical ${drift.driftType} detected for model ${drift.modelId}. Drift score: ${drift.driftScore.toFixed(4)}`,
          action_data: { driftId, modelId: drift.modelId, severity: drift.severity },
        });
      }
    } catch (error) {
      drift.status = 'failed';
      await this.driftRepository.save(drift);
    }
  }

  async getDriftDetection(organizationId: string, driftId: string): Promise<ModelDriftDetectionEntity> {
    const drift = await this.driftRepository.findOne({
      where: { id: driftId, organizationId },
      relations: ['model', 'organization', 'acknowledger'],
    });
    if (!drift) {
      throw new NotFoundException('Drift detection not found');
    }
    return drift;
  }

  async listDriftDetections(organizationId: string, filters: any): Promise<PaginatedResult<ModelDriftDetectionEntity>> {
    const { modelId, driftType, status, severity, page = 1, limit = 20 } = filters;

    const queryBuilder = this.driftRepository.createQueryBuilder('drift')
      .where('drift.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('drift.model', 'model')
      .leftJoinAndSelect('drift.acknowledger', 'acknowledger');

    if (modelId) {
      queryBuilder.andWhere('drift.modelId = :modelId', { modelId });
    }

    if (driftType) {
      queryBuilder.andWhere('drift.driftType = :driftType', { driftType });
    }

    if (status) {
      queryBuilder.andWhere('drift.status = :status', { status });
    }

    if (severity) {
      queryBuilder.andWhere('drift.severity = :severity', { severity });
    }

    queryBuilder.orderBy('drift.detectedAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async acknowledgeDrift(organizationId: string, driftId: string, userId: string, dto: any): Promise<ModelDriftDetectionEntity> {
    const drift = await this.getDriftDetection(organizationId, driftId);

    if (drift.status === 'acknowledged' || drift.status === 'resolved') {
      throw new BadRequestException('Drift already acknowledged or resolved');
    }

    drift.status = 'acknowledged';
    drift.acknowledgedAt = new Date();
    drift.acknowledgedBy = userId;
    drift.resolutionAction = dto.resolutionAction;

    const savedDrift = await this.driftRepository.save(drift);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.drift.acknowledge',
      resourceType: 'model_drift_detection',
      resourceId: driftId,
      metadata: { resolutionAction: dto.resolutionAction },
    });

    return savedDrift;
  }

  async resolveDrift(organizationId: string, driftId: string, userId: string, resolutionAction: string): Promise<ModelDriftDetectionEntity> {
    const drift = await this.getDriftDetection(organizationId, driftId);

    drift.status = 'resolved';
    drift.resolvedAt = new Date();
    drift.resolutionAction = resolutionAction;
    drift.acknowledgedBy = userId;
    drift.acknowledgedAt = new Date();

    const savedDrift = await this.driftRepository.save(drift);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.drift.resolve',
      resourceType: 'model_drift_detection',
      resourceId: driftId,
      metadata: { resolutionAction },
    });

    this.eventEmitter.emit('explainability.drift.resolved', {
      driftId,
      organizationId,
      userId,
    });

    return savedDrift;
  }

  async createCounterfactual(
    organizationId: string,
    userId: string,
    dto: any,
  ): Promise<CounterfactualExplanationEntity> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id: dto.modelId, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Model not found');
    }

    let explanation: ModelExplanationEntity | null = null;
    if (dto.explanationId) {
      explanation = await this.explanationRepository.findOne({
        where: { id: dto.explanationId, organizationId },
      });
    }

    const counterfactual = this.counterfactualRepository.create({
      organizationId,
      modelId: dto.modelId,
      explanationId: dto.explanationId,
      instanceId: dto.instanceId,
      originalInput: dto.originalInput,
      originalPrediction: dto.originalPrediction,
      targetPrediction: dto.targetPrediction,
      methodConfig: dto.methodConfig,
      status: 'pending',
      createdBy: userId,
    });

    const savedCounterfactual = await this.counterfactualRepository.save(counterfactual);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'explainability.counterfactual.create',
      resourceType: 'counterfactual_explanation',
      resourceId: savedCounterfactual.id,
      metadata: { modelId: dto.modelId, instanceId: dto.instanceId, algorithm: dto.methodConfig.algorithm },
    });

    this.runCounterfactualGeneration(savedCounterfactual.id).catch(err => {
      console.error(`Counterfactual ${savedCounterfactual.id} failed:`, err);
    });

    return savedCounterfactual;
  }

  private async runCounterfactualGeneration(counterfactualId: string): Promise<void> {
    const counterfactual = await this.counterfactualRepository.findOne({ where: { id: counterfactualId } });
    if (!counterfactual) return;

    counterfactual.status = 'running';
    await this.counterfactualRepository.save(counterfactual);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/counterfactual/generate`, {
          counterfactualId,
          modelId: counterfactual.modelId,
          instanceId: counterfactual.instanceId,
          originalInput: counterfactual.originalInput,
          originalPrediction: counterfactual.originalPrediction,
          targetPrediction: counterfactual.targetPrediction,
          methodConfig: counterfactual.methodConfig,
        }),
      );

      counterfactual.counterfactuals = response.data.counterfactuals;
      counterfactual.bestCounterfactual = response.data.bestCounterfactual;
      counterfactual.status = 'completed';
    } catch (error) {
      counterfactual.status = 'failed';
      counterfactual.errorMessage = error.message;
    }

    await this.counterfactualRepository.save(counterfactual);
  }

  async getCounterfactual(organizationId: string, counterfactualId: string): Promise<CounterfactualExplanationEntity> {
    const counterfactual = await this.counterfactualRepository.findOne({
      where: { id: counterfactualId, organizationId },
      relations: ['model', 'explanation', 'organization', 'creator'],
    });
    if (!counterfactual) {
      throw new NotFoundException('Counterfactual explanation not found');
    }
    return counterfactual;
  }

  async listCounterfactuals(organizationId: string, modelId?: string, page = 1, limit = 20): Promise<PaginatedResult<CounterfactualExplanationEntity>> {
    const where: any = { organizationId };
    if (modelId) where.modelId = modelId;

    const [data, total] = await this.counterfactualRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async createTemplate(organizationId: string, userId: string, dto: any): Promise<ExplanationTemplateEntity> {
    const template = this.templateRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      modelType: dto.modelType,
      taskType: dto.taskType,
      methods: dto.methods,
      defaultScope: dto.defaultScope,
      outputConfig: dto.outputConfig,
      useCases: dto.useCases || [],
      isPublic: dto.isPublic || false,
      createdBy: userId,
    });

    return this.templateRepository.save(template);
  }

  async listTemplates(organizationId: string, includePublic = true, modelType?: string, taskType?: string): Promise<ExplanationTemplateEntity[]> {
    const queryBuilder = this.templateRepository.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (includePublic) {
      queryBuilder.orWhere('template.isPublic = true');
    }

    if (modelType) {
      queryBuilder.andWhere('template.modelType = :modelType', { modelType });
    }

    if (taskType) {
      queryBuilder.andWhere('template.taskType = :taskType', { taskType });
    }

    return queryBuilder.orderBy('template.createdAt', 'DESC').getMany();
  }

  async getTemplate(templateId: string): Promise<ExplanationTemplateEntity> {
    const template = await this.templateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException('Template not found');
    }
    return template;
  }

  async getSupportedMethods(): Promise<Array<{ value: ExplanationMethod; name: string; description: string; scopes: ExplanationScope[]; recommendedFor: string[] }>> {
    return [
      {
        value: ExplanationMethod.SHAP,
        name: 'SHAP (SHapley Additive exPlanations)',
        description: 'Game-theoretic approach to explain model outputs',
        scopes: [ExplanationScope.GLOBAL, ExplanationScope.LOCAL, ExplanationScope.COHORT],
        recommendedFor: ['tabular', 'tree_based', 'neural_networks'],
      },
      {
        value: ExplanationMethod.LIME,
        name: 'LIME (Local Interpretable Model-agnostic Explanations)',
        description: 'Local surrogate models for individual predictions',
        scopes: [ExplanationScope.LOCAL],
        recommendedFor: ['tabular', 'text', 'image'],
      },
      {
        value: ExplanationMethod.INTEGRATED_GRADIENTS,
        name: 'Integrated Gradients',
        description: 'Attribution method for differentiable models',
        scopes: [ExplanationScope.LOCAL, ExplanationScope.GLOBAL],
        recommendedFor: ['neural_networks', 'deep_learning'],
      },
      {
        value: ExplanationMethod.GRADIENT_SHAP,
        name: 'Gradient SHAP',
        description: 'Combination of SHAP and gradient-based methods',
        scopes: [ExplanationScope.LOCAL, ExplanationScope.GLOBAL],
        recommendedFor: ['neural_networks', 'deep_learning'],
      },
      {
        value: ExplanationMethod.DEEP_LIFT,
        name: 'DeepLIFT',
        description: 'Backpropagation-based attribution for deep networks',
        scopes: [ExplanationScope.LOCAL],
        recommendedFor: ['neural_networks', 'deep_learning'],
      },
      {
        value: ExplanationMethod.OCCLUSION,
        name: 'Occlusion',
        description: 'Perturbation-based feature importance',
        scopes: [ExplanationScope.LOCAL, ExplanationScope.GLOBAL],
        recommendedFor: ['image', 'tabular'],
      },
      {
        value: ExplanationMethod.FEATURE_PERMUTATION,
        name: 'Feature Permutation',
        description: 'Model-agnostic permutation importance',
        scopes: [ExplanationScope.GLOBAL],
        recommendedFor: ['all'],
      },
      {
        value: ExplanationMethod.ANCHOR,
        name: 'Anchors',
        description: 'High-precision rule-based explanations',
        scopes: [ExplanationScope.LOCAL],
        recommendedFor: ['tabular', 'text'],
      },
      {
        value: ExplanationMethod.COUNTERFACTUAL,
        name: 'Counterfactual Explanations',
        description: 'What-if scenarios for actionable insights',
        scopes: [ExplanationScope.LOCAL],
        recommendedFor: ['tabular', 'decision_making'],
      },
      {
        value: ExplanationMethod.PROTOTYPE,
        name: 'Prototype-based',
        description: 'Case-based reasoning with prototypes',
        scopes: [ExplanationScope.GLOBAL, ExplanationScope.COHORT],
        recommendedFor: ['classification', 'clustering'],
      },
      {
        value: ExplanationMethod.INFLUENCE_FUNCTIONS,
        name: 'Influence Functions',
        description: 'Trace predictions back to training data',
        scopes: [ExplanationScope.GLOBAL, ExplanationScope.LOCAL],
        recommendedFor: ['debugging', 'data_quality'],
      },
      {
        value: ExplanationMethod.TCAV,
        name: 'TCAV (Testing with Concept Activation Vectors)',
        description: 'Concept-based interpretability',
        scopes: [ExplanationScope.GLOBAL],
        recommendedFor: ['image', 'concept_analysis'],
      },
      {
        value: ExplanationMethod.GRADCAM,
        name: 'Grad-CAM',
        description: 'Visual explanations for CNNs',
        scopes: [ExplanationScope.LOCAL],
        recommendedFor: ['image_classification', 'cnn'],
      },
      {
        value: ExplanationMethod.ATTENTION_VISUALIZATION,
        name: 'Attention Visualization',
        description: 'Visualize attention weights in transformers',
        scopes: [ExplanationScope.LOCAL, ExplanationScope.GLOBAL],
        recommendedFor: ['nlp', 'transformers', 'llm'],
      },
      {
        value: ExplanationMethod.CUSTOM,
        name: 'Custom Method',
        description: 'Custom explanation method',
        scopes: [ExplanationScope.GLOBAL, ExplanationScope.LOCAL, ExplanationScope.COHORT],
        recommendedFor: ['research', 'specialized'],
      },
    ];
  }

  async getSupportedBiasMetrics(): Promise<Array<{ value: BiasMetric; name: string; description: string; category: string }>> {
    return [
      { value: BiasMetric.DEMOGRAPHIC_PARITY, name: 'Demographic Parity', description: 'Equal positive prediction rates across groups', category: 'group_fairness' },
      { value: BiasMetric.EQUAL_OPPORTUNITY, name: 'Equal Opportunity', description: 'Equal true positive rates across groups', category: 'group_fairness' },
      { value: BiasMetric.EQUALIZED_ODDS, name: 'Equalized Odds', description: 'Equal TPR and FPR across groups', category: 'group_fairness' },
      { value: BiasMetric.DISPARATE_IMPACT, name: 'Disparate Impact', description: 'Ratio of positive rates (80% rule)', category: 'group_fairness' },
      { value: BiasMetric.STATISTICAL_PARITY, name: 'Statistical Parity Difference', description: 'Difference in positive prediction rates', category: 'group_fairness' },
      { value: BiasMetric.FALSE_POSITIVE_RATE_DIFFERENCE, name: 'FPR Difference', description: 'Difference in false positive rates', category: 'group_fairness' },
      { value: BiasMetric.FALSE_NEGATIVE_RATE_DIFFERENCE, name: 'FNR Difference', description: 'Difference in false negative rates', category: 'group_fairness' },
      { value: BiasMetric.AVERAGE_ODDS_DIFFERENCE, name: 'Average Odds Difference', description: 'Average of FPR and TPR differences', category: 'group_fairness' },
      { value: BiasMetric.THEIL_INDEX, name: 'Theil Index', description: 'Inequality measure across groups', category: 'group_fairness' },
      { value: BiasMetric.CALIBRATION, name: 'Calibration', description: 'Predicted probabilities match actual frequencies', category: 'calibration' },
      { value: BiasMetric.GROUP_FAIRNESS, name: 'Group Fairness', description: 'Composite group fairness score', category: 'composite' },
      { value: BiasMetric.INDIVIDUAL_FAIRNESS, name: 'Individual Fairness', description: 'Similar individuals treated similarly', category: 'individual' },
      { value: BiasMetric.COUNTERFACTUAL_FAIRNESS, name: 'Counterfactual Fairness', description: 'Fairness under counterfactual interventions', category: 'causal' },
    ];
  }

  async getSupportedDriftMethods(): Promise<Array<{ driftType: DriftType; methods: Array<{ value: string; name: string; description: string }> }>> {
    return [
      {
        driftType: DriftType.DATA_DRIFT,
        methods: [
          { value: 'ks_test', name: 'Kolmogorov-Smirnov Test', description: 'Non-parametric test for distribution equality' },
          { value: 'chi_square', name: 'Chi-Square Test', description: 'Test for categorical distribution changes' },
          { value: 'psi', name: 'Population Stability Index (PSI)', description: 'Standard measure for feature drift' },
          { value: 'wasserstein', name: 'Wasserstein Distance', description: 'Earth mover distance for distributions' },
          { value: 'js_divergence', name: 'Jensen-Shannon Divergence', description: 'Symmetric KL divergence' },
          { value: 'mmd', name: 'Maximum Mean Discrepancy', description: 'Kernel-based distribution distance' },
        ],
      },
      {
        driftType: DriftType.CONCEPT_DRIFT,
        methods: [
          { value: 'adwin', name: 'ADWIN', description: 'Adaptive windowing for concept drift' },
          { value: 'ddm', name: 'DDM', description: 'Drift Detection Method' },
          { value: 'eddm', name: 'EDDM', description: 'Early Drift Detection Method' },
          { value: 'page_hinkley', name: 'Page-Hinkley', description: 'Sequential change detection' },
        ],
      },
      {
        driftType: DriftType.PREDICTION_DRIFT,
        methods: [
          { value: 'psi', name: 'PSI on Predictions', description: 'PSI applied to prediction distributions' },
          { value: 'kl_divergence', name: 'KL Divergence', description: 'KL divergence between prediction distributions' },
          { value: 'hellinger', name: 'Hellinger Distance', description: 'Bounded distance between distributions' },
        ],
      },
      {
        driftType: DriftType.FEATURE_DRIFT,
        methods: [
          { value: 'psi', name: 'PSI per Feature', description: 'Feature-level PSI monitoring' },
          { value: 'ks_test', name: 'KS Test per Feature', description: 'Feature-level KS test' },
          { value: 'distribution_comparison', name: 'Distribution Comparison', description: 'Comprehensive distribution analysis' },
        ],
      },
      {
        driftType: DriftType.LABEL_DRIFT,
        methods: [
          { value: 'label_distribution', name: 'Label Distribution Shift', description: 'Monitor label distribution changes' },
          { value: 'class_prior_shift', name: 'Class Prior Shift', description: 'Detect changes in class priors' },
        ],
      },
    ];
  }

  private async queueExplanation(explanationId: string): Promise<void> {
    const runningCount = await this.explanationRepository.count({
      where: { status: In([ExplanationStatus.RUNNING]) },
    });

    if (runningCount >= this.maxConcurrentExplanations) {
      return;
    }

    await this.startExplanation(explanationId);
  }

  private async startExplanation(explanationId: string): Promise<void> {
    const explanation = await this.explanationRepository.findOne({ where: { id: explanationId } });
    if (!explanation || ![ExplanationStatus.PENDING].includes(explanation.status)) {
      return;
    }

    explanation.status = ExplanationStatus.RUNNING;
    explanation.startedAt = new Date();
    await this.explanationRepository.save(explanation);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/explanations/start`, {
          explanationId,
          modelId: explanation.modelId,
          method: explanation.method,
          scope: explanation.scope,
          methodConfig: explanation.methodConfig,
          inputDataConfig: explanation.inputDataConfig,
          outputConfig: explanation.outputConfig,
        }),
      );

      this.monitorExplanation(explanationId);
    } catch (error) {
      explanation.status = ExplanationStatus.FAILED;
      explanation.errorMessage = error.message;
      explanation.completedAt = new Date();
      await this.explanationRepository.save(explanation);

      this.eventEmitter.emit('explainability.explanation.failed', {
        explanationId,
        organizationId: explanation.organizationId,
        error: error.message,
      });

      await this.notificationsService.createNotification({
        userId: explanation.createdBy,
        type: 'explanation_failed',
        title: 'Explanation Generation Failed',
        body: `Explanation "${explanation.name}" failed: ${error.message}`,
        action_data: { explanationId },
      });

      this.checkQueue();
    }
  }

  private monitorExplanation(explanationId: string): void {
    const checkProgress = async () => {
      try {
        const explanation = await this.explanationRepository.findOne({ where: { id: explanationId } });
        if (!explanation || explanation.status !== ExplanationStatus.RUNNING) {
          this.activeExplanations.delete(explanationId);
          return;
        }

        const response = await firstValueFrom(
          this.httpService.get(`${this.pythonServiceUrl}/explanations/${explanationId}/progress`),
        );

        const progress = response.data;

        explanation.progress = progress.progress;
        explanation.metadata = {
          ...explanation.metadata,
          currentSample: progress.currentSample,
          totalSamples: progress.totalSamples,
          estimatedTimeRemaining: progress.estimatedTimeRemaining,
        };

        await this.explanationRepository.save(explanation);

        this.eventEmitter.emit('explainability.explanation.progress', {
          explanationId,
          organizationId: explanation.organizationId,
          progress: explanation.progress,
        });

        if (progress.progress >= 100) {
          await this.completeExplanation(explanationId);
        } else {
          const timeout = setTimeout(checkProgress, 15000);
          this.activeExplanations.set(explanationId, timeout);
        }
      } catch (error) {
        console.error(`Error monitoring explanation ${explanationId}:`, error);
        const timeout = setTimeout(checkProgress, 30000);
        this.activeExplanations.set(explanationId, timeout);
      }
    };

    checkProgress();
  }

  private async completeExplanation(explanationId: string): Promise<void> {
    const explanation = await this.explanationRepository.findOne({ where: { id: explanationId } });
    if (!explanation) return;

    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.pythonServiceUrl}/explanations/${explanationId}/results`),
      );

      explanation.status = ExplanationStatus.COMPLETED;
      explanation.completedAt = new Date();
      explanation.results = response.data.results;
      explanation.metadata = {
        ...explanation.metadata,
        computeTimeMs: response.data.computeTimeMs,
        memoryUsedMb: response.data.memoryUsedMb,
        numSamplesProcessed: response.data.numSamplesProcessed,
      };
      explanation.progress = 100;

      await this.explanationRepository.save(explanation);

      if (explanation.isScheduled && explanation.scheduleCron) {
        explanation.lastRunAt = new Date();
        explanation.nextRunAt = this.calculateNextRun(explanation.scheduleCron);
      }

      await this.explanationRepository.save(explanation);

      this.eventEmitter.emit('explainability.explanation.completed', {
        explanationId,
        organizationId: explanation.organizationId,
      });

      await this.notificationsService.createNotification({
        userId: explanation.createdBy,
        type: 'explanation_completed',
        title: 'Explanation Generated',
        body: `Explanation "${explanation.name}" completed successfully.`,
        action_data: { explanationId },
      });
    } catch (error) {
      explanation.status = ExplanationStatus.FAILED;
      explanation.errorMessage = error.message;
      explanation.completedAt = new Date();
      await this.explanationRepository.save(explanation);

      this.eventEmitter.emit('explainability.explanation.failed', {
        explanationId,
        organizationId: explanation.organizationId,
        error: error.message,
      });

      await this.notificationsService.createNotification({
        userId: explanation.createdBy,
        type: 'explanation_failed',
        title: 'Explanation Generation Failed',
        body: `Explanation "${explanation.name}" failed during finalization: ${error.message}`,
        action_data: { explanationId },
      });
    }

    this.activeExplanations.delete(explanationId);
    this.checkQueue();
  }

  private checkQueue(): void {
    this.explanationRepository
      .find({
        where: { status: ExplanationStatus.PENDING },
        order: { createdAt: 'ASC' },
        take: this.maxConcurrentExplanations,
      })
      .then(explanations => {
        explanations.forEach(exp => this.startExplanation(exp.id));
      });
  }

  private calculateNextRun(cronExpression: string): Date {
    // Simplified cron parsing - in production use a proper cron library
    const now = new Date();
    return new Date(now.getTime() + 24 * 60 * 60 * 1000); // Default to daily
  }

  async getStatistics(organizationId: string): Promise<any> {
    const [totalExplanations, completedExplanations, failedExplanations, runningExplanations, totalBiasAssessments, passedBiasAssessments, totalDrifts, detectedDrifts] = await Promise.all([
      this.explanationRepository.count({ where: { organizationId } }),
      this.explanationRepository.count({ where: { organizationId, status: ExplanationStatus.COMPLETED } }),
      this.explanationRepository.count({ where: { organizationId, status: ExplanationStatus.FAILED } }),
      this.explanationRepository.count({ where: { organizationId, status: ExplanationStatus.RUNNING } }),
      this.biasRepository.count({ where: { organizationId } }),
      this.biasRepository.count({ where: { organizationId, overallPassed: true } }),
      this.driftRepository.count({ where: { organizationId } }),
      this.driftRepository.count({ where: { organizationId, driftDetected: true } }),
    ]);

    const avgExplanationTime = await this.explanationRepository
      .createQueryBuilder('explanation')
      .select('AVG(EXTRACT(EPOCH FROM (explanation.completedAt - explanation.startedAt))/60)', 'avgMinutes')
      .where('explanation.organizationId = :organizationId', { organizationId })
      .andWhere('explanation.status = :status', { status: ExplanationStatus.COMPLETED })
      .getRawOne();

    return {
      totalExplanations,
      completedExplanations,
      failedExplanations,
      runningExplanations,
      successRate: totalExplanations > 0 ? (completedExplanations / totalExplanations) * 100 : 0,
      totalBiasAssessments,
      passedBiasAssessments,
      biasPassRate: totalBiasAssessments > 0 ? (passedBiasAssessments / totalBiasAssessments) * 100 : 0,
      totalDrifts,
      detectedDrifts,
      driftDetectionRate: totalDrifts > 0 ? (detectedDrifts / totalDrifts) * 100 : 0,
      avgExplanationTimeMinutes: parseFloat(avgExplanationTime?.avgMinutes || '0'),
    };
  }
}