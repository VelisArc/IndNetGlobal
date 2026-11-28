import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Connector,
  ConnectorVersion,
  ConnectorInstallation,
  InstallationSyncLog,
  InstallationMetrics,
  ConnectorReview,
  MarketplaceCategory,
  ConnectorTemplate,
  IntegrationFlow,
  IntegrationFlowExecution,
  ConnectorCategory,
  ConnectorStatus,
  ConnectorType,
  AuthenticationType,
  InstallationStatus,
  SyncDirection,
} from '../entities/integration-marketplace.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface CreateConnectorDto {
  slug: string;
  name: string;
  description?: string;
  longDescription?: string;
  category: ConnectorCategory;
  connectorType: ConnectorType;
  publisherId: string;
  version?: string;
  logo?: Record<string, any>;
  screenshots?: Record<string, any>;
  documentation?: Record<string, any>;
  supportedOperations?: Record<string, any>;
  supportedEntities?: Record<string, any>;
  fieldMappings?: Record<string, any>;
  transformationTemplates?: Record<string, any>;
  authenticationType: AuthenticationType;
  authConfig?: Record<string, any>;
  connectionConfig?: Record<string, any>;
  rateLimits?: Record<string, any>;
  errorHandling?: Record<string, any>;
  monitoringConfig?: Record<string, any>;
  pricing?: Record<string, any>;
  requirements?: Record<string, any>;
  compatibility?: Record<string, any>;
  tags?: string[];
}

export interface UpdateConnectorDto {
  name?: string;
  description?: string;
  longDescription?: string;
  logo?: Record<string, any>;
  screenshots?: Record<string, any>;
  documentation?: Record<string, any>;
  supportedOperations?: Record<string, any>;
  supportedEntities?: Record<string, any>;
  fieldMappings?: Record<string, any>;
  transformationTemplates?: Record<string, any>;
  authConfig?: Record<string, any>;
  connectionConfig?: Record<string, any>;
  rateLimits?: Record<string, any>;
  errorHandling?: Record<string, any>;
  monitoringConfig?: Record<string, any>;
  pricing?: Record<string, any>;
  requirements?: Record<string, any>;
  compatibility?: Record<string, any>;
  tags?: string[];
}

export interface PublishConnectorDto {
  connectorId: string;
  version: string;
  changelog?: string;
}

export interface InstallConnectorDto {
  organizationId: string;
  connectorId: string;
  version?: string;
  connectionConfig?: Record<string, any>;
  authCredentials?: Record<string, any>;
  fieldMappings?: Record<string, any>;
  syncConfig?: Record<string, any>;
  filters?: Record<string, any>;
  transformationRules?: Record<string, any>;
  errorHandling?: Record<string, any>;
  notifications?: Record<string, any>;
}

export interface CreateReviewDto {
  connectorId: string;
  organizationId: string;
  rating: number;
  title?: string;
  comment?: string;
  pros?: string[];
  cons?: string[];
}

export interface CreateCategoryDto {
  slug: string;
  name: string;
  description?: string;
  icon?: Record<string, any>;
  sortOrder?: number;
  parentId?: string;
}

export interface CreateTemplateDto {
  connectorId: string;
  templateKey: string;
  name: string;
  description?: string;
  defaultConfig?: Record<string, any>;
  fieldMappings?: Record<string, any>;
  transformationRules?: Record<string, any>;
  syncConfig?: Record<string, any>;
  useCase?: Record<string, any>;
}

export interface CreateFlowDto {
  organizationId: string;
  name: string;
  description?: string;
  steps?: Record<string, any>;
  triggers?: Record<string, any>;
  conditions?: Record<string, any>;
  actions?: Record<string, any>;
  errorHandling?: Record<string, any>;
  schedule?: Record<string, any>;
  createdById?: string;
}

@Injectable()
export class IntegrationMarketplaceService {
  constructor(
    @InjectRepository(Connector)
    private connectorRepository: Repository<Connector>,
    @InjectRepository(ConnectorVersion)
    private versionRepository: Repository<ConnectorVersion>,
    @InjectRepository(ConnectorInstallation)
    private installationRepository: Repository<ConnectorInstallation>,
    @InjectRepository(InstallationSyncLog)
    private syncLogRepository: Repository<InstallationSyncLog>,
    @InjectRepository(InstallationMetrics)
    private metricsRepository: Repository<InstallationMetrics>,
    @InjectRepository(ConnectorReview)
    private reviewRepository: Repository<ConnectorReview>,
    @InjectRepository(MarketplaceCategory)
    private categoryRepository: Repository<MarketplaceCategory>,
    @InjectRepository(ConnectorTemplate)
    private templateRepository: Repository<ConnectorTemplate>,
    @InjectRepository(IntegrationFlow)
    private flowRepository: Repository<IntegrationFlow>,
    @InjectRepository(IntegrationFlowExecution)
    private flowExecutionRepository: Repository<IntegrationFlowExecution>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
  ) {}

  async createConnector(
    userId: string,
    dto: CreateConnectorDto,
  ): Promise<Connector> {
    const publisher = await this.organizationRepository.findOne({
      where: { id: dto.publisherId },
    });
    if (!publisher) throw new NotFoundException('Publisher organization not found');

    const existing = await this.connectorRepository.findOne({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException('Connector with this slug already exists');

    const connector = this.connectorRepository.create({
      ...dto,
      status: ConnectorStatus.DRAFT,
    });

    const saved = await this.connectorRepository.save(connector);

    this.eventEmitter.emit('im.connector.created', {
      connectorId: saved.id,
      publisherId: dto.publisherId,
    });

    return saved;
  }

  async findConnectors(
    filters?: {
      category?: ConnectorCategory;
      connectorType?: ConnectorType;
      status?: ConnectorStatus;
      publisherId?: string;
      search?: string;
      tags?: string[];
      isVerified?: boolean;
      isFeatured?: boolean;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ): Promise<{ connectors: Connector[]; total: number }> {
    const {
      category,
      connectorType,
      status,
      publisherId,
      search,
      tags,
      isVerified,
      isFeatured,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = filters || {};

    const queryBuilder = this.connectorRepository
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.publisher', 'publisher');

    if (category) queryBuilder.andWhere('c.category = :category', { category });
    if (connectorType) queryBuilder.andWhere('c.connectorType = :connectorType', { connectorType });
    if (status) queryBuilder.andWhere('c.status = :status', { status });
    if (publisherId) queryBuilder.andWhere('c.publisherId = :publisherId', { publisherId });
    if (isVerified !== undefined) queryBuilder.andWhere('c.isVerified = :isVerified', { isVerified });
    if (isFeatured !== undefined) queryBuilder.andWhere('c.isFeatured = :isFeatured', { isFeatured });
    if (search) {
      queryBuilder.andWhere(
        '(c.name ILIKE :search OR c.description ILIKE :search OR c.slug ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (tags?.length) {
      queryBuilder.andWhere('c.tags && :tags', { tags });
    }

    queryBuilder
      .orderBy(`c.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [connectors, total] = await queryBuilder.getManyAndCount();
    return { connectors, total };
  }

  async getConnector(connectorId: string): Promise<Connector> {
    const connector = await this.connectorRepository.findOne({
      where: { id: connectorId },
      relations: ['publisher', 'versions', 'reviews', 'templates'],
    });

    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }

  async getConnectorBySlug(slug: string): Promise<Connector> {
    const connector = await this.connectorRepository.findOne({
      where: { slug },
      relations: ['publisher', 'versions', 'reviews', 'templates'],
    });

    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }

  async updateConnector(
    connectorId: string,
    publisherId: string,
    dto: UpdateConnectorDto,
  ): Promise<Connector> {
    const connector = await this.getConnector(connectorId);

    if (connector.publisherId !== publisherId) {
      throw new ForbiddenException('Only the publisher can update this connector');
    }

    Object.assign(connector, dto);
    return this.connectorRepository.save(connector);
  }

  async publishConnector(
    publisherId: string,
    dto: PublishConnectorDto,
  ): Promise<Connector> {
    const connector = await this.getConnector(dto.connectorId);

    if (connector.publisherId !== publisherId) {
      throw new ForbiddenException('Only the publisher can publish this connector');
    }

    if (connector.status === ConnectorStatus.PUBLISHED) {
      throw new BadRequestException('Connector is already published');
    }

    const version = this.versionRepository.create({
      connectorId: dto.connectorId,
      version: dto.version,
      changelog: dto.changelog,
      supportedOperations: connector.supportedOperations,
      isActive: true,
      releasedAt: new Date(),
    });

    await this.versionRepository.save(version);

    connector.status = ConnectorStatus.PUBLISHED;
    connector.version = dto.version;
    connector.publishedAt = new Date();

    const saved = await this.connectorRepository.save(connector);

    this.eventEmitter.emit('im.connector.published', {
      connectorId: saved.id,
      version: dto.version,
      publisherId,
    });

    return saved;
  }

  async deprecateConnector(connectorId: string, publisherId: string): Promise<Connector> {
    const connector = await this.getConnector(connectorId);

    if (connector.publisherId !== publisherId) {
      throw new ForbiddenException('Only the publisher can deprecate this connector');
    }

    connector.status = ConnectorStatus.DEPRECATED;
    return this.connectorRepository.save(connector);
  }

  async installConnector(
    userId: string,
    dto: InstallConnectorDto,
  ): Promise<ConnectorInstallation> {
    const connector = await this.getConnector(dto.connectorId);

    if (connector.status !== ConnectorStatus.PUBLISHED) {
      throw new BadRequestException('Only published connectors can be installed');
    }

    const organization = await this.organizationRepository.findOne({
      where: { id: dto.organizationId },
    });
    if (!organization) throw new NotFoundException('Organization not found');

    const existing = await this.installationRepository.findOne({
      where: { organizationId: dto.organizationId, connectorId: dto.connectorId },
    });
    if (existing) throw new ConflictException('Connector already installed');

    const version = dto.version || connector.version;
    const connectorVersion = await this.versionRepository.findOne({
      where: { connectorId: dto.connectorId, version },
    });
    if (!connectorVersion) throw new NotFoundException('Version not found');

    const installation = this.installationRepository.create({
      organizationId: dto.organizationId,
      connectorId: dto.connectorId,
      version,
      status: InstallationStatus.INSTALLING,
      connectionConfig: dto.connectionConfig,
      authCredentials: dto.authCredentials,
      fieldMappings: dto.fieldMappings || connector.fieldMappings,
      syncConfig: dto.syncConfig,
      filters: dto.filters,
      transformationRules: dto.transformationRules,
      errorHandling: dto.errorHandling || connector.errorHandling,
      notifications: dto.notifications,
      installedById: userId,
    });

    const saved = await this.installationRepository.save(installation);

    try {
      await this.validateInstallation(saved, connector);
      saved.status = InstallationStatus.ACTIVE;
      saved.installedAt = new Date();
      await this.installationRepository.save(saved);

      connector.installCount += 1;
      await this.connectorRepository.save(connector);

      this.eventEmitter.emit('im.connector.installed', {
        installationId: saved.id,
        connectorId: dto.connectorId,
        organizationId: dto.organizationId,
      });
    } catch (error) {
      saved.status = InstallationStatus.FAILED;
      saved.lastError = error.message;
      await this.installationRepository.save(saved);
      throw error;
    }

    return saved;
  }

  private async validateInstallation(
    installation: ConnectorInstallation,
    connector: Connector,
  ): Promise<void> {
  }

  async uninstallConnector(
    organizationId: string,
    connectorId: string,
    userId: string,
  ): Promise<void> {
    const installation = await this.installationRepository.findOne({
      where: { organizationId, connectorId },
    });

    if (!installation) throw new NotFoundException('Installation not found');

    installation.status = InstallationStatus.UNINSTALLING;
    await this.installationRepository.save(installation);

    installation.status = InstallationStatus.UNINSTALLED;
    await this.installationRepository.save(installation);

    const connector = await this.getConnector(connectorId);
    connector.installCount = Math.max(0, connector.installCount - 1);
    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('im.connector.uninstalled', {
      installationId: installation.id,
      connectorId,
      organizationId,
    });
  }

  async findInstallations(
    organizationId: string,
    filters?: {
      connectorId?: string;
      status?: InstallationStatus;
      page?: number;
      limit?: number;
    },
  ): Promise<{ installations: ConnectorInstallation[]; total: number }> {
    const { connectorId, status, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.installationRepository
      .createQueryBuilder('i')
      .where('i.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('i.connector', 'connector')
      .leftJoinAndSelect('connector.publisher', 'publisher');

    if (connectorId) queryBuilder.andWhere('i.connectorId = :connectorId', { connectorId });
    if (status) queryBuilder.andWhere('i.status = :status', { status });

    queryBuilder.orderBy('i.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [installations, total] = await queryBuilder.getManyAndCount();
    return { installations, total };
  }

  async getInstallation(organizationId: string, installationId: string): Promise<ConnectorInstallation> {
    const installation = await this.installationRepository.findOne({
      where: { id: installationId, organizationId },
      relations: ['connector', 'syncLogs', 'metrics'],
    });

    if (!installation) throw new NotFoundException('Installation not found');
    return installation;
  }

  async updateInstallationConfig(
    organizationId: string,
    installationId: string,
    config: Partial<ConnectorInstallation>,
  ): Promise<ConnectorInstallation> {
    const installation = await this.getInstallation(organizationId, installationId);

    Object.assign(installation, config);
    return this.installationRepository.save(installation);
  }

  async triggerSync(
    organizationId: string,
    installationId: string,
    direction: SyncDirection = SyncDirection.BIDIRECTIONAL,
  ): Promise<InstallationSyncLog> {
    const installation = await this.getInstallation(organizationId, installationId);

    if (installation.status !== InstallationStatus.ACTIVE) {
      throw new BadRequestException('Installation must be active to sync');
    }

    const syncLog = this.syncLogRepository.create({
      installationId,
      direction,
      status: 'running',
      startedAt: new Date(),
    });

    const saved = await this.syncLogRepository.save(syncLog);

    try {
      const result = await this.executeSync(installation, direction);

      saved.status = 'completed';
      saved.completedAt = new Date();
      saved.durationMs = saved.completedAt.getTime() - saved.startedAt.getTime();
      saved.recordsProcessed = result.processed;
      saved.recordsSuccessful = result.successful;
      saved.recordsFailed = result.failed;
      saved.statistics = result.statistics;

      await this.syncLogRepository.save(saved);

      installation.lastSyncAt = new Date();
      installation.lastSyncResult = result;
      installation.consecutiveFailures = 0;
      await this.installationRepository.save(installation);

      await this.updateDailyMetrics(installation.id, result);

      this.eventEmitter.emit('im.sync.completed', {
        installationId,
        syncLogId: saved.id,
        ...result,
      });

      return saved;
    } catch (error) {
      saved.status = 'failed';
      saved.completedAt = new Date();
      saved.durationMs = saved.completedAt.getTime() - saved.startedAt.getTime();
      saved.errors = { message: error.message, stack: error.stack };
      await this.syncLogRepository.save(saved);

      installation.consecutiveFailures += 1;
      installation.lastError = error.message;
      await this.installationRepository.save(installation);

      this.eventEmitter.emit('im.sync.failed', {
        installationId,
        syncLogId: saved.id,
        error: error.message,
      });

      throw error;
    }
  }

  private async executeSync(
    installation: ConnectorInstallation,
    direction: SyncDirection,
  ): Promise<any> {
    return {
      processed: 100,
      successful: 98,
      failed: 2,
      statistics: {},
    };
  }

  private async updateDailyMetrics(
    installationId: string,
    result: any,
  ): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let metrics = await this.metricsRepository.findOne({
      where: { installationId, date: today },
    });

    if (!metrics) {
      metrics = this.metricsRepository.create({
        installationId,
        date: today,
      });
    }

    metrics.syncCount += 1;
    metrics.recordsSynced += result.successful;
    metrics.errorsCount += result.failed;
    metrics.avgSyncDurationMs =
      (metrics.avgSyncDurationMs * (metrics.syncCount - 1) + result.durationMs) / metrics.syncCount;
    metrics.successRate = (metrics.recordsSynced / (metrics.recordsSynced + metrics.errorsCount)) * 100;

    await this.metricsRepository.save(metrics);
  }

  async getSyncLogs(
    organizationId: string,
    installationId: string,
    filters?: {
      direction?: SyncDirection;
      status?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ logs: InstallationSyncLog[]; total: number }> {
    const { direction, status, startDate, endDate, page = 1, limit = 20 } = filters || {};

    await this.getInstallation(organizationId, installationId);

    const queryBuilder = this.syncLogRepository
      .createQueryBuilder('l')
      .where('l.installationId = :installationId', { installationId });

    if (direction) queryBuilder.andWhere('l.direction = :direction', { direction });
    if (status) queryBuilder.andWhere('l.status = :status', { status });
    if (startDate) queryBuilder.andWhere('l.startedAt >= :startDate', { startDate });
    if (endDate) queryBuilder.andWhere('l.startedAt <= :endDate', { endDate });

    queryBuilder.orderBy('l.startedAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [logs, total] = await queryBuilder.getManyAndCount();
    return { logs, total };
  }

  async createReview(userId: string, dto: CreateReviewDto): Promise<ConnectorReview> {
    const connector = await this.getConnector(dto.connectorId);
    const organization = await this.organizationRepository.findOne({ where: { id: dto.organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    const existing = await this.reviewRepository.findOne({
      where: { connectorId: dto.connectorId, organizationId: dto.organizationId },
    });
    if (existing) throw new ConflictException('Review already exists');

    const review = this.reviewRepository.create({
      ...dto,
    });

    const saved = await this.reviewRepository.save(review);

    const reviews = await this.reviewRepository.find({ where: { connectorId: dto.connectorId } });
    connector.rating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    connector.reviewCount = reviews.length;
    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('im.review.created', {
      reviewId: saved.id,
      connectorId: dto.connectorId,
      rating: dto.rating,
    });

    return saved;
  }

  async getReviews(
    connectorId: string,
    page = 1,
    limit = 20,
  ): Promise<{ reviews: ConnectorReview[]; total: number }> {
    const queryBuilder = this.reviewRepository
      .createQueryBuilder('r')
      .where('r.connectorId = :connectorId', { connectorId })
      .leftJoinAndSelect('r.organization', 'organization');

    queryBuilder.orderBy('r.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [reviews, total] = await queryBuilder.getManyAndCount();
    return { reviews, total };
  }

  async createCategory(dto: CreateCategoryDto): Promise<MarketplaceCategory> {
    const existing = await this.categoryRepository.findOne({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException('Category with this slug already exists');

    if (dto.parentId) {
      const parent = await this.categoryRepository.findOne({ where: { id: dto.parentId } });
      if (!parent) throw new NotFoundException('Parent category not found');
    }

    const category = this.categoryRepository.create(dto);
    return this.categoryRepository.save(category);
  }

  async getCategories(): Promise<MarketplaceCategory[]> {
    return this.categoryRepository.find({
      where: { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async createTemplate(dto: CreateTemplateDto): Promise<ConnectorTemplate> {
    const connector = await this.getConnector(dto.connectorId);

    const existing = await this.templateRepository.findOne({
      where: { connectorId: dto.connectorId, templateKey: dto.templateKey },
    });
    if (existing) throw new ConflictException('Template with this key already exists');

    const template = this.templateRepository.create(dto);
    return this.templateRepository.save(template);
  }

  async getTemplates(connectorId: string): Promise<ConnectorTemplate[]> {
    return this.templateRepository.find({
      where: { connectorId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async createFlow(userId: string, dto: CreateFlowDto): Promise<IntegrationFlow> {
    const organization = await this.organizationRepository.findOne({ where: { id: dto.organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    const flow = this.flowRepository.create({
      ...dto,
      createdById: userId,
    });

    return this.flowRepository.save(flow);
  }

  async findFlows(
    organizationId: string,
    filters?: {
      status?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ flows: IntegrationFlow[]; total: number }> {
    const { status, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.flowRepository
      .createQueryBuilder('f')
      .where('f.organizationId = :organizationId', { organizationId });

    if (status) queryBuilder.andWhere('f.status = :status', { status });

    queryBuilder.orderBy('f.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [flows, total] = await queryBuilder.getManyAndCount();
    return { flows, total };
  }

  async getFlow(organizationId: string, flowId: string): Promise<IntegrationFlow> {
    const flow = await this.flowRepository.findOne({
      where: { id: flowId, organizationId },
      relations: ['executions'],
    });

    if (!flow) throw new NotFoundException('Flow not found');
    return flow;
  }

  async executeFlow(
    organizationId: string,
    flowId: string,
    input?: Record<string, any>,
  ): Promise<IntegrationFlowExecution> {
    const flow = await this.getFlow(organizationId, flowId);

    if (flow.status !== 'active') {
      throw new BadRequestException('Flow must be active to execute');
    }

    const execution = this.flowExecutionRepository.create({
      flowId,
      status: 'running',
      input,
      startedAt: new Date(),
    });

    const saved = await this.flowExecutionRepository.save(execution);

    try {
      const result = await this.runFlow(flow, input || {});

      saved.status = 'completed';
      saved.completedAt = new Date();
      saved.durationMs = saved.completedAt.getTime() - saved.startedAt.getTime();
      saved.output = result.output;
      saved.stepsExecuted = result.steps;

      await this.flowExecutionRepository.save(saved);

      flow.lastRunAt = new Date();
      await this.flowRepository.save(flow);

      return saved;
    } catch (error) {
      saved.status = 'failed';
      saved.completedAt = new Date();
      saved.durationMs = saved.completedAt.getTime() - saved.startedAt.getTime();
      saved.errors = { message: error.message, stack: error.stack };
      await this.flowExecutionRepository.save(saved);
      throw error;
    }
  }

  private async runFlow(
    flow: IntegrationFlow,
    input: Record<string, any>,
  ): Promise<any> {
    return {
      output: { success: true },
      steps: [],
    };
  }

  async getMarketplaceStats(): Promise<any> {
    const [
      totalConnectors,
      publishedConnectors,
      totalInstallations,
      activeInstallations,
      totalReviews,
      avgRating,
      categories,
    ] = await Promise.all([
      this.connectorRepository.count(),
      this.connectorRepository.count({ where: { status: ConnectorStatus.PUBLISHED } }),
      this.installationRepository.count(),
      this.installationRepository.count({ where: { status: InstallationStatus.ACTIVE } }),
      this.reviewRepository.count(),
      this.connectorRepository
        .createQueryBuilder('c')
        .where('c.status = :status', { status: ConnectorStatus.PUBLISHED })
        .select('AVG(c.rating)', 'avg')
        .getRawOne(),
      this.categoryRepository.count({ where: { isActive: true } }),
    ]);

    return {
      connectors: {
        total: totalConnectors,
        published: publishedConnectors,
      },
      installations: {
        total: totalInstallations,
        active: activeInstallations,
      },
      reviews: {
        total: totalReviews,
        averageRating: avgRating?.avg || 0,
      },
      categories,
    };
  }
}