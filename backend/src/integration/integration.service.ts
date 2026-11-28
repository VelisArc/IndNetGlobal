import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { IntegrationEntity, IntegrationStatus, IntegrationCategory } from './entities/integration.entity';
import { ConnectorEntity, ConnectorType, ConnectorStatus, AuthType } from './entities/connector.entity';
import { WebhookEntity, WebhookEvent, WebhookStatus } from './entities/webhook.entity';
import { WebhookEventEntity, WebhookEventStatus } from './entities/webhook-event.entity';
import { ApiEndpointEntity, HttpMethod, EndpointType } from './entities/api-endpoint.entity';
import { TransformationEntity, TransformationType, TransformationDirection } from './entities/transformation.entity';
import { CredentialEntity, CredentialType, CredentialStatus } from './entities/credential.entity';
import { SyncJobEntity, SyncJobStatus, SyncDirection, SyncMode } from './entities/sync-job.entity';
import { IntegrationLogEntity, IntegrationLogLevel, IntegrationLogCategory } from './entities/integration-log.entity';
import { ConnectorService } from './services/connector.service';
import { WebhookService } from './services/webhook.service';
import { ApiGatewayService } from './services/api-gateway.service';
import { TransformationService } from './services/transformation.service';
import { CredentialService } from './services/credential.service';
import { SyncService } from './services/sync.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

interface CreateIntegrationDto {
  organization_id: string;
  name: string;
  description?: string;
  category?: IntegrationCategory;
  connector_id?: string;
  configuration?: Record<string, any>;
  field_mappings?: Record<string, any>;
  sync_settings?: Record<string, any>;
  error_handling?: Record<string, any>;
}

interface UpdateIntegrationDto {
  name?: string;
  description?: string;
  category?: IntegrationCategory;
  configuration?: Record<string, any>;
  field_mappings?: Record<string, any>;
  sync_settings?: Record<string, any>;
  error_handling?: Record<string, any>;
  status?: IntegrationStatus;
}

interface CreateConnectorDto {
  organization_id?: string;
  name: string;
  slug: string;
  version: string;
  description?: string;
  type?: ConnectorType;
  base_config?: Record<string, any>;
  auth_type?: AuthType;
  auth_config?: Record<string, any>;
  endpoints?: Record<string, any>;
  schemas?: Record<string, any>;
  rate_limits?: Record<string, any>;
  retry_policy?: Record<string, any>;
  is_official?: boolean;
  is_custom?: boolean;
}

interface CreateWebhookDto {
  organization_id: string;
  integration_id?: string;
  url: string;
  name: string;
  description?: string;
  events?: WebhookEvent[];
  headers?: Record<string, string>;
  filters?: Record<string, any>;
  retry_policy?: Record<string, any>;
  verify_ssl?: boolean;
  timeout_seconds?: number;
}

interface CreateCredentialDto {
  organization_id: string;
  name: string;
  description?: string;
  type: CredentialType;
  data: Record<string, any>;
  expires_at?: Date;
}

interface CreateSyncJobDto {
  integration_id: string;
  triggered_by?: string;
  direction?: SyncDirection;
  mode?: SyncMode;
  filters?: Record<string, any>;
  field_selection?: Record<string, any>;
  scheduled_at?: Date;
}

@Injectable()
export class IntegrationService {
  private readonly logger = new Logger(IntegrationService.name);

  constructor(
    @InjectRepository(IntegrationEntity)
    private readonly integrationRepo: Repository<IntegrationEntity>,
    @InjectRepository(ConnectorEntity)
    private readonly connectorRepo: Repository<ConnectorEntity>,
    @InjectRepository(WebhookEntity)
    private readonly webhookRepo: Repository<WebhookEntity>,
    @InjectRepository(WebhookEventEntity)
    private readonly webhookEventRepo: Repository<WebhookEventEntity>,
    @InjectRepository(ApiEndpointEntity)
    private readonly apiEndpointRepo: Repository<ApiEndpointEntity>,
    @InjectRepository(TransformationEntity)
    private readonly transformationRepo: Repository<TransformationEntity>,
    @InjectRepository(CredentialEntity)
    private readonly credentialRepo: Repository<CredentialEntity>,
    @InjectRepository(SyncJobEntity)
    private readonly syncJobRepo: Repository<SyncJobEntity>,
    @InjectRepository(IntegrationLogEntity)
    private readonly logRepo: Repository<IntegrationLogEntity>,
    private readonly connectorService: ConnectorService,
    private readonly webhookService: WebhookService,
    private readonly apiGateway: ApiGatewayService,
    private readonly transformationService: TransformationService,
    private readonly credentialService: CredentialService,
    @Inject(forwardRef(() => SyncService))
    private readonly syncService: SyncService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Integration Management
  // ============================================================

  async createIntegration(dto: CreateIntegrationDto, actorId?: string): Promise<IntegrationEntity> {
    const integration = this.integrationRepo.create({
      ...dto,
      category: dto.category || IntegrationCategory.CUSTOM,
      status: IntegrationStatus.DRAFT,
      configuration: dto.configuration || {},
      field_mappings: dto.field_mappings || {},
      sync_settings: dto.sync_settings || {},
      error_handling: dto.error_handling || {},
    });

    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_user_id: actorId,
      action: 'integration.create',
      resource_type: 'integration',
      resource_id: saved.id,
      metadata: { name: saved.name, category: saved.category },
    });

    return saved;
  }

  async getIntegration(organizationId: string, id: string): Promise<IntegrationEntity> {
    const integration = await this.integrationRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['connectors', 'webhooks', 'api_endpoints', 'sync_jobs'],
    });
    if (!integration) throw new NotFoundException('Integration not found');
    return integration;
  }

  async listIntegrations(
    organizationId: string,
    filters?: {
      status?: IntegrationStatus;
      category?: IntegrationCategory;
      connector_id?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: IntegrationEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category;
    if (filters?.connector_id) where.connector_id = filters.connector_id;

    const [items, total] = await this.integrationRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async updateIntegration(
    organizationId: string,
    id: string,
    dto: UpdateIntegrationDto,
    actorId?: string,
  ): Promise<IntegrationEntity> {
    const integration = await this.getIntegration(organizationId, id);

    const allowedFields: Array<keyof IntegrationEntity> = [
      'name',
      'description',
      'category',
      'configuration',
      'field_mappings',
      'sync_settings',
      'error_handling',
      'status',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (integration as any)[key] = dto[key];
    }

    integration.updated_at = new Date();
    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration.update',
      resource_type: 'integration',
      resource_id: id,
      metadata: { ...dto },
    });

    return saved;
  }

  async deleteIntegration(organizationId: string, id: string, actorId?: string): Promise<void> {
    const integration = await this.getIntegration(organizationId, id);

    // Cancel any running sync jobs
    await this.syncJobRepo.update(
      { integration_id: id, status: In([SyncJobStatus.PENDING, SyncJobStatus.RUNNING]) },
      { status: SyncJobStatus.CANCELLED },
    );

    await this.integrationRepo.remove(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration.delete',
      resource_type: 'integration',
      resource_id: id,
    });
  }

  async activateIntegration(organizationId: string, id: string, actorId?: string): Promise<IntegrationEntity> {
    return this.updateIntegration(organizationId, id, { status: IntegrationStatus.ACTIVE }, actorId);
  }

  async pauseIntegration(organizationId: string, id: string, actorId?: string): Promise<IntegrationEntity> {
    return this.updateIntegration(organizationId, id, { status: IntegrationStatus.PAUSED }, actorId);
  }

  // ============================================================
  // Connector Management
  // ============================================================

  async createConnector(dto: CreateConnectorDto, actorId?: string): Promise<ConnectorEntity> {
    const connector = this.connectorRepo.create({
      ...dto,
      type: dto.type || ConnectorType.REST,
      auth_type: dto.auth_type || AuthType.NONE,
      base_config: dto.base_config || {},
      auth_config: dto.auth_config || {},
      endpoints: dto.endpoints || {},
      schemas: dto.schemas || {},
      rate_limits: dto.rate_limits || {},
      retry_policy: dto.retry_policy || {},
      status: ConnectorStatus.ACTIVE,
      is_official: dto.is_official || false,
      is_custom: dto.is_custom || false,
      created_by: actorId,
    });

    return this.connectorRepo.save(connector);
  }

  async getConnector(id: string): Promise<ConnectorEntity> {
    const connector = await this.connectorRepo.findOne({ where: { id } });
    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }

  async listConnectors(
    organizationId?: string,
    filters?: {
      type?: ConnectorType;
      status?: ConnectorStatus;
      is_official?: boolean;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: ConnectorEntity[]; total: number }> {
    const where: any = {};
    if (organizationId) where.organization_id = organizationId;
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;
    if (filters?.is_official !== undefined) where.is_official = filters.is_official;

    const [items, total] = await this.connectorRepo.findAndCount({
      where,
      order: { is_official: 'DESC', install_count: 'DESC', name: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async installConnector(
    organizationId: string,
    connectorId: string,
    actorId?: string,
    configuration?: Record<string, any>,
  ): Promise<IntegrationEntity> {
    const connector = await this.getConnector(connectorId);

    const integration = await this.createIntegration(
      {
        organization_id: organizationId,
        name: connector.name,
        description: connector.description,
        category: IntegrationCategory.CUSTOM,
        connector_id: connectorId,
        configuration: configuration || connector.base_config,
      },
      actorId,
    );

    // Increment install count
    await this.connectorRepo.update(connectorId, { install_count: connector.install_count + 1 });

    return integration;
  }

  // ============================================================
  // Webhook Management
  // ============================================================

  async createWebhook(dto: CreateWebhookDto, actorId?: string): Promise<WebhookEntity> {
    const webhook = this.webhookRepo.create({
      ...dto,
      events: dto.events || [],
      headers: dto.headers || {},
      filters: dto.filters || {},
      retry_policy: dto.retry_policy || {},
      status: WebhookStatus.ACTIVE,
      verify_ssl: dto.verify_ssl ?? true,
      timeout_seconds: dto.timeout_seconds || 30,
      created_by: actorId,
    });

    return this.webhookRepo.save(webhook);
  }

  async getWebhook(organizationId: string, id: string): Promise<WebhookEntity> {
    const webhook = await this.webhookRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!webhook) throw new NotFoundException('Webhook not found');
    return webhook;
  }

  async listWebhooks(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: WebhookEntity[]; total: number }> {
    const [items, total] = await this.webhookRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async updateWebhook(
    organizationId: string,
    id: string,
    dto: Partial<CreateWebhookDto>,
  ): Promise<WebhookEntity> {
    const webhook = await this.getWebhook(organizationId, id);

    const allowedFields: Array<keyof WebhookEntity> = [
      'name',
      'description',
      'url',
      'events',
      'headers',
      'filters',
      'retry_policy',
      'status',
      'verify_ssl',
      'timeout_seconds',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (webhook as any)[key] = dto[key];
    }

    return this.webhookRepo.save(webhook);
  }

  async deleteWebhook(organizationId: string, id: string): Promise<void> {
    const webhook = await this.getWebhook(organizationId, id);
    await this.webhookRepo.remove(webhook);
  }

  async triggerWebhook(
    organizationId: string,
    webhookId: string,
    eventType: WebhookEvent,
    payload: Record<string, any>,
  ): Promise<WebhookEventEntity> {
    const webhook = await this.getWebhook(organizationId, webhookId);

    if (!webhook.events.includes(eventType)) {
      throw new BadRequestException(`Webhook does not subscribe to event: ${eventType}`);
    }

    // Check filters
    if (!this.webhookService.matchesFilters(payload, webhook.filters)) {
      return null; // Filtered out
    }

    // Create webhook event
    const event = this.webhookEventRepo.create({
      webhook_id: webhookId,
      event_type: eventType,
      payload,
      headers: webhook.headers,
      status: WebhookEventStatus.PENDING,
      max_attempts: webhook.retry_policy?.max_attempts || 3,
    });

    const saved = await this.webhookEventRepo.save(event);

    // Queue for delivery
    this.webhookService.queueDelivery(saved);

    return saved;
  }

  // ============================================================
  // API Endpoint Management
  // ============================================================

  async createApiEndpoint(
    organizationId: string,
    dto: Partial<ApiEndpointEntity>,
    actorId?: string,
  ): Promise<ApiEndpointEntity> {
    const endpoint = this.apiEndpointRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by: actorId,
      is_active: true,
    });

    return this.apiEndpointRepo.save(endpoint);
  }

  async getApiEndpoint(organizationId: string, id: string): Promise<ApiEndpointEntity> {
    const endpoint = await this.apiEndpointRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!endpoint) throw new NotFoundException('API endpoint not found');
    return endpoint;
  }

  async listApiEndpoints(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEndpointEntity[]; total: number }> {
    const [items, total] = await this.apiEndpointRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  // ============================================================
  // Transformation Management
  // ============================================================

  async createTransformation(
    organizationId: string,
    dto: Partial<TransformationEntity>,
    actorId?: string,
  ): Promise<TransformationEntity> {
    const transformation = this.transformationRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by: actorId,
      is_active: true,
    });

    return this.transformationRepo.save(transformation);
  }

  async getTransformation(organizationId: string, id: string): Promise<TransformationEntity> {
    const transformation = await this.transformationRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!transformation) throw new NotFoundException('Transformation not found');
    return transformation;
  }

  async listTransformations(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: TransformationEntity[]; total: number }> {
    const [items, total] = await this.transformationRepo.findAndCount({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'DESC', created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  // ============================================================
  // Credential Management
  // ============================================================

  async createCredential(dto: CreateCredentialDto, actorId?: string): Promise<CredentialEntity> {
    const encrypted = await this.credentialService.encrypt(dto.data);

    const credential = this.credentialRepo.create({
      ...dto,
      encrypted_data: encrypted,
      status: CredentialStatus.ACTIVE,
      created_by: actorId,
    });

    return this.credentialRepo.save(credential);
  }

  async getCredential(organizationId: string, id: string): Promise<CredentialEntity> {
    const credential = await this.credentialRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!credential) throw new NotFoundException('Credential not found');
    return credential;
  }

  async listCredentials(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: CredentialEntity[]; total: number }> {
    const [items, total] = await this.credentialRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async getDecryptedCredential(organizationId: string, id: string): Promise<Record<string, any>> {
    const credential = await this.getCredential(organizationId, id);
    return this.credentialService.decrypt(credential.encrypted_data);
  }

  async rotateCredential(organizationId: string, id: string, newData: Record<string, any>, actorId?: string): Promise<CredentialEntity> {
    const oldCredential = await this.getCredential(organizationId, id);
    const encrypted = await this.credentialService.encrypt(newData);

    // Create new credential
    const newCredential = this.credentialRepo.create({
      organization_id: organizationId,
      name: oldCredential.name,
      description: oldCredential.description,
      type: oldCredential.type,
      encrypted_data: encrypted,
      status: CredentialStatus.ACTIVE,
      created_by: actorId,
      rotated_from: oldCredential.id,
    });

    const saved = await this.credentialRepo.save(newCredential);

    // Revoke old credential
    oldCredential.status = CredentialStatus.REVOKED;
    await this.credentialRepo.save(oldCredential);

    return saved;
  }

  // ============================================================
  // Sync Job Management
  // ============================================================

  async createSyncJob(dto: CreateSyncJobDto, actorId?: string): Promise<SyncJobEntity> {
    const integration = await this.integrationRepo.findOne({ where: { id: dto.integration_id } });
    if (!integration) throw new NotFoundException('Integration not found');

    const syncJob = this.syncJobRepo.create({
      ...dto,
      integration_id: dto.integration_id,
      direction: dto.direction || SyncDirection.BIDIRECTIONAL,
      mode: dto.mode || SyncMode.INCREMENTAL,
      filters: dto.filters || {},
      field_selection: dto.field_selection || {},
      status: SyncJobStatus.PENDING,
      triggered_by: actorId,
    });

    const saved = await this.syncJobRepo.save(syncJob);

    // If scheduled for now, queue immediately
    if (!dto.scheduled_at || dto.scheduled_at <= new Date()) {
      this.syncService.queueSync(saved);
    }

    return saved;
  }

  async getSyncJob(organizationId: string, id: string): Promise<SyncJobEntity> {
    const syncJob = await this.syncJobRepo
      .createQueryBuilder('job')
      .innerJoin('job.integration', 'integration')
      .where('job.id = :id', { id })
      .andWhere('integration.organization_id = :orgId', { orgId: organizationId })
      .getOne();

    if (!syncJob) throw new NotFoundException('Sync job not found');
    return syncJob;
  }

  async listSyncJobs(
    organizationId: string,
    integrationId?: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: SyncJobEntity[]; total: number }> {
    const query = this.syncJobRepo
      .createQueryBuilder('job')
      .innerJoin('job.integration', 'integration')
      .where('integration.organization_id = :orgId', { orgId: organizationId });

    if (integrationId) {
      query.andWhere('job.integration_id = :integrationId', { integrationId });
    }

    const [items, total] = await query
      .orderBy('job.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total };
  }

  async triggerSync(organizationId: string, integrationId: string, actorId?: string): Promise<SyncJobEntity> {
    return this.createSyncJob(
      { integration_id: integrationId, triggered_by: actorId },
      actorId,
    );
  }

  // ============================================================
  // Logging
  // ============================================================

  async log(
    integrationId: string,
    level: IntegrationLogLevel,
    category: IntegrationLogCategory,
    message: string,
    context?: Record<string, any>,
    syncJobId?: string,
    webhookId?: string,
  ): Promise<void> {
    const log = this.logRepo.create({
      integration_id: integrationId,
      sync_job_id: syncJobId,
      webhook_id: webhookId,
      level,
      category,
      message,
      context: context || {},
    });
    await this.logRepo.save(log);
  }

  async getLogs(
    integrationId: string,
    filters?: {
      sync_job_id?: string;
      webhook_id?: string;
      level?: IntegrationLogLevel;
      category?: IntegrationLogCategory;
    },
    page = 1,
    limit = 100,
  ): Promise<{ items: IntegrationLogEntity[]; total: number }> {
    const where: any = { integration_id: integrationId };
    if (filters?.sync_job_id) where.sync_job_id = filters.sync_job_id;
    if (filters?.webhook_id) where.webhook_id = filters.webhook_id;
    if (filters?.level) where.level = filters.level;
    if (filters?.category) where.category = filters.category;

    const [items, total] = await this.logRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }
}
