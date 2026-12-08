import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  IntegrationConnector,
  IntegrationConnectorVersion,
  IntegrationConnectorReview,
  IntegrationConnectorInstallation,
  IntegrationFlow,
  IntegrationFlowExecution,
  IntegrationMarketplaceTemplate,
  ConnectorCategory,
  ConnectorStatus,
  ConnectorVisibility,
  AuthenticationType,
  TriggerType,
  ActionType,
} from '../entities/integration-marketplace.entity';

import {
  CreateConnectorDto,
  UpdateConnectorDto,
  CreateConnectorVersionDto,
  CreateFlowDto,
  UpdateFlowDto,
  ExecuteFlowDto,
  CreateMarketplaceTemplateDto,
  ConnectorQueryDto,
  FlowQueryDto,
  ExecutionQueryDto,
  TemplateQueryDto,
  ReviewDto,
  ConnectorResponseDto,
  VersionResponseDto,
  FlowResponseDto,
  ExecutionResponseDto,
  TemplateResponseDto,
  InstallationResponseDto,
  PaginatedResponseDto,
  MarketplaceConfigDto,
  TemplateConnectorDto,
  ParameterDto,
  UseCaseDto,
  FlowDefinitionDto,
} from '../dto/integration-marketplace.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { CryptoService } from '../../auth/services/crypto.service';
import { IntegrationConnectorsService } from '../../integration-connectors/service';

@Injectable()
export class IntegrationMarketplaceService {
  private readonly logger = new Logger(IntegrationMarketplaceService.name);
  private readonly runningExecutions = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(IntegrationConnector)
    private readonly connectorRepository: Repository<IntegrationConnector>,

    @InjectRepository(IntegrationConnectorVersion)
    private readonly versionRepository: Repository<IntegrationConnectorVersion>,

    @InjectRepository(IntegrationConnectorReview)
    private readonly reviewRepository: Repository<IntegrationConnectorReview>,

    @InjectRepository(IntegrationConnectorInstallation)
    private readonly installationRepository: Repository<IntegrationConnectorInstallation>,

    @InjectRepository(IntegrationFlow)
    private readonly flowRepository: Repository<IntegrationFlow>,

    @InjectRepository(IntegrationFlowExecution)
    private readonly executionRepository: Repository<IntegrationFlowExecution>,

    @InjectRepository(IntegrationMarketplaceTemplate)
    private readonly templateRepository: Repository<IntegrationMarketplaceTemplate>,

    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() private readonly authService?: AuthService,
    @Optional() private readonly notificationsService?: NotificationService,
    @Optional() private readonly cryptoService?: CryptoService,
    @Optional() private readonly httpService?: HttpService,
    @Optional()
    @Inject(forwardRef(() => IntegrationConnectorsService))
    private readonly connectorsService?: IntegrationConnectorsService,
  ) {}

  // ==================== CONNECTOR MANAGEMENT ====================

  async createConnector(
    createConnectorDto: CreateConnectorDto,
    organizationId: string,
    userId: string,
  ): Promise<ConnectorResponseDto> {
    // Validate slug uniqueness
    const existingSlug = await this.connectorRepository.findOne({
      where: { slug: createConnectorDto.slug },
    });
    if (existingSlug) {
      throw new ConflictException('Connector slug already exists');
    }

    // Encrypt sensitive configuration
    const encryptedConfig = await this.encryptSensitiveFields(createConnectorDto.baseConfig);
    const encryptedAuth = await this.encryptAuthConfig(createConnectorDto.authentication);

    const connector = this.connectorRepository.create({
      ...createConnectorDto,
      organizationId,
      publisherId: userId,
      status: ConnectorStatus.DRAFT,
      visibility: ConnectorVisibility.PRIVATE,
      baseConfig: encryptedConfig,
      authentication: encryptedAuth,
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          releasedAt: new Date().toISOString(),
          breakingChanges: false,
          migrationGuide: null,
          minPlatformVersion: '1.0.0',
          deprecated: false,
          sunsetDate: null,
        }],
        autoUpdate: false,
        updateChannel: 'stable',
        ltsVersions: [],
      },
      marketplace: {
        price: 0,
        currency: 'USD',
        pricingModel: 'free',
        tiers: [],
        trialDays: 0,
        license: 'MIT',
        supportLevel: 'community',
        sla: {
          responseTimeHours: 24,
          uptimePercent: 99.9,
          supportChannels: ['email'],
          escalationPath: [],
        },
        categories: [createConnectorDto.category],
        featured: false,
        verified: false,
        certified: false,
        publisher: {
          name: 'Unknown',
          email: '',
          website: '',
          verified: false,
          certified: false,
          supportEmail: '',
          supportPhone: '',
          supportUrl: '',
        },
        requirements: {
          minPlatformVersion: '1.0.0',
          requiredModules: [],
          requiredPermissions: [],
          externalServices: [],
        },
        ...createConnectorDto.marketplace,
      },
      installCount: 0,
      activeInstallCount: 0,
      rating: 0,
      reviewCount: 0,
      downloadCount: 0,
      viewCount: 0,
    });

    const savedConnector = await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.created', {
      connectorId: savedConnector.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created connector ${savedConnector.id} for organization ${organizationId}`);
    return this.mapConnectorToResponse(savedConnector);
  }

  async getConnector(id: string, organizationId: string): Promise<ConnectorResponseDto> {
    const connector = await this.connectorRepository.findOne({
      where: { id },
    });

    if (!connector) {
      throw new NotFoundException(`Connector ${id} not found`);
    }

    // Check access
    if (connector.visibility === ConnectorVisibility.PRIVATE && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to access this connector');
    }
    if (connector.visibility === ConnectorVisibility.ORGANIZATION && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to access this connector');
    }

    // Increment view count
    connector.viewCount += 1;
    await this.connectorRepository.save(connector);

    // Decrypt for response
    const response = this.mapConnectorToResponse(connector);
    response.baseConfig = await this.decryptSensitiveFields(connector.baseConfig);
    response.authentication = await this.decryptAuthConfig(connector.authentication);

    return response;
  }

  async getConnectors(query: ConnectorQueryDto, organizationId: string): Promise<PaginatedResponseDto<ConnectorResponseDto>> {
    const { search, category, subcategory, provider, status, visibility, tags, verified, featured, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.connectorRepository.createQueryBuilder('connector')
      .where('(connector.visibility IN (:...visibilities) OR connector.organizationId = :organizationId)', {
        visibilities: [ConnectorVisibility.PUBLIC, ConnectorVisibility.MARKETPLACE],
        organizationId,
      })
      .andWhere('connector.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(connector.name ILIKE :search OR connector.description ILIKE :search)', { search: `%${search}%` });
    }

    if (category) {
      qb.andWhere('connector.category = :category', { category });
    }

    if (subcategory) {
      qb.andWhere('connector.subcategories @> :subcategory', { subcategory: [subcategory] });
    }

    if (provider) {
      qb.andWhere('connector.provider = :provider', { provider });
    }

    if (status) {
      qb.andWhere('connector.status = :status', { status });
    }

    if (visibility) {
      qb.andWhere('connector.visibility = :visibility', { visibility });
    }

    if (tags && tags.length > 0) {
      qb.andWhere('connector.tags && :tags', { tags });
    }

    if (verified !== undefined) {
      qb.andWhere('connector.marketplace.verified = :verified', { verified });
    }

    if (featured !== undefined) {
      qb.andWhere('connector.marketplace.featured = :featured', { featured });
    }

    qb.orderBy(`connector.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [connectors, total] = await qb.getManyAndCount();

    return {
      data: connectors.map(c => this.mapConnectorToResponse(c)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateConnector(
    id: string,
    updateConnectorDto: UpdateConnectorDto,
    organizationId: string,
    userId: string,
  ): Promise<ConnectorResponseDto> {
    const connector = await this.getConnectorEntity(id, organizationId);

    if (connector.publisherId !== userId && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this connector');
    }

    if (connector.status === ConnectorStatus.PUBLISHED) {
      throw new ConflictException('Cannot update a published connector. Create a new version instead.');
    }

    // Encrypt sensitive fields
    if (updateConnectorDto.baseConfig) {
      updateConnectorDto.baseConfig = await this.encryptSensitiveFields(updateConnectorDto.baseConfig);
    }
    if (updateConnectorDto.authentication) {
      updateConnectorDto.authentication = await this.encryptAuthConfig(updateConnectorDto.authentication);
    }

    Object.assign(connector, updateConnectorDto);
    connector.lastUpdatedAt = new Date();

    const savedConnector = await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.updated', {
      connectorId: savedConnector.id,
      organizationId,
      userId,
      changes: updateConnectorDto,
    });

    return this.mapConnectorToResponse(savedConnector);
  }

  async deleteConnector(id: string, organizationId: string, userId: string): Promise<void> {
    const connector = await this.getConnectorEntity(id, organizationId);

    if (connector.publisherId !== userId && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this connector');
    }

    // Check for active installations
    const activeInstalls = await this.installationRepository.count({
      where: { connectorId: id, status: { state: 'active' } },
    });

    if (activeInstalls > 0) {
      throw new ConflictException('Cannot delete connector with active installations');
    }

    connector.deletedAt = new Date();
    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.deleted', {
      connectorId: id,
      organizationId,
      userId,
    });
  }

  async submitForReview(id: string, organizationId: string, userId: string): Promise<ConnectorResponseDto> {
    const connector = await this.getConnectorEntity(id, organizationId);

    if (connector.publisherId !== userId && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to submit this connector');
    }

    if (connector.status !== ConnectorStatus.DRAFT) {
      throw new BadRequestException('Only draft connectors can be submitted for review');
    }

    // Validate connector is ready for review
    await this.validateConnectorForReview(connector);

    connector.status = ConnectorStatus.PENDING_REVIEW;
    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.submitted_for_review', {
      connectorId: connector.id,
      organizationId,
      userId,
    });

    return this.mapConnectorToResponse(connector);
  }

  async publishConnector(id: string, organizationId: string, userId: string): Promise<ConnectorResponseDto> {
    const connector = await this.getConnectorEntity(id, organizationId);

    if (connector.publisherId !== userId && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to publish this connector');
    }

    if (connector.status !== ConnectorStatus.PENDING_REVIEW && connector.status !== ConnectorStatus.DRAFT) {
      throw new BadRequestException('Connector must be in draft or pending review to publish');
    }

    connector.status = ConnectorStatus.PUBLISHED;
    connector.publishedAt = new Date();
    connector.visibility = ConnectorVisibility.MARKETPLACE;
    connector.versioning.currentVersion = this.incrementVersion(connector.versioning.currentVersion, 'minor');

    // Add new version
    connector.versioning.versions.push({
      version: connector.versioning.currentVersion,
      changelog: 'Published version',
      releasedAt: new Date().toISOString(),
      breakingChanges: false,
      migrationGuide: null,
      minPlatformVersion: '1.0.0',
      deprecated: false,
      sunsetDate: null,
    });

    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.published', {
      connectorId: connector.id,
      organizationId,
      userId,
    });

    return this.mapConnectorToResponse(connector);
  }

  async createVersion(
    id: string,
    createVersionDto: CreateConnectorVersionDto,
    organizationId: string,
    userId: string,
  ): Promise<VersionResponseDto> {
    const connector = await this.getConnectorEntity(id, organizationId);

    if (connector.publisherId !== userId && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to create version');
    }

    const version = this.versionRepository.create({
      connectorId: id,
      version: createVersionDto.version,
      changelog: createVersionDto.changelog,
      breakingChanges: createVersionDto.breakingChanges || false,
      migrationGuide: createVersionDto.migrationGuide,
      minPlatformVersion: createVersionDto.minPlatformVersion || '1.0.0',
      deprecated: false,
      artifacts: createVersionDto.artifacts,
    });

    const savedVersion = await this.versionRepository.save(version);

    // Update connector
    connector.versioning.currentVersion = createVersionDto.version;
    connector.versioning.versions.push({
      version: createVersionDto.version,
      changelog: createVersionDto.changelog,
      releasedAt: new Date().toISOString(),
      breakingChanges: createVersionDto.breakingChanges || false,
      migrationGuide: createVersionDto.migrationGuide,
      minPlatformVersion: createVersionDto.minPlatformVersion || '1.0.0',
      deprecated: false,
      sunsetDate: null,
    });

    if (createVersionDto.breakingChanges) {
      connector.status = ConnectorStatus.DRAFT;
    }

    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.version.created', {
      connectorId: connector.id,
      version: createVersionDto.version,
      organizationId,
      userId,
    });

    return this.mapVersionToResponse(savedVersion);
  }

  // ==================== CONNECTOR INSTALLATION ====================

  async installConnector(
    connectorId: string,
    organizationId: string,
    userId: string,
    config: Record<string, any>,
    credentials: Record<string, any>,
  ): Promise<InstallationResponseDto> {
    const connector = await this.connectorRepository.findOne({ where: { id: connectorId } });
    if (!connector) {
      throw new NotFoundException(`Connector ${connectorId} not found`);
    }

    if (connector.status !== ConnectorStatus.PUBLISHED) {
      throw new BadRequestException('Only published connectors can be installed');
    }

    // Check access
    if (connector.visibility === ConnectorVisibility.PRIVATE && connector.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to install this connector');
    }

    // Check if already installed
    const existingInstallation = await this.installationRepository.findOne({
      where: { connectorId, organizationId },
    });

    if (existingInstallation) {
      throw new ConflictException('Connector already installed');
    }

    // Validate credentials
    await this.validateCredentials(connector, credentials);

    // Encrypt credentials
    const encryptedCredentials = await this.encryptCredentials(credentials);

    const installation = this.installationRepository.create({
      connectorId,
      organizationId,
      installedById: userId,
      version: connector.versioning.currentVersion,
      configuration: config,
      credentials: encryptedCredentials,
      customMappings: {},
      enabledFeatures: {
        triggers: connector.triggers.map(t => t.id),
        actions: connector.actions.map(a => a.id),
        objects: connector.objects.map(o => o.id),
      },
      limits: {
        maxExecutionsPerMonth: 10000,
        maxConcurrentExecutions: 10,
        maxDataVolumeMb: 1000,
        customLimits: {},
      },
      status: {
        state: 'pending',
        progress: 0,
        error: null,
        lastSyncAt: null,
        lastErrorAt: null,
        health: 'unknown',
      },
      subscription: {
        tier: connector.marketplace.pricingModel === 'free' ? 'free' : 'trial',
        status: 'trial',
        currentPeriodStart: new Date().toISOString(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        cancelAtPeriodEnd: false,
        paymentMethodId: null,
      },
      usage: {
        executionsThisMonth: 0,
        dataVolumeMb: 0,
        avgLatencyMs: 0,
        errorRate: 0,
        lastExecutionAt: null,
        topTriggers: [],
        topActions: [],
      },
    });

    const savedInstallation = await this.installationRepository.save(installation);

    // Process installation
    void this.processConnectorInstallation(savedInstallation.id, connector).catch((error) => {
      this.logger.error(`Connector installation ${savedInstallation.id} failed: ${error?.message || error}`);
    });

    // Update counts
    connector.installCount += 1;
    await this.connectorRepository.save(connector);

    this.eventEmitter.emit('connector.installed', {
      installationId: savedInstallation.id,
      connectorId,
      organizationId,
      userId,
    });

    return this.mapInstallationToResponse(savedInstallation);
  }

  private async processConnectorInstallation(
    installationId: string,
    connector: IntegrationConnector,
  ): Promise<void> {
    const installation = await this.installationRepository.findOne({ where: { id: installationId } });
    if (!installation) return;

    try {
      installation.status.state = 'installing';
      installation.status.progress = 20;
      await this.installationRepository.save(installation);

      // Test connection
      const testResult = await this.testConnectorConnection(connector, installation);
      if (!testResult.success) {
        throw new Error(`Connection test failed: ${testResult.message}`);
      }

      installation.status.state = 'configuring';
      installation.status.progress = 60;
      await this.installationRepository.save(installation);

      // Register webhooks if needed
      await this.registerWebhooks(connector, installation);

      installation.status.state = 'active';
      installation.status.progress = 100;
      installation.status.health = 'healthy';
      installation.status.lastSyncAt = new Date().toISOString();
      await this.installationRepository.save(installation);

      // Update active install count
      connector.activeInstallCount += 1;
      await this.connectorRepository.save(connector);

      this.eventEmitter.emit('connector.installation.completed', {
        installationId,
        connectorId: connector.id,
      });

    } catch (error) {
      installation.status.state = 'error';
      installation.status.error = error.message;
      installation.status.health = 'unhealthy';
      await this.installationRepository.save(installation);

      this.eventEmitter.emit('connector.installation.failed', {
        installationId,
        connectorId: connector.id,
        error: error.message,
      });
    }
  }

  private async validateCredentials(connector: IntegrationConnector, credentials: Record<string, any>): Promise<void> {
    for (const field of connector.authentication.fields) {
      if (field.required && !credentials[field.key]) {
        throw new BadRequestException(`Required credential field missing: ${field.key}`);
      }
    }
  }

  private async testConnectorConnection(connector: IntegrationConnector, installation: IntegrationConnectorInstallation): Promise<{ success: boolean; message: string }> {
    // Decrypt credentials
    const decryptedCreds = await this.decryptCredentials(installation.credentials);

    // Make test request
    const testConfig = connector.authentication.testConnection;
    if (!testConfig) {
      return { success: true, message: 'No test connection configured' };
    }

    try {
      const url = `${connector.baseConfig?.baseUrl}${testConfig.endpoint}`;
      const response = await firstValueFrom(
        this.httpService.request({
          method: testConfig.method,
          url,
          headers: {
            ...connector.baseConfig?.headers,
            ...this.buildAuthHeaders(connector.authentication, decryptedCreds),
          },
          timeout: 10000,
        }),
      );

      if (response.status === testConfig.expectedStatus) {
        return { success: true, message: 'Connection successful' };
      }
      return { success: false, message: `Unexpected status: ${response.status}` };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  private buildAuthHeaders(auth: any, credentials: Record<string, any>): Record<string, string> {
    const headers: Record<string, string> = {};

    switch (auth.type) {
      case AuthenticationType.API_KEY:
        headers[auth.config.headerName || 'X-API-Key'] = credentials[auth.config.keyField || 'api_key'];
        break;
      case AuthenticationType.BEARER_TOKEN:
        headers['Authorization'] = `Bearer ${credentials.access_token}`;
        break;
      case AuthenticationType.BASIC_AUTH:
        const encoded = Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64');
        headers['Authorization'] = `Basic ${encoded}`;
        break;
      case AuthenticationType.OAUTH2:
        headers['Authorization'] = `Bearer ${credentials.access_token}`;
        break;
    }

    return headers;
  }

  private async registerWebhooks(connector: IntegrationConnector, installation: IntegrationConnectorInstallation): Promise<void> {
    for (const trigger of connector.triggers) {
      if (trigger.type === TriggerType.WEBHOOK && trigger.webhookConfig) {
        // Register webhook with external service
        this.logger.log(`Registering webhook for trigger ${trigger.id}`);
      }
    }
  }

  async uninstallConnector(installationId: string, organizationId: string, userId: string): Promise<void> {
    const installation = await this.installationRepository.findOne({
      where: { id: installationId, organizationId },
    });

    if (!installation) {
      throw new NotFoundException(`Installation ${installationId} not found`);
    }

    if (installation.installedById !== userId && installation.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to uninstall');
    }

    // Unregister webhooks
    const connector = await this.connectorRepository.findOne({ where: { id: installation.connectorId } });
    if (connector) {
      await this.unregisterWebhooks(connector, installation);
    }

    // Capture the pre-uninstall state: after the assignment below the union
    // narrows to 'uninstalled' and the active-install check below would be
    // flagged as a no-overlap comparison.
    const wasActive = installation.status.state === 'active';

    installation.status.state = 'uninstalled';
    installation.uninstalledAt = new Date();
    await this.installationRepository.save(installation);

    // Update counts
    if (connector) {
      connector.installCount = Math.max(0, connector.installCount - 1);
      if (wasActive) {
        connector.activeInstallCount = Math.max(0, connector.activeInstallCount - 1);
      }
      await this.connectorRepository.save(connector);
    }

    this.eventEmitter.emit('connector.uninstalled', {
      installationId,
      connectorId: installation.connectorId,
      organizationId,
      userId,
    });
  }

  private async unregisterWebhooks(connector: IntegrationConnector, installation: IntegrationConnectorInstallation): Promise<void> {
    // Unregister webhooks from external service
  }

  // ==================== FLOW MANAGEMENT ====================

  async createFlow(
    createFlowDto: CreateFlowDto,
    organizationId: string,
    userId: string,
  ): Promise<FlowResponseDto> {
    // Validate all connectors exist and are installed
    for (const node of createFlowDto.definition.nodes) {
      if (node.connectorId) {
        const installation = await this.installationRepository.findOne({
          where: { connectorId: node.connectorId, organizationId, status: { state: 'active' } },
        });
        if (!installation) {
          throw new BadRequestException(`Connector ${node.connectorId} not installed or not active`);
        }
      }
    }

    const flow = this.flowRepository.create({
      ...createFlowDto,
      organizationId,
      createdById: userId,
      status: 'draft',
      versioning: {
        currentVersion: '1.0.0',
        versions: [{
          version: '1.0.0',
          changelog: 'Initial version',
          createdAt: new Date().toISOString(),
          createdBy: userId,
          isActive: true,
          definitionSnapshot: createFlowDto.definition,
        }],
        autoDeploy: false,
        deploymentStrategy: 'rolling',
      },
      executionCount: 0,
      successCount: 0,
      errorCount: 0,
      avgExecutionTimeMs: 0,
    });

    const savedFlow = await this.flowRepository.save(flow);

    this.eventEmitter.emit('flow.created', {
      flowId: savedFlow.id,
      organizationId,
      userId,
    });

    return this.mapFlowToResponse(savedFlow);
  }

  async getFlow(id: string, organizationId: string): Promise<FlowResponseDto> {
    const flow = await this.flowRepository.findOne({
      where: { id, organizationId },
    });

    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    return this.mapFlowToResponse(flow);
  }

  async getFlows(query: FlowQueryDto, organizationId: string): Promise<PaginatedResponseDto<FlowResponseDto>> {
    const { search, status, templateId, page = 1, limit = 20, sortBy = 'updatedAt', sortOrder = 'DESC' } = query;

    const qb = this.flowRepository.createQueryBuilder('flow')
      .where('flow.organizationId = :organizationId', { organizationId })
      .andWhere('flow.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(flow.name ILIKE :search OR flow.description ILIKE :search)', { search: `%${search}%` });
    }

    if (status) {
      qb.andWhere('flow.status = :status', { status });
    }

    if (templateId) {
      qb.andWhere('flow.templateId = :templateId', { templateId });
    }

    qb.orderBy(`flow.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [flows, total] = await qb.getManyAndCount();

    return {
      data: flows.map(this.mapFlowToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateFlow(
    id: string,
    updateFlowDto: UpdateFlowDto,
    organizationId: string,
    userId: string,
  ): Promise<FlowResponseDto> {
    const flow = await this.flowRepository.findOne({ where: { id, organizationId } });
    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    if (flow.createdById !== userId && flow.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this flow');
    }

    if (flow.status === 'active') {
      throw new ConflictException('Cannot update an active flow. Pause it first.');
    }

    Object.assign(flow, updateFlowDto);
    flow.versioning.currentVersion = this.incrementVersion(flow.versioning.currentVersion, 'patch');
    flow.versioning.versions.push({
      version: flow.versioning.currentVersion,
      changelog: 'Updated flow',
      createdAt: new Date().toISOString(),
      createdBy: userId,
      isActive: true,
      definitionSnapshot: flow.definition,
    });

    const savedFlow = await this.flowRepository.save(flow);

    this.eventEmitter.emit('flow.updated', {
      flowId: savedFlow.id,
      organizationId,
      userId,
    });

    return this.mapFlowToResponse(savedFlow);
  }

  async deleteFlow(id: string, organizationId: string, userId: string): Promise<void> {
    const flow = await this.flowRepository.findOne({ where: { id, organizationId } });
    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    if (flow.createdById !== userId && flow.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this flow');
    }

    if (flow.status === 'active') {
      throw new ConflictException('Cannot delete an active flow. Pause it first.');
    }

    // Check for active executions
    const activeExecutions = await this.executionRepository.count({
      where: { flowId: id, status: In(['pending', 'running', 'waiting']) },
    });
    if (activeExecutions > 0) {
      throw new ConflictException('Cannot delete flow with active executions');
    }

    flow.deletedAt = new Date();
    await this.flowRepository.save(flow);

    this.eventEmitter.emit('flow.deleted', {
      flowId: id,
      organizationId,
      userId,
    });
  }

  async activateFlow(id: string, organizationId: string, userId: string): Promise<FlowResponseDto> {
    const flow = await this.flowRepository.findOne({ where: { id, organizationId } });
    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    if (flow.createdById !== userId && flow.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to activate this flow');
    }

    // Validate flow definition
    await this.validateFlowDefinition(flow);

    flow.status = 'active';
    await this.flowRepository.save(flow);

    // Schedule if configured
    if (flow.scheduling.enabled) {
      this.scheduleFlow(flow);
    }

    this.eventEmitter.emit('flow.activated', {
      flowId: flow.id,
      organizationId,
      userId,
    });

    return this.mapFlowToResponse(flow);
  }

  async pauseFlow(id: string, organizationId: string, userId: string): Promise<FlowResponseDto> {
    const flow = await this.flowRepository.findOne({ where: { id, organizationId } });
    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    if (flow.createdById !== userId && flow.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to pause this flow');
    }

    flow.status = 'paused';
    await this.flowRepository.save(flow);

    // Cancel scheduled runs
    this.cancelScheduledFlow(id);

    this.eventEmitter.emit('flow.paused', {
      flowId: flow.id,
      organizationId,
      userId,
    });

    return this.mapFlowToResponse(flow);
  }

  // ==================== FLOW EXECUTION ====================

  async executeFlow(
    id: string,
    executeDto: ExecuteFlowDto,
    organizationId: string,
    userId: string,
  ): Promise<ExecutionResponseDto> {
    const flow = await this.flowRepository.findOne({ where: { id, organizationId } });
    if (!flow) {
      throw new NotFoundException(`Flow ${id} not found`);
    }

    if (flow.status !== 'active') {
      throw new BadRequestException('Flow must be active to execute');
    }

    const execution = this.executionRepository.create({
      flowId: id,
      organizationId,
      trigger: {
        type: executeDto.triggerType || 'manual',
        payload: executeDto.input,
        headers: executeDto.headers || {},
        timestamp: new Date().toISOString(),
      },
      status: 'pending',
      input: executeDto.input,
      variables: { ...flow.definition.variables, ...executeDto.variables },
      queuedAt: new Date(),
    });

    const savedExecution = await this.executionRepository.save(execution);

    // Update flow stats
    flow.executionCount += 1;
    await this.flowRepository.save(flow);

    // Execute asynchronously
    void this.runFlowExecution(savedExecution.id, flow).catch((error) => {
      this.logger.error(`Flow execution ${savedExecution.id} crashed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('flow.execution.started', {
      executionId: savedExecution.id,
      flowId: flow.id,
      organizationId,
      userId,
    });

    return this.mapExecutionToResponse(savedExecution);
  }

  private async runFlowExecution(executionId: string, flow: IntegrationFlow): Promise<void> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) return;

    execution.status = 'running';
    execution.startedAt = new Date();
    await this.executionRepository.save(execution);

    try {
      const definition = flow.definition as any;
      // Explicit generics keep `get()` from resolving to `unknown`, which
      // would break property access on the node below.
      const nodeById = new Map<string, any>(
        definition.nodes.map((n: any) => [n.id, n] as [string, any]),
      );
      const edges = definition.edges;
      const executedNodes = new Set<string>();
      const nodeOutputs: Record<string, any> = {};
      const variables = { ...execution.variables };
      // The tenant that owns the flow, used by trigger/action node execution.
      const installation = await this.installationRepository.findOne({
        where: { organizationId: execution.organizationId },
      });

      // Topological sort for execution order
      const executionOrder = this.topologicalSort(definition.nodes, edges);

      for (const nodeId of executionOrder) {
        const node = nodeById.get(nodeId);
        if (!node) continue;

        // Check if all dependencies are met
        const incomingEdges = edges.filter((e: any) => e.target === nodeId);
        const dependenciesMet = incomingEdges.every((e: any) => executedNodes.has(e.source));
        if (!dependenciesMet && incomingEdges.length > 0) {
          continue; // Will be picked up in next iteration
        }

        execution.status = 'running';
        await this.executionRepository.save(execution);

        const nodeStartTime = Date.now();
        let nodeOutput: any = {};
        let nodeError: string | null = null;
        let nodeInput: any = {};

        try {
          // Prepare input with variable interpolation
          nodeInput = this.prepareNodeInput(node, execution.trigger.payload, nodeOutputs, variables);

          // Execute node based on type
          switch (node.type) {
            case 'trigger':
              nodeOutput = await this.executeTrigger(node, nodeInput, installation);
              break;
            case 'action':
              nodeOutput = await this.executeAction(node, nodeInput, installation);
              break;
            case 'transform':
              nodeOutput = await this.executeTransform(node, nodeInput);
              break;
            case 'filter':
              nodeOutput = await this.executeFilter(node, nodeInput);
              break;
            case 'router':
              nodeOutput = await this.executeRouter(node, nodeInput);
              break;
            case 'aggregator':
              nodeOutput = await this.executeAggregator(node, nodeInput, nodeOutputs);
              break;
            default:
              nodeOutput = nodeInput;
              break;
          }

          executedNodes.add(nodeId);
          nodeOutputs[nodeId] = nodeOutput;

          // Update variables from output mapping
          if (node.outputMapping) {
            for (const [key, path] of Object.entries(node.outputMapping)) {
              variables[key] = this.getNestedValue(nodeOutput, path as string);
            }
          }

        } catch (error) {
          nodeError = error.message;
          if (!node.config?.errorHandling?.continueOnError) {
            throw error;
          }
        }

        execution.nodeExecutions.push({
          nodeId,
          nodeName: node.name,
          status: nodeError ? 'failed' : 'completed',
          input: nodeInput,
          output: nodeOutput,
          error: nodeError,
          startedAt: new Date(nodeStartTime).toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - nodeStartTime,
          retryCount: 0,
          logs: [],
        });

        await this.executionRepository.save(execution);
      }

      // All nodes completed
      execution.status = 'completed';
      execution.completedAt = new Date();
      execution.output = nodeOutputs;
      execution.variables = variables;
      execution.completedNodes = executedNodes.size;
      execution.executionTimeMs = execution.completedAt.getTime() - execution.startedAt!.getTime();
      await this.executionRepository.save(execution);

      // Update flow stats
      flow.successCount += 1;
      flow.lastExecutedAt = new Date();
      flow.lastSuccessAt = new Date();
      flow.avgExecutionTimeMs = Math.round(
        (flow.avgExecutionTimeMs * (flow.successCount - 1) + execution.executionTimeMs) / flow.successCount
      );
      await this.flowRepository.save(flow);

      this.eventEmitter.emit('flow.execution.completed', {
        executionId,
        flowId: flow.id,
        organizationId: execution.organizationId,
      });

    } catch (error) {
      execution.status = 'failed';
      execution.completedAt = new Date();
      execution.errorDetails = {
        message: error.message,
        stack: error.stack,
        nodeId: execution.nodeExecutions[execution.nodeExecutions.length - 1]?.nodeId,
        nodeName: execution.nodeExecutions[execution.nodeExecutions.length - 1]?.nodeName,
        recoverable: true,
        retryCount: 0,
      };
      execution.executionTimeMs = execution.completedAt.getTime() - execution.startedAt!.getTime();
      await this.executionRepository.save(execution);

      flow.errorCount += 1;
      flow.lastErrorAt = new Date();
      await this.flowRepository.save(flow);

      this.eventEmitter.emit('flow.execution.failed', {
        executionId,
        flowId: flow.id,
        error: error.message,
      });
    }
  }

  private topologicalSort(nodes: any[], edges: any[]): string[] {
    const graph = new Map<string, Set<string>>();
    const inDegree = new Map<string, number>();

    nodes.forEach(n => {
      graph.set(n.id, new Set());
      inDegree.set(n.id, 0);
    });

    edges.forEach(e => {
      graph.get(e.source)?.add(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    });

    const queue = nodes.filter(n => inDegree.get(n.id) === 0).map(n => n.id);
    const result: string[] = [];

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      result.push(nodeId);

      for (const neighbor of graph.get(nodeId) || []) {
        const newDegree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, newDegree);
        if (newDegree === 0) {
          queue.push(neighbor);
        }
      }
    }

    return result.length === nodes.length ? result : nodes.map(n => n.id);
  }

  private prepareNodeInput(node: any, triggerPayload: any, nodeOutputs: Record<string, any>, variables: Record<string, any>): any {
    const input: Record<string, any> = { ...triggerPayload, ...variables };

    if (node.inputMapping) {
      for (const [key, path] of Object.entries(node.inputMapping)) {
        input[key] = this.getNestedValue({ ...nodeOutputs, ...variables }, path as string);
      }
    }

    return input;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private async executeTrigger(node: any, input: any, installation: any): Promise<any> {
    // Trigger execution logic
    return { triggered: true, data: input };
  }

  private async executeAction(node: any, input: any, installation: any): Promise<any> {
    // Action execution via connector
    return { executed: true, result: input };
  }

  private async executeTransform(node: any, input: any): Promise<any> {
    // Transform logic
    return { transformed: true, data: input };
  }

  private async executeFilter(node: any, input: any): Promise<any> {
    // Filter logic
    return { filtered: true, data: input };
  }

  private async executeRouter(node: any, input: any): Promise<any> {
    // Router logic
    return { routed: true, data: input };
  }

  private async executeAggregator(node: any, input: any, nodeOutputs: Record<string, any>): Promise<any> {
    // Aggregator logic
    return { aggregated: true, data: input };
  }

  private async validateFlowDefinition(flow: IntegrationFlow): Promise<void> {
    const definition = flow.definition as any;
    if (!definition.nodes || definition.nodes.length === 0) {
      throw new BadRequestException('Flow must have at least one node');
    }
    // Additional validation
  }

  private scheduleFlow(flow: IntegrationFlow): void {
    // Schedule flow execution
  }

  private cancelScheduledFlow(flowId: string): void {
    // Cancel scheduled flow
  }

  // ==================== MARKETPLACE TEMPLATES ====================

  async createMarketplaceTemplate(
    createTemplateDto: CreateMarketplaceTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<TemplateResponseDto> {
    const template = this.templateRepository.create({
      ...createTemplateDto,
      organizationId,
      createdById: userId,
      status: 'draft',
      installCount: 0,
      rating: 0,
      reviewCount: 0,
    });

    return this.mapTemplateToResponse(
      await this.templateRepository.save(template),
    );
  }

  // ==================== REVIEWS ====================

  async createReview(
    connectorId: string,
    reviewDto: ReviewDto,
    organizationId: string,
    userId: string,
  ): Promise<IntegrationConnectorReview> {
    const connector = await this.connectorRepository.findOne({ where: { id: connectorId } });
    if (!connector) {
      throw new NotFoundException(`Connector ${connectorId} not found`);
    }

    // Check if user has installed the connector
    const installation = await this.installationRepository.findOne({
      where: { connectorId, organizationId },
    });

    const review = this.reviewRepository.create({
      connectorId,
      organizationId,
      userId,
      rating: reviewDto.rating,
      title: reviewDto.title,
      content: reviewDto.content,
      ratings: reviewDto.ratings || {},
      useCase: reviewDto.useCase || {},
      verifiedInstall: !!installation,
    });

    const savedReview = await this.reviewRepository.save(review);
    await this.updateConnectorRating(connectorId);

    return savedReview;
  }

  private async updateConnectorRating(connectorId: string): Promise<void> {
    const reviews = await this.reviewRepository.find({ where: { connectorId } });
    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await this.connectorRepository.update(connectorId, {
      rating: Math.round(avgRating * 100) / 100,
      reviewCount: reviews.length,
    });
  }

  // ==================== ENCRYPTION HELPERS ====================

  /**
   * Walks a configuration object encrypting any string value whose key looks
   * sensitive. Generic so the caller's type is preserved: callers assign the
   * result back onto a typed DTO field (e.g. BaseConfigDto), which a plain
   * Record<string, any> return would not satisfy.
   */
  private async encryptSensitiveFields<T extends Record<string, any>>(
    config: T,
  ): Promise<T> {
    const sensitiveKeys = ['password', 'secret', 'key', 'token', 'credential'];
    const encrypted = {} as Record<string, any>;

    for (const [key, value] of Object.entries(config)) {
      if (sensitiveKeys.some(k => key.toLowerCase().includes(k)) && typeof value === 'string') {
        encrypted[key] = await this.cryptoService.encrypt(value);
      } else if (typeof value === 'object' && value !== null) {
        encrypted[key] = await this.encryptSensitiveFields(value as Record<string, any>);
      } else {
        encrypted[key] = value;
      }
    }

    return encrypted as T;
  }

  private async decryptSensitiveFields<T extends Record<string, any>>(
    config: T,
  ): Promise<T> {
    const decrypted = {} as Record<string, any>;

    for (const [key, value] of Object.entries(config)) {
      if (typeof value === 'string' && this.isEncrypted(value)) {
        try {
          decrypted[key] = await this.cryptoService.decrypt(value);
        } catch {
          decrypted[key] = '***DECRYPT_FAILED***';
        }
      } else if (typeof value === 'object' && value !== null) {
        decrypted[key] = await this.decryptSensitiveFields(value as Record<string, any>);
      } else {
        decrypted[key] = value;
      }
    }

    return decrypted as T;
  }

  private async encryptAuthConfig(auth: any): Promise<any> {
    if (auth.fields) {
      for (const field of auth.fields) {
        if (field.sensitive && field.defaultValue) {
          field.defaultValue = await this.cryptoService.encrypt(field.defaultValue);
        }
      }
    }
    if (auth.oauth2) {
      // OAuth2 config might have secrets
    }
    return auth;
  }

  private async decryptAuthConfig(auth: any): Promise<any> {
    if (auth.fields) {
      for (const field of auth.fields) {
        if (field.sensitive && field.defaultValue && this.isEncrypted(field.defaultValue)) {
          try {
            field.defaultValue = await this.cryptoService.decrypt(field.defaultValue);
          } catch {
            field.defaultValue = '***DECRYPT_FAILED***';
          }
        }
      }
    }
    return auth;
  }

  private async encryptCredentials(credentials: Record<string, any>): Promise<Record<string, any>> {
    const encrypted: Record<string, any> = {};
    for (const [key, value] of Object.entries(credentials)) {
      if (typeof value === 'string') {
        encrypted[key] = await this.cryptoService.encrypt(value);
      } else {
        encrypted[key] = value;
      }
    }
    return encrypted;
  }

  private async decryptCredentials(credentials: Record<string, any>): Promise<Record<string, any>> {
    const decrypted: Record<string, any> = {};
    for (const [key, value] of Object.entries(credentials)) {
      if (typeof value === 'string' && this.isEncrypted(value)) {
        try {
          decrypted[key] = await this.cryptoService.decrypt(value);
        } catch {
          decrypted[key] = '***DECRYPT_FAILED***';
        }
      } else {
        decrypted[key] = value;
      }
    }
    return decrypted;
  }

  private isEncrypted(value: string): boolean {
    return value.length > 20 && /^[A-Za-z0-9+/=]+$/.test(value);
  }

  private incrementVersion(version: string, type: 'major' | 'minor' | 'patch'): string {
    const parts = version.split('.').map(Number);
    switch (type) {
      case 'major': parts[0]++; parts[1] = 0; parts[2] = 0; break;
      case 'minor': parts[1]++; parts[2] = 0; break;
      case 'patch': parts[2]++; break;
    }
    return parts.join('.');
  }

  private async validateConnectorForReview(connector: IntegrationConnector): Promise<void> {
    if (!connector.triggers || connector.triggers.length === 0) {
      throw new BadRequestException('Connector must have at least one trigger');
    }
    if (!connector.actions || connector.actions.length === 0) {
      throw new BadRequestException('Connector must have at least one action');
    }
    if (!connector.authentication.testConnection) {
      throw new BadRequestException('Connector must have test connection configured');
    }
    // Additional validation
  }

  // ==================== MAPPING METHODS ====================

  private mapConnectorToResponse(connector: IntegrationConnector): ConnectorResponseDto {
    return {
      id: connector.id,
      name: connector.name,
      slug: connector.slug,
      description: connector.description,
      category: connector.category,
      subcategories: connector.subcategories,
      tags: connector.tags,
      status: connector.status,
      visibility: connector.visibility,
      branding: connector.branding,
      authentication: connector.authentication,
      baseConfig: connector.baseConfig,
      triggers: connector.triggers,
      actions: (connector.actions || []).map((action) => ({
        ...action,
        examples: (action.examples || []).map((ex) => ({
          name: ex.name,
          config: ex.input,
          output: ex.output,
        })),
      })),
      objects: connector.objects,
      dataMapping: connector.dataMapping,
      errorHandling: connector.errorHandling,
      monitoring: connector.monitoring,
      versioning: connector.versioning,
      dependencies: connector.dependencies,
      marketplace: connector.marketplace,
      documentation: connector.documentation,
      installCount: connector.installCount,
      activeInstallCount: connector.activeInstallCount,
      rating: Number(connector.rating),
      reviewCount: connector.reviewCount,
      downloadCount: connector.downloadCount,
      viewCount: connector.viewCount,
      metadata: connector.metadata,
      publishedAt: connector.publishedAt,
      lastUpdatedAt: connector.lastUpdatedAt,
      createdAt: connector.createdAt,
      updatedAt: connector.updatedAt,
    };
  }

  private mapVersionToResponse(version: IntegrationConnectorVersion): VersionResponseDto {
    return {
      id: version.id,
      connectorId: version.connectorId,
      version: version.version,
      changelog: version.changelog,
      breakingChanges: version.breakingChanges,
      migrationGuide: version.migrationGuide,
      minPlatformVersion: version.minPlatformVersion,
      deprecated: version.deprecated,
      sunsetDate: version.sunsetDate,
      artifacts: version.artifacts,
      metadata: version.metadata,
      releasedAt: version.releasedAt,
      createdAt: version.createdAt,
    };
  }

  private mapFlowToResponse(flow: IntegrationFlow): FlowResponseDto {
    // The persisted flow keeps a flow-level versioning/monitoring shape; the
    // API contract exposes the connector-grade VersionConfigDto /
    // MonitoringConfigDto, so normalise both before returning.
    const flowVersioning = flow.versioning as any;
    const flowMonitoring = flow.monitoring as any;
    return {
      id: flow.id,
      name: flow.name,
      description: flow.description,
      tags: flow.tags || [],
      status: flow.status,
      definition: flow.definition as unknown as FlowDefinitionDto,
      ui: flow.ui as any,
      versioning: {
        currentVersion: flowVersioning?.currentVersion ?? '1.0.0',
        versions: (flowVersioning?.versions ?? []).map((v: any) => ({
          version: v.version,
          changelog: v.changelog ?? '',
          releasedAt: v.createdAt ?? new Date().toISOString(),
          breakingChanges: false,
          migrationGuide: null,
          minPlatformVersion: '1.0.0',
          deprecated: false,
          sunsetDate: null,
        })),
        autoUpdate: flowVersioning?.autoDeploy ?? false,
        updateChannel: 'stable',
        ltsVersions: flowVersioning?.ltsVersions ?? [],
      },
      scheduling: flow.scheduling as any,
      monitoring: {
        metrics: (flowMonitoring?.metrics ?? []).map((m: any) => ({
          name: m.name,
          type: 'gauge' as const,
          description: m.query ?? m.name,
          labels: [],
        })),
        healthChecks: [],
        alerts: (flowMonitoring?.alerts ?? []).map((a: any) => ({
          name: a.name,
          condition: a.condition,
          severity: 'warning' as const,
          channels: a.channels ?? [],
          cooldownMs: a.cooldownMs ?? 0,
        })),
        logging: {
          level: 'info' as const,
          includeRequestBody: false,
          includeResponseBody: false,
          maskSensitiveFields: ['password', 'token', 'secret'],
        },
      },
      executionCount: flow.executionCount,
      successCount: flow.successCount,
      errorCount: flow.errorCount,
      avgExecutionTimeMs: flow.avgExecutionTimeMs,
      lastExecutedAt: flow.lastExecutedAt,
      lastSuccessAt: flow.lastSuccessAt,
      lastErrorAt: flow.lastErrorAt,
      metadata: flow.metadata,
      createdAt: flow.createdAt,
      updatedAt: flow.updatedAt,
    };
  }

  private mapExecutionToResponse(execution: IntegrationFlowExecution): ExecutionResponseDto {
    return {
      id: execution.id,
      flowId: execution.flowId,
      organizationId: execution.organizationId,
      trigger: execution.trigger,
      status: execution.status,
      input: execution.input,
      output: execution.output,
      nodeExecutions: execution.nodeExecutions,
      variables: execution.variables,
      totalNodes: execution.totalNodes,
      completedNodes: execution.completedNodes,
      failedNodes: execution.failedNodes,
      executionTimeMs: execution.executionTimeMs,
      costUsd: Number(execution.costUsd),
      errorDetails: execution.errorDetails,
      startedAt: execution.startedAt,
      completedAt: execution.completedAt,
      queuedAt: execution.queuedAt,
      createdAt: execution.createdAt,
      updatedAt: execution.updatedAt,
    };
  }

  private mapInstallationToResponse(installation: IntegrationConnectorInstallation): InstallationResponseDto {
    return {
      id: installation.id,
      connectorId: installation.connectorId,
      organizationId: installation.organizationId,
      installedById: installation.installedById,
      connectionId: installation.connectionId,
      version: installation.version,
      configuration: installation.configuration,
      credentials: installation.credentials,
      customMappings: installation.customMappings,
      enabledFeatures: installation.enabledFeatures,
      limits: installation.limits,
      status: installation.status,
      subscription: installation.subscription,
      usage: installation.usage,
      metadata: installation.metadata,
      uninstalledAt: installation.uninstalledAt,
      createdAt: installation.createdAt,
      updatedAt: installation.updatedAt,
    };
  }

  private mapTemplateToResponse(template: IntegrationMarketplaceTemplate): TemplateResponseDto {
    // The persisted template stores a trimmed marketplace summary; expand it
    // into the full MarketplaceConfigDto the API contract promises.
    const marketplace = template.marketplace as unknown as MarketplaceConfigDto;
    return {
      id: template.id,
      name: template.name,
      slug: template.slug,
      description: template.description,
      category: template.category,
      tags: template.tags || [],
      connectors: (template.connectors || []) as unknown as TemplateConnectorDto[],
      flowTemplate: template.flowTemplate || {},
      parameters: (template.parameters || []) as unknown as ParameterDto[],
      useCases: (template.useCases || []) as unknown as UseCaseDto[],
      marketplace: {
        price: marketplace?.price ?? 0,
        currency: marketplace?.currency ?? 'USD',
        pricingModel: marketplace?.pricingModel ?? 'free',
        tiers: marketplace?.tiers ?? [],
        trialDays: marketplace?.trialDays ?? 0,
        license: marketplace?.license ?? 'MIT',
        supportLevel: marketplace?.supportLevel ?? 'community',
        sla: marketplace?.sla ?? {
          responseTimeHours: 24,
          uptimePercent: 99.9,
          supportChannels: ['email'],
          escalationPath: [],
        },
        categories: marketplace?.categories ?? [template.category],
        featured: marketplace?.featured ?? false,
        verified: marketplace?.verified ?? false,
        certified: marketplace?.certified ?? false,
        publisher: marketplace?.publisher ?? { name: 'Unknown', email: '', website: '', verified: false, certified: false, supportEmail: '', supportPhone: '', supportUrl: '' },
        requirements: marketplace?.requirements ?? {
          minPlatformVersion: '1.0.0',
          requiredModules: [],
          requiredPermissions: [],
          externalServices: [],
        },
      },
      installCount: template.installCount,
      rating: Number(template.rating),
      reviewCount: template.reviewCount,
      status: template.status,
      metadata: template.metadata,
      publishedAt: template.publishedAt,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  private async getConnectorEntity(id: string, organizationId: string): Promise<IntegrationConnector> {
    const connector = await this.connectorRepository.findOne({
      where: { id, organizationId },
    });

    if (!connector) {
      throw new NotFoundException(`Connector ${id} not found`);
    }

    return connector;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async checkInstallationHealth(): Promise<void> {
    this.logger.log('Running hourly installation health checks...');

    const installations = await this.installationRepository.find({
      where: { status: { state: 'active' } },
    });

    for (const installation of installations) {
      const connector = await this.connectorRepository.findOne({ where: { id: installation.connectorId } });
      if (connector) {
        const health = await this.testConnectorConnection(connector, installation);
        installation.status.health = health.success ? 'healthy' : 'unhealthy';
        installation.status.lastSyncAt = new Date().toISOString();
        if (!health.success) {
          installation.status.lastErrorAt = new Date().toISOString();
          installation.status.error = health.message;
        }
        await this.installationRepository.save(installation);
      }
    }

    this.logger.log('Health checks completed');
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldExecutions(): Promise<void> {
    this.logger.log('Running daily cleanup of old flow executions...');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    await this.executionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: ['completed', 'failed', 'cancelled'],
      })
      .execute();

    this.logger.log('Daily cleanup completed');
  }

  // ==================== CONTROLLER COMPATIBILITY API ====================

  private mapConnectorToUi(connector: IntegrationConnector) {
    return {
      ...connector,
      type: (connector.metadata as any)?.type || 'saas',
      authenticationType: connector.authentication?.type || AuthenticationType.NONE,
      isFree: connector.marketplace?.pricingModel === 'free' || Number(connector.marketplace?.price || 0) === 0,
      priceMonthly: Number((connector.metadata as any)?.priceMonthly ?? connector.marketplace?.price ?? 0),
      priceYearly: Number((connector.metadata as any)?.priceYearly ?? 0),
      longDescription: (connector.metadata as any)?.longDescription ?? connector.description,
      manifest: (connector.metadata as any)?.manifest ?? {},
    };
  }

  async createIntegration(
    organizationId: string,
    _publisherId: string,
    data: Record<string, any>,
    userId: string,
  ) {
    const slugBase = String(data.name || 'integration')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'integration';
    const slug = `${slugBase}-${Date.now().toString(36)}`;
    const entity = this.connectorRepository.create({
      organizationId,
      publisherId: userId,
      name: String(data.name || 'Untitled Integration'),
      slug,
      description: data.description || '',
      category: data.category || ConnectorCategory.CUSTOM,
      status: ConnectorStatus.DRAFT,
      visibility: ConnectorVisibility.ORGANIZATION,
      authentication: {
        type: data.authenticationType || AuthenticationType.NONE,
        config: data.authenticationConfig || {},
        fields: [],
        oauth2: data.oauthConfig || null,
        testConnection: null,
      },
      marketplace: {
        price: Number(data.priceMonthly || 0),
        currency: 'USD',
        pricingModel: data.isFree ? 'free' : 'subscription',
        tiers: [],
        trialDays: 14,
        license: 'Proprietary',
        supportLevel: 'standard',
        sla: { responseTimeHours: 24, uptimePercent: 99.9, supportChannels: ['email'], escalationPath: [] },
        categories: [data.category || ConnectorCategory.CUSTOM],
        featured: false,
        verified: false,
        certified: false,
        publisher: { name: 'Organization Publisher', email: '', website: null, supportEmail: null, verified: false },
      },
      metadata: {
        type: data.type || 'saas',
        longDescription: data.longDescription,
        manifest: data.manifest || {},
        configuration: data.configuration || {},
        priceMonthly: Number(data.priceMonthly || 0),
        priceYearly: Number(data.priceYearly || 0),
      },
    });
    const saved = await this.connectorRepository.save(entity);
    return this.mapConnectorToUi(saved);
  }

  async getIntegrations(organizationId: string, query: Record<string, any> = {}) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.connectorRepository
      .createQueryBuilder('c')
      .where('(c.visibility IN (:...vis) OR c.organizationId = :organizationId)', {
        vis: [ConnectorVisibility.PUBLIC, ConnectorVisibility.MARKETPLACE],
        organizationId,
      })
      .andWhere('c.deletedAt IS NULL');

    if (query.category) qb.andWhere('c.category = :category', { category: query.category });
    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.publisherId) qb.andWhere('c.publisherId = :publisherId', { publisherId: query.publisherId });
    if (query.search) {
      qb.andWhere('(LOWER(c.name) LIKE :q OR LOWER(COALESCE(c.description, \'\')) LIKE :q)', {
        q: `%${String(query.search).toLowerCase()}%`,
      });
    }

    qb.orderBy('c.createdAt', query.sortOrder === 'ASC' ? 'ASC' : 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((r) => this.mapConnectorToUi(r)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async searchIntegrations(organizationId: string, q: string, options: Record<string, any> = {}) {
    return this.getIntegrations(organizationId, { ...options, search: q });
  }

  async getIntegration(id: string, organizationId: string) {
    const connector = await this.connectorRepository.findOne({ where: { id } });
    if (!connector || (connector.visibility === ConnectorVisibility.PRIVATE && connector.organizationId !== organizationId)) {
      throw new NotFoundException(`Integration ${id} not found`);
    }
    return this.mapConnectorToUi(connector);
  }

  async updateIntegration(id: string, organizationId: string, data: Record<string, any>, userId: string) {
    const connector = await this.getConnectorEntity(id, organizationId);
    if (data.name !== undefined) connector.name = data.name;
    if (data.description !== undefined) connector.description = data.description;
    if (data.category !== undefined) connector.category = data.category;
    connector.metadata = { ...(connector.metadata || {}), ...data, updatedBy: userId };
    const saved = await this.connectorRepository.save(connector);
    return this.mapConnectorToUi(saved);
  }

  async deleteIntegration(organizationId: string, id: string, userId: string): Promise<void> {
    await this.deleteConnector(id, organizationId, userId);
  }

  async approveIntegration(organizationId: string, id: string, userId: string) {
    const connector = await this.getConnectorEntity(id, organizationId);
    connector.status = ConnectorStatus.PUBLISHED;
    connector.publishedAt = new Date();
    connector.metadata = { ...(connector.metadata || {}), approvedBy: userId, approvedAt: new Date().toISOString() };
    const saved = await this.connectorRepository.save(connector);
    return this.mapConnectorToUi(saved);
  }

  async rejectIntegration(id: string, organizationId: string, userId: string, reason: string) {
    const connector = await this.getConnectorEntity(id, organizationId);
    connector.status = ConnectorStatus.REJECTED;
    connector.metadata = { ...(connector.metadata || {}), rejectedBy: userId, rejectionReason: reason };
    const saved = await this.connectorRepository.save(connector);
    return this.mapConnectorToUi(saved);
  }

  async publishIntegration(organizationId: string, id: string, userId: string) {
    await this.publishConnector(id, organizationId, userId);
    return this.getIntegration(id, organizationId);
  }

  async createIntegrationVersion(
    integrationId: string,
    organizationId: string,
    data: { version: string; changelog?: string; manifest?: Record<string, any>; configuration?: Record<string, any> },
    userId: string,
  ) {
    const connector = await this.getConnectorEntity(integrationId, organizationId);
    const version = this.versionRepository.create({
      connectorId: connector.id,
      version: data.version,
      changelog: data.changelog || '',
      breakingChanges: false,
      minPlatformVersion: '1.0.0',
      deprecated: false,
      artifacts: { packageUrl: '', checksum: '', sizeBytes: 0, signature: null },
      metadata: { manifest: data.manifest || {}, configuration: data.configuration || {}, createdBy: userId },
    });
    return this.versionRepository.save(version);
  }

  async getVersions(integrationId: string, organizationId: string) {
    await this.getIntegration(integrationId, organizationId);
    return this.versionRepository.find({
      where: { connectorId: integrationId },
      order: { createdAt: 'DESC' },
    });
  }

  async publishVersion(organizationId: string, id: string, userId: string) {
    const version = await this.versionRepository.findOne({ where: { id } });
    if (!version) throw new NotFoundException(`Version ${id} not found`);
    await this.getConnectorEntity(version.connectorId, organizationId);
    version.releasedAt = new Date();
    version.metadata = { ...(version.metadata || {}), status: 'published', publishedBy: userId };
    return this.versionRepository.save(version);
  }

  async installIntegration(
    integrationId: string,
    organizationId: string,
    data: { versionId?: string; configuration?: Record<string, any>; credentials?: Record<string, any>; customConfig?: Record<string, any> },
    userId: string,
  ) {
    const connector = await this.connectorRepository.findOne({ where: { id: integrationId } });
    if (!connector) throw new NotFoundException(`Integration ${integrationId} not found`);
    const installation = this.installationRepository.create({
      connectorId: integrationId,
      organizationId,
      installedById: userId,
      version: connector.versioning?.currentVersion || '1.0.0',
      configuration: data.configuration || data.customConfig || {},
      credentials: data.credentials || {},
      customMappings: {},
      enabledFeatures: { triggers: [], actions: [], objects: [] },
      limits: { maxExecutionsPerMonth: 10000, maxConcurrentExecutions: 10, maxDataVolumeMb: 1000, customLimits: {} },
      status: { state: 'active', progress: 100, error: null, lastSyncAt: new Date().toISOString(), lastErrorAt: null, health: 'healthy' },
      subscription: { tier: 'free', status: 'active', currentPeriodStart: new Date().toISOString(), currentPeriodEnd: null, cancelAtPeriodEnd: false, paymentMethodId: null },
      usage: { executionsThisMonth: 0, dataVolumeMb: 0, avgLatencyMs: 0, errorRate: 0, lastExecutionAt: null, topTriggers: [], topActions: [] },
      metadata: { versionId: data.versionId },
    });
    const saved = await this.installationRepository.save(installation);
    return { ...saved, integrationId: saved.connectorId, status: saved.status?.state || 'active', installedAt: saved.createdAt };
  }

  async getInstallations(organizationId: string, status?: string) {
    const rows = await this.installationRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
    const mapped = rows.map((r) => ({
      ...r,
      integrationId: r.connectorId,
      status: r.status?.state || 'active',
      lastSyncAt: r.status?.lastSyncAt || null,
      installedAt: r.createdAt,
    }));
    return status ? mapped.filter((r) => r.status === status) : mapped;
  }

  async getInstallation(id: string, organizationId: string) {
    const inst = await this.installationRepository.findOne({ where: { id, organizationId } });
    if (!inst) throw new NotFoundException(`Installation ${id} not found`);
    return {
      ...inst,
      integrationId: inst.connectorId,
      status: inst.status?.state || 'active',
      lastSyncAt: inst.status?.lastSyncAt || null,
      installedAt: inst.createdAt,
    };
  }

  async updateInstallation(
    id: string,
    organizationId: string,
    data: { configuration?: Record<string, any>; credentials?: Record<string, any>; customConfig?: Record<string, any> },
    userId: string,
  ) {
    const inst = await this.installationRepository.findOne({ where: { id, organizationId } });
    if (!inst) throw new NotFoundException(`Installation ${id} not found`);
    if (data.configuration || data.customConfig) {
      inst.configuration = { ...(inst.configuration || {}), ...(data.configuration || {}), ...(data.customConfig || {}) };
    }
    if (data.credentials) inst.credentials = data.credentials;
    inst.metadata = { ...(inst.metadata || {}), updatedBy: userId };
    const saved = await this.installationRepository.save(inst);
    return { ...saved, integrationId: saved.connectorId, status: saved.status?.state || 'active', installedAt: saved.createdAt };
  }

  async uninstallIntegration(organizationId: string, id: string, userId: string): Promise<void> {
    await this.uninstallConnector(id, organizationId, userId);
  }

  async syncInstallation(id: string, organizationId: string) {
    const inst = await this.installationRepository.findOne({ where: { id, organizationId } });
    if (!inst) throw new NotFoundException(`Installation ${id} not found`);
    inst.status = { ...(inst.status || { state: 'active', progress: 100, error: null, lastErrorAt: null, health: 'healthy' }), lastSyncAt: new Date().toISOString() };
    await this.installationRepository.save(inst);
    return { id: inst.id, synced: true, lastSyncAt: inst.status.lastSyncAt };
  }

  async createIntegrationReview(
    integrationId: string,
    organizationId: string,
    data: { rating: number; title?: string; comment?: string },
    userId: string,
  ) {
    return this.createReview(
      integrationId,
      { rating: data.rating, title: data.title || '', content: data.comment || '', ratings: {} as any, useCase: {} as any } as ReviewDto,
      organizationId,
      userId,
    );
  }

  async getReviews(integrationId: string, _organizationId: string) {
    return this.reviewRepository.find({
      where: { connectorId: integrationId },
      order: { createdAt: 'DESC' },
    });
  }

  async moderateReview(id: string, organizationId: string, data: { status: string; notes?: string }, userId: string) {
    const review = await this.reviewRepository.findOne({ where: { id, organizationId } });
    if (!review) throw new NotFoundException(`Review ${id} not found`);
    review.helpful = data.status === 'approved';
    const saved = await this.reviewRepository.save(review);
    return { ...saved, status: data.status, notes: data.notes, moderatedBy: userId };
  }

  async createCategory(organizationId: string, data: Record<string, any>, userId: string) {
    const tpl = this.templateRepository.create({
      organizationId,
      createdById: userId,
      name: String(data.name || 'Category'),
      slug: `cat-${Date.now().toString(36)}`,
      description: data.description || '',
      category: String(data.name || 'custom').toLowerCase(),
      tags: ['__category__'],
      connectors: [],
      flowTemplate: { trigger: {}, steps: [] },
      parameters: [],
      useCases: [],
      marketplace: {
        price: 0,
        currency: 'USD',
        pricingModel: 'free',
        trialDays: 0,
        featured: false,
        verified: false,
        publisher: { name: 'System', verified: false },
      },
      status: 'published',
      metadata: { kind: 'category', parentId: data.parentId || null, order: data.order || 0, icon: data.icon || null },
    });
    return this.templateRepository.save(tpl);
  }

  async getCategories(organizationId: string, parentId?: string) {
    const templates = await this.templateRepository.find({ where: { organizationId } });
    const cats = templates.filter((t) => (t.metadata as any)?.kind === 'category');
    return parentId ? cats.filter((c) => (c.metadata as any)?.parentId === parentId) : cats;
  }

  async getCategoryTree(organizationId: string) {
    return this.getCategories(organizationId);
  }

  async createCollection(organizationId: string, data: Record<string, any>, userId: string) {
    const tpl = this.templateRepository.create({
      organizationId,
      createdById: userId,
      name: String(data.name || 'Collection'),
      slug: `col-${Date.now().toString(36)}`,
      description: data.description || '',
      category: 'collection',
      tags: ['__collection__'],
      connectors: (data.integrationIds || []).map((id: string) => ({
        connectorId: id,
        name: id,
        version: '1.0.0',
        required: false,
      })),
      flowTemplate: { trigger: {}, steps: [] },
      parameters: [],
      useCases: [],
      marketplace: {
        price: 0,
        currency: 'USD',
        pricingModel: 'free',
        trialDays: 0,
        featured: Boolean(data.isFeatured),
        verified: false,
        publisher: { name: 'System', verified: false },
      },
      status: data.isPublic ? 'published' : 'draft',
      metadata: { kind: 'collection', integrationIds: data.integrationIds || [], isPublic: Boolean(data.isPublic), isFeatured: Boolean(data.isFeatured) },
    });
    return this.templateRepository.save(tpl);
  }

  async getCollections(organizationId: string, isPublic?: boolean) {
    const templates = await this.templateRepository.find({ where: { organizationId } });
    const cols = templates
      .filter((t) => (t.metadata as any)?.kind === 'collection')
      .map((t) => ({
        ...t,
        integrationIds: (t.metadata as any)?.integrationIds || [],
        isPublic: Boolean((t.metadata as any)?.isPublic),
        isFeatured: Boolean((t.metadata as any)?.isFeatured),
      }));
    return isPublic === undefined ? cols : cols.filter((c) => c.isPublic === Boolean(isPublic));
  }

  async addToCollection(id: string, organizationId: string, integrationId: string) {
    const col = await this.templateRepository.findOne({ where: { id, organizationId } });
    if (!col) throw new NotFoundException(`Collection ${id} not found`);
    const ids: string[] = Array.isArray((col.metadata as any)?.integrationIds) ? (col.metadata as any).integrationIds : [];
    if (!ids.includes(integrationId)) ids.push(integrationId);
    col.metadata = { ...(col.metadata || {}), integrationIds: ids };
    return this.templateRepository.save(col);
  }

  async removeFromCollection(id: string, organizationId: string, integrationId: string) {
    const col = await this.templateRepository.findOne({ where: { id, organizationId } });
    if (!col) throw new NotFoundException(`Collection ${id} not found`);
    const ids: string[] = (Array.isArray((col.metadata as any)?.integrationIds) ? (col.metadata as any).integrationIds : []).filter(
      (x: string) => x !== integrationId,
    );
    col.metadata = { ...(col.metadata || {}), integrationIds: ids };
    return this.templateRepository.save(col);
  }

  async getDeveloperProfile(organizationId: string) {
    const templates = await this.templateRepository.find({ where: { organizationId } });
    const profile = templates.find((t) => (t.metadata as any)?.kind === 'developer_profile');
    if (!profile) return null;
    return {
      id: profile.id,
      organizationId: profile.organizationId,
      displayName: profile.name,
      bio: profile.description,
      socialLinks: (profile.metadata as any)?.socialLinks || {},
    };
  }

  async updateDeveloperProfile(organizationId: string, data: Record<string, any>, userId: string) {
    const templates = await this.templateRepository.find({ where: { organizationId } });
    let profile = templates.find((t) => (t.metadata as any)?.kind === 'developer_profile');
    if (!profile) {
      profile = this.templateRepository.create({
        organizationId,
        createdById: userId,
        name: data.displayName || 'Developer',
        slug: `dev-${organizationId.slice(0, 8)}`,
        description: data.bio || '',
        category: 'profile',
        tags: ['__developer_profile__'],
        connectors: [],
        flowTemplate: { trigger: {}, steps: [] },
        parameters: [],
        useCases: [],
        marketplace: {
          price: 0,
          currency: 'USD',
          pricingModel: 'free',
          trialDays: 0,
          featured: false,
          verified: false,
          publisher: { name: data.displayName || 'Developer', verified: false },
        },
        status: 'published',
        metadata: { kind: 'developer_profile', socialLinks: data.socialLinks || {} },
      });
    } else {
      if (data.displayName !== undefined) profile.name = data.displayName;
      if (data.bio !== undefined) profile.description = data.bio;
      profile.metadata = { ...(profile.metadata || {}), socialLinks: data.socialLinks ?? (profile.metadata as any)?.socialLinks ?? {} };
    }
    const saved = await this.templateRepository.save(profile);
    return {
      id: saved.id,
      organizationId: saved.organizationId,
      displayName: saved.name,
      bio: saved.description,
      socialLinks: (saved.metadata as any)?.socialLinks || {},
    };
  }

  async getDeveloperIntegrations(organizationId: string, publisherId: string) {
    const rows = await this.connectorRepository.find({ where: { organizationId, publisherId } });
    return rows.map((r) => this.mapConnectorToUi(r));
  }

  async getAnalytics(id: string, organizationId: string, _startDate: Date, _endDate: Date) {
    const connector = await this.connectorRepository.findOne({ where: { id, organizationId } });
    if (!connector) return [];
    return [
      {
        id: connector.id,
        integrationId: connector.id,
        organizationId,
        date: new Date().toISOString().slice(0, 10),
        views: 0,
        installs: connector.installCount || 0,
        uninstalls: 0,
        conversions: connector.activeInstallCount || 0,
      },
    ];
  }
}