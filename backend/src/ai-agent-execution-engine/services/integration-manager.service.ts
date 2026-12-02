import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';
import { AiAgentInstallation } from '../../ai-agent-marketplace/entities/ai-agent-installation.entity';

export interface Integration {
  id: string;
  organizationId: string;
  name: string;
  connectorType: string;
  config: Record<string, any>;
  status: 'active' | 'inactive' | 'error' | 'testing';
  webhookUrl?: string;
  eventTypes: string[];
  createdAt: Date;
  updatedAt: Date;
  lastSync?: Date;
  connectionStatus: {
    isConnected: boolean;
    lastCheck: Date;
    error?: string;
    latencyMs?: number;
    health?: string;
  };
  metrics: {
    totalSyncs: number;
    successfulSyncs: number;
    failedSyncs: number;
    avgLatencyMs: number;
    totalDataProcessed: number;
    lastError?: string;
  };
}

export interface Webhook {
  id: string;
  integrationId: string;
  event: string;
  callbackUrl: string;
  headers: Record<string, string>;
  isActive: boolean;
  createdAt: Date;
  triggeredCount: number;
  lastTriggered?: Date;
  lastError?: string;
}

@Injectable()
export class IntegrationManager {
  private readonly logger = new Logger(IntegrationManager.name);
  private readonly connectors = new Map<string, any>();

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(AiAgentInstallation)
    private readonly installationRepository: Repository<AiAgentInstallation>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  async createIntegration(
    organizationId: string,
    name: string,
    connectorType: string,
    config: Record<string, any>,
    webhookUrl?: string,
    eventTypes?: string[],
  ): Promise<Integration> {
    // Validate connector type exists
    if (!this.connectors.has(connectorType)) {
      throw new BadRequestException(`Unknown connector type: ${connectorType}`);
    }

    const integration: Integration = {
      id: uuidv4(),
      organizationId,
      name,
      connectorType,
      config,
      status: 'active',
      webhookUrl,
      eventTypes: eventTypes || [],
      createdAt: new Date(),
      updatedAt: new Date(),
      connectionStatus: {
        isConnected: false,
        lastCheck: new Date(),
      },
      metrics: {
        totalSyncs: 0,
        successfulSyncs: 0,
        failedSyncs: 0,
        avgLatencyMs: 0,
        totalDataProcessed: 0,
      },
    };

    this.logger.log(`Created integration ${integration.id} for organization ${organizationId}`);

    this.eventEmitter.emit('integration.created', {
      integrationId: integration.id,
      organizationId,
      connectorType,
    });

    return integration;
  }

  async listConnectors(type?: string, status?: string): Promise<any[]> {
    let connectors = Array.from(this.connectors.values());

    if (type) {
      connectors = connectors.filter(c => c.type === type);
    }

    if (status) {
      connectors = connectors.filter(c => c.status === status);
    }

    return connectors;
  }

  async getConnector(connectorId: string): Promise<any> {
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      throw new NotFoundException(`Connector ${connectorId} not found`);
    }
    return connector;
  }

  async listIntegrations(
    organizationId: string,
    type?: string,
    status?: string,
    page = 1,
    limit = 50,
  ): Promise<{ data: Integration[]; total: number; page: number; limit: number }> {
    // This would typically query a repository
    // For now, returning mock data structure
    return {
      data: [],
      total: 0,
      page,
      limit,
    };
  }

  async getIntegration(integrationId: string, organizationId: string): Promise<Integration> {
    // Would query repository in real implementation
    throw new NotFoundException('Integration not found');
  }

  async updateIntegration(
    integrationId: string,
    organizationId: string,
    updates: Partial<Integration>,
  ): Promise<Integration> {
    // Would update repository in real implementation
    throw new NotFoundException('Integration not found');
  }

  async deleteIntegration(integrationId: string, organizationId: string): Promise<void> {
    // Would delete from repository
    throw new NotFoundException('Integration not found');
  }

  async testIntegration(integrationId: string, organizationId: string): Promise<{ connected: boolean; latency: number; message?: string }> {
    // Simulate testing connection
    return {
      connected: true,
      latency: Math.floor(Math.random() * 100) + 10,
      message: 'Connection successful',
    };
  }

  async listWebhooks(organizationId: string): Promise<Webhook[]> {
    return [];
  }

  async triggerWebhook(
    integrationId: string,
    organizationId: string,
    eventType: string,
    payload: Record<string, any>,
    timestamp: Date,
  ): Promise<{ sent: boolean; webhookId?: string; error?: string }> {
    this.logger.log(`Triggering webhook for integration ${integrationId}, event ${eventType}`);

    return {
      sent: true,
      webhookId: uuidv4(),
    };
  }

  async triggerSync(
    integrationId: string,
    organizationId: string,
    resourceType: string,
    resourceId?: string,
    options?: { incremental?: boolean; full?: boolean; since?: string },
  ): Promise<{ syncId: string; status: string; startedAt: Date }> {
    this.logger.log(`Starting sync for integration ${integrationId}, resource ${resourceType}`);

    const syncId = uuidv4();

    this.eventEmitter.emit('integration.sync.started', {
      syncId,
      integrationId,
      organizationId,
      resourceType,
      resourceId,
    });

    return {
      syncId,
      status: 'started',
      startedAt: new Date(),
    };
  }

  async getMetrics(
    organizationId: string,
    period: '24h' | '7d' | '30d' | 'all',
    integrationType?: string,
  ): Promise<any> {
    return {
      period,
      integrationType: integrationType || 'all',
      totalIntegrations: 0,
      activeIntegrations: 0,
      failedIntegrations: 0,
      totalSyncs: 0,
      avgLatencyMs: 0,
      errorRate: 0,
      byType: {},
    };
  }

  async getAlerts(
    organizationId: string,
    severity?: 'low' | 'medium' | 'high' | 'critical',
  ): Promise<any[]> {
    return [];
  }

  async getActiveConnections(
    organizationId: string,
    integrationType?: string,
  ): Promise<any[]> {
    return [];
  }

  async purgeStaleConnections(
    organizationId: string,
    olderThanMinutes: number,
  ): Promise<{ purged: number }> {
    this.logger.log(`Purging connections older than ${olderThanMinutes} minutes for organization ${organizationId}`);

    return { purged: 0 };
  }

  async batchSync(
    organizationId: string,
    integrationIds: string[],
    resourceType: string,
    options?: { incremental?: boolean; full?: boolean },
  ): Promise<{ syncIds: string[]; status: string }> {
    const syncIds: string[] = [];

    for (const id of integrationIds) {
      const result = await this.triggerSync(id, organizationId, resourceType, undefined, options);
      syncIds.push(result.syncId);
    }

    return {
      syncIds,
      status: 'started',
    };
  }

  async exportConfiguration(organizationId: string): Promise<{ integrations: Integration[]; connectors: any[] }> {
    return {
      integrations: [],
      connectors: Array.from(this.connectors.values()),
    };
  }

  async importConfiguration(
    organizationId: string,
    config: Record<string, any>,
    overwrite: boolean = false,
  ): Promise<{ imported: number; skipped: number }> {
    let imported = 0;
    let skipped = 0;

    if (config.connectors) {
      for (const connector of config.connectors) {
        this.connectors.set(connector.id, connector);
        imported++;
      }
    }

    return { imported, skipped };
  }
}