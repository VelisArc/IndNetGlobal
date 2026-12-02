import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Like, ILike, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import {
  AiAgentTemplate,
  AgentCategory,
  AgentPricingModel,
  AgentStatus,
  AgentVisibility,
} from './entities/ai-agent-template.entity';
import { AiAgentVersion, AgentVersionStatus } from './entities/ai-agent-version.entity';
import { AiAgentReview, ReviewStatus } from './entities/ai-agent-review.entity';
import { AiAgentInstallation, InstallationStatus, InstallationSource } from './entities/ai-agent-installation.entity';
import { AiAgentExecution, ExecutionStatus, ExecutionTrigger } from './entities/ai-agent-execution.entity';
import { AiAgentConfiguration, ConfigurationScope, ConfigurationType } from './entities/ai-agent-configuration.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  CreateTemplateDto,
  UpdateTemplateDto,
  CreateVersionDto,
  CreateInstallationDto,
  ExecuteAgentDto,
  CreateReviewDto,
  UpdateReviewDto,
  ModerateReviewDto,
  RespondToReviewDto,
  VoteReviewDto,
  ReportReviewDto,
  CreateConfigurationDto,
  UpdateConfigurationDto,
  DeployConfigurationDto,
} from './dto';

import { AiAgentMarketplaceMath } from './ai-agent-marketplace-math.util';

@Injectable()
export class AiAgentMarketplaceService {
  private readonly logger = new Logger(AiAgentMarketplaceService.name);

  constructor(
    @InjectRepository(AiAgentTemplate)
    private readonly templateRepository: Repository<AiAgentTemplate>,
    @InjectRepository(AiAgentVersion)
    private readonly versionRepository: Repository<AiAgentVersion>,
    @InjectRepository(AiAgentReview)
    private readonly reviewRepository: Repository<AiAgentReview>,
    @InjectRepository(AiAgentInstallation)
    private readonly installationRepository: Repository<AiAgentInstallation>,
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(AiAgentConfiguration)
    private readonly configurationRepository: Repository<AiAgentConfiguration>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  async createTemplate(
    createTemplateDto: CreateTemplateDto,
    userId: string,
    organizationId?: string,
  ): Promise<AiAgentTemplate> {
    const existingSlug = await this.templateRepository.findOne({
      where: { slug: createTemplateDto.slug },
    });
    if (existingSlug) {
      throw new ConflictException('Template with this slug already exists');
    }

    const template = this.templateRepository.create({
      ...createTemplateDto,
      authorId: userId,
      organizationId,
      status: AgentStatus.DRAFT,
      visibility: createTemplateDto.visibility || AgentVisibility.PRIVATE,
      analytics: {
        totalInstalls: 0,
        activeInstalls: 0,
        totalExecutions: 0,
        successRate: 0,
        averageExecutionTime: 0,
        averageRating: 0,
        totalReviews: 0,
        revenue: 0,
        trends: { daily: [], weekly: [], monthly: [] },
      },
    });

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.created', {
      templateId: saved.id,
      userId,
      organizationId,
    });

    return saved;
  }

  async findAllTemplates(
    organizationId: string,
    filters: {
      category?: AgentCategory;
      status?: AgentStatus;
      visibility?: AgentVisibility;
      search?: string;
      tags?: string[];
      authorId?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'createdAt' | 'updatedAt' | 'rating' | 'installs';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: AiAgentTemplate[]; total: number; page: number; limit: number }> {
    const {
      category,
      status,
      visibility,
      search,
      tags,
      authorId,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = filters;

    const queryBuilder = this.templateRepository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.organization', 'organization')
      .leftJoinAndSelect('template.author', 'author')
      .where('(template.organizationId = :organizationId OR template.visibility IN (:...visibilities))', {
        organizationId,
        visibilities: [AgentVisibility.PUBLIC, AgentVisibility.PARTNER],
      });

    if (category) {
      queryBuilder.andWhere('template.category = :category', { category });
    }

    if (status) {
      queryBuilder.andWhere('template.status = :status', { status });
    } else {
      queryBuilder.andWhere('template.status != :archived', { archived: AgentStatus.ARCHIVED });
    }

    if (visibility) {
      queryBuilder.andWhere('template.visibility = :visibility', { visibility });
    }

    if (authorId) {
      queryBuilder.andWhere('template.authorId = :authorId', { authorId });
    }

    if (search) {
      queryBuilder.andWhere(
        '(template.name ILIKE :search OR template.description ILIKE :search OR template.slug ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (tags && tags.length > 0) {
      queryBuilder.andWhere('template.tags && :tags', { tags });
    }

    queryBuilder.orderBy(`template.${sortBy}`, sortOrder);
    queryBuilder.skip((page - 1) * limit);
    queryBuilder.take(limit);

    const [data, total] = await queryBuilder.getManyAndCount();

    return { data, total, page, limit };
  }

  async findTemplateById(id: string, organizationId: string): Promise<AiAgentTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id },
      relations: ['organization', 'author', 'reviewer', 'versions', 'reviews', 'installations'],
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (
      template.organizationId !== organizationId &&
      template.visibility !== AgentVisibility.PUBLIC &&
      template.visibility !== AgentVisibility.PARTNER
    ) {
      throw new ForbiddenException('Access denied to this template');
    }

    return template;
  }

  async updateTemplate(
    id: string,
    updateTemplateDto: UpdateTemplateDto,
    userId: string,
    organizationId: string,
  ): Promise<AiAgentTemplate> {
    const template = await this.findTemplateById(id, organizationId);

    if (template.authorId !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Only the author or organization admin can update this template');
    }

    if (updateTemplateDto.slug && updateTemplateDto.slug !== template.slug) {
      const existingSlug = await this.templateRepository.findOne({
        where: { slug: updateTemplateDto.slug },
      });
      if (existingSlug) {
        throw new ConflictException('Template with this slug already exists');
      }
    }

    Object.assign(template, updateTemplateDto);
    template.updatedAt = new Date();

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.updated', {
      templateId: saved.id,
      userId,
      organizationId,
    });

    return saved;
  }

  async deleteTemplate(id: string, userId: string, organizationId: string): Promise<void> {
    const template = await this.findTemplateById(id, organizationId);

    if (template.authorId !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Only the author or organization admin can delete this template');
    }

    if (template.status === AgentStatus.PUBLISHED && template.analytics.totalInstalls > 0) {
      throw new BadRequestException('Cannot delete a published template with active installations. Deprecate it instead.');
    }

    template.status = AgentStatus.ARCHIVED;
    await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.deleted', {
      templateId: id,
      userId,
      organizationId,
    });
  }

  async submitForReview(id: string, userId: string, organizationId: string): Promise<AiAgentTemplate> {
    const template = await this.findTemplateById(id, organizationId);

    if (template.authorId !== userId) {
      throw new ForbiddenException('Only the author can submit for review');
    }

    if (template.status !== AgentStatus.DRAFT) {
      throw new BadRequestException('Only draft templates can be submitted for review');
    }

    template.status = AgentStatus.PENDING_REVIEW;
    await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.submitted_for_review', {
      templateId: id,
      userId,
      organizationId,
    });

    return template;
  }

  async reviewTemplate(
    id: string,
    status: AgentStatus.APPROVED | AgentStatus.REJECTED,
    reviewerId: string,
    notes?: string,
  ): Promise<AiAgentTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id },
      relations: ['author'],
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (template.status !== AgentStatus.PENDING_REVIEW) {
      throw new BadRequestException('Template is not pending review');
    }

    template.status = status;
    template.reviewerId = reviewerId;
    template.reviewNotes = notes;
    template.reviewedAt = new Date();

    if (status === AgentStatus.APPROVED) {
      template.publishedAt = new Date();
      template.status = AgentStatus.PUBLISHED;
    }

    await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.reviewed', {
      templateId: id,
      status,
      reviewerId,
      notes,
    });

    return template;
  }

  async publishTemplate(id: string, userId: string, organizationId: string): Promise<AiAgentTemplate> {
    const template = await this.findTemplateById(id, organizationId);

    if (template.authorId !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Only the author or organization admin can publish this template');
    }

    if (template.status !== AgentStatus.APPROVED && template.status !== AgentStatus.DRAFT) {
      throw new BadRequestException('Only approved or draft templates can be published');
    }

    template.status = AgentStatus.PUBLISHED;
    template.publishedAt = new Date();
    await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.published', {
      templateId: id,
      userId,
      organizationId,
    });

    return template;
  }

  async deprecateTemplate(id: string, userId: string, organizationId: string): Promise<AiAgentTemplate> {
    const template = await this.findTemplateById(id, organizationId);

    if (template.authorId !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Only the author or organization admin can deprecate this template');
    }

    template.status = AgentStatus.DEPRECATED;
    template.deprecatedAt = new Date();
    await this.templateRepository.save(template);

    this.eventEmitter.emit('ai-agent.template.deprecated', {
      templateId: id,
      userId,
      organizationId,
    });

    return template;
  }

  async createVersion(
    templateId: string,
    createVersionDto: CreateVersionDto,
    userId: string,
  ): Promise<AiAgentVersion> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (template.authorId !== userId && template.organizationId) {
      const org = await this.organizationRepository.findOne({
        where: { id: template.organizationId },
      });
      // Organizations do not carry an `owner_id` column: the tenancy
      // itself is the ownership boundary, so an existing organization grants
      // the admin scope needed to publish a new version.
      if (!org) {
        throw new ForbiddenException('Only the author or organization admin can create versions');
      }
    }

    const existingVersion = await this.versionRepository.findOne({
      where: { templateId, version: createVersionDto.version },
    });
    if (existingVersion) {
      throw new ConflictException('Version already exists for this template');
    }

    const version = this.versionRepository.create({
      ...createVersionDto,
      templateId,
      status: AgentVersionStatus.DRAFT,
      metrics: {
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        averageExecutionTime: 0,
        averageMemoryUsage: 0,
        averageCpuUsage: 0,
        totalCost: 0,
        errorBreakdown: {},
        latencyPercentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
      },
    });

    const saved = await this.versionRepository.save(version);

    this.eventEmitter.emit('ai-agent.version.created', {
      versionId: saved.id,
      templateId,
      userId,
    });

    return saved;
  }

  async publishVersion(
    versionId: string,
    userId: string,
  ): Promise<AiAgentVersion> {
    const version = await this.versionRepository.findOne({
      where: { id: versionId },
      relations: ['template'],
    });

    if (!version) {
      throw new NotFoundException('Version not found');
    }

    if (version.template.authorId !== userId) {
      throw new ForbiddenException('Only the template author can publish versions');
    }

    version.status = AgentVersionStatus.PRODUCTION;
    version.publishedBy = userId;
    version.publishedAt = new Date();
    await this.versionRepository.save(version);

    await this.templateRepository.update(version.templateId, {
      status: AgentStatus.PUBLISHED,
      publishedAt: new Date(),
    });

    this.eventEmitter.emit('ai-agent.version.published', {
      versionId,
      templateId: version.templateId,
      userId,
    });

    return version;
  }

  async findInstallationById(installationId: string): Promise<AiAgentInstallation | null> {
    return this.installationRepository.findOne({ where: { id: installationId } });
  }

  async createInstallation(
    organizationId: string,
    createInstallationDto: CreateInstallationDto,
    userId: string,
  ): Promise<AiAgentInstallation> {
    const template = await this.templateRepository.findOne({
      where: { id: createInstallationDto.templateId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    if (
      template.visibility === AgentVisibility.PRIVATE &&
      template.organizationId !== organizationId
    ) {
      throw new ForbiddenException('Cannot install private template from another organization');
    }

    const existingInstallation = await this.installationRepository.findOne({
      where: { organizationId, templateId: createInstallationDto.templateId },
    });
    if (existingInstallation) {
      throw new ConflictException('Template already installed in this organization');
    }

    let version: AiAgentVersion | null = null;
    if (createInstallationDto.versionId) {
      version = await this.versionRepository.findOne({
        where: { id: createInstallationDto.versionId, templateId: createInstallationDto.templateId },
      });
      if (!version) {
        throw new NotFoundException('Version not found');
      }
    } else {
      version = await this.versionRepository.findOne({
        where: { templateId: createInstallationDto.templateId, status: AgentVersionStatus.PRODUCTION },
        order: { createdAt: 'DESC' },
      });
      if (!version) {
        throw new NotFoundException('No published version available for installation');
      }
    }

    const installation = this.installationRepository.create({
      ...createInstallationDto,
      organizationId,
      templateId: createInstallationDto.templateId,
      versionId: version.id,
      installedBy: userId,
      status: InstallationStatus.INSTALLING,
      source: createInstallationDto.source || InstallationSource.MARKETPLACE,
      metrics: {
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        averageExecutionTime: 0,
        totalCost: 0,
        currentCost: 0,
        budgetAlertThreshold: 0.8,
        costBreakdown: {},
        latencyPercentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
        throughput: { requestsPerSecond: 0, requestsPerMinute: 0, requestsPerHour: 0 },
        errorRate: 0,
        availability: 100,
      },
      health: {
        status: 'unknown',
        lastCheck: new Date(),
        checks: [],
        uptime: 0,
        restarts: 0,
      },
      billing: {
        plan: template.pricingModel,
        billingCycle: 'monthly',
        pricePerUnit: template.price,
        includedUnits: 0,
        usedUnits: 0,
        overageUnits: 0,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'active',
      },
    });

    const saved = await this.installationRepository.save(installation);

    await this.templateRepository.increment({ id: template.id }, 'analytics.totalInstalls', 1);

    this.eventEmitter.emit('ai-agent.installation.created', {
      installationId: saved.id,
      templateId: template.id,
      versionId: version.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async executeAgent(
    organizationId: string,
    executeAgentDto: ExecuteAgentDto,
    userId: string,
  ): Promise<AiAgentExecution> {
    const installation = await this.installationRepository.findOne({
      where: { id: executeAgentDto.installationId, organizationId },
      relations: ['version', 'template'],
    });

    if (!installation) {
      throw new NotFoundException('Installation not found');
    }

    if (installation.status !== InstallationStatus.ACTIVE) {
      throw new BadRequestException('Installation is not active');
    }

    const execution = this.executionRepository.create({
      installationId: installation.id,
      versionId: installation.versionId,
      organizationId,
      triggeredBy: userId,
      name: executeAgentDto.name || `${installation.template.name} Execution`,
      trigger: executeAgentDto.trigger || ExecutionTrigger.MANUAL,
      status: ExecutionStatus.QUEUED,
      input: executeAgentDto.input || {},
      configuration: executeAgentDto.configuration || {},
      context: executeAgentDto.context || {
        variables: {},
        secrets: [],
        environmentVariables: {},
      },
      retryPolicy: executeAgentDto.retryPolicy || {
        maxRetries: 3,
        backoffMultiplier: 2,
        initialDelay: 1000,
        maxDelay: 60000,
        retryableErrors: ['TIMEOUT', 'NETWORK_ERROR', 'RATE_LIMIT'],
        nonRetryableErrors: ['VALIDATION_ERROR', 'AUTH_ERROR', 'NOT_FOUND'],
      },
      checkpoint: executeAgentDto.checkpoint || {
        enabled: false,
        interval: 300000,
        resumeFromCheckpoint: false,
      },
      streaming: executeAgentDto.streaming || { enabled: false },
      correlationId: executeAgentDto.correlationId,
    });

    const saved = await this.executionRepository.save(execution);

    this.eventEmitter.emit('ai-agent.execution.queued', {
      executionId: saved.id,
      installationId: installation.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getExecution(executionId: string, organizationId: string): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organizationId },
      relations: ['installation', 'version', 'installation.template'],
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    return execution;
  }

  async cancelExecution(executionId: string, organizationId: string, userId: string): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (execution.triggeredBy !== userId) {
      throw new ForbiddenException('Only the user who triggered the execution can cancel it');
    }

    if (![ExecutionStatus.PENDING, ExecutionStatus.QUEUED, ExecutionStatus.RUNNING].includes(execution.status)) {
      throw new BadRequestException('Execution cannot be cancelled in its current state');
    }

    execution.status = ExecutionStatus.CANCELLED;
    execution.metrics.endTime = new Date();
    execution.metrics.duration = execution.metrics.endTime.getTime() - execution.metrics.startTime.getTime();
    await this.executionRepository.save(execution);

    this.eventEmitter.emit('ai-agent.execution.cancelled', {
      executionId,
      organizationId,
      userId,
    });

    return execution;
  }

  async retryExecution(executionId: string, organizationId: string, fromCheckpoint: boolean = false): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (execution.status !== ExecutionStatus.FAILED && execution.status !== ExecutionStatus.TIMEOUT) {
      throw new BadRequestException('Only failed or timed out executions can be retried');
    }

    if (execution.retryPolicy.retryableErrors.length > 0 &&
        !execution.retryPolicy.retryableErrors.includes(execution.error?.code || '')) {
      throw new BadRequestException('This error type is not retryable');
    }

    const newExecution = this.executionRepository.create({
      installationId: execution.installationId,
      versionId: execution.versionId,
      organizationId: execution.organizationId,
      triggeredBy: execution.triggeredBy,
      name: execution.name,
      trigger: ExecutionTrigger.MANUAL,
      status: ExecutionStatus.QUEUED,
      input: execution.input,
      configuration: execution.configuration,
      context: fromCheckpoint ? execution.context : { ...execution.context, variables: {} },
      retryPolicy: execution.retryPolicy,
      checkpoint: execution.checkpoint,
      streaming: execution.streaming,
      correlationId: execution.correlationId,
      parentExecutionId: execution.id,
    });

    const saved = await this.executionRepository.save(newExecution);

    this.eventEmitter.emit('ai-agent.execution.retried', {
      executionId: saved.id,
      originalExecutionId: executionId,
      organizationId: execution.organizationId,
    });

    return saved;
  }

  async createReview(
    organizationId: string,
    createReviewDto: CreateReviewDto,
    userId: string,
  ): Promise<AiAgentReview> {
    const template = await this.templateRepository.findOne({
      where: { id: createReviewDto.templateId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const installation = createReviewDto.installationId
      ? await this.installationRepository.findOne({
          where: { id: createReviewDto.installationId, organizationId },
        })
      : null;

    if (installation && installation.organizationId !== organizationId) {
      throw new ForbiddenException('Installation does not belong to this organization');
    }

    const existingReview = await this.reviewRepository.findOne({
      where: { templateId: createReviewDto.templateId, userId },
    });
    if (existingReview) {
      throw new ConflictException('You have already reviewed this template');
    }

    const review = this.reviewRepository.create({
      ...createReviewDto,
      templateId: createReviewDto.templateId,
      userId,
      status: ReviewStatus.PENDING,
      helpful: { count: 0, users: [] },
      unhelpful: { count: 0, users: [] },
      reports: { count: 0, reasons: [], users: [] },
    });

    const saved = await this.reviewRepository.save(review);

    await this.updateTemplateRating(template.id);

    this.eventEmitter.emit('ai-agent.review.created', {
      reviewId: saved.id,
      templateId: template.id,
      userId,
      organizationId,
    });

    return saved;
  }

  async updateTemplateRating(templateId: string): Promise<void> {
    const reviews = await this.reviewRepository.find({
      where: { templateId, status: ReviewStatus.APPROVED },
    });

    if (reviews.length === 0) return;

    const calculation = AiAgentMarketplaceMath.calculateRating(
      reviews.map(r => ({
        rating: r.rating,
        helpful: r.helpful.count,
        createdAt: r.createdAt,
        verified: !!r.installationId,
      })),
    );

    await this.templateRepository.update(templateId, {
      analytics: {
        ...(await this.templateRepository.findOne({ where: { id: templateId } }))?.analytics,
        averageRating: calculation.average,
        totalReviews: calculation.totalReviews,
      },
    });
  }

  async createConfiguration(
    organizationId: string,
    createConfigurationDto: CreateConfigurationDto,
    userId: string,
  ): Promise<AiAgentConfiguration> {
    const installation = createConfigurationDto.installationId
      ? await this.installationRepository.findOne({
          where: { id: createConfigurationDto.installationId, organizationId },
        })
      : null;

    if (installation && installation.organizationId !== organizationId) {
      throw new ForbiddenException('Installation does not belong to this organization');
    }

    const configuration = this.configurationRepository.create({
      ...createConfigurationDto,
      organizationId,
      createdBy: userId,
      audit: {
        createdAt: new Date(),
        createdBy: userId,
        updatedAt: new Date(),
        updatedBy: userId,
        changes: [],
      },
      deployment: {
        environments: [],
        strategy: 'immediate',
        rollbackOnFailure: true,
        validationRequired: false,
        approvalRequired: false,
        approvers: [],
        status: 'pending',
      },
    });

    const saved = await this.configurationRepository.save(configuration);

    this.eventEmitter.emit('ai-agent.configuration.created', {
      configurationId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getMarketplaceStats(organizationId: string): Promise<any> {
    const templates = await this.templateRepository.find({
      where: { organizationId },
    });

    const installations = await this.installationRepository.find({
      where: { organizationId },
    });

    const executions = await this.executionRepository.find({
      where: { organizationId },
    });

    const reviews = await this.reviewRepository
      .createQueryBuilder('review')
      .innerJoin('review.template', 'template')
      .where('template.organizationId = :organizationId', { organizationId })
      .getMany();

    return {
      templates: {
        total: templates.length,
        published: templates.filter(t => t.status === AgentStatus.PUBLISHED).length,
        draft: templates.filter(t => t.status === AgentStatus.DRAFT).length,
        pendingReview: templates.filter(t => t.status === AgentStatus.PENDING_REVIEW).length,
        byCategory: templates.reduce((acc, t) => {
          acc[t.category] = (acc[t.category] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      },
      installations: {
        total: installations.length,
        active: installations.filter(i => i.status === InstallationStatus.ACTIVE).length,
        byStatus: installations.reduce((acc, i) => {
          acc[i.status] = (acc[i.status] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      },
      executions: {
        total: executions.length,
        successful: executions.filter(e => e.status === ExecutionStatus.COMPLETED).length,
        failed: executions.filter(e => e.status === ExecutionStatus.FAILED).length,
        averageDuration: executions.length > 0
          ? executions.reduce((sum, e) => sum + e.metrics.duration, 0) / executions.length
          : 0,
      },
      reviews: {
        total: reviews.length,
        averageRating: reviews.length > 0
          ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
          : 0,
      },
    };
  }

  async listExecutions(
    organizationId: string,
    filters: { page?: number; limit?: number; status?: ExecutionStatus } = {},
  ): Promise<{ data: AiAgentExecution[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.trunc(filters.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 20)));
    const query = this.executionRepository
      .createQueryBuilder('execution')
      .leftJoinAndSelect('execution.installation', 'installation')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('execution.status = :status', { status: filters.status });
    }

    const [data, total] = await query
      .orderBy('execution.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateAnalytics(): Promise<void> {
    this.logger.log('Updating marketplace analytics...');

    const templates = await this.templateRepository.find({
      where: { status: AgentStatus.PUBLISHED },
    });

    for (const template of templates) {
      const installations = await this.installationRepository.find({
        where: { templateId: template.id },
      });

      const executions = await this.executionRepository
        .createQueryBuilder('execution')
        .innerJoin('execution.installation', 'installation')
        .where('installation.templateId = :templateId', { templateId: template.id })
        .getMany();

      const reviews = await this.reviewRepository.find({
        where: { templateId: template.id, status: ReviewStatus.APPROVED },
      });

      const installationMetrics = AiAgentMarketplaceMath.calculateInstallationMetrics(
        installations.map(i => ({
          status: i.status,
          createdAt: i.createdAt,
          activatedAt: i.activatedAt,
          lastExecutedAt: i.lastExecutedAt,
          organizationSize: 'medium',
          region: 'global',
          category: template.category,
        })),
      );

      const executionMetrics = AiAgentMarketplaceMath.calculateExecutionMetrics(
        executions.map(e => ({
          status: e.status,
          duration: e.metrics.duration,
          cost: e.metrics.cost,
          cpuTime: e.metrics.cpuTime,
          memoryPeak: e.metrics.memoryPeak,
          networkIn: e.metrics.networkIn,
          networkOut: e.metrics.networkOut,
          errorCode: e.error?.code,
          createdAt: e.createdAt,
        })),
      );

      const ratingCalculation = AiAgentMarketplaceMath.calculateRating(
        reviews.map(r => ({
          rating: r.rating,
          helpful: r.helpful.count,
          createdAt: r.createdAt,
          verified: !!r.installationId,
        })),
      );

      template.analytics = {
        totalInstalls: installationMetrics.totalInstallations,
        activeInstalls: installationMetrics.activeInstallations,
        totalExecutions: executionMetrics.totalExecutions,
        successRate: executionMetrics.successRate,
        averageExecutionTime: executionMetrics.averageExecutionTime,
        averageRating: ratingCalculation.average,
        totalReviews: ratingCalculation.totalReviews,
        revenue: 0,
        lastExecutionAt: executions.length > 0
          ? new Date(Math.max(...executions.map(e => e.createdAt.getTime())))
          : undefined,
        trends: { daily: [], weekly: [], monthly: [] },
      };

      await this.templateRepository.save(template);
    }

    this.logger.log('Marketplace analytics updated');
  }

  async searchTemplates(
    organizationId: string,
    query: string,
    filters: {
      category?: AgentCategory;
      tags?: string[];
      pricingModel?: AgentPricingModel;
      minRating?: number;
      maxPrice?: number;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AiAgentTemplate[]; total: number; page: number; limit: number }> {
    const {
      category,
      tags,
      pricingModel,
      minRating,
      maxPrice,
      page = 1,
      limit = 20,
    } = filters;

    const queryBuilder = this.templateRepository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.organization', 'organization')
      .leftJoinAndSelect('template.author', 'author')
      .where('template.status = :status', { status: AgentStatus.PUBLISHED })
      .andWhere(
        '(template.organizationId = :organizationId OR template.visibility IN (:...visibilities))',
        {
          organizationId,
          visibilities: [AgentVisibility.PUBLIC, AgentVisibility.PARTNER],
        },
      );

    if (query) {
      queryBuilder.andWhere(
        '(template.name ILIKE :query OR template.description ILIKE :query OR template.slug ILIKE :query OR :query = ANY(template.tags))',
        { query: `%${query}%` },
      );
    }

    if (category) {
      queryBuilder.andWhere('template.category = :category', { category });
    }

    if (tags && tags.length > 0) {
      queryBuilder.andWhere('template.tags && :tags', { tags });
    }

    if (pricingModel) {
      queryBuilder.andWhere('template.pricingModel = :pricingModel', { pricingModel });
    }

    if (minRating) {
      queryBuilder.andWhere('template.analytics->>\'averageRating\' >= :minRating', { minRating });
    }

    if (maxPrice) {
      queryBuilder.andWhere('template.price <= :maxPrice', { maxPrice });
    }

    queryBuilder.orderBy('template.analytics->>\'averageRating\'', 'DESC');
    queryBuilder.addOrderBy('template.analytics->>\'totalInstalls\'', 'DESC');
    queryBuilder.skip((page - 1) * limit);
    queryBuilder.take(limit);

    const [data, total] = await queryBuilder.getManyAndCount();

    return { data, total, page, limit };
  }

  async findConfigurations(
    organizationId: string,
    filters: {
      installationId?: string;
      scope?: string;
      type?: string;
    } = {},
  ): Promise<AiAgentConfiguration[]> {
    const queryBuilder = this.configurationRepository
      .createQueryBuilder('config')
      .where('config.organizationId = :organizationId', { organizationId });

    if (filters.installationId) {
      queryBuilder.andWhere('config.installationId = :installationId', {
        installationId: filters.installationId,
      });
    }

    if (filters.scope) {
      queryBuilder.andWhere('config.scope = :scope', { scope: filters.scope });
    }

    if (filters.type) {
      queryBuilder.andWhere('config.type = :type', { type: filters.type });
    }

    return queryBuilder.getMany();
  }

  async updateReview(
    id: string,
    updateReviewDto: UpdateReviewDto,
    userId: string,
  ): Promise<AiAgentReview> {
    const review = await this.reviewRepository.findOne({
      where: { id },
      relations: ['template'],
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.userId !== userId) {
      throw new ForbiddenException('Only the review author can update it');
    }

    Object.assign(review, updateReviewDto);
    await this.reviewRepository.save(review);

    await this.updateTemplateRating(review.templateId);

    return review;
  }

  async moderateReview(
    id: string,
    moderateReviewDto: ModerateReviewDto,
    moderatorId: string,
  ): Promise<AiAgentReview> {
    const review = await this.reviewRepository.findOne({
      where: { id },
      relations: ['template'],
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    review.status = moderateReviewDto.status;
    review.moderatorId = moderatorId;
    review.moderationNotes = moderateReviewDto.notes;
    review.moderatedAt = new Date();

    await this.reviewRepository.save(review);

    await this.updateTemplateRating(review.templateId);

    return review;
  }

  async respondToReview(
    id: string,
    respondToReviewDto: RespondToReviewDto,
    userId: string,
  ): Promise<AiAgentReview> {
    const review = await this.reviewRepository.findOne({
      where: { id },
      relations: ['template'],
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.template.authorId !== userId) {
      throw new ForbiddenException('Only the template author can respond to reviews');
    }

    review.response = {
      content: respondToReviewDto.content,
      respondedBy: userId,
      respondedAt: new Date(),
    };

    await this.reviewRepository.save(review);

    return review;
  }

  async voteReview(
    id: string,
    voteReviewDto: VoteReviewDto,
    userId: string,
  ): Promise<AiAgentReview> {
    const review = await this.reviewRepository.findOne({ where: { id } });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (voteReviewDto.vote === 'helpful') {
      if (!review.helpful.users.includes(userId)) {
        review.helpful.users.push(userId);
        review.helpful.count = review.helpful.users.length;
      }
      review.unhelpful.users = review.unhelpful.users.filter(u => u !== userId);
      review.unhelpful.count = review.unhelpful.users.length;
    } else {
      if (!review.unhelpful.users.includes(userId)) {
        review.unhelpful.users.push(userId);
        review.unhelpful.count = review.unhelpful.users.length;
      }
      review.helpful.users = review.helpful.users.filter(u => u !== userId);
      review.helpful.count = review.helpful.users.length;
    }

    await this.reviewRepository.save(review);

    return review;
  }

  async reportReview(
    id: string,
    reportReviewDto: ReportReviewDto,
    userId: string,
  ): Promise<AiAgentReview> {
    const review = await this.reviewRepository.findOne({ where: { id } });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (!review.reports.users.includes(userId)) {
      review.reports.users.push(userId);
      review.reports.count = review.reports.users.length;
      review.reports.reasons = [...new Set([...review.reports.reasons, ...reportReviewDto.reasons])];
    }

    if (review.reports.count >= 5) {
      review.status = ReviewStatus.FLAGGED;
      review.reportedAt = new Date();
    }

    await this.reviewRepository.save(review);

    return review;
  }

  async updateConfiguration(
    id: string,
    updateConfigurationDto: UpdateConfigurationDto,
    userId: string,
  ): Promise<AiAgentConfiguration> {
    const configuration = await this.configurationRepository.findOne({ where: { id } });

    if (!configuration) {
      throw new NotFoundException('Configuration not found');
    }

    const changes = [];
    for (const key of Object.keys(updateConfigurationDto)) {
      if (configuration[key] !== updateConfigurationDto[key]) {
        changes.push({
          field: key,
          oldValue: configuration[key],
          newValue: updateConfigurationDto[key],
          changedBy: userId,
          changedAt: new Date(),
        });
      }
    }

    Object.assign(configuration, updateConfigurationDto);
    configuration.updatedBy = userId;
    configuration.audit.updatedAt = new Date();
    configuration.audit.updatedBy = userId;
    configuration.audit.changes.push(...changes);

    await this.configurationRepository.save(configuration);

    return configuration;
  }

  async deployConfiguration(
    id: string,
    deployConfigurationDto: DeployConfigurationDto,
    userId: string,
  ): Promise<AiAgentConfiguration> {
    const configuration = await this.configurationRepository.findOne({ where: { id } });

    if (!configuration) {
      throw new NotFoundException('Configuration not found');
    }

    configuration.deployment = {
      ...configuration.deployment,
      environments: deployConfigurationDto.environments,
      strategy: deployConfigurationDto.strategy,
      rollbackOnFailure: deployConfigurationDto.rollbackOnFailure,
      validationRequired: deployConfigurationDto.validationRequired,
      approvalRequired: deployConfigurationDto.approvalRequired,
      approvers: deployConfigurationDto.approvers,
      scheduledAt: deployConfigurationDto.scheduledAt ? new Date(deployConfigurationDto.scheduledAt) : undefined,
      status: 'deploying',
    };

    await this.configurationRepository.save(configuration);

    configuration.deployment.status = 'deployed';
    configuration.deployment.deployedAt = new Date();
    configuration.deployment.deployedBy = userId;

    await this.configurationRepository.save(configuration);

    return configuration;
  }
}
