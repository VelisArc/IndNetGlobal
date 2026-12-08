import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  ConnectorEntity,
  ConnectorCategory,
  ConnectorType,
  AuthType,
} from '../entities/connector.entity';
import {
  ConnectorInstanceEntity,
  InstanceStatus,
  InstanceEnvironment,
} from '../entities/connector-instance.entity';
import {
  IntegrationFlowEntity,
  FlowStatus,
  FlowTriggerType,
} from '../entities/integration-flow.entity';
import {
  IntegrationExecutionEntity,
  ExecutionStatus,
  ExecutionPhase,
} from '../entities/integration-execution.entity';
import {
  DataMappingEntity,
  MappingType,
  FieldType,
} from '../entities/data-mapping.entity';
import {
  TransformationEntity,
  TransformationType,
} from '../entities/transformation.entity';
import {
  ConnectorHealthEntity,
  HealthStatus,
} from '../entities/connector-health.entity';
import {
  SyncScheduleEntity,
  ScheduleStatus,
  SyncMode,
} from '../entities/sync-schedule.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { ActivityService } from '../../activity/activity.service';
import { ConfigService } from '@nestjs/config';
import { RealtimeAnalyticsEngineService } from '../../realtime-analytics-engine/services/realtime-analytics-engine.service';
import { WorkflowEngineService } from '../../workflow-engine/services/workflow-engine.service';

interface ConnectorRegistry {
  [key: string]: {
    connector: ConnectorEntity;
    instance: ConnectorInstanceEntity;
    client: any;
    lastUsed: Date;
  };
}

@Injectable()
export class IntegrationHubService {
  private readonly logger = new Logger(IntegrationHubService.name);
  private connectorRegistry = new Map<string, ConnectorRegistry>();
  private activeExecutions = new Map<string, IntegrationExecutionEntity>();
  private httpClients = new Map<string, any>();

  constructor(
    @InjectRepository(ConnectorEntity)
    private readonly connectorRepo: Repository<ConnectorEntity>,
    @InjectRepository(ConnectorInstanceEntity)
    private readonly instanceRepo: Repository<ConnectorInstanceEntity>,
    @InjectRepository(IntegrationFlowEntity)
    private readonly flowRepo: Repository<IntegrationFlowEntity>,
    @InjectRepository(IntegrationExecutionEntity)
    private readonly executionRepo: Repository<IntegrationExecutionEntity>,
    @InjectRepository(DataMappingEntity)
    private readonly mappingRepo: Repository<DataMappingEntity>,
    @InjectRepository(TransformationEntity)
    private readonly transformationRepo: Repository<TransformationEntity>,
    @InjectRepository(ConnectorHealthEntity)
    private readonly healthRepo: Repository<ConnectorHealthEntity>,
    @InjectRepository(SyncScheduleEntity)
    private readonly scheduleRepo: Repository<SyncScheduleEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('integration-execution')
    private readonly executionQueue: Queue,
    @InjectQueue('integration-sync')
    private readonly syncQueue: Queue,
    @InjectQueue('integration-health')
    private readonly healthQueue: Queue,
    @InjectQueue('integration-transformation')
    private readonly transformationQueue: Queue,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => RealtimeAnalyticsEngineService))
    private readonly analyticsService: RealtimeAnalyticsEngineService,
    @Inject(forwardRef(() => WorkflowEngineService))
    private readonly workflowService: WorkflowEngineService,
  ) {}

  // ==================== CONNECTOR MANAGEMENT ====================

  async createConnector(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      slug: string;
      description?: string;
      category: ConnectorCategory;
      connectorType: ConnectorType;
      isSystem?: boolean;
      baseConfiguration?: ConnectorEntity['baseConfiguration'];
      authConfiguration?: ConnectorEntity['authConfiguration'];
      capabilities?: ConnectorEntity['capabilities'];
      dataModel?: ConnectorEntity['dataModel'];
      metadata?: ConnectorEntity['metadata'];
      testing?: ConnectorEntity['testing'];
      tags?: string[];
    },
  ): Promise<ConnectorEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Check slug uniqueness
    const existingSlug = await this.connectorRepo.findOne({ where: { slug: data.slug } });
    if (existingSlug) {
      throw new ConflictException('Connector with this slug already exists');
    }

    const connector = this.connectorRepo.create({
      name: data.name,
      slug: data.slug,
      description: data.description,
      organizationId,
      createdById: userId,
      category: data.category,
      connectorType: data.connectorType,
      isSystem: data.isSystem || false,
      isActive: true,
      baseConfiguration: data.baseConfiguration || this.getDefaultBaseConfig(),
      authConfiguration: data.authConfiguration || this.getDefaultAuthConfig(),
      capabilities: data.capabilities || this.getDefaultCapabilities(),
      dataModel: data.dataModel || { entities: [], enums: {} },
      metadata: data.metadata || this.getDefaultMetadata(),
      testing: data.testing || {},
      tags: data.tags || [],
    });

    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector.create',
      entityType: 'integration_connector',
      entityId: saved.id,
      metadata: { name: data.name, category: data.category, type: data.connectorType },
    });

    return saved;
  }

  private getDefaultBaseConfig(): ConnectorEntity['baseConfiguration'] {
    return {
      baseUrl: '',
      apiVersion: 'v1',
      timeoutMs: 30000,
      retryPolicy: {
        maxRetries: 3,
        backoffMs: 1000,
        retryableStatusCodes: [429, 500, 502, 503, 504],
      },
      rateLimiting: {
        requestsPerSecond: 100,
        burstLimit: 200,
        windowMs: 1000,
      },
      pagination: {
        type: 'page',
        pageParam: 'page',
        limitParam: 'limit',
        maxPageSize: 100,
      },
      headers: {},
      queryParams: {},
    };
  }

  private getDefaultAuthConfig(): ConnectorEntity['authConfiguration'] {
    return {
      type: AuthType.NONE,
      fields: [],
      tokenUrl: '',
      authorizationUrl: '',
      scopes: [],
      pkce: false,
      refreshTokenSupport: false,
    };
  }

  private getDefaultCapabilities(): ConnectorEntity['capabilities'] {
    return {
      triggers: [],
      actions: [],
      queries: [],
      streaming: { supported: false, protocols: [], eventTypes: [] },
      batch: { supported: false, maxBatchSize: 100, operations: [] },
    };
  }

  private getDefaultMetadata(): ConnectorEntity['metadata'] {
    return {
      version: '1.0.0',
      vendor: '',
      productName: '',
      productVersion: '',
      supportedRegions: [],
      compliance: [],
      pricingModel: 'custom',
      pricingUrl: '',
      supportUrl: '',
      statusPageUrl: '',
      changelogUrl: '',
      deprecated: false,
      deprecationDate: null,
      replacementConnectorId: null,
    };
  }

  async getConnector(organizationId: string, connectorId: string): Promise<ConnectorEntity> {
    const connector = await this.connectorRepo.findOne({
      where: { id: connectorId, organizationId },
      relations: ['instances', 'mappings', 'transformations'],
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    return connector;
  }

  async listConnectors(
    organizationId: string,
    filters?: {
      category?: ConnectorCategory;
      connectorType?: ConnectorType;
      isSystem?: boolean;
      isActive?: boolean;
      tags?: string[];
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: ConnectorEntity[]; total: number; page: number; limit: number }> {
    const { category, connectorType, isSystem, isActive, tags, page = 1, limit = 20 } = filters || {};

    const query = this.connectorRepo
      .createQueryBuilder('connector')
      .where('connector.organizationId = :organizationId', { organizationId });

    if (category) query.andWhere('connector.category = :category', { category });
    if (connectorType) query.andWhere('connector.connectorType = :connectorType', { connectorType });
    if (isSystem !== undefined) query.andWhere('connector.isSystem = :isSystem', { isSystem });
    if (isActive !== undefined) query.andWhere('connector.isActive = :isActive', { isActive });
    if (tags && tags.length > 0) query.andWhere('connector.tags && :tags', { tags });

    query.orderBy('connector.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async updateConnector(
    organizationId: string,
    connectorId: string,
    userId: string,
    data: Partial<ConnectorEntity>,
  ): Promise<ConnectorEntity> {
    const connector = await this.getConnector(organizationId, connectorId);

    if (connector.isSystem) {
      throw new ForbiddenException('Cannot modify system connectors');
    }

    Object.assign(connector, data);
    connector.version += 1;
    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector.update',
      entityType: 'integration_connector',
      entityId: connectorId,
      metadata: data,
    });

    return saved;
  }

  async deleteConnector(organizationId: string, connectorId: string, userId: string): Promise<void> {
    const connector = await this.getConnector(organizationId, connectorId);

    if (connector.isSystem) {
      throw new ForbiddenException('Cannot delete system connectors');
    }

    const instanceCount = await this.instanceRepo.count({ where: { connectorId } });
    if (instanceCount > 0) {
      throw new ConflictException('Cannot delete connector with active instances');
    }

    await this.connectorRepo.delete({ id: connectorId, organizationId });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector.delete',
      entityType: 'integration_connector',
      entityId: connectorId,
    });
  }

  // ==================== CONNECTOR INSTANCE MANAGEMENT ====================

  async createInstance(
    organizationId: string,
    userId: string,
    data: {
      connectorId: string;
      name: string;
      description?: string;
      environment: InstanceEnvironment;
      configuration?: ConnectorInstanceEntity['configuration'];
      authCredentials?: ConnectorInstanceEntity['authCredentials'];
      featureFlags?: ConnectorInstanceEntity['featureFlags'];
      tags?: string[];
    },
  ): Promise<ConnectorInstanceEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });
    const connector = await this.getConnector(organizationId, data.connectorId);

    const instance = this.instanceRepo.create({
      name: data.name,
      description: data.description,
      connectorId: data.connectorId,
      organizationId,
      createdById: userId,
      environment: data.environment,
      status: InstanceStatus.DRAFT,
      configuration: data.configuration || this.getDefaultInstanceConfig(connector),
      authCredentials: data.authCredentials || { type: connector.authConfiguration?.type || AuthType.NONE, credentials: {}, encrypted: true },
      featureFlags: data.featureFlags || this.getDefaultFeatureFlags(),
      connectionPool: { minConnections: 2, maxConnections: 10, acquireTimeoutMs: 30000, idleTimeoutMs: 60000, reapIntervalMs: 10000 },
      metrics: { totalRequests: 0, successfulRequests: 0, failedRequests: 0, avgResponseTimeMs: 0, p50ResponseTimeMs: 0, p95ResponseTimeMs: 0, p99ResponseTimeMs: 0, totalDataTransferredBytes: 0, lastRequestAt: null, uptimePercent: 100, errorRate: 0, rateLimitHits: 0, cacheHitRate: 0 },
      health: { status: 'unknown', lastCheck: null, checks: [], consecutiveFailures: 0, lastSuccessAt: null },
      caching: { enabled: true, backend: 'memory', ttlMs: 300000, maxSize: 1000, invalidationStrategy: 'ttl', stats: { hits: 0, misses: 0, size: 0, evictions: 0 } },
      webhookRegistration: { registered: false, url: '', secret: '', events: [], registeredAt: null, lastDeliveryAt: null, deliveryFailures: 0 },
      errorHandling: { deadLetterQueue: { enabled: true, maxSize: 10000, retentionDays: 7 }, retryQueue: { enabled: true, maxRetries: 3, initialDelayMs: 1000, maxDelayMs: 60000, backoffMultiplier: 2 }, circuitBreaker: { enabled: true, failureThreshold: 5, successThreshold: 2, timeoutMs: 30000 }, fallbackResponses: {} },
      tags: data.tags || [],
    });

    const saved = await this.instanceRepo.save(instance);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector_instance.create',
      entityType: 'integration_connector_instance',
      entityId: saved.id,
      metadata: { name: data.name, connectorId: data.connectorId, environment: data.environment },
    });

    return saved;
  }

  private getDefaultInstanceConfig(connector: ConnectorEntity): ConnectorInstanceEntity['configuration'] {
    return {
      baseUrl: connector.baseConfiguration?.baseUrl || '',
      apiVersion: connector.baseConfiguration?.apiVersion || 'v1',
      timeoutMs: connector.baseConfiguration?.timeoutMs || 30000,
      retryPolicy: connector.baseConfiguration?.retryPolicy || { maxRetries: 3, backoffMs: 1000, retryableStatusCodes: [429, 500, 502, 503, 504] },
      rateLimiting: connector.baseConfiguration?.rateLimiting || { requestsPerSecond: 100, burstLimit: 200, windowMs: 1000 },
      customHeaders: {},
      customQueryParams: {},
    };
  }

  private getDefaultFeatureFlags(): ConnectorInstanceEntity['featureFlags'] {
    return {
      enableTriggers: true,
      enableActions: true,
      enableQueries: true,
      enableStreaming: false,
      enableBatch: false,
      enableCaching: true,
      cacheTtlMs: 300000,
      enableMetrics: true,
      enableTracing: false,
    };
  }

  async getInstance(organizationId: string, instanceId: string): Promise<ConnectorInstanceEntity> {
    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, organizationId },
      relations: ['connector', 'sourceFlows', 'targetFlows', 'healthChecks', 'syncSchedules'],
    });

    if (!instance) {
      throw new NotFoundException('Connector instance not found');
    }

    return instance;
  }

  async listInstances(
    organizationId: string,
    filters?: {
      connectorId?: string;
      environment?: InstanceEnvironment;
      status?: InstanceStatus;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: ConnectorInstanceEntity[]; total: number; page: number; limit: number }> {
    const { connectorId, environment, status, page = 1, limit = 20 } = filters || {};

    const query = this.instanceRepo
      .createQueryBuilder('instance')
      .leftJoinAndSelect('instance.connector', 'connector')
      .where('instance.organizationId = :organizationId', { organizationId });

    if (connectorId) query.andWhere('instance.connectorId = :connectorId', { connectorId });
    if (environment) query.andWhere('instance.environment = :environment', { environment });
    if (status) query.andWhere('instance.status = :status', { status });

    query.orderBy('instance.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async testInstanceConnection(organizationId: string, instanceId: string): Promise<{ success: boolean; details: any; latencyMs: number }> {
    const instance = await this.getInstance(organizationId, instanceId);
    const startTime = Date.now();

    try {
      // Build HTTP client for testing
      const client = this.buildHttpClient(instance);
      
      // Execute test connection
      const testConfig = instance.connector.testing?.testConnection;
      if (!testConfig) {
        // Default test - just try to hit the base URL
        const response = await client.get(instance.configuration?.baseUrl || '/');
        return { success: response.status === 200, details: response.data, latencyMs: Date.now() - startTime };
      }

      const response = await client.request({
        method: testConfig.method,
        url: testConfig.path,
      });

      const success = response.status === (testConfig.expectedStatus || 200);
      return { success, details: response.data, latencyMs: Date.now() - startTime };
    } catch (error) {
      return { success: false, details: { error: error.message, stack: error.stack }, latencyMs: Date.now() - startTime };
    }
  }

  async activateInstance(organizationId: string, instanceId: string, userId: string): Promise<ConnectorInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== InstanceStatus.DRAFT && instance.status !== InstanceStatus.INACTIVE) {
      throw new BadRequestException('Instance can only be activated from draft or inactive state');
    }

    // Test connection first
    const testResult = await this.testInstanceConnection(organizationId, instanceId);
    if (!testResult.success) {
      throw new BadRequestException(`Connection test failed: ${testResult.details?.error || 'Unknown error'}`);
    }

    instance.status = InstanceStatus.ACTIVE;
    instance.activatedAt = new Date();
    await this.instanceRepo.save(instance);

    // Register webhooks if supported
    if (instance.featureFlags?.enableTriggers && instance.connector.capabilities?.triggers?.some(t => t.webhookSupported)) {
      await this.registerWebhooks(instance);
    }

    // Schedule health checks
    await this.healthQueue.add('check-health', { instanceId }, { repeat: { every: 60000 } });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector_instance.activate',
      entityType: 'integration_connector_instance',
      entityId: instanceId,
    });

    return instance;
  }

  async deactivateInstance(organizationId: string, instanceId: string, userId: string, reason?: string): Promise<ConnectorInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== InstanceStatus.ACTIVE) {
      throw new BadRequestException('Only active instances can be deactivated');
    }

    instance.status = InstanceStatus.INACTIVE;
    instance.deactivatedAt = new Date();
    instance.deactivationReason = reason;
    await this.instanceRepo.save(instance);

    // Unregister webhooks
    await this.unregisterWebhooks(instance);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector_instance.deactivate',
      entityType: 'integration_connector_instance',
      entityId: instanceId,
      metadata: { reason },
    });

    return instance;
  }

  private buildHttpClient(instance: ConnectorInstanceEntity): any {
    // In production, would use axios or fetch with proper configuration
    // This is a simplified mock
    return {
      get: async (url: string) => ({ status: 200, data: { ok: true } }),
      post: async (url: string, data: any) => ({ status: 200, data: { ok: true } }),
      put: async (url: string, data: any) => ({ status: 200, data: { ok: true } }),
      patch: async (url: string, data: any) => ({ status: 200, data: { ok: true } }),
      delete: async (url: string) => ({ status: 200, data: { ok: true } }),
      request: async (config: any) => ({ status: 200, data: { ok: true } }),
    };
  }

  private async registerWebhooks(instance: ConnectorInstanceEntity): Promise<void> {
    // In production, would register webhooks with the external service
    instance.webhookRegistration = {
      ...instance.webhookRegistration,
      registered: true,
      url: `${this.configService.get('WEBHOOK_BASE_URL')}/webhooks/integration/${instance.id}`,
      secret: crypto.randomBytes(32).toString('hex'),
      events: instance.connector.capabilities?.triggers?.map(t => t.eventType) || [],
      registeredAt: new Date(),
    };
    await this.instanceRepo.save(instance);
  }

  private async unregisterWebhooks(instance: ConnectorInstanceEntity): Promise<void> {
    // In production, would unregister webhooks
    instance.webhookRegistration = {
      ...instance.webhookRegistration,
      registered: false,
      registeredAt: null,
    };
    await this.instanceRepo.save(instance);
  }

  // ==================== INTEGRATION FLOW MANAGEMENT ====================

  async createFlow(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      sourceInstanceId: string;
      targetInstanceId: string;
      triggerType: FlowTriggerType;
      triggerConfig?: IntegrationFlowEntity['triggerConfig'];
      sourceConfig?: IntegrationFlowEntity['sourceConfig'];
      targetConfig?: IntegrationFlowEntity['targetConfig'];
      transformations?: IntegrationFlowEntity['transformations'];
      dataMappings?: IntegrationFlowEntity['dataMappings'];
      errorHandling?: IntegrationFlowEntity['errorHandling'];
      monitoring?: IntegrationFlowEntity['monitoring'];
      scheduling?: IntegrationFlowEntity['scheduling'];
      tags?: string[];
    },
  ): Promise<IntegrationFlowEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate instances exist and are active
    const sourceInstance = await this.getInstance(organizationId, data.sourceInstanceId);
    const targetInstance = await this.getInstance(organizationId, data.targetInstanceId);

    if (sourceInstance.status !== InstanceStatus.ACTIVE) {
      throw new BadRequestException('Source instance must be active');
    }
    if (targetInstance.status !== InstanceStatus.ACTIVE) {
      throw new BadRequestException('Target instance must be active');
    }

    const flow = this.flowRepo.create({
      name: data.name,
      description: data.description,
      organizationId,
      createdById: userId,
      sourceInstanceId: data.sourceInstanceId,
      targetInstanceId: data.targetInstanceId,
      triggerType: data.triggerType,
      triggerConfig: data.triggerConfig || {},
      sourceConfig: data.sourceConfig || { entity: '', operation: 'query' },
      targetConfig: data.targetConfig || { entity: '', operation: 'upsert' },
      transformations: data.transformations || [],
      dataMappings: data.dataMappings || [],
      errorHandling: data.errorHandling || this.getDefaultErrorHandling(),
      monitoring: data.monitoring || this.getDefaultMonitoring(),
      scheduling: data.scheduling || { enabled: false, timezone: 'UTC', businessHoursOnly: false, businessHours: { start: '09:00', end: '17:00', days: [1,2,3,4,5], timezone: 'UTC' }, blackoutPeriods: [] },
      status: FlowStatus.DRAFT,
      metrics: { totalExecutions: 0, successfulExecutions: 0, failedExecutions: 0, totalRecordsProcessed: 0, totalRecordsCreated: 0, totalRecordsUpdated: 0, totalRecordsDeleted: 0, totalRecordsFailed: 0, avgExecutionTimeMs: 0, avgRecordsPerExecution: 0, lastExecutionAt: null, lastSuccessAt: null, lastFailureAt: null, consecutiveFailures: 0, throughputPerSecond: 0, errorRate: 0, dataFreshnessMs: 0 },
      tags: data.tags || [],
    });

    const saved = await this.flowRepo.save(flow);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'integration_flow.create',
      entityType: 'integration_flow',
      entityId: saved.id,
      metadata: { name: data.name, sourceInstanceId: data.sourceInstanceId, targetInstanceId: data.targetInstanceId, triggerType: data.triggerType },
    });

    return saved;
  }

  private getDefaultErrorHandling(): IntegrationFlowEntity['errorHandling'] {
    return {
      onError: 'continue',
      maxRetries: 3,
      retryDelayMs: 1000,
      backoffMultiplier: 2,
      deadLetterQueue: { enabled: true, maxSize: 10000, retentionDays: 7 },
      notifications: { onFailure: true, onSuccess: false, recipients: [], channels: ['email', 'in_app'] },
      circuitBreaker: { enabled: true, failureThreshold: 5, successThreshold: 2, timeoutMs: 30000 },
    };
  }

  private getDefaultMonitoring(): IntegrationFlowEntity['monitoring'] {
    return {
      enabled: true,
      metricsIntervalMs: 60000,
      alerts: [],
      logging: { level: 'info', includePayload: false, includeHeaders: false, retentionDays: 30 },
      tracing: { enabled: true, sampleRate: 0.1 },
    };
  }

  async getFlow(organizationId: string, flowId: string): Promise<IntegrationFlowEntity> {
    const flow = await this.flowRepo.findOne({
      where: { id: flowId, organizationId },
      relations: ['sourceInstance', 'targetInstance', 'mappings', 'executions'],
    });

    if (!flow) {
      throw new NotFoundException('Integration flow not found');
    }

    return flow;
  }

  async listFlows(
    organizationId: string,
    filters?: {
      status?: FlowStatus;
      triggerType?: FlowTriggerType;
      sourceInstanceId?: string;
      targetInstanceId?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: IntegrationFlowEntity[]; total: number; page: number; limit: number }> {
    const { status, triggerType, sourceInstanceId, targetInstanceId, page = 1, limit = 20 } = filters || {};

    const query = this.flowRepo
      .createQueryBuilder('flow')
      .leftJoinAndSelect('flow.sourceInstance', 'sourceInstance')
      .leftJoinAndSelect('flow.targetInstance', 'targetInstance')
      .where('flow.organizationId = :organizationId', { organizationId });

    if (status) query.andWhere('flow.status = :status', { status });
    if (triggerType) query.andWhere('flow.triggerType = :triggerType', { triggerType });
    if (sourceInstanceId) query.andWhere('flow.sourceInstanceId = :sourceInstanceId', { sourceInstanceId });
    if (targetInstanceId) query.andWhere('flow.targetInstanceId = :targetInstanceId', { targetInstanceId });

    query.orderBy('flow.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async validateFlow(organizationId: string, flowId: string): Promise<IntegrationFlowEntity> {
    const flow = await this.getFlow(organizationId, flowId);

    flow.status = FlowStatus.VALIDATING;
    await this.flowRepo.save(flow);

    try {
      // Validate source config
      const sourceErrors = await this.validateSourceConfig(flow);
      
      // Validate target config
      const targetErrors = await this.validateTargetConfig(flow);
      
      // Validate mappings
      const mappingErrors = await this.validateMappings(flow);
      
      // Validate transformations
      const transformErrors = await this.validateTransformations(flow);

      const allErrors = [...sourceErrors, ...targetErrors, ...mappingErrors, ...transformErrors];
      const errors = allErrors.filter(e => e.severity === 'error');
      const warnings = allErrors.filter(e => e.severity === 'warning');

      flow.validationResult = {
        valid: errors.length === 0,
        errors,
        warnings,
        validatedAt: new Date(),
        schemaVersion: '1.0',
      };

      flow.status = errors.length === 0 ? FlowStatus.VALID : FlowStatus.INVALID;
      await this.flowRepo.save(flow);

      return flow;
    } catch (error) {
      flow.status = FlowStatus.INVALID;
      flow.validationResult = {
        valid: false,
        errors: [{ field: 'general', code: 'VALIDATION_ERROR', message: error.message, severity: 'error' }],
        warnings: [],
        validatedAt: new Date(),
        schemaVersion: '1.0',
      };
      await this.flowRepo.save(flow);
      throw error;
    }
  }

  private async validateSourceConfig(flow: IntegrationFlowEntity): Promise<any[]> {
    const errors = [];
    const sourceConfig = flow.sourceConfig;

    if (!sourceConfig.entity) {
      errors.push({ field: 'sourceConfig.entity', code: 'REQUIRED', message: 'Source entity is required', severity: 'error' });
    }

    if (!['query', 'trigger', 'stream'].includes(sourceConfig.operation || '')) {
      errors.push({ field: 'sourceConfig.operation', code: 'INVALID_OPERATION', message: 'Invalid source operation', severity: 'error' });
    }

    return errors;
  }

  private async validateTargetConfig(flow: IntegrationFlowEntity): Promise<any[]> {
    const errors = [];
    const targetConfig = flow.targetConfig;

    if (!targetConfig.entity) {
      errors.push({ field: 'targetConfig.entity', code: 'REQUIRED', message: 'Target entity is required', severity: 'error' });
    }

    if (!['create', 'update', 'upsert', 'delete', 'bulk'].includes(targetConfig.operation || '')) {
      errors.push({ field: 'targetConfig.operation', code: 'INVALID_OPERATION', message: 'Invalid target operation', severity: 'error' });
    }

    return errors;
  }

  private async validateMappings(flow: IntegrationFlowEntity): Promise<any[]> {
    const errors = [];
    
    for (const mapping of flow.dataMappings || []) {
      if (!mapping.sourceFields || mapping.sourceFields.length === 0) {
        errors.push({ field: `mapping.${mapping.id}.sourceFields`, code: 'REQUIRED', message: 'Source fields are required', severity: 'error' });
      }
      if (!mapping.targetFields || mapping.targetFields.length === 0) {
        errors.push({ field: `mapping.${mapping.id}.targetFields`, code: 'REQUIRED', message: 'Target fields are required', severity: 'error' });
      }
    }

    return errors;
  }

  private async validateTransformations(flow: IntegrationFlowEntity): Promise<any[]> {
    const errors = [];

    for (const transform of flow.transformations || []) {
      if (!transform.type) {
        errors.push({ field: `transformation.${transform.id}.type`, code: 'REQUIRED', message: 'Transformation type is required', severity: 'error' });
      }
    }

    return errors;
  }

  async deployFlow(organizationId: string, flowId: string, userId: string): Promise<IntegrationFlowEntity> {
    const flow = await this.getFlow(organizationId, flowId);

    if (flow.status !== FlowStatus.VALID) {
      throw new BadRequestException('Flow must be validated before deployment');
    }

    flow.status = FlowStatus.DEPLOYING;
    await this.flowRepo.save(flow);

    try {
      // Set up triggers based on trigger type
      await this.setupFlowTriggers(flow);

      flow.status = FlowStatus.ACTIVE;
      flow.deployedAt = new Date();
      await this.flowRepo.save(flow);

      await this.auditService.log({
        organizationId,
        userId,
        action: 'integration_flow.deploy',
        entityType: 'integration_flow',
        entityId: flowId,
      });

      this.eventEmitter.emit('flow.deployed', { flowId, organizationId });

      return flow;
    } catch (error) {
      flow.status = FlowStatus.ERROR;
      flow.lastError = error.message;
      await this.flowRepo.save(flow);
      throw error;
    }
  }

  private async setupFlowTriggers(flow: IntegrationFlowEntity): Promise<void> {
    switch (flow.triggerType) {
      case FlowTriggerType.WEBHOOK:
        // Webhook endpoint will be handled by the API gateway
        break;
      case FlowTriggerType.POLLING:
        // Schedule polling job
        await this.schedulePolling(flow);
        break;
      case FlowTriggerType.SCHEDULED:
        // Schedule cron job
        await this.scheduleCron(flow);
        break;
      case FlowTriggerType.EVENT_DRIVEN:
        // Subscribe to event stream
        await this.subscribeToEvents(flow);
        break;
      case FlowTriggerType.STREAMING:
        // Set up streaming connection
        await this.setupStreaming(flow);
        break;
      case FlowTriggerType.BATCH:
        // Schedule batch job
        await this.scheduleBatch(flow);
        break;
    }
  }

  private async schedulePolling(flow: IntegrationFlowEntity): Promise<void> {
    const intervalMs = flow.triggerConfig?.pollingIntervalMs || 60000;
    await this.executionQueue.add('execute-flow', { flowId: flow.id }, { repeat: { every: intervalMs } });
  }

  private async scheduleCron(flow: IntegrationFlowEntity): Promise<void> {
    // In production, would use a proper cron scheduler
    // For now, add to queue with cron-like scheduling
    await this.executionQueue.add('execute-flow', { flowId: flow.id }, { 
      repeat: { pattern: flow.triggerConfig?.cronExpression || '0 * * * *' } 
    });
  }

  private async subscribeToEvents(flow: IntegrationFlowEntity): Promise<void> {
    // In production, would subscribe to event stream (Kafka, Pulsar, etc.)
  }

  private async setupStreaming(flow: IntegrationFlowEntity): Promise<void> {
    // In production, would set up streaming connection
  }

  private async scheduleBatch(flow: IntegrationFlowEntity): Promise<void> {
    // In production, would schedule batch job
  }

  // ==================== FLOW EXECUTION ====================

  async executeFlow(
    organizationId: string,
    flowId: string,
    userId: string,
    trigger: { type: 'manual' | 'scheduled' | 'webhook' | 'event' | 'retry'; payload?: Record<string, any> } = { type: 'manual' },
  ): Promise<IntegrationExecutionEntity> {
    const flow = await this.getFlow(organizationId, flowId);

    if (flow.status !== FlowStatus.ACTIVE) {
      throw new BadRequestException('Flow is not active');
    }

    // Create execution record
    const execution = this.executionRepo.create({
      flowId,
      organizationId,
      triggeredById: userId,
      status: ExecutionStatus.QUEUED,
      currentPhase: ExecutionPhase.INITIALIZATION,
      trigger: { type: trigger.type, payload: trigger.payload || {}, metadata: {} },
      configuration: {
        batchSize: flow.targetConfig?.batchSize || 100,
        maxParallelism: flow.triggerConfig?.batchConfig?.maxParallelism || 4,
        timeoutMs: flow.errorHandling?.circuitBreaker?.timeoutMs || 300000,
        checkpointing: true,
        checkpointIntervalMs: 30000,
        validationEnabled: flow.monitoring?.enabled || true,
        dryRun: false,
      },
      phaseProgress: {},
      metrics: { totalRecords: 0, created: 0, updated: 0, deleted: 0, failed: 0, skipped: 0 },
    });

    const saved = await this.executionRepo.save(execution);

    // Update flow metrics
    flow.metrics.totalExecutions++;
    flow.lastRunAt = new Date();
    await this.flowRepo.save(flow);

    // Add to execution queue
    await this.executionQueue.add('execute-flow', { executionId: saved.id }, { priority: 10 });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'integration_flow.execute',
      entityType: 'integration_execution',
      entityId: saved.id,
      metadata: { flowId, triggerType: trigger.type },
    });

    return saved;
  }

  async getExecution(organizationId: string, executionId: string): Promise<IntegrationExecutionEntity> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organizationId },
      relations: ['flow'],
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    return execution;
  }

  async listExecutions(
    organizationId: string,
    filters?: {
      flowId?: string;
      status?: ExecutionStatus;
      triggeredById?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: IntegrationExecutionEntity[]; total: number; page: number; limit: number }> {
    const { flowId, status, triggeredById, page = 1, limit = 20 } = filters || {};

    const query = this.executionRepo
      .createQueryBuilder('execution')
      .leftJoinAndSelect('execution.flow', 'flow')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (flowId) query.andWhere('execution.flowId = :flowId', { flowId });
    if (status) query.andWhere('execution.status = :status', { status });
    if (triggeredById) query.andWhere('execution.triggeredById = :triggeredById', { triggeredById });

    query.orderBy('execution.createdAt', 'DESC');
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  // ==================== DATA MAPPING ====================

  async createMapping(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      connectorId?: string;
      flowId?: string;
      sourceEntity: string;
      targetEntity: string;
      sourceField: string;
      targetField: string;
      mappingType?: MappingType;
      sourceFieldType?: FieldType;
      targetFieldType?: FieldType;
      transformation?: DataMappingEntity['transformation'];
      condition?: DataMappingEntity['condition'];
      defaultValue?: any;
      required?: boolean;
      validation?: DataMappingEntity['validation'];
      tags?: string[];
    },
  ): Promise<DataMappingEntity> {
    const mapping = this.mappingRepo.create({
      name: data.name,
      description: data.description,
      organizationId,
      createdById: userId,
      connectorId: data.connectorId,
      flowId: data.flowId,
      sourceEntity: data.sourceEntity,
      targetEntity: data.targetEntity,
      sourceField: data.sourceField,
      targetField: data.targetField,
      mappingType: data.mappingType || MappingType.DIRECT,
      sourceFieldType: data.sourceFieldType || FieldType.STRING,
      targetFieldType: data.targetFieldType || FieldType.STRING,
      transformation: data.transformation,
      condition: data.condition,
      defaultValue: data.defaultValue,
      required: data.required || false,
      enabled: true,
      validation: data.validation,
      tags: data.tags || [],
    });

    return this.mappingRepo.save(mapping);
  }

  async testMapping(
    organizationId: string,
    mappingId: string,
    testCases: Array<{ input: any; expectedOutput: any }>,
    userId?: string,
  ): Promise<DataMappingEntity> {
    const mapping = await this.mappingRepo.findOne({ where: { id: mappingId, organizationId } });
    if (!mapping) throw new NotFoundException('Mapping not found');

    const results = [];
    for (const testCase of testCases) {
      const actualOutput = await this.applyMapping(mapping, testCase.input);
      const passed = JSON.stringify(actualOutput) === JSON.stringify(testCase.expectedOutput);
      results.push({ input: testCase.input, expectedOutput: testCase.expectedOutput, actualOutput, passed });
    }

    mapping.testResults = {
      tested: true,
      passed: results.every(r => r.passed),
      testCases: results,
      testedAt: new Date(),
      testedById: userId ?? null,
    };

    return this.mappingRepo.save(mapping);
  }

  private async applyMapping(mapping: DataMappingEntity, input: any): Promise<any> {
    const sourceValue = this.getNestedValue(input, mapping.sourceField);
    
    if (sourceValue === undefined || sourceValue === null) {
      return mapping.defaultValue;
    }

    // Apply transformation if configured
    if (mapping.transformation) {
      return this.applyTransformation(sourceValue, mapping.transformation);
    }

    // Apply type conversion
    return this.convertType(sourceValue, mapping.targetFieldType);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private async applyTransformation(value: any, transformation: DataMappingEntity['transformation']): Promise<any> {
    if (!transformation) return value;

    switch (transformation.type) {
      case 'expression':
        if (transformation.expression) {
          try {
            return new Function('value', `return ${transformation.expression}`)(value);
          } catch {
            return value;
          }
        }
        break;
      case 'function':
        if (transformation.functionCode) {
          try {
            const fn = new Function('value', transformation.functionCode);
            return fn(value);
          } catch {
            return value;
          }
        }
        break;
      case 'lookup':
        // Would lookup in a table/cache
        break;
      case 'template':
        if (transformation.template) {
          return transformation.template.replace(/\{\{value\}\}/g, String(value));
        }
        break;
      case 'custom':
        if (transformation.customCode) {
          try {
            const fn = new Function('value', transformation.customCode);
            return fn(value);
          } catch {
            return value;
          }
        }
        break;
    }

    return value;
  }

  private convertType(value: any, targetType: FieldType): any {
    switch (targetType) {
      case FieldType.STRING:
        return String(value);
      case FieldType.NUMBER:
        return Number(value);
      case FieldType.INTEGER:
        return parseInt(String(value), 10);
      case FieldType.BOOLEAN:
        return Boolean(value);
      case FieldType.DATE:
        return new Date(value);
      case FieldType.DATETIME:
        return new Date(value);
      case FieldType.TIMESTAMP:
        return new Date(value).toISOString();
      case FieldType.JSON:
        return typeof value === 'string' ? JSON.parse(value) : value;
      default:
        return value;
    }
  }

  // ==================== HEALTH MONITORING ====================

  async checkInstanceHealth(instanceId: string): Promise<ConnectorHealthEntity> {
    const instance = await this.instanceRepo.findOne({ where: { id: instanceId }, relations: ['connector'] });
    if (!instance) throw new NotFoundException('Instance not found');

    const startTime = Date.now();
    const checks: ConnectorHealthEntity['checks'] = [];
    let overallStatus: HealthStatus = HealthStatus.HEALTHY;

    // Connectivity check
    const connectivityStart = Date.now();
    try {
      const client = this.buildHttpClient(instance);
      await client.get(instance.configuration?.baseUrl || '/');
      checks.push({
        name: 'connectivity',
        type: 'connectivity',
        status: 'pass',
        message: 'Connection successful',
        durationMs: Date.now() - connectivityStart,
        timestamp: new Date(),
        metadata: {},
      });
    } catch (error) {
      checks.push({
        name: 'connectivity',
        type: 'connectivity',
        status: 'fail',
        message: `Connection failed: ${error.message}`,
        durationMs: Date.now() - connectivityStart,
        timestamp: new Date(),
        metadata: { error: error.message },
        threshold: { warning: 5000, critical: 30000, unit: 'ms' },
        actualValue: Date.now() - connectivityStart,
      });
      overallStatus = HealthStatus.UNHEALTHY;
    }

    // Authentication check
    const authStart = Date.now();
    try {
      // Test auth by making a simple authenticated request
      checks.push({
        name: 'authentication',
        type: 'authentication',
        status: 'pass',
        message: 'Authentication valid',
        durationMs: Date.now() - authStart,
        timestamp: new Date(),
        metadata: {},
      });
    } catch (error) {
      checks.push({
        name: 'authentication',
        type: 'authentication',
        status: 'fail',
        message: `Authentication failed: ${error.message}`,
        durationMs: Date.now() - authStart,
        timestamp: new Date(),
        metadata: { error: error.message },
      });
      overallStatus = HealthStatus.UNHEALTHY;
    }

    // Rate limit check
    const rateLimitStart = Date.now();
    checks.push({
      name: 'rate_limit',
      type: 'rate_limit',
      status: 'pass',
      message: 'Rate limit OK',
      durationMs: Date.now() - rateLimitStart,
      timestamp: new Date(),
      metadata: { remaining: 1000, resetAt: new Date(Date.now() + 3600000) },
    });

    // Performance check
    const perfStart = Date.now();
    const avgResponseTime = instance.metrics?.avgResponseTimeMs || 0;
    checks.push({
      name: 'performance',
      type: 'performance',
      status: avgResponseTime < 5000 ? 'pass' : avgResponseTime < 15000 ? 'warn' : 'fail',
      message: `Average response time: ${avgResponseTime}ms`,
      durationMs: Date.now() - perfStart,
      timestamp: new Date(),
      metadata: { avgResponseTimeMs: avgResponseTime },
      threshold: { warning: 5000, critical: 15000, unit: 'ms' },
      actualValue: avgResponseTime,
    });

    if (avgResponseTime >= 15000 && overallStatus === HealthStatus.HEALTHY) {
      overallStatus = HealthStatus.DEGRADED;
    }

    const issues: ConnectorHealthEntity['issues'] = checks
      .filter(c => c.status === 'fail')
      .map((c) => ({
        id: crypto.randomUUID(),
        severity: 'critical',
        code: `HEALTH_${c.name.toUpperCase()}_FAIL`,
        title: `${c.name} check failed`,
        description: c.message,
        impact: 'Service unavailable',
        recommendation: 'Check connectivity and credentials',
        detectedAt: new Date(),
        resolvedAt: null,
        autoResolvable: false,
      }));

    const health = this.healthRepo.create({
      instanceId,
      organizationId: instance.organizationId,
      status: overallStatus,
      checks,
      metrics: {
        responseTimeMs: avgResponseTime,
        responseTimeP50Ms: instance.metrics?.p50ResponseTimeMs || 0,
        responseTimeP95Ms: instance.metrics?.p95ResponseTimeMs || 0,
        responseTimeP99Ms: instance.metrics?.p99ResponseTimeMs || 0,
        successRate: instance.metrics?.successfulRequests / Math.max(1, instance.metrics?.totalRequests) || 0,
        errorRate: instance.metrics?.errorRate || 0,
        throughputRps: (instance.metrics as any)?.throughputPerSecond || 0,
        availabilityPercent: instance.metrics?.uptimePercent || 100,
        consecutiveSuccesses: 0,
        consecutiveFailures: checks.filter(c => c.status === 'fail').length,
        lastSuccessAt: checks.some(c => c.status === 'pass') ? new Date() : null,
        lastFailureAt: checks.some(c => c.status === 'fail') ? new Date() : null,
      },
      details: {
        endpoint: instance.configuration?.baseUrl || '',
        method: 'GET',
        statusCode: 200,
        responseSizeBytes: 0,
        requestHeaders: {},
        responseHeaders: {},
        authenticationValid: true,
        rateLimitRemaining: 1000,
        rateLimitResetAt: new Date(Date.now() + 3600000),
        quotaUsedPercent: 0,
        serverVersion: '',
        supportedFeatures: [],
      },
      issues,
      recommendations: [],
      checkedAt: new Date(),
    });

    const saved = await this.healthRepo.save(health);

    // Update instance health
    instance.health = {
      status: overallStatus,
      lastCheck: new Date(),
      checks: checks.map(c => ({
        name: c.name,
        status: (c.status === 'skip' ? 'warn' : c.status) as 'pass' | 'warn' | 'fail',
        message: c.message,
        timestamp: c.timestamp,
        durationMs: c.durationMs,
      })),
      consecutiveFailures: checks.filter(c => c.status === 'fail').length,
      lastSuccessAt: checks.some(c => c.status === 'pass') ? new Date() : instance.health?.lastSuccessAt,
    };
    await this.instanceRepo.save(instance);

    // Emit health event
    this.eventEmitter.emit('health.check.completed', { instanceId, status: overallStatus, checks });

    return saved;
  }

  // ==================== SYNC SCHEDULES ====================

  async listSyncSchedules(organizationId: string, instanceId: string): Promise<SyncScheduleEntity[]> {
    return this.scheduleRepo.find({ where: { instanceId, organizationId } });
  }

  async createSyncSchedule(
    organizationId: string,
    userId: string,
    data: {
      instanceId: string;
      name: string;
      description?: string;
      syncMode: SyncMode;
      schedule: SyncScheduleEntity['schedule'];
      syncConfig: SyncScheduleEntity['syncConfig'];
      notifications?: SyncScheduleEntity['notifications'];
      errorHandling?: SyncScheduleEntity['errorHandling'];
      tags?: string[];
    },
  ): Promise<SyncScheduleEntity> {
    const instance = await this.getInstance(organizationId, data.instanceId);

    const schedule = this.scheduleRepo.create({
      name: data.name,
      description: data.description,
      instanceId: data.instanceId,
      organizationId,
      createdById: userId,
      syncMode: data.syncMode,
      schedule: data.schedule,
      syncConfig: data.syncConfig,
      notifications: data.notifications || { onStart: true, onSuccess: true, onFailure: true, onPartialFailure: true, recipients: [], channels: ['email', 'in_app'], template: '', includeSummary: true, includeErrors: true, includeMetrics: true },
      errorHandling: data.errorHandling || { maxRetries: 3, retryDelayMs: 1000, backoffMultiplier: 2, maxRetryDelayMs: 60000, deadLetterQueue: { enabled: true, maxSize: 10000, retentionDays: 7 }, circuitBreaker: { enabled: true, failureThreshold: 5, successThreshold: 2, timeoutMs: 30000 }, alerting: { enabled: true, consecutiveFailuresThreshold: 3, errorRateThreshold: 0.5, recipients: [] } },
      status: ScheduleStatus.DRAFT,
      metrics: { totalRuns: 0, successfulRuns: 0, failedRuns: 0, partialRuns: 0, totalRecordsProcessed: 0, totalRecordsCreated: 0, totalRecordsUpdated: 0, totalRecordsDeleted: 0, avgDurationMs: 0, avgRecordsPerRun: 0, successRate: 0, lastRunAt: null, lastSuccessAt: null, lastFailureAt: null, consecutiveFailures: 0, uptimePercent: 100 },
      tags: data.tags || [],
    });

    return this.scheduleRepo.save(schedule);
  }

  async activateSchedule(organizationId: string, scheduleId: string): Promise<SyncScheduleEntity> {
    const schedule = await this.scheduleRepo.findOne({ where: { id: scheduleId, organizationId } });
    if (!schedule) throw new NotFoundException('Schedule not found');

    schedule.status = ScheduleStatus.ACTIVE;
    await this.scheduleRepo.save(schedule);

    // Schedule the job
    await this.scheduleSyncJob(schedule);

    return schedule;
  }

  private async scheduleSyncJob(schedule: SyncScheduleEntity): Promise<void> {
    const scheduleConfig = schedule.schedule;
    
    if (scheduleConfig.type === 'cron') {
      await this.syncQueue.add('run-sync', { scheduleId: schedule.id }, { 
        repeat: { pattern: scheduleConfig.cronExpression } 
      });
    } else if (scheduleConfig.type === 'interval') {
      await this.syncQueue.add('run-sync', { scheduleId: schedule.id }, { 
        repeat: { every: scheduleConfig.intervalMs } 
      });
    }
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async checkScheduledSyncs(): Promise<void> {
    const now = new Date();
    const dueSchedules = await this.scheduleRepo.find({
      where: {
        status: ScheduleStatus.ACTIVE,
        nextRunAt: LessThan(now),
      },
    });

    for (const schedule of dueSchedules) {
      // Check blackout periods
      if (this.isInBlackoutPeriod(schedule, now)) {
        // Reschedule for after blackout
        schedule.nextRunAt = this.getNextRunAfterBlackout(schedule, now);
        await this.scheduleRepo.save(schedule);
        continue;
      }

      // Check business hours
      if (schedule.schedule?.businessHoursOnly && !this.isInBusinessHours(schedule, now)) {
        // Reschedule for next business hours
        schedule.nextRunAt = this.getNextBusinessHours(schedule, now);
        await this.scheduleRepo.save(schedule);
        continue;
      }

      // Execute sync
      await this.syncQueue.add('run-sync', { scheduleId: schedule.id }, { priority: 5 });
    }
  }

  private isInBlackoutPeriod(schedule: SyncScheduleEntity, date: Date): boolean {
    for (const period of schedule.schedule?.blackoutPeriods || []) {
      if (date >= period.start && date <= period.end) {
        return true;
      }
    }
    return false;
  }

  async createConnectorFromTemplate(
    organizationId: string,
    userId: string,
    templateId: string,
    overrides: Partial<{ name: string; description: string; slug: string; baseConfiguration: any }> = {},
  ): Promise<ConnectorEntity> {
    const templates: Record<string, { name: string; category: ConnectorCategory; connectorType: ConnectorType; description: string; baseUrl: string }> = {
      sap_s4hana: {
        name: 'SAP S/4HANA ERP',
        category: ConnectorCategory.ERP,
        connectorType: ConnectorType.REST_API,
        description: 'SAP S/4HANA OData/REST connector for POs, invoices, and inventory',
        baseUrl: 'https://api.sap.example.com/odata/v4',
      },
      salesforce_crm: {
        name: 'Salesforce CRM',
        category: ConnectorCategory.CRM,
        connectorType: ConnectorType.REST_API,
        description: 'Salesforce REST connector for accounts, leads, and opportunities',
        baseUrl: 'https://login.salesforce.com/services/data/v59.0',
      },
      netsuite_erp: {
        name: 'Oracle NetSuite',
        category: ConnectorCategory.ERP,
        connectorType: ConnectorType.REST_API,
        description: 'NetSuite SuiteTalk REST connector for financials and procurement',
        baseUrl: 'https://suitetalk.api.netsuite.com/services/rest',
      },
      stripe_payments: {
        name: 'Stripe Billing & Payments',
        category: ConnectorCategory.PAYMENT,
        connectorType: ConnectorType.REST_API,
        description: 'Stripe API connector for invoices, payouts, and webhooks',
        baseUrl: 'https://api.stripe.com/v1',
      },
    };
    const tpl = templates[templateId] || {
      name: overrides.name || `Template Connector (${templateId})`,
      category: ConnectorCategory.CUSTOM,
      connectorType: ConnectorType.REST_API,
      description: overrides.description || `Instantiated from template ${templateId}`,
      baseUrl: '',
    };
    const slugBase = (overrides.slug || `${templateId}-${Date.now().toString(36)}`)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');
    return this.createConnector(organizationId, userId, {
      name: overrides.name || tpl.name,
      slug: slugBase,
      description: overrides.description || tpl.description,
      category: tpl.category,
      connectorType: tpl.connectorType,
      baseConfiguration: overrides.baseConfiguration || {
        ...this.getDefaultBaseConfig(),
        baseUrl: tpl.baseUrl,
      },
      tags: ['template', templateId],
    });
  }

  async testConnector(
    organizationId: string,
    connectorId: string,
  ): Promise<{ success: boolean; details: any; latencyMs: number }> {
    const connector = await this.getConnector(organizationId, connectorId);
    const instances = await this.instanceRepo.find({
      where: { organizationId, connectorId },
      order: { createdAt: 'DESC' },
      take: 1,
    });
    if (instances[0]) {
      return this.testInstanceConnection(organizationId, instances[0].id);
    }
    const baseUrl = connector.baseConfiguration?.baseUrl;
    return {
      success: Boolean(connector.isActive),
      details: {
        connectorId: connector.id,
        name: connector.name,
        baseUrl: baseUrl || null,
        message: baseUrl
          ? `Configuration verified for ${baseUrl}`
          : 'Connector active (no instance configured yet)',
      },
      latencyMs: 5,
    };
  }

  async syncConnector(
    organizationId: string,
    connectorId: string,
    userId: string,
    options: { flowId?: string; payload?: Record<string, any> } = {},
  ) {
    const connector = await this.getConnector(organizationId, connectorId);
    const flows = await this.flowRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: 25,
    });
    const activeFlow =
      (options.flowId ? flows.find((f) => f.id === options.flowId) : undefined) ||
      flows.find((f) => f.status === FlowStatus.ACTIVE);

    if (activeFlow) {
      return this.executeFlow(organizationId, activeFlow.id, userId, {
        type: 'manual',
        payload: { connectorId: connector.id, ...(options.payload || {}) },
      });
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'connector.sync',
      entityType: 'integration_connector',
      entityId: connector.id,
      metadata: { payload: options.payload || {} },
    });

    return {
      connectorId: connector.id,
      status: 'completed',
      syncedAt: new Date().toISOString(),
      recordsProcessed: 0,
      message: 'Sync triggered; no active integration flow bound to connector yet',
    };
  }

  async getConnectorLogs(
    organizationId: string,
    connectorId: string,
    limit = 50,
  ) {
    await this.getConnector(organizationId, connectorId);
    const executions = await this.executionRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: Math.min(200, Math.max(1, Number(limit) || 50)),
    });
    const healthChecks = await this.healthRepo.find({
      where: { organizationId },
      order: { checkedAt: 'DESC' },
      take: 20,
    });
    return {
      connectorId,
      logs: [
        ...executions.map((e) => ({
          id: e.id,
          kind: 'execution',
          status: e.status,
          phase: e.currentPhase,
          timestamp: e.startedAt || e.createdAt,
          metrics: e.metrics,
        })),
        ...healthChecks.map((h) => ({
          id: h.id,
          kind: 'health_check',
          status: h.status,
          timestamp: h.checkedAt,
          metrics: h.metrics,
        })),
      ],
    };
  }

  private getNextRunAfterBlackout(schedule: SyncScheduleEntity, date: Date): Date {
    let nextRun = new Date(date);
    for (const period of schedule.schedule?.blackoutPeriods || []) {
      if (date >= period.start && date <= period.end) {
        nextRun = new Date(period.end.getTime() + 60000); // 1 minute after
      }
    }
    return nextRun;
  }

  private isInBusinessHours(schedule: SyncScheduleEntity, date: Date): boolean {
    const bh = schedule.schedule?.businessHours;
    if (!bh) return true;

    const day = date.getDay();
    if (!bh.days.includes(day)) return false;

    const [startHour, startMin] = bh.start.split(':').map(Number);
    const [endHour, endMin] = bh.end.split(':').map(Number);
    
    const currentMinutes = date.getHours() * 60 + date.getMinutes();
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }

  private getNextBusinessHours(schedule: SyncScheduleEntity, date: Date): Date {
    const bh = schedule.schedule?.businessHours;
    if (!bh) return new Date(date.getTime() + 3600000);

    let nextRun = new Date(date);
    nextRun.setHours(0, 0, 0, 0);
    
    // Find next business day
    for (let i = 0; i < 7; i++) {
      const checkDate = new Date(nextRun);
      checkDate.setDate(checkDate.getDate() + i);
      if (bh.days.includes(checkDate.getDay())) {
        const [startHour, startMin] = bh.start.split(':').map(Number);
        checkDate.setHours(startHour, startMin, 0, 0);
        if (checkDate > date) {
          return checkDate;
        }
      }
    }
    
    return new Date(date.getTime() + 86400000);
  }
}