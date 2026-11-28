import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ErpSyncJob, SyncJobStatus, SyncDirection, SyncEntityType } from '../entities/erp-sync-job.entity';
import { ErpIntegration } from '../entities/erp-integration.entity';
import { ErpMapping } from '../entities/erp-mapping.entity';
import { ErpConnectorService } from './erp-connector.service';
import { Product } from '../../catalog/entities/product.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface SyncResult {
  success: boolean;
  processed: number;
  created: number;
  updated: number;
  deleted: number;
  failed: number;
  skipped: number;
  errors: any;
  metrics: any;
}

export interface SyncSchedule {
  integrationId: string;
  entityType: SyncEntityType;
  direction: SyncDirection;
  cronExpression: string;
  isIncremental: boolean;
  entityFilter?: Record<string, any>;
}

@Injectable()
export class ErpSyncService {
  private readonly logger = new Logger(ErpSyncService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ErpSyncJob)
    private readonly syncJobRepo: Repository<ErpSyncJob>,
    @InjectRepository(ErpIntegration)
    private readonly integrationRepo: Repository<ErpIntegration>,
    @InjectRepository(ErpMapping)
    private readonly mappingRepo: Repository<ErpMapping>,
    private readonly connector: ErpConnectorService,
  ) {}

  async createSyncJob(data: {
    integrationId: string;
    organizationId: string;
    jobName: string;
    direction: SyncDirection;
    entityType: SyncEntityType;
    entityFilter?: Record<string, any>;
    triggeredBy: string;
    isIncremental?: boolean;
  }): Promise<ErpSyncJob> {
    const integration = await this.integrationRepo.findOne({
      where: { id: data.integrationId, organization_id: data.organizationId },
    });
    if (!integration) throw new Error('Integration not found for organization');

    const job = this.syncJobRepo.create({
      integration_id: data.integrationId,
      organization_id: data.organizationId,
      job_name: data.jobName,
      status: SyncJobStatus.PENDING,
      direction: data.direction,
      entity_type: data.entityType,
      entity_filter: data.entityFilter,
      triggered_by: data.triggeredBy,
      scheduled_at: new Date(),
      is_incremental: data.isIncremental ?? true,
    });
    return this.syncJobRepo.save(job);
  }

  async scheduleSync(schedule: SyncSchedule): Promise<ErpSyncJob> {
    const integration = await this.integrationRepo.findOne({ where: { id: schedule.integrationId } });
    if (!integration) throw new Error('Integration not found');

    // Update integration sync config
    integration.sync_config = {
      ...integration.sync_config,
      enabled_entities: [...new Set([...integration.sync_config.enabled_entities, schedule.entityType])],
      sync_direction: schedule.direction,
      schedule: 'scheduled',
      cron_expression: schedule.cronExpression,
    };
    await this.integrationRepo.save(integration);

    // Create recurring sync job (would be picked up by cron scheduler)
    const job = this.syncJobRepo.create({
      integration_id: schedule.integrationId,
      organization_id: integration.organization_id,
      job_name: `Scheduled ${schedule.entityType} sync`,
      status: SyncJobStatus.PENDING,
      direction: schedule.direction,
      entity_type: schedule.entityType,
      entity_filter: schedule.entityFilter,
      triggered_by: 'scheduled',
      scheduled_at: this.getNextCronRun(schedule.cronExpression),
      is_incremental: schedule.isIncremental,
    });

    return this.syncJobRepo.save(job);
  }

  async runScheduledSyncs(): Promise<void> {
    const now = new Date();
    const dueJobs = await this.syncJobRepo.find({
      where: {
        status: In([SyncJobStatus.PENDING]),
        scheduled_at: now, // Simplified - would use LessThanOrEqual in real implementation
      },
      relations: ['integration'],
    });

    for (const job of dueJobs) {
      if (job.integration.status === 'active') {
        await this.executeSyncJob(job.id);
      }
    }
  }

  async executeSyncJob(jobId: string): Promise<SyncResult> {
    const job = await this.syncJobRepo.findOne({
      where: { id: jobId },
      relations: ['integration'],
    });

    if (!job) throw new Error('Sync job not found');

    job.status = SyncJobStatus.RUNNING;
    job.started_at = new Date();
    await this.syncJobRepo.save(job);

    try {
      const result = await this.performSync(job);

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

      // Update integration
      await this.integrationRepo.increment({ id: job.integration_id }, 'total_records_synced', result.processed);
      if (result.failed > 0) {
        await this.integrationRepo.increment({ id: job.integration_id }, 'total_sync_errors', result.failed);
      }

      // Schedule next incremental sync
      if (job.is_incremental && result.success) {
        job.last_sync_timestamp = new Date();
        job.next_incremental_sync_at = new Date(Date.now() + 3600000); // 1 hour default
      }

      await this.syncJobRepo.save(job);

      // Schedule next run if recurring
      if (job.integration.sync_config.cron_expression) {
        await this.scheduleNextRun(job);
      }

      return result;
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

  private async performSync(job: ErpSyncJob): Promise<SyncResult> {
    const startTime = Date.now();
    let processed = 0, created = 0, updated = 0, deleted = 0, failed = 0, skipped = 0;
    const errors: any[] = [];
    const warnings: any[] = [];

    this.logger.log(`Starting sync job ${job.id}: ${job.entity_type} (${job.direction})`);

    // Get mappings for this entity type
    const mappings = await this.mappingRepo.find({
      where: {
        integration_id: job.integration_id,
        entity_type: job.entity_type,
        is_active: true,
      },
      order: { priority: 'ASC' },
    });

    if (mappings.length === 0) {
      throw new Error(`No mappings found for entity type ${job.entity_type}`);
    }

    // Determine sync strategy
    if (job.direction === SyncDirection.ERP_TO_PLATFORM || job.direction === SyncDirection.BIDIRECTIONAL) {
      const erpToPlatformResult = await this.syncErpToPlatform(job, mappings);
      processed += erpToPlatformResult.processed;
      created += erpToPlatformResult.created;
      updated += erpToPlatformResult.updated;
      failed += erpToPlatformResult.failed;
      skipped += erpToPlatformResult.skipped;
      errors.push(...erpToPlatformResult.errors);
      warnings.push(...erpToPlatformResult.warnings);
    }

    if (job.direction === SyncDirection.PLATFORM_TO_ERP || job.direction === SyncDirection.BIDIRECTIONAL) {
      const platformToErpResult = await this.syncPlatformToErp(job, mappings);
      processed += platformToErpResult.processed;
      created += platformToErpResult.created;
      updated += platformToErpResult.updated;
      failed += platformToErpResult.failed;
      skipped += platformToErpResult.skipped;
      errors.push(...platformToErpResult.errors);
      warnings.push(...platformToErpResult.warnings);
    }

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
        api_calls: 0, // Would track actual API calls
        avg_response_time_ms: 0,
        throughput_records_per_sec: processed / ((Date.now() - startTime) / 1000),
      },
    };
  }

  private async syncErpToPlatform(
    job: ErpSyncJob,
    mappings: ErpMapping[]
  ): Promise<{ processed: number; created: number; updated: number; failed: number; skipped: number; errors: any[]; warnings: any[] }> {
    let processed = 0, created = 0, updated = 0, failed = 0, skipped = 0;
    const errors: any[] = [];
    const warnings: any[] = [];

    try {
      // Fetch data from ERP
      const erpData = await this.fetchErpData(job.integration, job.entity_type, job.entity_filter, job.is_incremental ? job.last_sync_timestamp : undefined);

      for (const erpRecord of erpData) {
        processed++;

        try {
          // Apply mappings
          const mappedData = await this.applyMappings(job.integration_id, job.entity_type, erpRecord, 'erp_to_platform');

          // Validate
          const validation = this.validateMappedData(mappedData, mappings);
          if (!validation.valid) {
            failed++;
            errors.push({ record_id: erpRecord.id, error: validation.errors.join(', '), severity: 'error' });
            continue;
          }

          // Upsert to platform
          const upsertResult = await this.upsertToPlatform(job.entity_type, mappedData, job.integration.sync_config.conflict_resolution);
          if (upsertResult.created) created++;
          else if (upsertResult.updated) updated++;
          else skipped++;

        } catch (error) {
          failed++;
          errors.push({ record_id: erpRecord.id, error: error.message, severity: 'error' });
        }
      }
    } catch (error) {
      this.logger.error(`ERP to Platform sync failed: ${error.message}`);
      throw error;
    }

    return { processed, created, updated, failed, skipped, errors, warnings };
  }

  private async syncPlatformToErp(
    job: ErpSyncJob,
    mappings: ErpMapping[]
  ): Promise<{ processed: number; created: number; updated: number; failed: number; skipped: number; errors: any[]; warnings: any[] }> {
    let processed = 0, created = 0, updated = 0, failed = 0, skipped = 0;
    const errors: any[] = [];
    const warnings: any[] = [];

    try {
      // Fetch changed data from platform
      const platformData = await this.fetchPlatformData(job.organization_id, job.entity_type, job.entity_filter, job.is_incremental ? job.last_sync_timestamp : undefined);

      for (const platformRecord of platformData) {
        processed++;

        try {
          // Apply mappings
          const mappedData = await this.applyMappings(job.integration_id, job.entity_type, platformRecord, 'platform_to_erp');

          // Validate
          const validation = this.validateMappedData(mappedData, mappings);
          if (!validation.valid) {
            failed++;
            errors.push({ record_id: platformRecord.id, error: validation.errors.join(', '), severity: 'error' });
            continue;
          }

          // Send to ERP
          const erpResult = await this.sendToErp(job.integration, job.entity_type, mappedData);
          if (erpResult.created) created++;
          else if (erpResult.updated) updated++;
          else skipped++;

        } catch (error) {
          failed++;
          errors.push({ record_id: platformRecord.id, error: error.message, severity: 'error' });
        }
      }
    } catch (error) {
      this.logger.error(`Platform to ERP sync failed: ${error.message}`);
      throw error;
    }

    return { processed, created, updated, failed, skipped, errors, warnings };
  }

  private async fetchErpData(
    integration: ErpIntegration,
    entityType: SyncEntityType,
    filter?: Record<string, any>,
    since?: Date
  ): Promise<any[]> {
    const connector = this.connector;

    switch (entityType) {
      case SyncEntityType.PRODUCT:
        const products = await connector.getProducts(integration, { filter: { ...filter, lastModifiedDate: since ? { gte: since.toISOString() } : undefined } });
        return products.data || [];
      case SyncEntityType.CUSTOMER:
        const customers = await connector.getCustomers(integration, { filter: { ...filter, lastModifiedDate: since ? { gte: since.toISOString() } : undefined } });
        return customers.data || [];
      case SyncEntityType.SALES_ORDER:
        const orders = await connector.getSalesOrders(integration, { filter: { ...filter, lastModifiedDate: since ? { gte: since.toISOString() } : undefined } });
        return orders.data || [];
      case SyncEntityType.INVOICE:
        const invoices = await connector.getInvoices(integration, { filter: { ...filter, lastModifiedDate: since ? { gte: since.toISOString() } : undefined } });
        return invoices.data || [];
      case SyncEntityType.INVENTORY:
        const inventory = await connector.getInventory(integration, { filter: { ...filter, lastModifiedDate: since ? { gte: since.toISOString() } : undefined } });
        return inventory.data || [];
      default:
        return [];
    }
  }

  private async fetchPlatformData(
    organizationId: string,
    entityType: SyncEntityType,
    filter?: Record<string, any>,
    since?: Date
  ): Promise<any[]> {
    // Would integrate with platform repositories
    // For now, return empty array
    return [];
  }

  private async applyMappings(
    integrationId: string,
    entityType: string,
    data: Record<string, any>,
    direction: 'erp_to_platform' | 'platform_to_erp'
  ): Promise<Record<string, any>> {
    const mappings = await this.mappingRepo.find({
      where: {
        integration_id: integrationId,
        entity_type: entityType,
        is_active: true,
      },
      order: { priority: 'ASC' },
    });

    const result: Record<string, any> = {};
    const mappingDirection = direction === 'erp_to_platform' ? 'erp_to_platform' : 'platform_to_erp';

    for (const mapping of mappings) {
      if (mapping.direction !== mappingDirection && mapping.direction !== 'bidirectional') continue;

      let value = data[mapping.platform_field];
      if (value === undefined) value = mapping.default_value;

      if (mapping.transformation) {
        value = this.applyTransformation(value, mapping.transformation);
      }

      if (direction === 'erp_to_platform') {
        result[mapping.platform_field] = value;
      } else {
        result[mapping.erp_field] = value;
      }
    }

    return result;
  }

  private validateMappedData(data: Record<string, any>, mappings: ErpMapping[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    for (const mapping of mappings) {
      if (!mapping.validation_rules) continue;

      const value = data[mapping.platform_field] || data[mapping.erp_field];
      for (const rule of mapping.validation_rules) {
        if (!this.validateValue(value, rule)) {
          errors.push(`${mapping.platform_field}: ${rule.error_message}`);
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  private validateValue(value: any, rule: any): boolean {
    switch (rule.type) {
      case 'required':
        return value !== undefined && value !== null && value !== '';
      case 'format':
        if (rule.config.pattern) return new RegExp(rule.config.pattern).test(String(value));
        return true;
      case 'range':
        const num = Number(value);
        if (rule.config.min !== undefined && num < rule.config.min) return false;
        if (rule.config.max !== undefined && num > rule.config.max) return false;
        return true;
      default:
        return true;
    }
  }

  private async upsertToPlatform(
    entityType: SyncEntityType,
    data: Record<string, any>,
    conflictResolution: string
  ): Promise<{ created: boolean; updated: boolean }> {
    // Would integrate with platform repositories
    // For now, simulate
    return { created: true, updated: false };
  }

  private async sendToErp(
    integration: ErpIntegration,
    entityType: SyncEntityType,
    data: Record<string, any>
  ): Promise<{ created: boolean; updated: boolean }> {
    const connector = this.connector;

    try {
      switch (entityType) {
        case SyncEntityType.PRODUCT:
          const productResult = await connector.createProduct(integration, data);
          return { created: productResult.success, updated: false };
        case SyncEntityType.CUSTOMER:
          const customerResult = await connector.createCustomer(integration, data);
          return { created: customerResult.success, updated: false };
        case SyncEntityType.SALES_ORDER:
          const orderResult = await connector.createSalesOrder(integration, data);
          return { created: orderResult.success, updated: false };
        default:
          return { created: false, updated: false };
      }
    } catch (error) {
      this.logger.error(`Failed to send to ERP: ${error.message}`);
      return { created: false, updated: false };
    }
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

  private getNextCronRun(cronExpression: string): Date {
    // Simplified - would use a proper cron parser
    return new Date(Date.now() + 3600000); // 1 hour from now
  }

  private async scheduleNextRun(job: ErpSyncJob): Promise<void> {
    if (!job.integration.sync_config.cron_expression) return;

    const nextRun = this.getNextCronRun(job.integration.sync_config.cron_expression);
    const nextJob = this.syncJobRepo.create({
      integration_id: job.integration_id,
      organization_id: job.organization_id,
      job_name: job.job_name,
      status: SyncJobStatus.PENDING,
      direction: job.direction,
      entity_type: job.entity_type,
      entity_filter: job.entity_filter,
      triggered_by: 'scheduled',
      scheduled_at: nextRun,
      is_incremental: job.is_incremental,
      parent_job_id: job.id,
    });

    await this.syncJobRepo.save(nextJob);
  }

  async getSyncStatus(integrationId: string): Promise<{
    lastSync: Date | null;
    nextSync: Date | null;
    pendingJobs: number;
    runningJobs: number;
    recentErrors: number;
  }> {
    const [lastJob, nextJob, pendingCount, runningCount, errorCount] = await Promise.all([
      this.syncJobRepo.findOne({
        where: { integration_id: integrationId, status: SyncJobStatus.COMPLETED },
        order: { completed_at: 'DESC' },
      }),
      this.syncJobRepo.findOne({
        where: { integration_id: integrationId, status: SyncJobStatus.PENDING },
        order: { scheduled_at: 'ASC' },
      }),
      this.syncJobRepo.count({ where: { integration_id: integrationId, status: SyncJobStatus.PENDING } }),
      this.syncJobRepo.count({ where: { integration_id: integrationId, status: SyncJobStatus.RUNNING } }),
      this.syncJobRepo.count({
        where: {
          integration_id: integrationId,
          status: SyncJobStatus.FAILED,
          created_at: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        },
      }),
    ]);

    return {
      lastSync: lastJob?.completed_at || null,
      nextSync: nextJob?.scheduled_at || null,
      pendingJobs: pendingCount,
      runningJobs: runningCount,
      recentErrors: errorCount,
    };
  }
}
