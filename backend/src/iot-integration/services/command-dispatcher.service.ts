import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  DeviceEntity,
  DeviceStatus,
} from '../entities/device.entity';
import {
  DeviceCommandEntity,
  CommandType,
  CommandStatus,
  CommandPriority,
  CommandPayload,
  CommandOptions,
  CommandResponse,
} from '../entities/device-command.entity';
import { DeviceRegistryService } from './device-registry.service';
import { ProtocolAdapterService } from './protocol-adapter.service';

interface SendCommandOptions {
  deviceId: string;
  correlationId?: string;
  idempotencyKey?: string;
  type?: CommandType;
  priority?: CommandPriority;
  payload: CommandPayload;
  options?: CommandOptions;
  createdBy: string;
}

interface BulkCommandOptions {
  deviceIds: string[];
  correlationId?: string;
  type?: CommandType;
  priority?: CommandPriority;
  payload: CommandPayload;
  options?: CommandOptions;
  createdBy: string;
}

@Injectable()
export class CommandDispatcherService {
  private readonly logger = new Logger(CommandDispatcherService.name);
  private commandQueue: Map<string, DeviceCommandEntity[]> = new Map(); // deviceId -> commands
  private processingCommands: Set<string> = new Set();

  constructor(
    @InjectRepository(DeviceCommandEntity)
    private readonly commandRepo: Repository<DeviceCommandEntity>,
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => DeviceRegistryService))
    private readonly deviceRegistry: DeviceRegistryService,
    @Inject(forwardRef(() => ProtocolAdapterService))
    private readonly protocolAdapter: ProtocolAdapterService,
  ) {}

  // ============================================================
  // Command Sending
  // ============================================================

  async sendCommand(options: SendCommandOptions): Promise<DeviceCommandEntity> {
    const device = await this.deviceRepo.findOne({ where: { id: options.deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    if (device.status !== DeviceStatus.ONLINE && options.type !== CommandType.QUEUED) {
      throw new BadRequestException('Device is not online');
    }

    // Check idempotency
    if (options.idempotencyKey) {
      const existing = await this.commandRepo.findOne({
        where: { idempotencyKey: options.idempotencyKey }
      });
      if (existing) {
        this.logger.log(`Idempotent command detected, returning existing: ${existing.id}`);
        return existing;
      }
    }

    const command = this.commandRepo.create({
      deviceId: options.deviceId,
      correlationId: options.correlationId,
      idempotencyKey: options.idempotencyKey,
      type: options.type || CommandType.DIRECT,
      status: CommandStatus.PENDING,
      priority: options.priority || CommandPriority.NORMAL,
      payload: options.payload,
      options: options.options || {},
      createdBy: options.createdBy,
    });

    const saved = await this.commandRepo.save(command);

    // Queue for processing
    await this.queueCommand(saved);

    this.eventEmitter.emit('iot.command.queued', { command: saved });
    return saved;
  }

  async sendBulkCommand(options: BulkCommandOptions): Promise<{
    commands: DeviceCommandEntity[];
    failed: Array<{ deviceId: string; error: string }>;
  }> {
    const commands: DeviceCommandEntity[] = [];
    const failed: Array<{ deviceId: string; error: string }> = [];

    for (const deviceId of options.deviceIds) {
      try {
        const command = await this.sendCommand({
          deviceId,
          correlationId: options.correlationId,
          type: options.type || CommandType.MULTICAST,
          priority: options.priority,
          payload: options.payload,
          options: options.options,
          createdBy: options.createdBy,
        });
        commands.push(command);
      } catch (error) {
        failed.push({ deviceId, error: error.message });
      }
    }

    this.eventEmitter.emit('iot.command.bulk_queued', { count: commands.length, failed: failed.length });
    return { commands, failed };
  }

  async sendCommandToGroup(
    groupId: string,
    options: Omit<BulkCommandOptions, 'deviceIds'>,
  ): Promise<{
    commands: DeviceCommandEntity[];
    failed: Array<{ deviceId: string; error: string }>;
  }> {
    // Get devices in group (would need DeviceGroupEntity relation)
    // For now, return empty
    return { commands: [], failed: [] };
  }

  // ============================================================
  // Command Processing
  // ============================================================

  private async queueCommand(command: DeviceCommandEntity): Promise<void> {
    const deviceId = command.deviceId;

    if (!this.commandQueue.has(deviceId)) {
      this.commandQueue.set(deviceId, []);
    }

    const queue = this.commandQueue.get(deviceId)!;

    // Insert by priority (higher priority first)
    const insertIndex = queue.findIndex(c => c.priority < command.priority);
    if (insertIndex === -1) {
      queue.push(command);
    } else {
      queue.splice(insertIndex, 0, command);
    }

    // Trigger processing if not already processing
    if (!this.processingCommands.has(deviceId)) {
      this.processCommandQueue(deviceId);
    }
  }

  private async processCommandQueue(deviceId: string): Promise<void> {
    if (this.processingCommands.has(deviceId)) return;

    this.processingCommands.add(deviceId);

    try {
      const queue = this.commandQueue.get(deviceId);
      if (!queue || queue.length === 0) return;

      const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
      if (!device) {
        this.logger.warn(`Device ${deviceId} not found, clearing queue`);
        this.commandQueue.delete(deviceId);
        return;
      }

      if (device.status !== DeviceStatus.ONLINE) {
        this.logger.log(`Device ${deviceId} is offline, keeping commands queued`);
        return;
      }

      // Process commands in priority order
      while (queue.length > 0) {
        const command = queue.shift()!;

        if (command.status !== CommandStatus.PENDING && command.status !== CommandStatus.QUEUED) {
          continue;
        }

        await this.executeCommand(command);

        // Small delay between commands to avoid overwhelming device
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    } finally {
      this.processingCommands.delete(deviceId);

      // Check if more commands were added while processing
      const queue = this.commandQueue.get(deviceId);
      if (queue && queue.length > 0) {
        this.processCommandQueue(deviceId);
      }
    }
  }

  private async executeCommand(command: DeviceCommandEntity): Promise<void> {
    const startTime = Date.now();

    try {
      command.status = CommandStatus.SENT;
      command.sentAt = new Date();
      await this.commandRepo.save(command);

      // Get protocol adapter
      const adapter = this.protocolAdapter.getAdapterForDevice(
        await this.deviceRepo.findOne({ where: { id: command.deviceId } }) || ({} as any)
      );

      if (!adapter) {
        throw new Error('No protocol adapter available for device');
      }

      // Find appropriate data stream for command
      // In production, this would be more sophisticated
      const streamName = command.payload.method;

      command.status = CommandStatus.DELIVERED;
      command.deliveredAt = new Date();
      await this.commandRepo.save(command);

      // Send via protocol adapter
      await adapter.publish(
        await this.deviceRepo.findOne({ where: { id: command.deviceId } }) || ({} as any),
        { name: streamName } as any,
        command.payload,
      );

      command.status = CommandStatus.ACKNOWLEDGED;
      command.acknowledgedAt = new Date();
      await this.commandRepo.save(command);

      // Wait for response if required
      if (command.options?.requiresAck) {
        command.status = CommandStatus.EXECUTING;
        await this.commandRepo.save(command);

        // In production, wait for actual response via callback/webhook
        // For now, simulate
        await this.waitForResponse(command);
      }

      command.status = CommandStatus.COMPLETED;
      command.completedAt = new Date();
      command.response = {
        success: true,
        executionTimeMs: Date.now() - startTime,
        deviceTimestamp: new Date(),
      };
      await this.commandRepo.save(command);

      this.eventEmitter.emit('iot.command.completed', { command });
    } catch (error) {
      this.logger.error(`Command ${command.id} failed:`, error);

      command.status = CommandStatus.FAILED;
      command.errorMessage = error.message;
      command.completedAt = new Date();
      command.response = {
        success: false,
        error: {
          code: 'EXECUTION_FAILED',
          message: error.message,
        },
        executionTimeMs: Date.now() - startTime,
      };
      await this.commandRepo.save(command);

      // Handle retry
      await this.handleRetry(command);

      this.eventEmitter.emit('iot.command.failed', { command, error });
    }
  }

  private async waitForResponse(command: DeviceCommandEntity): Promise<void> {
    const timeout = command.options?.timeoutSeconds || 30;
    const startTime = Date.now();

    while (Date.now() - startTime < timeout * 1000) {
      // In production, check for response via callback or polling
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Timeout
    throw new Error('Command response timeout');
  }

  private async handleRetry(command: DeviceCommandEntity): Promise<void> {
    const retryPolicy = command.options?.retryPolicy;
    if (!retryPolicy || command.retryCount >= retryPolicy.maxRetries) {
      this.eventEmitter.emit('iot.command.max_retries_exceeded', { command });
      return;
    }

    command.retryCount++;
    command.status = CommandStatus.QUEUED;
    command.errorMessage = `Retry ${command.retryCount}/${retryPolicy.maxRetries}: ${command.errorMessage}`;
    await this.commandRepo.save(command);

    // Schedule retry with backoff
    const delay = retryPolicy.backoffMs * Math.pow(retryPolicy.backoffMultiplier, command.retryCount - 1);

    setTimeout(async () => {
      await this.queueCommand(command);
    }, delay);
  }

  // ============================================================
  // Command Querying
  // ============================================================

  async getCommand(deviceId: string, commandId: string): Promise<DeviceCommandEntity> {
    const command = await this.commandRepo.findOne({
      where: { id: commandId, deviceId }
    });
    if (!command) throw new NotFoundException('Command not found');
    return command;
  }

  async listCommands(
    deviceId: string,
    filters: {
      status?: CommandStatus;
      type?: CommandType;
      from?: Date;
      to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: DeviceCommandEntity[]; total: number }> {
    const { status, type, from, to, page = 1, limit = 50 } = filters;

    const qb = this.commandRepo
      .createQueryBuilder('cmd')
      .where('cmd.deviceId = :deviceId', { deviceId });

    if (status) qb.andWhere('cmd.status = :status', { status });
    if (type) qb.andWhere('cmd.type = :type', { type });
    if (from) qb.andWhere('cmd.created_at >= :from', { from });
    if (to) qb.andWhere('cmd.created_at <= :to', { to });

    qb.orderBy('cmd.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async cancelCommand(deviceId: string, commandId: string): Promise<DeviceCommandEntity> {
    const command = await this.getCommand(deviceId, commandId);

    if (command.status === CommandStatus.COMPLETED ||
        command.status === CommandStatus.FAILED ||
        command.status === CommandStatus.CANCELLED) {
      throw new BadRequestException('Cannot cancel command in terminal state');
    }

    command.status = CommandStatus.CANCELLED;
    command.completedAt = new Date();
    await this.commandRepo.save(command);

    // Remove from queue if present
    const queue = this.commandQueue.get(deviceId);
    if (queue) {
      const index = queue.findIndex(c => c.id === commandId);
      if (index !== -1) queue.splice(index, 1);
    }

    this.eventEmitter.emit('iot.command.cancelled', { command });
    return command;
  }

  async retryCommand(deviceId: string, commandId: string): Promise<DeviceCommandEntity> {
    const command = await this.getCommand(deviceId, commandId);

    if (command.status !== CommandStatus.FAILED && command.status !== CommandStatus.TIMEOUT) {
      throw new BadRequestException('Can only retry failed or timed out commands');
    }

    // Create new command with same parameters
    const newCommand = this.commandRepo.create({
      deviceId: command.deviceId,
      correlationId: command.correlationId,
      type: command.type,
      status: CommandStatus.PENDING,
      priority: command.priority,
      payload: command.payload,
      options: command.options,
      createdBy: command.createdBy,
    });

    const saved = await this.commandRepo.save(newCommand);
    await this.queueCommand(saved);

    this.eventEmitter.emit('iot.command.retry', { originalCommand: command, newCommand: saved });
    return saved;
  }

  // ============================================================
  // Scheduled Commands
  // ============================================================

  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledCommands(): Promise<void> {
    const now = new Date();

    const scheduledCommands = await this.commandRepo
      .createQueryBuilder('cmd')
      .where('cmd.type = :type', { type: CommandType.SCHEDULED })
      .andWhere('cmd.status = :status', { status: CommandStatus.PENDING })
      .andWhere('cmd.options->>\'scheduledAt\' IS NOT NULL')
      .andWhere(`(cmd.options->>\'scheduledAt\')::timestamptz <= :now`, { now })
      .getMany();

    for (const command of scheduledCommands) {
      const scheduledAt = new Date(command.options?.scheduledAt);
      if (scheduledAt <= now) {
        command.status = CommandStatus.QUEUED;
        await this.commandRepo.save(command);
        await this.queueCommand(command);
      }
    }

    // Check for expired commands
    const expiredCommands = await this.commandRepo
      .createQueryBuilder('cmd')
      .where('cmd.options->>\'expiresAt\' IS NOT NULL')
      .andWhere('cmd.status IN (:...statuses)', {
        statuses: [CommandStatus.PENDING, CommandStatus.QUEUED, CommandStatus.SENT]
      })
      .andWhere(`(cmd.options->>\'expiresAt\')::timestamptz < :now`, { now })
      .getMany();

    for (const command of expiredCommands) {
      command.status = CommandStatus.CANCELLED;
      command.errorMessage = 'Command expired';
      command.completedAt = new Date();
      await this.commandRepo.save(command);
      this.eventEmitter.emit('iot.command.expired', { command });
    }
  }

  // ============================================================
  // Statistics
  // ============================================================

  async getCommandStats(deviceId: string, from?: Date, to?: Date): Promise<{
    total: number;
    byStatus: Record<CommandStatus, number>;
    byType: Record<CommandType, number>;
    avgExecutionTimeMs: number;
    successRate: number;
  }> {
    const qb = this.commandRepo
      .createQueryBuilder('cmd')
      .where('cmd.deviceId = :deviceId', { deviceId });

    if (from) qb.andWhere('cmd.created_at >= :from', { from });
    if (to) qb.andWhere('cmd.created_at <= :to', { to });

    const commands = await qb.getMany();

    const byStatus: Record<CommandStatus, number> = {
      [CommandStatus.PENDING]: 0,
      [CommandStatus.QUEUED]: 0,
      [CommandStatus.SENT]: 0,
      [CommandStatus.DELIVERED]: 0,
      [CommandStatus.ACKNOWLEDGED]: 0,
      [CommandStatus.EXECUTING]: 0,
      [CommandStatus.COMPLETED]: 0,
      [CommandStatus.FAILED]: 0,
      [CommandStatus.TIMEOUT]: 0,
      [CommandStatus.CANCELLED]: 0,
      [CommandStatus.REJECTED]: 0,
    };

    const byType: Record<CommandType, number> = {
      [CommandType.DIRECT]: 0,
      [CommandType.QUEUED]: 0,
      [CommandType.SCHEDULED]: 0,
      [CommandType.BROADCAST]: 0,
      [CommandType.MULTICAST]: 0,
    };

    let totalExecutionTime = 0;
    let completedCount = 0;
    let successCount = 0;

    for (const cmd of commands) {
      byStatus[cmd.status]++;
      byType[cmd.type]++;

      if (cmd.response?.executionTimeMs) {
        totalExecutionTime += cmd.response.executionTimeMs;
        completedCount++;
      }

      if (cmd.status === CommandStatus.COMPLETED) {
        successCount++;
      }
    }

    return {
      total: commands.length,
      byStatus,
      byType,
      avgExecutionTimeMs: completedCount > 0 ? totalExecutionTime / completedCount : 0,
      successRate: commands.length > 0 ? successCount / commands.length : 0,
    };
  }
}
