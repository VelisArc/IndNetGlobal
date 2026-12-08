import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, ILike, Brackets, DeepPartial } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  WorkflowTemplate,
  WorkflowTemplateCategory,
  WorkflowTemplateStatus,
  WorkflowTemplateVisibility,
} from '../entities/workflow-template.entity';
import { WorkflowVersion, WorkflowVersionChangeType } from '../entities/workflow-version.entity';
import { WorkflowDebugSession, DebugSessionStatus, DebugStep, DebugStepType } from '../entities/workflow-debug-session.entity';
import { WorkflowPerformanceMetric, PerformanceMetricType, PerformanceMetricGranularity } from '../entities/workflow-performance-metric.entity';
import { WorkflowCollaboration, CollaborationRole, CollaborationPermission, WorkflowComment, CommentType, CommentStatus, WorkflowReview } from '../entities/workflow-collaboration.entity';
import { WorkflowScheduleAdvanced, ScheduleType, ScheduleStatus, ScheduleExecution, ScheduleCalendarException } from '../entities/workflow-schedule.entity';
import { WorkflowWebhook, WebhookEventType, WebhookDeliveryStatus, WebhookAuthType, WebhookDelivery, WebhookDeadLetter } from '../entities/workflow-webhook.entity';
import { MarketplaceListing, MarketplaceListingStatus, MarketplaceListingType, PricingModel, MarketplaceInstallation, MarketplaceReview, MarketplaceCollection, ReviewStatus } from '../entities/workflow-marketplace.entity';

import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';
import { WorkflowExecution } from '../../workflow-engine/entities/workflow-execution.entity';
import { WorkflowEngineService } from '../../workflow-engine/services/workflow-engine.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';

import {
  CreateWorkflowTemplateDto,
  UpdateWorkflowTemplateDto,
} from '../dto/create-workflow-template.dto';
import { WorkflowTemplateQueryDto, WorkflowTemplateReviewDto } from '../dto/workflow-template-query.dto';
import {
  CreateWorkflowScheduleDto,
  UpdateWorkflowScheduleDto,
  WorkflowScheduleQueryDto,
  ScheduleExecutionQueryDto,
} from '../dto/create-workflow-schedule.dto';
import {
  CreateWorkflowWebhookDto,
  UpdateWorkflowWebhookDto,
  WebhookDeliveryQueryDto,
  TestWebhookDto,
} from '../dto/create-workflow-webhook.dto';
import {
  CreateMarketplaceListingDto,
  UpdateMarketplaceListingDto,
  MarketplaceQueryDto,
  InstallMarketplaceListingDto,
  MarketplaceReviewDto,
  MarketplaceCollectionDto,
} from '../dto/create-marketplace-listing.dto';

@Injectable()
export class AdvancedWorkflowOrchestrationService {
  private readonly logger = new Logger(AdvancedWorkflowOrchestrationService.name);

  constructor(
    @InjectRepository(WorkflowTemplate)
    private readonly workflowTemplateRepository: Repository<WorkflowTemplate>,

    @InjectRepository(WorkflowVersion)
    private readonly workflowVersionRepository: Repository<WorkflowVersion>,

    @InjectRepository(WorkflowDebugSession)
    private readonly debugSessionRepository: Repository<WorkflowDebugSession>,

    @InjectRepository(DebugStep)
    private readonly debugStepRepository: Repository<DebugStep>,

    @InjectRepository(WorkflowPerformanceMetric)
    private readonly performanceMetricRepository: Repository<WorkflowPerformanceMetric>,

    @InjectRepository(WorkflowCollaboration)
    private readonly collaborationRepository: Repository<WorkflowCollaboration>,

    @InjectRepository(WorkflowComment)
    private readonly commentRepository: Repository<WorkflowComment>,

    @InjectRepository(WorkflowReview)
    private readonly reviewRepository: Repository<WorkflowReview>,

    @InjectRepository(WorkflowScheduleAdvanced)
    private readonly scheduleRepository: Repository<WorkflowScheduleAdvanced>,

    @InjectRepository(ScheduleExecution)
    private readonly scheduleExecutionRepository: Repository<ScheduleExecution>,

    @InjectRepository(ScheduleCalendarException)
    private readonly calendarExceptionRepository: Repository<ScheduleCalendarException>,

    @InjectRepository(WorkflowWebhook)
    private readonly webhookRepository: Repository<WorkflowWebhook>,

    @InjectRepository(WebhookDelivery)
    private readonly webhookDeliveryRepository: Repository<WebhookDelivery>,

    @InjectRepository(WebhookDeadLetter)
    private readonly webhookDeadLetterRepository: Repository<WebhookDeadLetter>,

    @InjectRepository(MarketplaceListing)
    private readonly marketplaceListingRepository: Repository<MarketplaceListing>,

    @InjectRepository(MarketplaceInstallation)
    private readonly marketplaceInstallationRepository: Repository<MarketplaceInstallation>,

    @InjectRepository(MarketplaceReview)
    private readonly marketplaceReviewRepository: Repository<MarketplaceReview>,

    @InjectRepository(MarketplaceCollection)
    private readonly marketplaceCollectionRepository: Repository<MarketplaceCollection>,

    @InjectRepository(WorkflowDefinition)
    private readonly workflowDefinitionRepository: Repository<WorkflowDefinition>,

    @InjectRepository(WorkflowExecution)
    private readonly workflowExecutionRepository: Repository<WorkflowExecution>,

    private readonly workflowEngineService: WorkflowEngineService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  // ============================================================
  // WORKFLOW TEMPLATES
  // ============================================================

  async createWorkflowTemplate(
    dto: CreateWorkflowTemplateDto,
    userId: string,
  ): Promise<WorkflowTemplate> {
    const template = this.workflowTemplateRepository.create({
      ...dto,
      authorId: userId,
      createdBy: userId,
      version: 1,
      status: dto.status || WorkflowTemplateStatus.DRAFT,
      visibility: dto.visibility || WorkflowTemplateVisibility.PRIVATE,
    });

    const saved = await this.workflowTemplateRepository.save(template);

    // Create initial version
    await this.createWorkflowVersion(saved.id, {
      version: 1,
      changeType: WorkflowVersionChangeType.CREATED,
      changeDescription: 'Initial version',
      snapshot: dto.definition || { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 }, config: {} },
      createdBy: userId,
    });

    await this.auditService.log({
      action: 'WORKFLOW_TEMPLATE_CREATED',
      resourceType: 'workflow_template',
      resourceId: saved.id,
      userId,
      metadata: { name: saved.name, category: saved.category },
    });

    this.eventEmitter.emit('workflow.template.created', { template: saved, userId });

    return saved;
  }

  async getWorkflowTemplate(id: string, includeDefinition = false): Promise<WorkflowTemplate> {
    const query = this.workflowTemplateRepository.createQueryBuilder('template')
      .leftJoinAndSelect('template.parentTemplate', 'parent')
      .where('template.id = :id', { id });

    if (!includeDefinition) {
      query.select([
        'template',
        'parent.id',
        'parent.name',
        'parent.version',
      ]);
    }

    const template = await query.getOne();

    if (!template) {
      throw new NotFoundException(`Workflow template ${id} not found`);
    }

    return template;
  }

  async updateWorkflowTemplate(
    id: string,
    dto: UpdateWorkflowTemplateDto,
    userId: string,
  ): Promise<WorkflowTemplate> {
    const template = await this.getWorkflowTemplate(id);

    // Check permissions
    await this.checkTemplatePermission(template, userId, CollaborationPermission.WRITE);

    const oldVersion = template.version;
    const newVersion = oldVersion + 1;

    // Create version snapshot before update
    if (dto.definition) {
      await this.createWorkflowVersion(id, {
        version: newVersion,
        changeType: WorkflowVersionChangeType.UPDATED,
        changeDescription: 'Template updated',
        snapshot: dto.definition,
        createdBy: userId,
      });
    }

    Object.assign(template, dto, {
      version: newVersion,
      updatedBy: userId,
      updatedAt: new Date(),
    });

    if (dto.status === WorkflowTemplateStatus.PUBLISHED && template.status !== WorkflowTemplateStatus.PUBLISHED) {
      template.publishedAt = new Date();
    }

    if (dto.status === WorkflowTemplateStatus.DEPRECATED && template.status !== WorkflowTemplateStatus.DEPRECATED) {
      template.deprecatedAt = new Date();
    }

    const saved = await this.workflowTemplateRepository.save(template);

    await this.auditService.log({
      action: 'WORKFLOW_TEMPLATE_UPDATED',
      resourceType: 'workflow_template',
      resourceId: id,
      userId,
      metadata: { oldVersion, newVersion, changes: Object.keys(dto) },
    });

    this.eventEmitter.emit('workflow.template.updated', { template: saved, userId, oldVersion });

    return saved;
  }

  async deleteWorkflowTemplate(id: string, userId: string): Promise<void> {
    const template = await this.getWorkflowTemplate(id);
    await this.checkTemplatePermission(template, userId, CollaborationPermission.DELETE);

    await this.workflowTemplateRepository.remove(template);

    await this.auditService.log({
      action: 'WORKFLOW_TEMPLATE_DELETED',
      resourceType: 'workflow_template',
      resourceId: id,
      userId,
    });

    this.eventEmitter.emit('workflow.template.deleted', { templateId: id, userId });
  }

  async listWorkflowTemplates(query: WorkflowTemplateQueryDto): Promise<{ items: WorkflowTemplate[]; total: number }> {
    const qb = this.workflowTemplateRepository.createQueryBuilder('template')
      .leftJoinAndSelect('template.parentTemplate', 'parent');

    if (query.search) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('template.name ILIKE :search', { search: `%${query.search}%` })
            .orWhere('template.description ILIKE :search', { search: `%${query.search}%` })
            .orWhere(':search = ANY(template.tags)', { search: query.search });
        }),
      );
    }

    if (query.category) {
      qb.andWhere('template.category = :category', { category: query.category });
    }

    if (query.status) {
      qb.andWhere('template.status = :status', { status: query.status });
    }

    if (query.visibility) {
      qb.andWhere('template.visibility = :visibility', { visibility: query.visibility });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('template.tags && :tags', { tags: query.tags });
    }

    if (query.authorId) {
      qb.andWhere('template.authorId = :authorId', { authorId: query.authorId });
    }

    if (query.organizationId) {
      qb.andWhere('template.organizationId = :organizationId', { organizationId: query.organizationId });
    }

    if (query.isFeatured !== undefined) {
      qb.andWhere('template.isFeatured = :isFeatured', { isFeatured: query.isFeatured });
    }

    if (query.isVerified !== undefined) {
      qb.andWhere('template.isVerified = :isVerified', { isVerified: query.isVerified });
    }

    if (!query.includeDefinition) {
      qb.select([
        'template.id',
        'template.name',
        'template.description',
        'template.category',
        'template.status',
        'template.visibility',
        'template.version',
        'template.authorId',
        'template.organizationId',
        'template.usageCount',
        'template.ratingCount',
        'template.averageRating',
        'template.tags',
        'template.isFeatured',
        'template.isVerified',
        'template.publishedAt',
        'template.createdAt',
        'template.updatedAt',
        'parent.id',
        'parent.name',
        'parent.version',
      ]);
    }

    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`template.${sortBy}`, sortOrder);

    const total = await qb.getCount();

    const items = await qb
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async publishWorkflowTemplate(id: string, userId: string): Promise<WorkflowTemplate> {
    const template = await this.getWorkflowTemplate(id);
    await this.checkTemplatePermission(template, userId, CollaborationPermission.WRITE);

    if (template.status === WorkflowTemplateStatus.PUBLISHED) {
      throw new BadRequestException('Template is already published');
    }

    template.status = WorkflowTemplateStatus.PUBLISHED;
    template.publishedAt = new Date();
    template.updatedBy = userId;

    const saved = await this.workflowTemplateRepository.save(template);

    await this.auditService.log({
      action: 'WORKFLOW_TEMPLATE_PUBLISHED',
      resourceType: 'workflow_template',
      resourceId: id,
      userId,
    });

    this.eventEmitter.emit('workflow.template.published', { template: saved, userId });

    return saved;
  }

  async incrementUsageCount(id: string): Promise<void> {
    await this.workflowTemplateRepository.increment({ id }, 'usageCount', 1);
  }

  async addReview(id: string, dto: WorkflowTemplateReviewDto, userId: string): Promise<WorkflowTemplate> {
    const template = await this.getWorkflowTemplate(id);

    const review = {
      userId,
      rating: dto.rating,
      comment: dto.comment,
      createdAt: new Date(),
    };

    const newRatingCount = template.ratingCount + 1;
    const newAverageRating = ((template.averageRating * template.ratingCount) + dto.rating) / newRatingCount;

    template.reviews = [...(template.reviews || []), review];
    template.ratingCount = newRatingCount;
    template.averageRating = Number(newAverageRating.toFixed(2));
    template.updatedBy = userId;

    const saved = await this.workflowTemplateRepository.save(template);

    this.eventEmitter.emit('workflow.template.reviewed', { template: saved, review, userId });

    return saved;
  }

  // ============================================================
  // WORKFLOW VERSIONS
  // ============================================================

  async createWorkflowVersion(
    templateId: string,
    data: {
      version: number;
      changeType: WorkflowVersionChangeType;
      changeDescription?: string;
      diff?: any;
      snapshot: any;
      metadata?: any;
      createdBy: string;
    },
  ): Promise<WorkflowVersion> {
    const payload: DeepPartial<WorkflowVersion> = {
      workflowDefinitionId: templateId,
      version: data.version,
      changeType: data.changeType,
      changeDescription: data.changeDescription,
      diff: data.diff,
      snapshot: data.snapshot,
      metadata: data.metadata,
      createdBy: data.createdBy,
    };
    const version = this.workflowVersionRepository.create(payload);

    return this.workflowVersionRepository.save(version);
  }

  async getWorkflowVersions(templateId: string, query: any): Promise<{ items: WorkflowVersion[]; total: number }> {
    const qb = this.workflowVersionRepository.createQueryBuilder('version')
      .where('version.workflowDefinitionId = :templateId', { templateId })
      .orderBy('version.version', 'DESC');

    const total = await qb.getCount();

    const items = await qb
      .skip(query.offset || 0)
      .take(query.limit || 50)
      .getMany();

    return { items, total };
  }

  async rollbackToVersion(templateId: string, versionNumber: number, userId: string): Promise<WorkflowTemplate> {
    const template = await this.getWorkflowTemplate(templateId);
    await this.checkTemplatePermission(template, userId, CollaborationPermission.WRITE);

    const version = await this.workflowVersionRepository.findOne({
      where: { workflowDefinitionId: templateId, version: versionNumber },
    });

    if (!version) {
      throw new NotFoundException(`Version ${versionNumber} not found`);
    }

    const newVersion = template.version + 1;

    // Create rollback version
    await this.createWorkflowVersion(templateId, {
      version: newVersion,
      changeType: WorkflowVersionChangeType.ROLLBACK,
      changeDescription: `Rolled back to version ${versionNumber}`,
      snapshot: version.snapshot,
      diff: { rollbackFrom: template.version, rollbackTo: versionNumber },
      metadata: { isRollback: true, rollbackVersion: versionNumber },
      createdBy: userId,
    });

    // Update template with rolled back definition
    template.definition = version.snapshot;
    template.version = newVersion;
    template.updatedBy = userId;

    const saved = await this.workflowTemplateRepository.save(template);

    await this.auditService.log({
      action: 'WORKFLOW_TEMPLATE_ROLLBACK',
      resourceType: 'workflow_template',
      resourceId: templateId,
      userId,
      metadata: { fromVersion: template.version - 1, toVersion: versionNumber },
    });

    this.eventEmitter.emit('workflow.template.rollback', { template: saved, userId, fromVersion: template.version - 1, toVersion: versionNumber });

    return saved;
  }

  // ============================================================
  // DEBUG SESSIONS
  // ============================================================

  async createDebugSession(
    workflowExecutionId: string,
    userId: string,
    config?: Partial<WorkflowDebugSession['sessionConfig']>,
  ): Promise<WorkflowDebugSession> {
    const execution = await this.workflowExecutionRepository.findOne({
      where: { id: workflowExecutionId },
      relations: ['workflowDefinition'],
    });

    if (!execution) {
      throw new NotFoundException(`Workflow execution ${workflowExecutionId} not found`);
    }

    const session = this.debugSessionRepository.create({
      workflowExecutionId,
      userId,
      status: DebugSessionStatus.ACTIVE,
      breakpoints: [],
      watchExpressions: [],
      callStack: [],
      sessionConfig: {
        autoPauseOnError: true,
        autoPauseOnBreakpoint: true,
        maxSteps: 1000,
        stepTimeout: 30000,
        recordVariableHistory: true,
        variableHistoryLimit: 100,
        ...config,
      },
      startedAt: new Date(),
    });

    const saved = await this.debugSessionRepository.save(session);

    this.eventEmitter.emit('workflow.debug.session.created', { session: saved, userId });

    return saved;
  }

  async getDebugSession(id: string): Promise<WorkflowDebugSession> {
    const session = await this.debugSessionRepository.findOne({
      where: { id },
      relations: ['steps'],
    });

    if (!session) {
      throw new NotFoundException(`Debug session ${id} not found`);
    }

    return session;
  }

  async addBreakpoint(
    sessionId: string,
    nodeId: string,
    condition?: string,
  ): Promise<WorkflowDebugSession> {
    const session = await this.getDebugSession(sessionId);

    const breakpoint = {
      id: uuidv4(),
      nodeId,
      condition,
      hitCount: 0,
      enabled: true,
      createdAt: new Date(),
    };

    session.breakpoints = [...(session.breakpoints || []), breakpoint];
    return this.debugSessionRepository.save(session);
  }

  async removeBreakpoint(sessionId: string, breakpointId: string): Promise<WorkflowDebugSession> {
    const session = await this.getDebugSession(sessionId);
    session.breakpoints = (session.breakpoints || []).filter((b) => b.id !== breakpointId);
    return this.debugSessionRepository.save(session);
  }

  async stepDebugSession(
    sessionId: string,
    stepType: DebugStepType,
    data: {
      nodeId?: string;
      stepId?: string;
      edgeId?: string;
      inputData?: any;
      outputData?: any;
      variablesBefore?: Record<string, any>;
      variablesAfter?: Record<string, any>;
      conditionResult?: any;
      durationMs?: number;
      errorMessage?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<DebugStep> {
    const session = await this.getDebugSession(sessionId);

    const stepNumber = (session.steps?.length || 0) + 1;

    const step = this.debugStepRepository.create({
      debugSessionId: sessionId,
      sequenceNumber: stepNumber,
      stepType,
      ...data,
    });

    const savedStep = await this.debugStepRepository.save(step);

    session.stepCount = stepNumber;
    session.currentScope = {
      nodeId: data.nodeId || '',
      stepId: data.stepId || '',
      variables: data.variablesAfter || {},
      input: data.inputData,
      output: data.outputData,
    };

    if (stepType === DebugStepType.NODE_ERROR) {
      session.status = DebugSessionStatus.ERROR;
      session.errorMessage = data.errorMessage;
      session.errorDetails = {
        nodeId: data.nodeId || '',
        stepId: data.stepId || '',
        errorType: 'execution_error',
        context: data.metadata || {},
      };
      session.completedAt = new Date();
    }

    await this.debugSessionRepository.save(session);

    return savedStep;
  }

  async pauseDebugSession(sessionId: string): Promise<WorkflowDebugSession> {
    const session = await this.getDebugSession(sessionId);
    session.status = DebugSessionStatus.PAUSED;
    session.pausedAt = new Date();
    return this.debugSessionRepository.save(session);
  }

  async resumeDebugSession(sessionId: string): Promise<WorkflowDebugSession> {
    const session = await this.getDebugSession(sessionId);
    session.status = DebugSessionStatus.ACTIVE;
    session.pausedAt = null;
    return this.debugSessionRepository.save(session);
  }

  async terminateDebugSession(sessionId: string): Promise<WorkflowDebugSession> {
    const session = await this.getDebugSession(sessionId);
    session.status = DebugSessionStatus.TERMINATED;
    session.completedAt = new Date();
    return this.debugSessionRepository.save(session);
  }

  // ============================================================
  // PERFORMANCE METRICS
  // ============================================================

  async recordPerformanceMetric(data: {
    workflowDefinitionId?: string;
    workflowExecutionId?: string;
    nodeId?: string;
    metricType: PerformanceMetricType;
    granularity: PerformanceMetricGranularity;
    timestamp: Date;
    value: number;
    dimensions?: Record<string, string>;
    metadata?: Record<string, any>;
  }): Promise<WorkflowPerformanceMetric> {
    const metric = this.performanceMetricRepository.create(data);
    return this.performanceMetricRepository.save(metric);
  }

  async getPerformanceMetrics(
    workflowDefinitionId: string,
    metricType: PerformanceMetricType,
    granularity: PerformanceMetricGranularity,
    from: Date,
    to: Date,
  ): Promise<WorkflowPerformanceMetric[]> {
    return this.performanceMetricRepository.find({
      where: {
        workflowDefinitionId,
        metricType,
        granularity,
        timestamp: Between(from, to),
      },
      order: { timestamp: 'ASC' },
    });
  }

  async aggregatePerformanceMetrics(
    workflowDefinitionId: string,
    metricType: PerformanceMetricType,
    granularity: PerformanceMetricGranularity,
    from: Date,
    to: Date,
  ): Promise<{
    min: number;
    max: number;
    avg: number;
    count: number;
    p50: number;
    p90: number;
    p95: number;
    p99: number;
  }> {
    const metrics = await this.getPerformanceMetrics(workflowDefinitionId, metricType, granularity, from, to);

    if (metrics.length === 0) {
      return { min: 0, max: 0, avg: 0, count: 0, p50: 0, p90: 0, p95: 0, p99: 0 };
    }

    const values = metrics.map((m) => Number(m.value)).sort((a, b) => a - b);
    const sum = values.reduce((a, b) => a + b, 0);

    return {
      min: values[0],
      max: values[values.length - 1],
      avg: sum / values.length,
      count: values.length,
      p50: values[Math.floor(values.length * 0.5)],
      p90: values[Math.floor(values.length * 0.9)],
      p95: values[Math.floor(values.length * 0.95)],
      p99: values[Math.floor(values.length * 0.99)],
    };
  }

  // ============================================================
  // COLLABORATION
  // ============================================================

  async addCollaborator(
    workflowDefinitionId: string,
    userId: string,
    role: CollaborationRole,
    invitedBy: string,
  ): Promise<WorkflowCollaboration> {
    const existing = await this.collaborationRepository.findOne({
      where: { workflowDefinitionId, userId },
    });

    if (existing) {
      existing.role = role;
      existing.permissions = this.getPermissionsForRole(role);
      existing.isActive = true;
      existing.invitedBy = invitedBy;
      existing.invitedAt = new Date();
      existing.acceptedAt = new Date();
      return this.collaborationRepository.save(existing);
    }

    const collaboration = this.collaborationRepository.create({
      workflowDefinitionId,
      userId,
      role,
      permissions: this.getPermissionsForRole(role),
      isActive: true,
      invitedBy,
      invitedAt: new Date(),
      acceptedAt: new Date(),
      notificationPreferences: {
        onComment: true,
        onChange: true,
        onApprovalRequest: true,
        onExecution: true,
        onError: true,
        digestFrequency: 'immediate',
      },
    });

    return this.collaborationRepository.save(collaboration);
  }

  async updateCollaboratorRole(
    workflowDefinitionId: string,
    userId: string,
    role: CollaborationRole,
    updatedBy: string,
  ): Promise<WorkflowCollaboration> {
    const collaboration = await this.collaborationRepository.findOne({
      where: { workflowDefinitionId, userId },
    });

    if (!collaboration) {
      throw new NotFoundException('Collaborator not found');
    }

    collaboration.role = role;
    collaboration.permissions = this.getPermissionsForRole(role);
    collaboration.updatedAt = new Date();

    return this.collaborationRepository.save(collaboration);
  }

  async removeCollaborator(workflowDefinitionId: string, userId: string): Promise<void> {
    await this.collaborationRepository.delete({ workflowDefinitionId, userId });
  }

  async getCollaborators(workflowDefinitionId: string): Promise<WorkflowCollaboration[]> {
    return this.collaborationRepository.find({
      where: { workflowDefinitionId, isActive: true },
      order: { role: 'ASC' },
    });
  }

  async addComment(
    workflowDefinitionId: string,
    userId: string,
    content: string,
    type: CommentType = CommentType.GENERAL,
    nodeId?: string,
    edgeId?: string,
    parentCommentId?: string,
    mentions?: string[],
    attachments?: any[],
    annotations?: any[],
  ): Promise<WorkflowComment> {
    const comment = this.commentRepository.create({
      workflowDefinitionId,
      authorId: userId,
      content,
      type,
      nodeId,
      edgeId,
      parentCommentId,
      mentions: mentions || [],
      attachments: attachments || [],
      annotations: annotations || [],
      status: CommentStatus.OPEN,
    });

    const saved = await this.commentRepository.save(comment);

    this.eventEmitter.emit('workflow.comment.added', { comment: saved, userId });

    return saved;
  }

  async resolveComment(commentId: string, userId: string, resolutionNote?: string): Promise<WorkflowComment> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    comment.status = CommentStatus.RESOLVED;
    comment.resolvedBy = userId;
    comment.resolvedAt = new Date();
    comment.resolutionNote = resolutionNote;

    return this.commentRepository.save(comment);
  }

  async getComments(workflowDefinitionId: string, status?: CommentStatus): Promise<WorkflowComment[]> {
    const where: any = { workflowDefinitionId };
    if (status) {
      where.status = status;
    }

    return this.commentRepository.find({
      where,
      order: { createdAt: 'DESC' },
      relations: ['replies'],
    });
  }

  // ============================================================
  // REVIEWS
  // ============================================================

  async createReview(
    workflowDefinitionId: string,
    reviewerId: string,
    requestedBy: string,
    dueAt?: Date,
  ): Promise<WorkflowReview> {
    const review = this.reviewRepository.create({
      workflowDefinitionId,
      reviewerId,
      requestedBy,
      status: 'pending',
      dueAt,
    });

    return this.reviewRepository.save(review);
  }

  async updateReviewFindings(
    reviewId: string,
    findings: any[],
  ): Promise<WorkflowReview> {
    const review = await this.reviewRepository.findOne({ where: { id: reviewId } });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    review.findings = findings;
    review.totalFindings = findings.length;
    review.criticalFindings = findings.filter((f) => f.severity === 'critical').length;
    review.errorFindings = findings.filter((f) => f.severity === 'error').length;
    review.warningFindings = findings.filter((f) => f.severity === 'warning').length;
    review.infoFindings = findings.filter((f) => f.severity === 'info').length;

    return this.reviewRepository.save(review);
  }

  async completeReview(
    reviewId: string,
    status: 'approved' | 'rejected' | 'changes_requested',
    summary?: string,
  ): Promise<WorkflowReview> {
    const review = await this.reviewRepository.findOne({ where: { id: reviewId } });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    review.status = status;
    review.summary = summary;
    review.completedAt = new Date();

    return this.reviewRepository.save(review);
  }

  // ============================================================
  // SCHEDULES
  // ============================================================

  async createSchedule(dto: CreateWorkflowScheduleDto, userId: string): Promise<WorkflowScheduleAdvanced> {
    const workflowDefinition = await this.workflowDefinitionRepository.findOne({
      where: { id: dto.workflowDefinitionId },
    });

    if (!workflowDefinition) {
      throw new NotFoundException('Workflow definition not found');
    }

    const nextRunAt = this.calculateNextRun(dto);

    const schedule = this.scheduleRepository.create({
      ...dto,
      createdBy: userId,
      nextRunAt,
      status: dto.status || ScheduleStatus.ACTIVE,
    });

    const saved = await this.scheduleRepository.save(schedule);

    // Create calendar exceptions if provided
    if (dto.executionWindow?.excludedDates) {
      for (const date of dto.executionWindow.excludedDates) {
        await this.calendarExceptionRepository.save(
          this.calendarExceptionRepository.create({
            scheduleId: saved.id,
            date: new Date(date),
            type: 'skip',
            reason: 'Execution window exclusion',
          }),
        );
      }
    }

    this.eventEmitter.emit('workflow.schedule.created', { schedule: saved, userId });

    return saved;
  }

  async getSchedule(id: string): Promise<WorkflowScheduleAdvanced> {
    const schedule = await this.scheduleRepository.findOne({
      where: { id },
      relations: ['executions'],
    });

    if (!schedule) {
      throw new NotFoundException(`Schedule ${id} not found`);
    }

    return schedule;
  }

  async updateSchedule(id: string, dto: UpdateWorkflowScheduleDto, userId: string): Promise<WorkflowScheduleAdvanced> {
    const schedule = await this.getSchedule(id);

    Object.assign(schedule, dto, { updatedBy: userId });

    if (dto.status === ScheduleStatus.PAUSED && schedule.status !== ScheduleStatus.PAUSED) {
      schedule.pausedAt = new Date();
      schedule.pausedBy = userId;
    }

    if (dto.status === ScheduleStatus.ACTIVE && schedule.status === ScheduleStatus.PAUSED) {
      schedule.pausedAt = null;
      schedule.pausedBy = null;
      schedule.nextRunAt = this.calculateNextRun(schedule);
    }

    const saved = await this.scheduleRepository.save(schedule);

    this.eventEmitter.emit('workflow.schedule.updated', { schedule: saved, userId });

    return saved;
  }

  async deleteSchedule(id: string): Promise<void> {
    await this.scheduleRepository.delete(id);
  }

  async listSchedules(query: WorkflowScheduleQueryDto): Promise<{ items: WorkflowScheduleAdvanced[]; total: number }> {
    const qb = this.scheduleRepository.createQueryBuilder('schedule')
      .leftJoinAndSelect('schedule.workflowDefinition', 'workflowDefinition');

    if (query.search) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('schedule.name ILIKE :search', { search: `%${query.search}%` })
            .orWhere('schedule.description ILIKE :search', { search: `%${query.search}%` });
        }),
      );
    }

    if (query.scheduleType) {
      qb.andWhere('schedule.scheduleType = :scheduleType', { scheduleType: query.scheduleType });
    }

    if (query.status) {
      qb.andWhere('schedule.status = :status', { status: query.status });
    }

    if (query.workflowDefinitionId) {
      qb.andWhere('schedule.workflowDefinitionId = :workflowDefinitionId', { workflowDefinitionId: query.workflowDefinitionId });
    }

    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`schedule.${sortBy}`, sortOrder);

    const total = await qb.getCount();

    const items = await qb
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async getScheduleExecutions(scheduleId: string, query: ScheduleExecutionQueryDto): Promise<{ items: ScheduleExecution[]; total: number }> {
    const qb = this.scheduleExecutionRepository.createQueryBuilder('execution')
      .where('execution.scheduleId = :scheduleId', { scheduleId });

    if (query.status) {
      qb.andWhere('execution.status = :status', { status: query.status });
    }

    if (query.triggerSource) {
      qb.andWhere('execution.triggerSource = :triggerSource', { triggerSource: query.triggerSource });
    }

    if (query.startedAfter) {
      qb.andWhere('execution.startedAt >= :startedAfter', { startedAfter: query.startedAfter });
    }

    if (query.startedBefore) {
      qb.andWhere('execution.startedAt <= :startedBefore', { startedBefore: query.startedBefore });
    }

    if (query.workflowExecutionId) {
      qb.andWhere('execution.workflowExecutionId = :workflowExecutionId', { workflowExecutionId: query.workflowExecutionId });
    }

    const sortBy = query.sortBy || 'startedAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`execution.${sortBy}`, sortOrder);

    const total = await qb.getCount();

    const items = await qb
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledWorkflows(): Promise<void> {
    const now = new Date();

    const dueSchedules = await this.scheduleRepository.find({
      where: {
        status: ScheduleStatus.ACTIVE,
        nextRunAt: LessThanOrEqual(now),
      },
      relations: ['workflowDefinition'],
    });

    for (const schedule of dueSchedules) {
      try {
        await this.executeSchedule(schedule, 'scheduled');
      } catch (error) {
        this.logger.error(`Failed to execute schedule ${schedule.id}`, error);
      }
    }
  }

  private async executeSchedule(schedule: WorkflowScheduleAdvanced, triggerSource: 'scheduled' | 'webhook' | 'event' | 'manual' | 'retry'): Promise<void> {
    // Check execution window
    if (schedule.executionWindow && !this.isWithinExecutionWindow(schedule.executionWindow)) {
      await this.recordSkippedExecution(schedule, triggerSource, 'Outside execution window');
      return;
    }

    // Check calendar exceptions
    const exception = await this.calendarExceptionRepository.findOne({
      where: { scheduleId: schedule.id, date: new Date() },
    });

    if (exception?.type === 'skip') {
      await this.recordSkippedExecution(schedule, triggerSource, 'Calendar exception');
      return;
    }

    // Check concurrency
    const runningCount = await this.scheduleExecutionRepository.count({
      where: {
        scheduleId: schedule.id,
        status: In(['pending', 'running']),
      },
    });

    if (runningCount >= (schedule.concurrencyControl?.maxConcurrentExecutions || 1)) {
      if (schedule.concurrencyControl?.skipIfRunning) {
        await this.recordSkippedExecution(schedule, triggerSource, 'Max concurrent executions reached');
        return;
      }

      if (runningCount >= (schedule.concurrencyControl?.queueLimit || 100)) {
        await this.recordSkippedExecution(schedule, triggerSource, 'Queue limit reached');
        return;
      }
    }

    // Prepare input
    let input = schedule.defaultInput || {};

    if (schedule.inputTemplate) {
      input = this.renderTemplate(schedule.inputTemplate.template, schedule.inputTemplate.variables);
    }

    // Merge with custom input from exception
    if (exception?.customInput) {
      input = { ...input, ...exception.customInput };
    }

    // Execute workflow. The engine is tenant-scoped, so resolve the schedule's
    // workflow definition (and its organisation) before running it.
    const workflowDefinition = await this.workflowDefinitionRepository.findOne({
      where: { id: schedule.workflowDefinitionId },
    });
    if (!workflowDefinition) {
      throw new NotFoundException(
        `Workflow definition ${schedule.workflowDefinitionId} not found for schedule ${schedule.id}`,
      );
    }

    const execution = await this.workflowEngineService.executeWorkflow(
      schedule.workflowDefinitionId,
      workflowDefinition.organization_id,
      input,
      {
        trigger: this.mapTriggerSourceToEngineTrigger(triggerSource),
        triggerPayload: { scheduleId: schedule.id },
      },
    );

    // Record execution
    await this.recordScheduleExecution(schedule, 'running', triggerSource, { workflowExecutionId: execution.id });

    // Update schedule
    schedule.lastRunAt = new Date();
    schedule.runCount += 1;
    schedule.nextRunAt = this.calculateNextRun(schedule);
    await this.scheduleRepository.save(schedule);

    // Monitor execution completion
    this.monitorScheduleExecution(schedule, execution.id);
  }

  /**
   * The workflow engine accepts a closed set of trigger values; the
   * orchestration layer's schedule sources map onto them one-to-one.
   */
  private mapTriggerSourceToEngineTrigger(
    triggerSource: 'scheduled' | 'webhook' | 'event' | 'manual' | 'retry',
  ): 'manual' | 'scheduled' | 'event' | 'webhook' | 'api' | 'retry' {
    return triggerSource === 'webhook'
      ? 'webhook'
      : triggerSource === 'event'
        ? 'event'
        : triggerSource === 'retry'
          ? 'retry'
          : triggerSource === 'scheduled'
            ? 'scheduled'
            : 'manual';
  }

  private async recordScheduleExecution(
    schedule: WorkflowScheduleAdvanced,
    status: ScheduleExecution['status'],
    triggerSource: ScheduleExecution['triggerSource'],
    data: {
      workflowExecutionId?: string;
      errorMessage?: string;
      errorDetails?: any;
      input?: any;
      output?: any;
      /** Free-form explanation, used when a run is skipped. */
      reason?: string;
    } = {},
  ): Promise<ScheduleExecution> {
    const execution = this.scheduleExecutionRepository.create({
      scheduleId: schedule.id,
      workflowExecutionId: data.workflowExecutionId,
      status,
      input: data.input,
      output: data.output,
      errorMessage: data.errorMessage,
      errorDetails: data.errorDetails,
      startedAt: new Date(),
      triggerSource,
      triggerContext: data,
    });

    return this.scheduleExecutionRepository.save(execution);
  }

  // Allow calling with just a reason
  private recordSkippedExecution(
    schedule: WorkflowScheduleAdvanced,
    triggerSource: ScheduleExecution['triggerSource'],
    reason: string,
  ): Promise<ScheduleExecution> {
    return this.recordScheduleExecution(schedule, 'skipped', triggerSource, { reason });
  }

  private async monitorScheduleExecution(schedule: WorkflowScheduleAdvanced, workflowExecutionId: string): Promise<void> {
    // Poll for completion (in production, use event-driven approach)
    const checkInterval = setInterval(async () => {
      const execution = await this.workflowExecutionRepository.findOne({
        where: { id: workflowExecutionId },
      });

      if (!execution) {
        clearInterval(checkInterval);
        return;
      }

      if (execution.status === 'completed') {
        await this.handleScheduleExecutionComplete(schedule, workflowExecutionId, execution);
        clearInterval(checkInterval);
      } else if (execution.status === 'failed') {
        await this.handleScheduleExecutionFailed(schedule, workflowExecutionId, execution);
        clearInterval(checkInterval);
      }
    }, 5000);

    // Timeout after 1 hour
    setTimeout(() => clearInterval(checkInterval), 3600000);
  }

  private async handleScheduleExecutionComplete(
    schedule: WorkflowScheduleAdvanced,
    workflowExecutionId: string,
    execution: WorkflowExecution,
  ): Promise<void> {
    await this.scheduleExecutionRepository.update(
      { scheduleId: schedule.id, workflowExecutionId },
      {
        status: 'completed',
        output: execution.output,
        completedAt: new Date(),
        durationMs: execution.duration_ms,
      },
    );

    schedule.successCount += 1;
    schedule.lastSuccessfulRunAt = new Date();
    await this.scheduleRepository.save(schedule);

    // Send notifications
    if (schedule.notifications?.onSuccess) {
      await this.sendScheduleNotifications(schedule.notifications.onSuccess, {
        schedule,
        execution,
        status: 'success',
      });
    }
  }

  private async handleScheduleExecutionFailed(
    schedule: WorkflowScheduleAdvanced,
    workflowExecutionId: string,
    execution: WorkflowExecution,
  ): Promise<void> {
    await this.scheduleExecutionRepository.update(
      { scheduleId: schedule.id, workflowExecutionId },
      {
        status: 'failed',
        errorMessage: execution.error_message,
        errorDetails: execution.error_details,
        completedAt: new Date(),
        durationMs: execution.duration_ms,
      },
    );

    schedule.failureCount += 1;
    await this.scheduleRepository.save(schedule);

    // Handle retry
    const retryAttempts = execution.retry_count ?? 0;
    if (schedule.retryPolicy && retryAttempts < schedule.retryPolicy.maxRetries) {
      const delay = Math.min(
        schedule.retryPolicy.initialDelayMs * Math.pow(schedule.retryPolicy.backoffMultiplier, retryAttempts),
        schedule.retryPolicy.maxDelayMs,
      );

      setTimeout(() => {
        this.executeSchedule(schedule, 'retry');
      }, delay);
    }

    // Send notifications
    if (schedule.notifications?.onFailure) {
      await this.sendScheduleNotifications(schedule.notifications.onFailure, {
        schedule,
        execution,
        status: 'failure',
      });
    }
  }

  private calculateNextRun(schedule: WorkflowScheduleAdvanced | CreateWorkflowScheduleDto): Date {
    const now = new Date();

    if (schedule.scheduleType === ScheduleType.ONE_TIME && schedule.oneTimeRunAt) {
      return new Date(schedule.oneTimeRunAt);
    }

    if (schedule.scheduleType === ScheduleType.INTERVAL && schedule.intervalMs) {
      return new Date(now.getTime() + schedule.intervalMs);
    }

    if (schedule.scheduleType === ScheduleType.CRON && schedule.cronExpression) {
      // Simplified cron calculation - in production use a proper cron library
      return new Date(now.getTime() + 60000); // Next minute
    }

    return new Date(now.getTime() + 60000);
  }

  private isWithinExecutionWindow(window: any): boolean {
    const now = new Date();
    const timezone = window.timezone || 'UTC';
    // Simplified - in production use proper timezone handling
    return true;
  }

  private renderTemplate(template: string, variables: Record<string, any>): Record<string, any> {
    // Simplified template rendering
    return {};
  }

  private async sendScheduleNotifications(notifications: any[], context: any): Promise<void> {
    for (const notification of notifications) {
      try {
        await this.notificationsService.send({
          userId: notification.userId || notification.config?.userId,
          type: notification.type,
          title: notification.title || `Workflow ${context.status}`,
          message: notification.message || notification.config?.message,
          priority: notification.config?.priority,
          action_data: { ...context, ...notification.config },
        });
      } catch (error) {
        this.logger.error(`Failed to send notification`, error);
      }
    }
  }

  // ============================================================
  // WEBHOOKS
  // ============================================================

  async createWebhook(dto: CreateWorkflowWebhookDto, userId: string): Promise<WorkflowWebhook> {
    const webhook = this.webhookRepository.create({
      ...dto,
      createdBy: userId,
    });

    return this.webhookRepository.save(webhook);
  }

  async getWebhook(id: string): Promise<WorkflowWebhook> {
    const webhook = await this.webhookRepository.findOne({
      where: { id },
      relations: ['deliveries'],
    });

    if (!webhook) {
      throw new NotFoundException(`Webhook ${id} not found`);
    }

    return webhook;
  }

  async updateWebhook(id: string, dto: UpdateWorkflowWebhookDto, userId: string): Promise<WorkflowWebhook> {
    const webhook = await this.getWebhook(id);
    Object.assign(webhook, dto, { updatedBy: userId });
    return this.webhookRepository.save(webhook);
  }

  async deleteWebhook(id: string): Promise<void> {
    await this.webhookRepository.delete(id);
  }

  async listWebhooks(query: WebhookDeliveryQueryDto): Promise<{ items: WorkflowWebhook[]; total: number }> {
    const qb = this.webhookRepository.createQueryBuilder('webhook');

    if (query.webhookId) {
      qb.andWhere('webhook.id = :webhookId', { webhookId: query.webhookId });
    }

    if (query.eventType) {
      qb.andWhere(':eventType = ANY(webhook.eventTypes)', { eventType: query.eventType });
    }

    if (query.status) {
      qb.andWhere('webhook.status = :status', { status: query.status });
    }

    const total = await qb.getCount();
    const items = await qb.skip(query.offset || 0).take(query.limit || 20).getMany();

    return { items, total };
  }

  async testWebhook(id: string, dto: TestWebhookDto): Promise<{ success: boolean; response?: any; error?: string }> {
    const webhook = await this.getWebhook(id);

    const delivery = await this.deliverWebhook(webhook, {
      eventType: dto.eventType,
      payload: dto.testPayload,
      workflowExecutionId: null,
    });

    return {
      success: delivery.status === WebhookDeliveryStatus.DELIVERED,
      response: delivery.responseBody ? JSON.parse(delivery.responseBody) : undefined,
      error: delivery.errorMessage,
    };
  }

  async triggerWebhooks(eventType: WebhookEventType, payload: any, context: { workflowExecutionId?: string; nodeExecutionId?: string } = {}): Promise<void> {
    const webhooks = await this.webhookRepository.find({
      where: {
        isActive: true,
        eventTypes: In([eventType]),
      },
    });

    for (const webhook of webhooks) {
      // Check event filter
      if (webhook.eventFilter && !this.matchesEventFilter(webhook.eventFilter, payload, context)) {
        continue;
      }

      await this.deliverWebhook(webhook, { eventType, payload, ...context });
    }
  }

  private async deliverWebhook(
    webhook: WorkflowWebhook,
    data: { eventType: WebhookEventType; payload: any; workflowExecutionId?: string; nodeExecutionId?: string },
  ): Promise<WebhookDelivery> {
    const delivery = this.webhookDeliveryRepository.create({
      webhookId: webhook.id,
      workflowExecutionId: data.workflowExecutionId,
      nodeExecutionId: data.nodeExecutionId,
      eventType: data.eventType,
      payload: this.renderWebhookPayload(webhook, data.payload),
      status: WebhookDeliveryStatus.PENDING,
      attemptedAt: new Date(),
    });

    const savedDelivery = await this.webhookDeliveryRepository.save(delivery);

    try {
      const response = await firstValueFrom(
        this.httpService.request({
          method: 'POST',
          url: webhook.url,
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-ID': webhook.id,
            'X-Webhook-Event': data.eventType,
            ...webhook.headers,
          },
          params: webhook.queryParams,
          data: delivery.payload,
          timeout: webhook.timeoutMs,
          httpsAgent: webhook.verifySsl ? undefined : new (require('https').Agent)({ rejectUnauthorized: false }),
        }),
      );

      delivery.status = WebhookDeliveryStatus.DELIVERED;
      delivery.httpStatusCode = response.status;
      delivery.responseHeaders = this.normalizeResponseHeaders(response.headers);
      delivery.responseBody = JSON.stringify(response.data);
      delivery.deliveredAt = new Date();
      delivery.durationMs = Date.now() - delivery.attemptedAt.getTime();

      webhook.deliveryCount += 1;
      webhook.successCount += 1;
      webhook.lastDeliveryAt = new Date();
      webhook.lastSuccessAt = new Date();
      await this.webhookRepository.save(webhook);

    } catch (error) {
      delivery.status = WebhookDeliveryStatus.FAILED;
      delivery.httpStatusCode = error.response?.status;
      delivery.responseHeaders = error.response?.headers
        ? this.normalizeResponseHeaders(error.response.headers)
        : undefined;
      delivery.responseBody = error.response?.data ? JSON.stringify(error.response.data) : undefined;
      delivery.errorMessage = error.message;
      delivery.durationMs = Date.now() - delivery.attemptedAt.getTime();

      webhook.deliveryCount += 1;
      webhook.failureCount += 1;
      webhook.lastDeliveryAt = new Date();
      webhook.lastFailureAt = new Date();
      webhook.lastErrorMessage = error.message;
      webhook.lastErrorStatusCode = error.response?.status;
      await this.webhookRepository.save(webhook);

      // Schedule retry
      if (webhook.retryPolicy && delivery.attemptCount < webhook.retryPolicy.maxRetries) {
        delivery.status = WebhookDeliveryStatus.RETRYING;
        delivery.attemptCount += 1;
        const delay = Math.min(
          webhook.retryPolicy.initialDelayMs * Math.pow(webhook.retryPolicy.backoffMultiplier, delivery.attemptCount),
          webhook.retryPolicy.maxDelayMs,
        );
        delivery.nextRetryAt = new Date(Date.now() + delay);
      } else {
        // Move to dead letter
        await this.moveToDeadLetter(webhook, delivery);
      }
    }

    return this.webhookDeliveryRepository.save(delivery);
  }

  private renderWebhookPayload(webhook: WorkflowWebhook, payload: any): any {
    if (!webhook.payloadTemplate) {
      return payload;
    }

    // Simplified template rendering
    return payload;
  }

  /**
   * Axios exposes response headers as an index-signature record whose values
   * may be arrays; the delivery entity stores flat string values, so join
   * multi-value headers before persisting them.
   */
  private normalizeResponseHeaders(headers: object | undefined): Record<string, string> | undefined {
    if (!headers) {
      return undefined;
    }

    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      if (value === undefined) {
        continue;
      }
      normalized[key] = Array.isArray(value) ? value.join(', ') : String(value);
    }
    return normalized;
  }

  async getWebhookDeliveries(
    query: WebhookDeliveryQueryDto & { webhookId?: string },
  ): Promise<{ items: WebhookDelivery[]; total: number }> {
    const qb = this.webhookDeliveryRepository
      .createQueryBuilder('delivery')
      .leftJoinAndSelect('delivery.webhook', 'webhook');

    if (query.webhookId) {
      qb.andWhere('delivery.webhookId = :webhookId', { webhookId: query.webhookId });
    }

    if (query.status) {
      qb.andWhere('delivery.status = :status', { status: query.status });
    }

    if (query.eventType) {
      qb.andWhere('delivery.eventType = :eventType', { eventType: query.eventType });
    }

    const total = await qb.getCount();
    const items = await qb
      .orderBy('delivery.attemptedAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  private matchesEventFilter(filter: any, payload: any, context: any): boolean {
    if (filter.workflowDefinitionIds?.length && context.workflowExecutionId) {
      // Would need to check workflow definition ID from execution
    }

    if (filter.customConditions?.length) {
      for (const condition of filter.customConditions) {
        const value = this.getNestedValue(payload, condition.field);
        if (!this.evaluateCondition(value, condition.operator, condition.value)) {
          return false;
        }
      }
    }

    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private evaluateCondition(value: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'eq': return value === expected;
      case 'neq': return value !== expected;
      case 'contains': return String(value).includes(String(expected));
      case 'gt': return value > expected;
      case 'lt': return value < expected;
      case 'gte': return value >= expected;
      case 'lte': return value <= expected;
      case 'in': return Array.isArray(expected) && expected.includes(value);
      case 'nin': return Array.isArray(expected) && !expected.includes(value);
      default: return false;
    }
  }

  private async moveToDeadLetter(webhook: WorkflowWebhook, delivery: WebhookDelivery): Promise<void> {
    const deadLetter = this.webhookDeadLetterRepository.create({
      webhookId: webhook.id,
      originalDeliveryId: delivery.id,
      eventType: delivery.eventType,
      payload: delivery.payload,
      lastErrorMessage: delivery.errorMessage,
      lastErrorStatusCode: delivery.httpStatusCode,
      totalAttempts: delivery.attemptCount,
      firstAttemptAt: delivery.attemptedAt,
      lastAttemptAt: new Date(),
    });

    await this.webhookDeadLetterRepository.save(deadLetter);
    delivery.status = WebhookDeliveryStatus.DEAD_LETTER;
    await this.webhookDeliveryRepository.save(delivery);
  }

  async retryDeadLetter(deadLetterId: string): Promise<void> {
    const deadLetter = await this.webhookDeadLetterRepository.findOne({ where: { id: deadLetterId } });

    if (!deadLetter) {
      throw new NotFoundException('Dead letter not found');
    }

    const webhook = await this.getWebhook(deadLetter.webhookId);
    await this.deliverWebhook(webhook, {
      eventType: deadLetter.eventType,
      payload: deadLetter.payload,
    });

    deadLetter.resolutionStatus = 'requeued';
    await this.webhookDeadLetterRepository.save(deadLetter);
  }

  // ============================================================
  // MARKETPLACE
  // ============================================================

  async createMarketplaceListing(dto: CreateMarketplaceListingDto, userId: string): Promise<MarketplaceListing> {
    const template = await this.workflowTemplateRepository.findOne({ where: { id: dto.templateId } });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (template.authorId !== userId) {
      throw new ForbiddenException('You can only publish your own templates');
    }

    const listing = this.marketplaceListingRepository.create({
      ...dto,
      authorId: userId,
      status: MarketplaceListingStatus.PENDING_REVIEW,
      submittedForReviewAt: new Date(),
    });

    return this.marketplaceListingRepository.save(listing);
  }

  async getMarketplaceListing(id: string): Promise<MarketplaceListing> {
    const listing = await this.marketplaceListingRepository.findOne({ where: { id } });

    if (!listing) {
      throw new NotFoundException(`Marketplace listing ${id} not found`);
    }

    return listing;
  }

  async updateMarketplaceListing(id: string, dto: UpdateMarketplaceListingDto, userId: string): Promise<MarketplaceListing> {
    const listing = await this.getMarketplaceListing(id);

    if (listing.authorId !== userId) {
      throw new ForbiddenException('You can only update your own listings');
    }

    Object.assign(listing, dto);
    return this.marketplaceListingRepository.save(listing);
  }

  async deleteMarketplaceListing(id: string, userId: string): Promise<void> {
    const listing = await this.getMarketplaceListing(id);

    if (listing.authorId !== userId) {
      throw new ForbiddenException('You can only delete your own listings');
    }

    await this.marketplaceListingRepository.remove(listing);
  }

  async listMarketplaceListings(query: MarketplaceQueryDto): Promise<{ items: MarketplaceListing[]; total: number }> {
    const qb = this.marketplaceListingRepository.createQueryBuilder('listing');

    if (query.search) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('listing.title ILIKE :search', { search: `%${query.search}%` })
            .orWhere('listing.shortDescription ILIKE :search', { search: `%${query.search}%` })
            .orWhere('listing.longDescription ILIKE :search', { search: `%${query.search}%` })
            .orWhere(':search = ANY(listing.tags)', { search: query.search });
        }),
      );
    }

    if (query.listingType) {
      qb.andWhere('listing.listingType = :listingType', { listingType: query.listingType });
    }

    if (query.status) {
      qb.andWhere('listing.status = :status', { status: query.status });
    } else {
      // Default to only published listings for public queries
      qb.andWhere('listing.status = :publishedStatus', { publishedStatus: MarketplaceListingStatus.PUBLISHED });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('listing.tags && :tags', { tags: query.tags });
    }

    if (query.categories && query.categories.length > 0) {
      qb.andWhere('listing.categories && :categories', { categories: query.categories });
    }

    if (query.pricingModel) {
      qb.andWhere('listing.pricingModel = :pricingModel', { pricingModel: query.pricingModel });
    }

    if (query.isVerified !== undefined) {
      qb.andWhere('listing.isVerified = :isVerified', { isVerified: query.isVerified });
    }

    if (query.isFeatured !== undefined) {
      qb.andWhere('listing.isFeatured = :isFeatured', { isFeatured: query.isFeatured });
    }

    if (query.isOfficial !== undefined) {
      qb.andWhere('listing.isOfficial = :isOfficial', { isOfficial: query.isOfficial });
    }

    if (query.authorId) {
      qb.andWhere('listing.authorId = :authorId', { authorId: query.authorId });
    }

    if (query.organizationId) {
      qb.andWhere('listing.organizationId = :organizationId', { organizationId: query.organizationId });
    }

    if (query.minRating) {
      qb.andWhere('listing.averageRating >= :minRating', { minRating: query.minRating });
    }

    const sortBy = query.sortBy || 'publishedAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`listing.${sortBy}`, sortOrder);

    const total = await qb.getCount();
    const items = await qb.skip(query.offset || 0).take(query.limit || 20).getMany();

    return { items, total };
  }

  async installMarketplaceListing(listingId: string, dto: InstallMarketplaceListingDto, userId: string): Promise<MarketplaceInstallation> {
    const listing = await this.getMarketplaceListing(listingId);

    if (listing.status !== MarketplaceListingStatus.PUBLISHED) {
      throw new BadRequestException('Listing is not available for installation');
    }

    const existing = await this.marketplaceInstallationRepository.findOne({
      where: { listingId, installerId: userId, status: In(['installed', 'installing', 'pending']) },
    });

    if (existing) {
      throw new BadRequestException('Already installed or installation in progress');
    }

    const installation = this.marketplaceInstallationRepository.create({
      listingId,
      installerId: userId,
      organizationId: dto.organizationId,
      status: 'pending',
      installationConfig: dto.installationConfig,
      subscription: dto.subscriptionTier ? { tier: dto.subscriptionTier, status: 'active' } : undefined,
    });

    const saved = await this.marketplaceInstallationRepository.save(installation);

    // Process installation asynchronously
    this.processInstallation(saved.id, listing, userId);

    return saved;
  }

  private async processInstallation(installationId: string, listing: MarketplaceListing, userId: string): Promise<void> {
    const installation = await this.marketplaceInstallationRepository.findOne({ where: { id: installationId } });

    /**
     * Templates store their graph in a slightly looser shape than the
     * workflow-engine DTO (positions may be absent, node names optional).
     * Normalise here so installing a marketplace listing produces a
     * workflow-engine payload that passes validation.
     */
    const toGraphPayload = (definition: any) => ({
      nodes: (definition?.nodes || []).map((node: any, index: number) => ({
        id: node.id,
        type: node.type,
        name: node.name || node.data?.label || `node-${index + 1}`,
        config: node.config || node.data || {},
        position: node.position || { x: index * 160, y: 0 },
      })),
      edges: (definition?.edges || []).map((edge: any) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourcePort: edge.sourceHandle,
        targetPort: edge.targetHandle,
        condition: edge.data,
      })),
      variables: {},
    });

    try {
      installation.status = 'installing';
      await this.marketplaceInstallationRepository.save(installation);

      // Install the template/workflow
      const template = await this.workflowTemplateRepository.findOne({ where: { id: listing.templateId } });

      if (!template) {
        throw new Error('Template not found');
      }

      // Materialise the template as a real workflow-engine workflow so the
      // installed listing actually points at executable nodes and edges.
      const workflowDefinition = await this.workflowEngineService.createWorkflow(
        installation.organizationId ?? template.organizationId ?? listing.organizationId,
        userId,
        {
          name: template.name,
          description: template.description ?? undefined,
          triggerType: 'manual',
          definition: toGraphPayload(template.definition),
        },
      );

      installation.installedResources = {
        workflowDefinitions: [workflowDefinition.id],
        templates: [template.id],
      };
      installation.installedVersion = template.version.toString();
      installation.status = 'installed';
      installation.installedAt = new Date();

      listing.installCount += 1;
      await this.marketplaceListingRepository.save(listing);

      await this.marketplaceInstallationRepository.save(installation);

      this.eventEmitter.emit('marketplace.listing.installed', { installation, listing, userId });

    } catch (error) {
      installation.status = 'failed';
      installation.errorMessage = error.message;
      installation.errorDetails = { stack: error.stack };
      await this.marketplaceInstallationRepository.save(installation);
    }
  }

  async addMarketplaceReview(listingId: string, dto: MarketplaceReviewDto, userId: string): Promise<MarketplaceReview> {
    const listing = await this.getMarketplaceListing(listingId);

    const existing = await this.marketplaceReviewRepository.findOne({
      where: { listingId, userId },
    });

    if (existing) {
      throw new BadRequestException('You have already reviewed this listing');
    }

    // Check if user has installed the listing
    const installation = await this.marketplaceInstallationRepository.findOne({
      where: { listingId, installerId: userId, status: 'installed' },
    });

    const review = this.marketplaceReviewRepository.create({
      listingId,
      userId,
      installationId: installation?.id,
      ...dto,
      verifiedPurchase: !!installation,
    });

    const saved = await this.marketplaceReviewRepository.save(review);

    // Update listing rating
    await this.updateListingRating(listingId);

    return saved;
  }

  private async updateListingRating(listingId: string): Promise<void> {
    const reviews = await this.marketplaceReviewRepository.find({
      where: { listingId, status: ReviewStatus.APPROVED },
    });

    if (reviews.length === 0) return;

    const ratingSum = reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = ratingSum / reviews.length;

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const review of reviews) {
      distribution[review.rating as keyof typeof distribution] += 1;
    }

    await this.marketplaceListingRepository.update(listingId, {
      reviewCount: reviews.length,
      averageRating: Number(averageRating.toFixed(2)),
      ratingDistribution: distribution,
    });
  }

  async createMarketplaceCollection(dto: MarketplaceCollectionDto, userId: string): Promise<MarketplaceCollection> {
    const collection = this.marketplaceCollectionRepository.create({
      ...dto,
      authorId: userId,
    });

    return this.marketplaceCollectionRepository.save(collection);
  }

  // ============================================================
  // HELPER METHODS
  // ============================================================

  private getPermissionsForRole(role: CollaborationRole): CollaborationPermission[] {
    switch (role) {
      case CollaborationRole.OWNER:
        return Object.values(CollaborationPermission);
      case CollaborationRole.EDITOR:
        return [
          CollaborationPermission.READ,
          CollaborationPermission.WRITE,
          CollaborationPermission.EXECUTE,
        ];
      case CollaborationRole.REVIEWER:
        return [
          CollaborationPermission.READ,
          CollaborationPermission.APPROVE,
        ];
      case CollaborationRole.APPROVER:
        return [
          CollaborationPermission.READ,
          CollaborationPermission.EXECUTE,
          CollaborationPermission.APPROVE,
        ];
      case CollaborationRole.VIEWER:
      default:
        return [CollaborationPermission.READ];
    }
  }

  private async checkTemplatePermission(
    template: WorkflowTemplate,
    userId: string,
    permission: CollaborationPermission,
  ): Promise<void> {
    if (template.authorId === userId) {
      return; // Owner has all permissions
    }

    const collaboration = await this.collaborationRepository.findOne({
      where: { workflowDefinitionId: template.id, userId, isActive: true },
    });

    if (!collaboration || !collaboration.permissions.includes(permission)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}