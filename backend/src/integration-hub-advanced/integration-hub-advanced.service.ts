import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { Integration } from './entities/integration.entity';
import { Connector } from './entities/connector.entity';
import { SyncJob } from './entities/sync-job.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { ConnectorRegistryService } from './services/connector-registry.service';
import { ConnectionManagerService } from './services/connection-manager.service';
import { DataTransformationService } from './services/data-transformation.service';
import { SyncOrchestrationService } from './services/sync-orchestration.service';
import { WebhookManagerService } from './services/webhook-manager.service';
import { RateLimitService } from './services/rate-limit.service';
import { ConnectorHealthService } from './services/connector-health.service';
import { IntegrationMarketplaceService } from './services/integration-marketplace.service';

export type IntegrationSyncType = 'full' | 'incremental' | 'realtime' | 'manual';

export interface IntegrationSummary {
  integrationId: string;
  name: string;
  connectorId: string;
  status: string;
  lastSyncAt: Date;
  syncCount: number;
  errorCount: number;
}

export interface IntegrationHubDashboard {
  tenantId: string;
  generatedAt: string;
  integrations: {
    total: number;
    active: number;
    error: number;
    recent: IntegrationSummary[];
  };
  connectors: {
    total: number;
    active: number;
  };
  connections: Record<string, number>;
  syncJobs: {
    total: number;
    running: number;
    completed: number;
    failed: number;
    successRate: number;
    recordsProcessed: number;
  };
  webhooks: {
    endpoints: number;
    deliveries: number;
    failures: number;
  };
  marketplace: {
    listings: number;
    averageRating: number;
  };
}

export interface TransformationOutcome {
  success: boolean;
  data: any;
  errors: Array<{
    field: string;
    message: string;
    code: string;
    severity: 'error' | 'warning';
    sourceValue: any;
  }>;
  warnings: Array<{
    field: string;
    message: string;
    code: string;
    sourceValue: any;
  }>;
  metadata: Record<string, any>;
}

/**
 * Facade service for the advanced integration hub. It wires the connector
 * registry, connection manager, transformation engine, sync orchestration,
 * webhook delivery, health checks and marketplace into a single tenant-scoped
 * API surface for integrations.
 */
@Injectable()
export class IntegrationHubAdvancedService {
  private readonly logger = new Logger(IntegrationHubAdvancedService.name);

  constructor(
    @InjectRepository(Integration)
    private readonly integrationRepo: Repository<Integration>,
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    @InjectRepository(SyncJob)
    private readonly syncJobRepo: Repository<SyncJob>,
    @InjectRepository(WebhookEndpoint)
    private readonly webhookEndpointRepo: Repository<WebhookEndpoint>,
    private readonly connectorRegistry: ConnectorRegistryService,
    private readonly connectionManager: ConnectionManagerService,
    private readonly dataTransformationService: DataTransformationService,
    private readonly syncOrchestration: SyncOrchestrationService,
    private readonly webhookManager: WebhookManagerService,
    private readonly rateLimitService: RateLimitService,
    private readonly connectorHealthService: ConnectorHealthService,
    private readonly marketplaceService: IntegrationMarketplaceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== INTEGRATION LIFECYCLE ====================

  async createIntegration(
    tenantId: string,
    userId: string,
    data: Partial<Integration> & { name: string; connectorId: string },
  ): Promise<Integration> {
    if (!data.name) {
      throw new BadRequestException('Integration name is required');
    }

    if (!data.connectorId) {
      throw new BadRequestException('connectorId is required');
    }

    const connector = await this.connectorRegistry.getConnector(data.connectorId);
    if (!connector) {
      throw new NotFoundException(`Connector ${data.connectorId} not found`);
    }

    const existing = await this.integrationRepo.findOne({
      where: { tenantId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Integration '${data.name}' already exists`);
    }

    const integration = this.integrationRepo.create({
      integrationId: crypto.randomUUID(),
      tenantId,
      connectorId: connector.connectorId,
      name: data.name,
      description: data.description,
      configuration: data.configuration || {},
      fieldMappings: data.fieldMappings || {},
      syncSchedule: data.syncSchedule,
      filters: data.filters,
      status: 'active',
      isActive: true,
    });

    const saved = await this.integrationRepo.save(integration);

    await this.eventEmitter.emitAsync('integration.created', {
      integrationId: saved.integrationId,
      tenantId,
      connectorId: saved.connectorId,
      userId,
      timestamp: new Date(),
    });

    this.logger.log(`Integration created: ${saved.integrationId} (${saved.name})`);

    return saved;
  }

  async getIntegrations(
    tenantId: string,
    filters: { connectorId?: string; status?: string; search?: string } = {},
  ): Promise<Integration[]> {
    const query = this.integrationRepo
      .createQueryBuilder('integration')
      .where('integration.tenantId = :tenantId', { tenantId })
      .andWhere('integration.isActive = :isActive', { isActive: true });

    if (filters.connectorId) {
      query.andWhere('integration.connectorId = :connectorId', {
        connectorId: filters.connectorId,
      });
    }

    if (filters.status) {
      query.andWhere('integration.status = :status', { status: filters.status });
    }

    if (filters.search) {
      query.andWhere(
        '(integration.name ILIKE :search OR integration.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    return query.orderBy('integration.createdAt', 'DESC').getMany();
  }

  async getIntegration(tenantId: string, integrationId: string): Promise<Integration> {
    const integration = await this.integrationRepo.findOne({
      where: { integrationId, tenantId },
    });

    if (!integration) {
      throw new NotFoundException(`Integration ${integrationId} not found`);
    }

    return integration;
  }

  async updateIntegration(
    tenantId: string,
    integrationId: string,
    userId: string,
    updates: Partial<Integration>,
  ): Promise<Integration> {
    const integration = await this.getIntegration(tenantId, integrationId);

    Object.assign(integration, updates);
    const saved = await this.integrationRepo.save(integration);

    await this.eventEmitter.emitAsync('integration.updated', {
      integrationId,
      tenantId,
      userId,
      changes: Object.keys(updates),
      timestamp: new Date(),
    });

    return saved;
  }

  async deleteIntegration(tenantId: string, integrationId: string, userId: string): Promise<void> {
    const integration = await this.getIntegration(tenantId, integrationId);

    integration.isActive = false;
    integration.status = 'inactive';
    await this.integrationRepo.save(integration);

    await this.eventEmitter.emitAsync('integration.deleted', {
      integrationId,
      tenantId,
      userId,
      timestamp: new Date(),
    });

    this.logger.log(`Integration deactivated: ${integrationId}`);
  }

  // ==================== CATALOG SURFACE ====================

  async listConnectors(filters: {
    category?: string;
    subCategory?: string;
    search?: string;
    tags?: string[];
  } = {}): Promise<Connector[]> {
    return this.connectorRegistry.getConnectors(filters);
  }

  async getConnector(connectorId: string): Promise<Connector> {
    const connector = await this.connectorRegistry.getConnector(connectorId);
    if (!connector) {
      throw new NotFoundException(`Connector ${connectorId} not found`);
    }
    return connector;
  }

  async getConnectorCategories(): Promise<string[]> {
    return this.connectorRegistry.getCategories();
  }

  // ==================== CONNECTIONS ====================

  async createConnection(
    tenantId: string,
    userId: string,
    data: { connectorId: string; name: string; credentials: Record<string, any>; configuration?: Record<string, any> },
  ) {
    const connection = await this.connectionManager.createConnection(
      tenantId,
      data.connectorId,
      data.name,
      data.credentials,
      data.configuration,
    );

    await this.eventEmitter.emitAsync('integration.connection.created', {
      connectionId: connection.connectionId,
      tenantId,
      connectorId: connection.connectorId,
      userId,
      status: connection.status,
      timestamp: new Date(),
    });

    return connection;
  }

  async getConnections(
    tenantId: string,
    filters: { connectorId?: string; status?: string } = {},
  ) {
    return this.connectionManager.getConnections(tenantId, filters);
  }

  async testConnection(connectionId: string) {
    const connection = await this.connectionManager.getConnection(connectionId);
    if (!connection) {
      throw new NotFoundException(`Connection ${connectionId} not found`);
    }

    return this.connectionManager.testConnection(connection);
  }

  // ==================== SYNCHRONIZATION ====================

  async triggerSync(
    tenantId: string,
    userId: string,
    integrationId: string,
    type: IntegrationSyncType = 'manual',
  ): Promise<SyncJob> {
    const integration = await this.getIntegration(tenantId, integrationId);

    if (integration.status !== 'active') {
      throw new BadRequestException(`Integration ${integrationId} is not active`);
    }

    const job = await this.syncOrchestration.scheduleSync({
      integrationId: integration.integrationId,
      type,
      filters: integration.filters || undefined,
      parameters: { triggeredBy: userId },
    });

    await this.eventEmitter.emitAsync('integration.sync.scheduled', {
      integrationId,
      tenantId,
      userId,
      jobId: job.jobId,
      type,
      timestamp: new Date(),
    });

    return job;
  }

  async getSyncJobs(tenantId: string, integrationId?: string) {
    if (integrationId) {
      await this.getIntegration(tenantId, integrationId);
    }

    return this.syncOrchestration.getJobs(tenantId, { integrationId });
  }

  async getSyncStats(tenantId: string) {
    return this.syncOrchestration.getSyncStats(tenantId);
  }

  async getConnectorHealthSummary() {
    return this.connectorHealthService.getHealthSummary();
  }

  async checkConnectorHealth(connectorId: string) {
    return this.connectorHealthService.checkConnectorHealth(connectorId);
  }

  // ==================== DATA MAPPING & TRANSFORMATION ====================

  async createDataMapping(
    tenantId: string,
    integrationId: string,
    mapping: { sourceEntity: string; targetEntity: string; fieldMappings: Record<string, any>; transformations?: any },
  ) {
    await this.getIntegration(tenantId, integrationId);

    return this.dataTransformationService.createMapping({
      mappingId: crypto.randomUUID(),
      tenantId,
      integrationId,
      sourceEntity: mapping.sourceEntity,
      targetEntity: mapping.targetEntity,
      fieldMappings: mapping.fieldMappings,
      transformations: mapping.transformations,
      isActive: true,
      version: 1,
    });
  }

  async getDataMappings(tenantId: string, integrationId: string) {
    await this.getIntegration(tenantId, integrationId);
    return this.dataTransformationService.getMappings(integrationId);
  }

  async previewTransformation(
    tenantId: string,
    integrationId: string,
    mappingId: string,
    sourceData: Record<string, any>,
  ): Promise<TransformationOutcome> {
    await this.getIntegration(tenantId, integrationId);

    const mapping = await this.dataTransformationService.getMapping(mappingId);
    if (!mapping) {
      throw new NotFoundException(`Data mapping ${mappingId} not found`);
    }

    if (mapping.integrationId !== integrationId) {
      throw new BadRequestException(
        `Mapping ${mappingId} does not belong to integration ${integrationId}`,
      );
    }

    return this.dataTransformationService.transform({
      tenantId,
      integrationId,
      sourceData,
      mapping,
    });
  }

  // ==================== WEBHOOKS ====================

  async registerWebhook(tenantId: string, endpoint: Partial<WebhookEndpoint>) {
    if (!endpoint.url) {
      throw new BadRequestException('Webhook url is required');
    }

    return this.webhookManager.registerEndpoint({
      ...endpoint,
      tenantId,
      name: endpoint.name || endpoint.url,
    });
  }

  async getWebhooks(tenantId: string) {
    return this.webhookManager.getEndpoints(tenantId);
  }

  async getWebhookDeliveryStats(tenantId: string) {
    return this.webhookManager.getDeliveryStats(tenantId);
  }

  // ==================== MARKETPLACE ====================

  async getMarketplaceListings(filters: { category?: string; search?: string } = {}) {
    return this.marketplaceService.getListings({
      category: filters.category,
      search: filters.search,
    });
  }

  async installMarketplaceListing(tenantId: string, listingId: string, userId?: string) {
    await this.marketplaceService.installConnector(tenantId, listingId, userId);
    return { installed: true, listingId, tenantId };
  }

  // ==================== DASHBOARD ====================

  async getDashboard(tenantId: string): Promise<IntegrationHubDashboard> {
    const [integrations, syncJobs, webhookEndpoints, connectors, marketplaceStats] =
      await Promise.all([
        this.getIntegrations(tenantId),
        this.syncOrchestration.getJobs(tenantId),
        this.webhookEndpointRepo.find({ where: { tenantId } }),
        this.connectorRepo.find({ where: { isActive: true } }),
        this.marketplaceService.getMarketplaceStats(),
      ]);

    const completedJobs = syncJobs.filter((job) => job.status === 'completed');
    const runningJobs = syncJobs.filter((job) => job.status === 'running');
    const failedJobs = syncJobs.filter((job) => job.status === 'failed');

    const activeIntegrations = integrations.filter(
      (integration) => integration.status === 'active',
    );

    return {
      tenantId,
      generatedAt: new Date().toISOString(),
      integrations: {
        total: integrations.length,
        active: activeIntegrations.length,
        error: integrations.filter((integration) => integration.errorCount > 0).length,
        recent: integrations.slice(0, 5).map((integration) => ({
          integrationId: integration.integrationId,
          name: integration.name,
          connectorId: integration.connectorId,
          status: integration.status,
          lastSyncAt: integration.lastSyncAt,
          syncCount: integration.syncCount,
          errorCount: integration.errorCount,
        })),
      },
      connectors: {
        total: connectors.length,
        active: connectors.filter((connector) => connector.isActive).length,
      },
      connections: await this.connectionManager.getConnectionStats(tenantId),
      syncJobs: {
        total: syncJobs.length,
        running: runningJobs.length,
        completed: completedJobs.length,
        failed: failedJobs.length,
        successRate: syncJobs.length > 0 ? completedJobs.length / syncJobs.length : 0,
        recordsProcessed: syncJobs.reduce((sum, job) => sum + job.recordsProcessed, 0),
      },
      webhooks: {
        endpoints: webhookEndpoints.length,
        deliveries: webhookEndpoints.reduce((sum, endpoint) => sum + endpoint.deliveryCount, 0),
        failures: webhookEndpoints.reduce((sum, endpoint) => sum + endpoint.failureCount, 0),
      },
      marketplace: {
        listings: marketplaceStats.totalListings,
        averageRating: marketplaceStats.averageRating,
      },
    };
  }

  // ==================== RATE LIMITING ====================

  async checkRateLimit(identifier: string, key: string) {
    return this.rateLimitService.checkLimit(identifier, key);
  }

  async getRateLimitStats() {
    return this.rateLimitService.getStats();
  }

  // ==================== BACKWARDS COMPATIBLE ALIASES ====================

  /** Alias kept for callers that treat the hub as the sync orchestrator. */
  async executeSync(jobId: string) {
    return this.syncOrchestration.executeSync(jobId);
  }

  /** Alias kept for callers that treat the hub as the webhook manager. */
  async handleWebhookEvent(event: {
    eventId: string;
    eventType: string;
    tenantId: string;
    connectorId?: string;
    payload: any;
    headers?: Record<string, string>;
  }) {
    await this.webhookManager.handleIncomingEvent({
      ...event,
      timestamp: new Date(),
    });
  }
}