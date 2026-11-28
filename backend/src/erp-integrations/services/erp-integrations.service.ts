import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ErpIntegration, ErpType, ErpIntegrationStatus } from '../entities/erp-integration.entity';
import { ErpConnection, ConnectionStatus } from '../entities/erp-connection.entity';
import { ErpSyncJob, SyncJobStatus, SyncDirection, SyncEntityType } from '../entities/erp-sync-job.entity';
import { ErpMapping, MappingType, MappingDirection } from '../entities/erp-mapping.entity';
import { ErpWebhook, WebhookEventType, WebhookStatus } from '../entities/erp-webhook.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { NotificationsModule } from '../../notifications/notifications.module';

export interface CreateIntegrationInput {
  organizationId: string;
  name: string;
  description?: string;
  erpType: ErpType;
  erpVersion?: string;
  baseUrl: string;
  apiVersion?: string;
  authConfig: ErpIntegration['auth_config'];
  connectionConfig?: ErpIntegration['connection_config'];
  syncConfig: ErpIntegration['sync_config'];
  createdById: string;
}

export interface IntegrationHealthCheck {
  integrationId: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  latencyMs: number;
  lastCheck: Date;
  details: {
    apiReachable: boolean;
    authValid: boolean;
    syncWorking: boolean;
    errorRate: number;
  };
}

@Injectable()
export class ErpIntegrationsService {
  private readonly logger = new Logger(ErpIntegrationsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ErpIntegration)
    private readonly integrationRepo: Repository<ErpIntegration>,
    @InjectRepository(ErpConnection)
    private readonly connectionRepo: Repository<ErpConnection>,
    @InjectRepository(ErpSyncJob)
    private readonly syncJobRepo: Repository<ErpSyncJob>,
    @InjectRepository(ErpMapping)
    private readonly mappingRepo: Repository<ErpMapping>,
    @InjectRepository(ErpWebhook)
    private readonly webhookRepo: Repository<ErpWebhook>,
  ) {}

  async createIntegration(input: CreateIntegrationInput): Promise<ErpIntegration> {
    const integration = this.integrationRepo.create({
      ...input,
      status: ErpIntegrationStatus.INACTIVE,
      sync_errors: [],
      total_records_synced: 0,
      total_sync_errors: 0,
    });
    return this.integrationRepo.save(integration);
  }

  async getIntegration(id: string): Promise<ErpIntegration | null> {
    return this.integrationRepo.findOne({
      where: { id },
      relations: ['organization', 'created_by'],
    });
  }

  async getIntegrations(organizationId: string, filters?: {
    erpType?: ErpType;
    status?: ErpIntegrationStatus;
  }): Promise<ErpIntegration[]> {
    const query = this.integrationRepo.createQueryBuilder('integration')
      .where('integration.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('integration.organization', 'organization')
      .leftJoinAndSelect('integration.created_by', 'created_by');

    if (filters?.erpType) query.andWhere('integration.erp_type = :erpType', { erpType: filters.erpType });
    if (filters?.status) query.andWhere('integration.status = :status', { status: filters.status });

    return query.orderBy('integration.created_at', 'DESC').getMany();
  }

  async updateIntegration(id: string, data: Partial<ErpIntegration>): Promise<ErpIntegration | null> {
    await this.integrationRepo.update(id, data);
    return this.integrationRepo.findOne({ where: { id } });
  }

  async deleteIntegration(id: string): Promise<void> {
    await this.integrationRepo.delete(id);
  }

  async testConnection(integrationId: string): Promise<IntegrationHealthCheck> {
    const integration = await this.getIntegration(integrationId);
    if (!integration) {
      throw new Error('Integration not found');
    }

    const startTime = Date.now();
    let apiReachable = false;
    let authValid = false;
    let syncWorking = false;
    let errorRate = 0;

    try {
      // Test API connectivity
      const healthUrl = `${integration.base_url}/health`.replace(/\/+$/, '');
      const response = await fetch(healthUrl, {
        method: 'GET',
        headers: this.buildAuthHeaders(integration.auth_config),
        signal: AbortSignal.timeout(integration.connection_config?.timeout || 10000),
      });

      apiReachable = response.ok;

      if (apiReachable) {
        // Test authentication
        const testUrl = `${integration.base_url}/api/${integration.api_version}/test`.replace(/\/+$/, '');
        const authResponse = await fetch(testUrl, {
          method: 'GET',
          headers: this.buildAuthHeaders(integration.auth_config),
          signal: AbortSignal.timeout(integration.connection_config?.timeout || 10000),
        });
        authValid = authResponse.ok;

        if (authValid) {
          // Test sync capability
          const syncUrl = `${integration.base_url}/api/${integration.api_version}/products?limit=1`.replace(/\/+$/, '');
          const syncResponse = await fetch(syncUrl, {
            method: 'GET',
            headers: this.buildAuthHeaders(integration.auth_config),
            signal: AbortSignal.timeout(integration.connection_config?.timeout || 10000),
          });
          syncWorking = syncResponse.ok;
        }
      }

      // Calculate error rate from recent sync jobs
      const recentJobs = await this.syncJobRepo.find({
        where: { integration_id: integrationId },
        order: { created_at: 'DESC' },
        take: 10,
      });
      const failedJobs = recentJobs.filter(j => j.status === SyncJobStatus.FAILED).length;
      errorRate = recentJobs.length > 0 ? failedJobs / recentJobs.length : 0;

    } catch (error) {
      this.logger.error(`Health check failed for integration ${integrationId}: ${error.message}`);
    }

    const latencyMs = Date.now() - startTime;
    const status = apiReachable && authValid && syncWorking && errorRate < 0.1
      ? 'healthy'
      : apiReachable && authValid && errorRate < 0.3
        ? 'degraded'
        : 'unhealthy';

    // Update integration health status
    await this.integrationRepo.update(integrationId, {
      last_health_check_at: new Date(),
      health_check_status: status,
    });

    return {
      integrationId,
      status,
      latencyMs,
      lastCheck: new Date(),
      details: { apiReachable, authValid, syncWorking, errorRate },
    };
  }

  async enableIntegration(id: string): Promise<ErpIntegration | null> {
    const integration = await this.getIntegration(id);
    if (!integration) return null;

    integration.status = ErpIntegrationStatus.ACTIVE;
    return this.integrationRepo.save(integration);
  }

  async disableIntegration(id: string): Promise<ErpIntegration | null> {
    const integration = await this.getIntegration(id);
    if (!integration) return null;

    integration.status = ErpIntegrationStatus.INACTIVE;
    return this.integrationRepo.save(integration);
  }

  async createConnection(integrationId: string, data: Partial<ErpConnection>): Promise<ErpConnection> {
    const connection = this.connectionRepo.create({
      ...data,
      integration_id: integrationId,
      organization_id: data.organization_id || '',
      status: ConnectionStatus.DISCONNECTED,
    });
    return this.connectionRepo.save(connection);
  }

  async getConnections(integrationId: string): Promise<ErpConnection[]> {
    return this.connectionRepo.find({
      where: { integration_id: integrationId },
      order: { created_at: 'DESC' },
    });
  }

  async testConnectionById(connectionId: string): Promise<{ success: boolean; message: string }> {
    const connection = await this.connectionRepo.findOne({
      where: { id: connectionId },
      relations: ['integration'],
    });

    if (!connection) {
      return { success: false, message: 'Connection not found' };
    }

    try {
      const response = await fetch(`${connection.endpoint_url}/health`, {
        method: 'GET',
        headers: this.buildAuthHeaders(connection.integration.auth_config),
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        connection.status = ConnectionStatus.CONNECTED;
        connection.last_connected_at = new Date();
        connection.connection_error = null;
        connection.retry_count = 0;
        await this.connectionRepo.save(connection);
        return { success: true, message: 'Connection successful' };
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      connection.status = ConnectionStatus.ERROR;
      connection.last_disconnected_at = new Date();
      connection.connection_error = error.message;
      connection.retry_count += 1;
      await this.connectionRepo.save(connection);
      return { success: false, message: `Connection failed: ${error.message}` };
    }
  }

  async createSyncJob(data: {
    integrationId: string;
    organizationId: string;
    jobName: string;
    direction: SyncDirection;
    entityType: SyncEntityType;
    entityFilter?: Record<string, any>;
    triggeredBy?: string;
    triggeredByUserId?: string;
    scheduledAt?: Date;
    isIncremental?: boolean;
  }): Promise<ErpSyncJob> {
    const job = this.syncJobRepo.create({
      ...data,
      status: SyncJobStatus.PENDING,
      triggered_by: data.triggeredBy || 'manual',
    });
    return this.syncJobRepo.save(job);
  }

  async getSyncJobs(integrationId: string, filters?: {
    status?: SyncJobStatus;
    entityType?: SyncEntityType;
    limit?: number;
  }): Promise<ErpSyncJob[]> {
    const query = this.syncJobRepo.createQueryBuilder('job')
      .where('job.integration_id = :integrationId', { integrationId })
      .leftJoinAndSelect('job.triggered_by_user', 'user');

    if (filters?.status) query.andWhere('job.status = :status', { status: filters.status });
    if (filters?.entityType) query.andWhere('job.entity_type = :entityType', { entityType: filters.entityType });

    query.orderBy('job.created_at', 'DESC');
    if (filters?.limit) query.take(filters.limit);

    return query.getMany();
  }

  async getSyncJob(id: string): Promise<ErpSyncJob | null> {
    return this.syncJobRepo.findOne({
      where: { id },
      relations: ['integration', 'triggered_by_user'],
    });
  }

  async executeSyncJob(jobId: string): Promise<ErpSyncJob> {
    const job = await this.getSyncJob(jobId);
    if (!job) throw new Error('Sync job not found');

    job.status = SyncJobStatus.RUNNING;
    job.started_at = new Date();
    await this.syncJobRepo.save(job);

    try {
      // Execute sync based on entity type
      const result = await this.executeSync(job);

      job.status = result.success ? SyncJobStatus.COMPLETED : SyncJobStatus.FAILED;
      job.completed_at = new Date();
      job.records_processed = result.processed;
      job.records_created = result.created;
      job.records_updated = result.updated;
      job.records_deleted = result.deleted;
      job.records_failed = result.failed;
      job.records_skipped = result.skipped;
      job.error_summary = result.errors;
      job.performance_metrics = result.metrics;

      // Update integration stats
      await this.integrationRepo.increment({ id: job.integration_id }, 'total_records_synced', result.processed);
      if (result.failed > 0) {
        await this.integrationRepo.increment({ id: job.integration_id }, 'total_sync_errors', result.failed);
      }

      // Update last sync timestamp for incremental syncs
      if (job.is_incremental) {
        job.last_sync_timestamp = new Date();
        job.next_incremental_sync_at = new Date(Date.now() + 3600000); // 1 hour
      }

      await this.syncJobRepo.save(job);
      return job;
    } catch (error) {
      job.status = SyncJobStatus.FAILED;
      job.completed_at = new Date();
      job.error_summary = {
        errors: [{ record_id: '', error: error.message, severity: 'error' }],
        warnings: [],
      };
      await this.syncJobRepo.save(job);
      throw error;
    }
  }

  private async executeSync(job: ErpSyncJob): Promise<{
    success: boolean;
    processed: number;
    created: number;
    updated: number;
    deleted: number;
    failed: number;
    skipped: number;
    errors: any;
    metrics: any;
  }> {
    const startTime = Date.now();
    let processed = 0, created = 0, updated = 0, deleted = 0, failed = 0, skipped = 0;
    const errors: any[] = [];
    const warnings: any[] = [];

    // This is a placeholder - actual implementation would:
    // 1. Fetch data from ERP based on entity_type and direction
    // 2. Apply field mappings
    // 3. Transform data
    // 4. Validate
    // 5. Upsert into platform database
    // 6. Handle conflicts based on sync_config.conflict_resolution

    this.logger.log(`Executing sync job ${job.id} for ${job.entity_type} (${job.direction})`);

    // Simulate processing
    processed = 100;
    created = 10;
    updated = 80;
    deleted = 0;
    failed = 5;
    skipped = 5;

    return {
      success: failed === 0,
      processed,
      created,
      updated,
      deleted,
      failed,
      skipped,
      errors: { errors, warnings },
      metrics: {
        duration_ms: Date.now() - startTime,
        api_calls: 50,
        avg_response_time_ms: 200,
        throughput_records_per_sec: processed / ((Date.now() - startTime) / 1000),
      },
    };
  }

  async createMapping(data: {
    integrationId: string;
    organizationId: string;
    entityType: string;
    platformField: string;
    erpField: string;
    erpTable?: string;
    type?: MappingType;
    direction?: MappingDirection;
    isRequired?: boolean;
    isPrimaryKey?: boolean;
    defaultValue?: string;
    transformation?: ErpMapping['transformation'];
    lookupValues?: Record<string, string>;
    validationRules?: ErpMapping['validation_rules'];
    priority?: number;
    description?: string;
  }): Promise<ErpMapping> {
    const mapping = this.mappingRepo.create(data);
    return this.mappingRepo.save(mapping);
  }

  async getMappings(integrationId: string, entityType?: string): Promise<ErpMapping[]> {
    const query = this.mappingRepo.createQueryBuilder('mapping')
      .where('mapping.integration_id = :integrationId', { integrationId })
      .andWhere('mapping.is_active = true');

    if (entityType) query.andWhere('mapping.entity_type = :entityType', { entityType });

    return query.orderBy('mapping.priority', 'ASC').getMany();
  }

  async applyMappings(
    integrationId: string,
    entityType: string,
    data: Record<string, any>,
    direction: MappingDirection
  ): Promise<Record<string, any>> {
    const mappings = await this.getMappings(integrationId, entityType);
    const result: Record<string, any> = {};

    for (const mapping of mappings) {
      if (mapping.direction !== direction && mapping.direction !== MappingDirection.BIDIRECTIONAL) continue;

      let value = data[mapping.platform_field];
      if (value === undefined) value = mapping.default_value;

      if (mapping.transformation) {
        value = this.applyTransformation(value, mapping.transformation);
      }

      if (mapping.validation_rules) {
        for (const rule of mapping.validation_rules) {
          if (!this.validateValue(value, rule)) {
            throw new Error(`Validation failed for ${mapping.platform_field}: ${rule.error_message}`);
          }
        }
      }

      if (mapping.direction === MappingDirection.PLATFORM_TO_ERP || mapping.direction === MappingDirection.BIDIRECTIONAL) {
        result[mapping.erp_field] = value;
      } else {
        result[mapping.platform_field] = value;
      }
    }

    return result;
  }

  private applyTransformation(value: any, transformation: ErpMapping['transformation']): any {
    if (!transformation) return value;

    switch (transformation.type) {
      case 'direct':
        return value;
      case 'format':
        if (transformation.config.format === 'uppercase') return String(value).toUpperCase();
        if (transformation.config.format === 'lowercase') return String(value).toLowerCase();
        if (transformation.config.format === 'date') return new Date(value).toISOString();
        if (transformation.config.format === 'number') return Number(value);
        return value;
      case 'lookup':
        return transformation.config.lookup[value] || value;
      case 'formula':
        try {
          return new Function('value', `return ${transformation.config.formula}`)(value);
        } catch {
          return value;
        }
      case 'conditional':
        for (const condition of transformation.config.conditions) {
          if (this.evaluateCondition(value, condition)) {
            return condition.result;
          }
        }
        return transformation.config.default;
      default:
        return value;
    }
  }

  private evaluateCondition(value: any, condition: any): boolean {
    switch (condition.operator) {
      case 'equals': return value === condition.value;
      case 'not_equals': return value !== condition.value;
      case 'contains': return String(value).includes(String(condition.value));
      case 'greater_than': return Number(value) > Number(condition.value);
      case 'less_than': return Number(value) < Number(condition.value);
      default: return false;
    }
  }

  private validateValue(value: any, rule: any): boolean {
    switch (rule.type) {
      case 'required': return value !== undefined && value !== null && value !== '';
      case 'format':
        if (rule.config.pattern) return new RegExp(rule.config.pattern).test(String(value));
        return true;
      case 'range':
        const num = Number(value);
        if (rule.config.min !== undefined && num < rule.config.min) return false;
        if (rule.config.max !== undefined && num > rule.config.max) return false;
        return true;
      default: return true;
    }
  }

  async createWebhook(data: {
    integrationId: string;
    organizationId: string;
    webhookName: string;
    eventType: WebhookEventType;
    callbackUrl: string;
    secret?: string;
    headers?: Record<string, string>;
    retryPolicy?: ErpWebhook['retry_policy'];
    filterConditions?: Record<string, any>;
    payloadTemplate?: string;
  }): Promise<ErpWebhook> {
    const webhook = this.webhookRepo.create({
      ...data,
      status: WebhookStatus.PENDING_VERIFICATION,
      delivery_stats: {
        total_deliveries: 0,
        successful_deliveries: 0,
        failed_deliveries: 0,
        avg_response_time_ms: 0,
      },
    });
    return this.webhookRepo.save(webhook);
  }

  async getWebhooks(integrationId: string): Promise<ErpWebhook[]> {
    return this.webhookRepo.find({
      where: { integration_id: integrationId },
      order: { created_at: 'DESC' },
    });
  }

  async verifyWebhook(webhookId: string): Promise<ErpWebhook | null> {
    const webhook = await this.webhookRepo.findOne({ where: { id: webhookId } });
    if (!webhook) return null;

    // Send verification payload
    try {
      const response = await fetch(webhook.callback_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...webhook.headers,
        },
        body: JSON.stringify({
          type: 'verification',
          webhook_id: webhookId,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        webhook.status = WebhookStatus.ACTIVE;
        webhook.verified_at = new Date();
        await this.webhookRepo.save(webhook);
      } else {
        webhook.status = WebhookStatus.FAILED;
        webhook.last_failure_reason = `Verification failed: HTTP ${response.status}`;
        await this.webhookRepo.save(webhook);
      }
    } catch (error) {
      webhook.status = WebhookStatus.FAILED;
      webhook.last_failure_reason = `Verification failed: ${error.message}`;
      await this.webhookRepo.save(webhook);
    }

    return webhook;
  }

  async handleWebhookEvent(integrationId: string, eventType: WebhookEventType, payload: any): Promise<void> {
    const webhooks = await this.webhookRepo.find({
      where: {
        integration_id: integrationId,
        event_type: eventType,
        is_active: true,
        status: WebhookStatus.ACTIVE,
      },
    });

    for (const webhook of webhooks) {
      // Check filter conditions
      if (webhook.filter_conditions && !this.matchFilters(payload, webhook.filter_conditions)) {
        continue;
      }

      // Prepare payload
      let finalPayload = payload;
      if (webhook.payload_template) {
        finalPayload = this.renderTemplate(webhook.payload_template, payload);
      }

      // Deliver with retry
      await this.deliverWebhook(webhook, finalPayload);
    }
  }

  private async deliverWebhook(webhook: ErpWebhook, payload: any): Promise<void> {
    const retryPolicy = webhook.retry_policy || {
      max_retries: 3,
      retry_intervals: [60, 300, 900],
      backoff_multiplier: 2,
    };

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retryPolicy.max_retries; attempt++) {
      try {
        const startTime = Date.now();
        const response = await fetch(webhook.callback_url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...webhook.headers,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(30000),
        });

        const responseTime = Date.now() - startTime;

        if (response.ok) {
          // Update delivery stats
          webhook.delivery_stats = {
            ...webhook.delivery_stats,
            total_deliveries: (webhook.delivery_stats?.total_deliveries || 0) + 1,
            successful_deliveries: (webhook.delivery_stats?.successful_deliveries || 0) + 1,
            last_delivery_at: new Date(),
            last_success_at: new Date(),
            avg_response_time_ms: Math.round(
              ((webhook.delivery_stats?.avg_response_time_ms || 0) * (webhook.delivery_stats?.total_deliveries || 0) + responseTime) /
              ((webhook.delivery_stats?.total_deliveries || 0) + 1)
            ),
          };
          webhook.consecutive_failures = 0;
          await this.webhookRepo.save(webhook);
          return;
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(`Webhook delivery attempt ${attempt + 1} failed: ${error.message}`);

        if (attempt < retryPolicy.max_retries) {
          const delay = retryPolicy.retry_intervals[attempt] || retryPolicy.retry_intervals[retryPolicy.retry_intervals.length - 1];
          await new Promise(resolve => setTimeout(resolve, delay * 1000));
        }
      }
    }

    // All retries failed
    webhook.delivery_stats = {
      ...webhook.delivery_stats,
      total_deliveries: (webhook.delivery_stats?.total_deliveries || 0) + 1,
      failed_deliveries: (webhook.delivery_stats?.failed_deliveries || 0) + 1,
      last_delivery_at: new Date(),
      last_failure_at: new Date(),
    };
    webhook.consecutive_failures += 1;
    webhook.last_failure_reason = lastError?.message || 'Unknown error';

    if (webhook.consecutive_failures >= webhook.max_consecutive_failures) {
      webhook.status = WebhookStatus.FAILED;
      webhook.is_active = false;
    }

    await this.webhookRepo.save(webhook);
  }

  private matchFilters(payload: any, filters: Record<string, any>): boolean {
    for (const [key, expected] of Object.entries(filters)) {
      const actual = this.getNestedValue(payload, key);
      if (Array.isArray(expected)) {
        if (!expected.includes(actual)) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private renderTemplate(template: string, data: any): any {
    try {
      return JSON.parse(template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        const value = this.getNestedValue(data, key);
        return value !== undefined ? JSON.stringify(value) : 'null';
      }));
    } catch {
      return data;
    }
  }

  private buildAuthHeaders(authConfig: ErpIntegration['auth_config']): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    switch (authConfig.type) {
      case 'oauth2':
        // Would need to handle token refresh
        if (authConfig.client_id && authConfig.client_secret) {
          // In real implementation, get valid access token
        }
        break;
      case 'basic':
        if (authConfig.username && authConfig.password) {
          headers['Authorization'] = `Basic ${Buffer.from(`${authConfig.username}:${authConfig.password}`).toString('base64')}`;
        }
        break;
      case 'api_key':
        if (authConfig.api_key) {
          headers['X-API-Key'] = authConfig.api_key;
        }
        break;
      case 'custom':
        if (authConfig.custom_headers) {
          Object.assign(headers, authConfig.custom_headers);
        }
        break;
    }

    return headers;
  }

  async getIntegrationAnalytics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const integrations = await this.integrationRepo.find({
      where: { organization_id: organizationId },
    });

    const syncJobs = await this.syncJobRepo
      .createQueryBuilder('job')
      .where('job.organization_id = :orgId', { orgId: organizationId })
      .andWhere('job.created_at BETWEEN :from AND :to', { from: dateFrom, to: dateTo })
      .getMany();

    return {
      summary: {
        totalIntegrations: integrations.length,
        activeIntegrations: integrations.filter(i => i.status === ErpIntegrationStatus.ACTIVE).length,
        totalSyncJobs: syncJobs.length,
        successfulSyncJobs: syncJobs.filter(j => j.status === SyncJobStatus.COMPLETED).length,
        failedSyncJobs: syncJobs.filter(j => j.status === SyncJobStatus.FAILED).length,
        totalRecordsSynced: syncJobs.reduce((sum, j) => sum + j.records_processed, 0),
      },
      byErpType: integrations.reduce((acc, i) => {
        acc[i.erp_type] = (acc[i.erp_type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byStatus: integrations.reduce((acc, i) => {
        acc[i.status] = (acc[i.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      syncPerformance: {
        avgDurationMs: syncJobs.length > 0
          ? syncJobs.reduce((sum, j) => sum + (j.performance_metrics?.duration_ms || 0), 0) / syncJobs.length
          : 0,
        avgThroughput: syncJobs.length > 0
          ? syncJobs.reduce((sum, j) => sum + (j.performance_metrics?.throughput_records_per_sec || 0), 0) / syncJobs.length
          : 0,
        totalApiCalls: syncJobs.reduce((sum, j) => sum + (j.performance_metrics?.api_calls || 0), 0),
      },
      topErrors: this.getTopErrors(syncJobs),
    };
  }

  private getTopErrors(jobs: ErpSyncJob[]): Array<{ error: string; count: number }> {
    const errorCounts: Record<string, number> = {};
    for (const job of jobs) {
      if (job.error_summary?.errors) {
        for (const error of job.error_summary.errors) {
          errorCounts[error.error] = (errorCounts[error.error] || 0) + 1;
        }
      }
    }
    return Object.entries(errorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([error, count]) => ({ error, count }));
  }
}