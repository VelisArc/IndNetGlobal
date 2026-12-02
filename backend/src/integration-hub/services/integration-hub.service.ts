import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';

export interface IntegrationConnector {
  id: string;
  name: string;
  description?: string;
  type: 'erp' | 'crm' | 'accounting' | 'logistics' | 'marketplace' | 'custom';
  config: Record<string, unknown>;
  auth?: Record<string, unknown>;
  status?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IntegrationSyncRun {
  id: string;
  connectorId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  recordsProcessed: number;
  recordsFailed: number;
  startedAt: Date;
  completedAt?: Date;
  errorMessage?: string;
}

@Injectable()
export class IntegrationsHubService implements OnModuleInit {
  private readonly logger = new Logger(IntegrationsHubService.name);
  private readonly connectorsByOrg = new Map<string, IntegrationConnector[]>();
  private readonly logsByConnector = new Map<string, IntegrationSyncRun[]>();

  constructor(private readonly auditService: AuditService) {}

  onModuleInit() {
    this.logger.log('Integration Hub initialized');
  }

  async listConnectors(orgId: string): Promise<IntegrationConnector[]> {
    this.logger.log(`Listing connectors for org ${orgId}`);
    return this.connectorsByOrg.get(orgId) ?? [];
  }

  async createConnector(orgId: string, data: Partial<IntegrationConnector>): Promise<IntegrationConnector> {
    this.logger.log(`Creating connector for org ${orgId}`);
    const connector: IntegrationConnector = {
      id: crypto.randomUUID(),
      name: data.name || 'Untitled Connector',
      description: data.description || '',
      type: (data.type as IntegrationConnector['type']) || 'custom',
      config: data.config || {},
      auth: data.auth || { type: 'none', config: {} },
      status: 'active',
      isActive: data.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const list = this.connectorsByOrg.get(orgId) ?? [];
    list.push(connector);
    this.connectorsByOrg.set(orgId, list);
    return connector;
  }

  async updateConnector(
    orgId: string,
    id: string,
    data: Partial<IntegrationConnector>,
  ): Promise<IntegrationConnector> {
    const list = this.connectorsByOrg.get(orgId) ?? [];
    const existing = list.find((c) => c.id === id);
    if (!existing) throw new NotFoundException('Connector not found');
    Object.assign(existing, {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.type !== undefined ? { type: data.type } : {}),
      ...(data.config !== undefined ? { config: data.config } : {}),
      ...(data.auth !== undefined ? { auth: data.auth } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date(),
    });
    return existing;
  }

  async deleteConnector(orgId: string, id: string): Promise<{ deleted: boolean }> {
    const list = this.connectorsByOrg.get(orgId) ?? [];
    const next = list.filter((c) => c.id !== id);
    if (next.length === list.length) throw new NotFoundException('Connector not found');
    this.connectorsByOrg.set(orgId, next);
    return { deleted: true };
  }

  async testConnector(orgId: string, id: string) {
    const list = this.connectorsByOrg.get(orgId) ?? [];
    const existing = list.find((c) => c.id === id);
    if (!existing) throw new NotFoundException('Connector not found');
    return { ok: true, connectorId: id, latencyMs: 12, testedAt: new Date() };
  }

  async getConnectorLogs(orgId: string, id: string): Promise<IntegrationSyncRun[]> {
    const list = this.connectorsByOrg.get(orgId) ?? [];
    const existing = list.find((c) => c.id === id);
    if (!existing) return [];
    return this.logsByConnector.get(id) ?? [];
  }

  async createFromTemplate(
    orgId: string,
    templateKey: string,
    data: Partial<IntegrationConnector>,
  ): Promise<IntegrationConnector> {
    return this.createConnector(orgId, {
      name: data.name || `${templateKey} Connector`,
      description: data.description || `Created from ${templateKey} template`,
      type: (data.type as IntegrationConnector['type']) || 'custom',
      config: { ...(data.config || {}), template: templateKey },
    });
  }

  async runSync(connectorId: string, orgId: string): Promise<IntegrationSyncRun> {
    this.logger.log(`Running sync for connector ${connectorId}`);
    const run: IntegrationSyncRun = {
      id: crypto.randomUUID(),
      connectorId,
      status: 'completed',
      recordsProcessed: 0,
      recordsFailed: 0,
      startedAt: new Date(),
      completedAt: new Date(),
    };
    const logs = this.logsByConnector.get(connectorId) ?? [];
    logs.unshift(run);
    this.logsByConnector.set(connectorId, logs.slice(0, 100));
    return run;
  }
}
