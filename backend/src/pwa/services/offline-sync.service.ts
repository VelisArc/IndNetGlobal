import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { SyncQueueEntity, SyncOperationType, SyncStatus } from '../entities/sync-queue.entity';
import { DeviceEntity } from '../entities/device.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface SyncConflict {
  queueItem: SyncQueueEntity;
  serverData: Record<string, any>;
  clientData: Record<string, any>;
}

@Injectable()
export class OfflineSyncService {
  private readonly logger = new Logger(OfflineSyncService.name);
  private readonly BATCH_SIZE = 50;
  private readonly CONFLICT_RETRY_DELAY = 5000;

  constructor(
    @InjectRepository(SyncQueueEntity)
    private readonly syncQueueRepo: Repository<SyncQueueEntity>,
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async enqueueOperation(
    deviceId: string,
    organizationId: string,
    userId: string,
    entityType: string,
    entityId: string | null,
    operation: SyncOperationType,
    payload: Record<string, any>,
    originalData?: Record<string, any>
  ): Promise<SyncQueueEntity> {
    const queueItem = this.syncQueueRepo.create({
      device_id: deviceId,
      organization_id: organizationId,
      user_id: userId,
      entity_type: entityType,
      entity_id: entityId,
      operation,
      payload,
      original_data: originalData,
      status: SyncStatus.PENDING,
    });

    const saved = await this.syncQueueRepo.save(queueItem);
    this.logger.debug(`Enqueued ${operation} for ${entityType}:${entityId} on device ${deviceId}`);

    // Try to process immediately if device is online
    await this.processQueueForDevice(deviceId);

    return saved;
  }

  async enqueueBatch(
    deviceId: string,
    organizationId: string,
    userId: string,
    operations: Array<{
      entityType: string;
      entityId: string | null;
      operation: SyncOperationType;
      payload: Record<string, any>;
      originalData?: Record<string, any>;
    }>
  ): Promise<SyncQueueEntity[]> {
    const queueItems = operations.map(op =>
      this.syncQueueRepo.create({
        device_id: deviceId,
        organization_id: organizationId,
        user_id: userId,
        entity_type: op.entityType,
        entity_id: op.entityId,
        operation: op.operation,
        payload: op.payload,
        original_data: op.originalData,
        status: SyncStatus.PENDING,
      })
    );

    const saved = await this.syncQueueRepo.save(queueItems);
    this.logger.log(`Enqueued batch of ${saved.length} operations for device ${deviceId}`);

    await this.processQueueForDevice(deviceId);

    return saved;
  }

  async processQueueForDevice(deviceId: string): Promise<{ processed: number; failed: number; conflicts: number }> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device || !device.is_active) {
      this.logger.warn(`Device ${deviceId} not found or inactive`);
      return { processed: 0, failed: 0, conflicts: 0 };
    }

    const pendingItems = await this.syncQueueRepo.find({
      where: {
        device_id: deviceId,
        status: In([SyncStatus.PENDING, SyncStatus.FAILED]),
      },
      order: { created_at: 'ASC' },
      take: this.BATCH_SIZE,
    });

    let processed = 0;
    let failed = 0;
    let conflicts = 0;

    for (const item of pendingItems) {
      try {
        item.status = SyncStatus.PROCESSING;
        item.retry_count++;
        await this.syncQueueRepo.save(item);

        const result = await this.processSyncItem(item);

        if (result === 'conflict') {
          conflicts++;
          item.status = SyncStatus.CONFLICT;
          await this.handleConflict(item);
        } else if (result === 'success') {
          processed++;
          item.status = SyncStatus.COMPLETED;
          item.completed_at = new Date();
        } else {
          failed++;
          if (item.retry_count >= item.max_retries) {
            item.status = SyncStatus.FAILED;
          } else {
            item.status = SyncStatus.PENDING;
          }
          item.error_message = result;
        }

        item.processed_at = new Date();
        await this.syncQueueRepo.save(item);

        // Emit event for real-time updates
        this.eventEmitter.emit('pwa.sync.item.processed', {
          deviceId,
          itemId: item.id,
          status: item.status,
        });
      } catch (error) {
        this.logger.error(`Failed to process sync item ${item.id}: ${error.message}`);
        failed++;
        item.status = SyncStatus.FAILED;
        item.error_message = error.message;
        item.processed_at = new Date();
        await this.syncQueueRepo.save(item);
      }
    }

    // Update device last sync time
    if (processed > 0) {
      device.last_sync_at = new Date();
      await this.deviceRepo.save(device);
    }

    return { processed, failed, conflicts };
  }

  private async processSyncItem(item: SyncQueueEntity): Promise<'success' | 'conflict' | string> {
    // This is a generic processor - in reality, each entity type would have its own handler
    // For now, we simulate the processing
    this.logger.debug(`Processing ${item.operation} for ${item.entity_type}:${item.entity_id}`);

    // Simulate server-side validation and conflict detection
    // In real implementation, this would call the appropriate service for the entity type
    const hasConflict = await this.detectConflict(item);

    if (hasConflict) {
      return 'conflict';
    }

    // Apply the operation
    await this.applyOperation(item);

    return 'success';
  }

  private async detectConflict(item: SyncQueueEntity): Promise<boolean> {
    // Check if the entity has been modified on the server since the client last synced
    // This is a simplified check - real implementation would compare versions/timestamps
    if (!item.entity_id || item.operation === SyncOperationType.CREATE) {
      return false;
    }

    // For demo purposes, randomly return conflict for some operations
    // Real implementation would query the actual entity and compare versions
    return Math.random() < 0.05; // 5% conflict rate for demo
  }

  private async applyOperation(item: SyncQueueEntity): Promise<void> {
    // In real implementation, this would delegate to the appropriate service
    // e.g., ProductService, OrderService, InventoryService, etc.
    this.logger.debug(`Applied ${item.operation} for ${item.entity_type}:${item.entity_id}`);
  }

  private async handleConflict(item: SyncQueueEntity): Promise<void> {
    // Fetch current server data
    const serverData = await this.fetchServerData(item.entity_type, item.entity_id!);

    // Store conflict info for resolution
    item.conflict_resolution = {
      strategy: 'server_wins', // Default strategy
      resolved_data: serverData,
    };

    this.logger.warn(`Conflict detected for ${item.entity_type}:${item.entity_id}`);
    this.eventEmitter.emit('pwa.sync.conflict', {
      deviceId: item.device_id,
      itemId: item.id,
      entityType: item.entity_type,
      entityId: item.entity_id,
      clientData: item.payload,
      serverData,
    });
  }

  private async fetchServerData(entityType: string, entityId: string): Promise<Record<string, any>> {
    // In real implementation, fetch from the appropriate repository
    return { id: entityId, _server_version: Date.now() };
  }

  async resolveConflict(
    itemId: string,
    strategy: 'server_wins' | 'client_wins' | 'merge' | 'manual',
    resolvedData?: Record<string, any>,
    resolvedBy?: string
  ): Promise<SyncQueueEntity> {
    const item = await this.syncQueueRepo.findOne({ where: { id: itemId } });
    if (!item) {
      throw new Error(`Sync queue item ${itemId} not found`);
    }

    if (item.status !== SyncStatus.CONFLICT) {
      throw new Error(`Item ${itemId} is not in conflict state`);
    }

    let finalData: Record<string, any>;

    switch (strategy) {
      case 'server_wins':
        finalData = item.conflict_resolution?.resolved_data || {};
        break;
      case 'client_wins':
        finalData = item.payload;
        break;
      case 'merge':
        finalData = { ...item.conflict_resolution?.resolved_data, ...item.payload, ...resolvedData };
        break;
      case 'manual':
        if (!resolvedData) {
          throw new Error('Manual resolution requires resolvedData');
        }
        finalData = resolvedData;
        break;
    }

    item.conflict_resolution = {
      strategy,
      resolved_data: finalData,
      resolved_by: resolvedBy,
      resolved_at: new Date(),
    };

    // Re-process with resolved data
    item.payload = finalData;
    item.status = SyncStatus.PENDING;
    item.retry_count = 0;

    const saved = await this.syncQueueRepo.save(item);

    // Process immediately
    await this.processQueueForDevice(item.device_id);

    return saved;
  }

  async getSyncStatus(deviceId: string): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    conflicts: number;
    lastSyncAt: Date | null;
  }> {
    const counts = await this.syncQueueRepo
      .createQueryBuilder('sq')
      .select('sq.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('sq.device_id = :deviceId', { deviceId })
      .groupBy('sq.status')
      .getRawMany();

    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });

    const statusMap = counts.reduce((acc, c) => {
      acc[c.status] = parseInt(c.count, 10);
      return acc;
    }, {} as Record<string, number>);

    return {
      pending: statusMap[SyncStatus.PENDING] || 0,
      processing: statusMap[SyncStatus.PROCESSING] || 0,
      completed: statusMap[SyncStatus.COMPLETED] || 0,
      failed: statusMap[SyncStatus.FAILED] || 0,
      conflicts: statusMap[SyncStatus.CONFLICT] || 0,
      lastSyncAt: device?.last_sync_at || null,
    };
  }

  async getPendingConflicts(deviceId: string): Promise<SyncQueueEntity[]> {
    return this.syncQueueRepo.find({
      where: {
        device_id: deviceId,
        status: SyncStatus.CONFLICT,
      },
      order: { created_at: 'ASC' },
    });
  }

  async retryFailedOperations(deviceId: string): Promise<number> {
    const failedItems = await this.syncQueueRepo.find({
      where: {
        device_id: deviceId,
        status: SyncStatus.FAILED,
      },
    });

    for (const item of failedItems) {
      item.status = SyncStatus.PENDING;
      item.retry_count = 0;
      item.error_message = null;
      await this.syncQueueRepo.save(item);
    }

    await this.processQueueForDevice(deviceId);

    return failedItems.length;
  }

  async clearCompletedItems(deviceId: string, olderThanDays = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const result = await this.syncQueueRepo
      .createQueryBuilder()
      .delete()
      .where('device_id = :deviceId', { deviceId })
      .andWhere('status = :status', { status: SyncStatus.COMPLETED })
      .andWhere('completed_at < :cutoff', { cutoff: cutoffDate })
      .execute();

    return result.affected || 0;
  }
}