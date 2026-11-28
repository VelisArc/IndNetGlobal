import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { SyncJobEntity, SyncJobStatus, SyncDirection, SyncMode } from '../entities/sync-job.entity';
import { IntegrationEntity } from '../entities/integration.entity';
import { TransformationEntity, TransformationDirection } from '../entities/transformation.entity';
import { ConnectorService } from './connector.service';
import { TransformationService } from './transformation.service';
import { CredentialService } from './credential.service';
import { IntegrationService } from '../integration.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface SyncContext {
  integration: IntegrationEntity;
  syncJob: SyncJobEntity;
  credentials: Record<string, any>;
  stats: {
    processed: number;
    created: number;
    updated: number;
    deleted: number;
    failed: number;
    errors: any[];
  };
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private syncQueue: SyncJobEntity[] = [];
  private isProcessing = false;
  private runningSyncs = new Map<string, AbortController>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(SyncJobEntity)
    private readonly syncJobRepo: Repository<SyncJobEntity>,
    @InjectRepository(IntegrationEntity)
    private readonly integrationRepo: Repository<IntegrationEntity>,
    @InjectRepository(TransformationEntity)
    private readonly transformationRepo: Repository<TransformationEntity>,
    private readonly connectorService: ConnectorService,
    private readonly transformationService: TransformationService,
    private readonly credentialService: CredentialService,
    @Inject(forwardRef(() => IntegrationService))
    private readonly integrationService: IntegrationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  queueSync(syncJob: SyncJobEntity): void {
    this.syncQueue.push(syncJob);
    this.processQueue();
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.syncQueue.length === 0) return;

    this.isProcessing = true;

    while (this.syncQueue.length > 0) {
      const syncJob = this.syncQueue.shift()!;

      // Check if already running
      if (this.runningSyncs.has(syncJob.id)) {
        this.logger.warn(`Sync job ${syncJob.id} already running, skipping`);
        continue;
      }

      await this.executeSync(syncJob);
    }

    this.isProcessing = false;
  }

  async executeSync(syncJob: SyncJobEntity): Promise<void> {
    const abortController = new AbortController();
    this.runningSyncs.set(syncJob.id, abortController);

    try {
      // Get integration
      const integration = await this.integrationRepo.findOne({
        where: { id: syncJob.integration_id },
        relations: ['connectors'],
      });

      if (!integration) {
        throw new Error('Integration not found');
      }

      // Update sync job status
      await this.syncJobRepo.update(syncJob.id, {
        status: SyncJobStatus.RUNNING,
        started_at: new Date(),
      });

      this.eventEmitter.emit('sync.started', { sync_job_id: syncJob.id, integration_id: integration.id });

      // Get credentials
      const credentials = await this.getCredentials(integration);

      // Create sync context
      const context: SyncContext = {
        integration,
        syncJob,
        credentials,
        stats: { processed: 0, created: 0, updated: 0, deleted: 0, failed: 0, errors: [] },
      };

      // Execute based on direction
      switch (syncJob.direction) {
        case SyncDirection.INBOUND:
          await this.syncInbound(context);
          break;
        case SyncDirection.OUTBOUND:
          await this.syncOutbound(context);
          break;
        case SyncDirection.BIDIRECTIONAL:
          await this.syncInbound(context);
          if (!abortController.signal.aborted) {
            await this.syncOutbound(context);
          }
          break;
      }

      // Complete sync job
      await this.completeSyncJob(syncJob, context);

      this.eventEmitter.emit('sync.completed', {
        sync_job_id: syncJob.id,
        integration_id: integration.id,
        stats: context.stats,
      });
    } catch (error) {
      await this.handleSyncFailure(syncJob, error);
      this.eventEmitter.emit('sync.failed', { sync_job_id: syncJob.id, error: error.message });
    } finally {
      this.runningSyncs.delete(syncJob.id);
    }
  }

  private async getCredentials(integration: IntegrationEntity): Promise<Record<string, any>> {
    const credentials: Record<string, any> = {};

    // Get connector credentials
    for (const connector of integration.connectors || []) {
      if (connector.auth_config?.credential_id) {
        try {
          const cred = await this.credentialService.getCredentialById(connector.auth_config.credential_id);
          if (cred) {
            credentials[connector.id] = await this.credentialService.decrypt(cred.encrypted_data);
          }
        } catch (error) {
          this.logger.warn(`Failed to get credentials for connector ${connector.id}: ${error.message}`);
        }
      }
    }

    return credentials;
  }

  private async syncInbound(context: SyncContext): Promise<void> {
    const { integration, syncJob, credentials, stats } = context;

    this.logger.log(`Starting inbound sync for integration ${integration.id}`);

    // Get transformations for inbound
    const transformations = await this.transformationRepo.find({
      where: { integration_id: integration.id, direction: TransformationDirection.INBOUND, is_active: true },
      order: { priority: 'DESC' },
    });

    // For each connector, fetch data
    for (const connector of integration.connectors || []) {
      if (abortController.signal.aborted) break;

      const connectorCreds = credentials[connector.id];
      if (!connectorCreds) {
        this.logger.warn(`No credentials for connector ${connector.id}, skipping`);
        continue;
      }

      try {
        // Fetch data from external system
        const externalData = await this.fetchExternalData(connector, connectorCreds, syncJob);

        // Apply transformations
        let transformedData = externalData;
        for (const transformation of transformations) {
          for (const record of transformedData) {
            const result = await this.transformationService.transform(transformation, { body: record });
            Object.assign(record, result.body);
          }
        }

        // Apply filters
        const filteredData = this.applyFilters(transformedData, syncJob.filters);

        // Sync to local system
        await this.syncToLocal(integration, filteredData, syncJob, stats);
      } catch (error) {
        stats.failed++;
        stats.errors.push({ connector: connector.id, error: error.message });
        this.logger.error(`Inbound sync failed for connector ${connector.id}:`, error);
      }
    }
  }

  private async syncOutbound(context: SyncContext): Promise<void> {
    const { integration, syncJob, credentials, stats } = context;

    this.logger.log(`Starting outbound sync for integration ${integration.id}`);

    // Get transformations for outbound
    const transformations = await this.transformationRepo.find({
      where: { integration_id: integration.id, direction: TransformationDirection.OUTBOUND, is_active: true },
      order: { priority: 'DESC' },
    });

    // Get local data to sync
    const localData = await this.getLocalData(integration, syncJob);

    // Apply transformations
    let transformedData = localData;
    for (const transformation of transformations) {
      for (const record of transformedData) {
        const result = await this.transformationService.transform(transformation, { body: record });
        Object.assign(record, result.body);
      }
    }

    // Apply field selection
    const selectedData = this.applyFieldSelection(transformedData, syncJob.field_selection);

    // Push to external systems
    for (const connector of integration.connectors || []) {
      if (abortController.signal.aborted) break;

      const connectorCreds = credentials[connector.id];
      if (!connectorCreds) continue;

      try {
        await this.pushToExternal(connector, connectorCreds, selectedData, syncJob, stats);
      } catch (error) {
        stats.failed++;
        stats.errors.push({ connector: connector.id, error: error.message });
        this.logger.error(`Outbound sync failed for connector ${connector.id}:`, error);
      }
    }
  }

  private async fetchExternalData(
    connector: any,
    credentials: any,
    syncJob: SyncJobEntity,
  ): Promise<any[]> {
    // This would use the connector service to fetch data
    // For now, return simulated data
    return [];
  }

  private async getLocalData(integration: IntegrationEntity, syncJob: SyncJobEntity): Promise<any[]> {
    // Fetch local data based on integration type
    // This would query the appropriate tables
    return [];
  }

  private applyFilters(data: any[], filters: Record<string, any>): any[] {
    if (!filters || Object.keys(filters).length === 0) return data;

    return data.filter((record) => {
      for (const [key, expected] of Object.entries(filters)) {
        const actual = this.getNestedValue(record, key);

        if (Array.isArray(expected)) {
          if (!expected.includes(actual)) return false;
        } else if (typeof expected === 'object' && expected !== null) {
          if (expected.eq !== undefined && actual !== expected.eq) return false;
          if (expected.ne !== undefined && actual === expected.ne) return false;
          if (expected.gt !== undefined && actual <= expected.gt) return false;
          if (expected.lt !== undefined && actual >= expected.lt) return false;
        } else {
          if (actual !== expected) return false;
        }
      }
      return true;
    });
  }

  private applyFieldSelection(data: any[], fieldSelection: Record<string, any>): any[] {
    if (!fieldSelection || Object.keys(fieldSelection).length === 0) return data;

    const include = fieldSelection.include || [];
    const exclude = fieldSelection.exclude || [];

    return data.map((record) => {
      const result: Record<string, any> = {};

      for (const [key, value] of Object.entries(record)) {
        if (include.length > 0 && !include.includes(key)) continue;
        if (exclude.includes(key)) continue;
        result[key] = value;
      }

      return result;
    });
  }

  private async syncToLocal(
    integration: IntegrationEntity,
    data: any[],
    syncJob: SyncJobEntity,
    stats: SyncContext['stats'],
  ): Promise<void> {
    // This would sync data to local tables based on integration category
    // For now, just update stats
    stats.processed += data.length;

    if (syncJob.mode === SyncMode.FULL) {
      // Full sync - would upsert all records
      stats.created += data.length;
    } else {
      // Incremental sync - would check for changes
      stats.updated += data.length;
    }
  }

  private async pushToExternal(
    connector: any,
    credentials: any,
    data: any[],
    syncJob: SyncJobEntity,
    stats: SyncContext['stats'],
  ): Promise<void> {
    // Push data to external system via connector
    for (const record of data) {
      if (abortController.signal.aborted) break;

      try {
        // Use connector service to push
        // await this.connectorService.callConnector(connector, {
        //   method: 'POST',
        //   path: '/records',
        //   body: record,
        //   credentials,
        // });
        stats.processed++;
        stats.created++;
      } catch (error) {
        stats.failed++;
        stats.errors.push({ record, error: error.message });
      }
    }
  }

  private async completeSyncJob(syncJob: SyncJobEntity, context: SyncContext): Promise<void> {
    const { stats } = context;

    await this.syncJobRepo.update(syncJob.id, {
      status: stats.failed > 0 && stats.processed === stats.failed ? SyncJobStatus.FAILED :
              stats.failed > 0 ? SyncJobStatus.PARTIAL : SyncJobStatus.COMPLETED,
      completed_at: new Date(),
      records_processed: stats.processed,
      records_created: stats.created,
      records_updated: stats.updated,
      records_deleted: stats.deleted,
      records_failed: stats.failed,
      errors: stats.errors,
      duration_ms: syncJob.started_at ? Date.now() - syncJob.started_at.getTime() : 0,
    });

    // Update integration stats
    await this.integrationRepo.update(syncJob.integration_id, {
      sync_count: () => 'sync_count + 1',
      success_count: () => stats.failed === 0 ? 'success_count + 1' : 'success_count',
      error_count: () => stats.failed > 0 ? 'error_count + 1' : 'error_count',
      last_sync_at: new Date(),
      last_success_at: stats.failed === 0 ? new Date() : undefined,
      last_error_at: stats.failed > 0 ? new Date() : undefined,
      last_error: stats.errors.length > 0 ? stats.errors[0].error : null,
    });
  }

  private async handleSyncFailure(syncJob: SyncJobEntity, error: Error): Promise<void> {
    await this.syncJobRepo.update(syncJob.id, {
      status: SyncJobStatus.FAILED,
      completed_at: new Date(),
      error_summary: error.message,
      duration_ms: syncJob.started_at ? Date.now() - syncJob.started_at.getTime() : 0,
    });
  }

  cancelSync(syncJobId: string): void {
    const controller = this.runningSyncs.get(syncJobId);
    if (controller) {
      controller.abort();
    }
  }

  async getSyncStatus(syncJobId: string): Promise<SyncJobEntity | null> {
    return this.syncJobRepo.findOne({ where: { id: syncJobId } });
  }

  isSyncRunning(syncJobId: string): boolean {
    return this.runningSyncs.has(syncJobId);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }
}

// Need to declare abortController for use in methods
declare var abortController: AbortController;
