import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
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
  DeviceTemplateEntity,
} from '../entities/device-template.entity';
import {
  FirmwareEntity,
  FirmwareStatus,
  FirmwareUpdateStatus,
  UpdateStrategy,
  FirmwareMetadata,
  FirmwareUpdateCampaign,
  DeviceUpdateStatus,
} from '../entities/firmware.entity';
import { DeviceRegistryService } from './device-registry.service';
import { CommandDispatcherService } from './command-dispatcher.service';
import { ProtocolAdapterService } from './protocol-adapter.service';

interface CreateFirmwareDto {
  organizationId: string;
  templateId: string;
  metadata: FirmwareMetadata;
  createdBy: string;
}

interface PublishFirmwareDto {
  firmwareId: string;
  campaign?: FirmwareUpdateCampaign;
  publishedBy: string;
}

interface UpdateFirmwareDto {
  firmwareId: string;
  metadata?: Partial<FirmwareMetadata>;
  campaign?: Partial<FirmwareUpdateCampaign>;
  updatedBy: string;
}

export interface DeviceUpdateProgress {
  deviceId: string;
  status: FirmwareUpdateStatus;
  progress?: number;
  error?: string;
  currentVersion?: string;
  targetVersion?: string;
  startedAt?: string;
  completedAt?: string;
  retryCount: number;
  lastAttemptAt?: string;
}

@Injectable()
export class FirmwareManagementService {
  private readonly logger = new Logger(FirmwareManagementService.name);
  private activeCampaigns: Map<string, { firmware: FirmwareEntity; progress: Map<string, DeviceUpdateProgress> }> = new Map();

  constructor(
    @InjectRepository(FirmwareEntity)
    private readonly firmwareRepo: Repository<FirmwareEntity>,
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    @InjectRepository(DeviceTemplateEntity)
    private readonly templateRepo: Repository<DeviceTemplateEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => DeviceRegistryService))
    private readonly deviceRegistry: DeviceRegistryService,
    @Inject(forwardRef(() => CommandDispatcherService))
    private readonly commandDispatcher: CommandDispatcherService,
    @Inject(forwardRef(() => ProtocolAdapterService))
    private readonly protocolAdapter: ProtocolAdapterService,
  ) {}

  // ============================================================
  // Firmware CRUD
  // ============================================================

  async createFirmware(dto: CreateFirmwareDto): Promise<FirmwareEntity> {
    const template = await this.templateRepo.findOne({ where: { id: dto.templateId } });
    if (!template) throw new NotFoundException('Device template not found');

    // Check version uniqueness
    const existing = await this.firmwareRepo
      .createQueryBuilder('fw')
      .where('fw.templateId = :templateId', { templateId: dto.templateId })
      .andWhere("fw.metadata ->> 'version' = :version", { version: dto.metadata.version })
      .getOne();
    if (existing) throw new ConflictException('Firmware version already exists for this template');

    const firmware = this.firmwareRepo.create({
      organizationId: dto.organizationId,
      templateId: dto.templateId,
      metadata: dto.metadata,
      status: FirmwareStatus.DRAFT,
      createdBy: dto.createdBy,
    });

    const saved = await this.firmwareRepo.save(firmware);
    this.eventEmitter.emit('iot.firmware.created', { firmware: saved });
    return saved;
  }

  async getFirmware(organizationId: string, firmwareId: string): Promise<FirmwareEntity> {
    const firmware = await this.firmwareRepo.findOne({
      where: { id: firmwareId, organizationId },
      relations: ['template'],
    });
    if (!firmware) throw new NotFoundException('Firmware not found');
    return firmware;
  }

  async listFirmware(
    organizationId: string,
    filters: {
      templateId?: string;
      status?: FirmwareStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: FirmwareEntity[]; total: number }> {
    const { templateId, status, page = 1, limit = 20 } = filters;

    const qb = this.firmwareRepo
      .createQueryBuilder('fw')
      .where('fw.organizationId = :orgId', { orgId: organizationId });

    if (templateId) qb.andWhere('fw.templateId = :templateId', { templateId });
    if (status) qb.andWhere('fw.status = :status', { status });

    qb.orderBy('fw.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateFirmware(dto: UpdateFirmwareDto): Promise<FirmwareEntity> {
    const firmware = await this.firmwareRepo.findOne({ where: { id: dto.firmwareId } });
    if (!firmware) throw new NotFoundException('Firmware not found');

    if (firmware.status === FirmwareStatus.PUBLISHED) {
      throw new BadRequestException('Cannot update published firmware. Create a new version instead.');
    }

    if (dto.metadata) {
      firmware.metadata = { ...firmware.metadata, ...dto.metadata };
    }
    if (dto.campaign) {
      firmware.campaign = { ...firmware.campaign, ...dto.campaign };
    }
    firmware.updatedBy = dto.updatedBy;

    const saved = await this.firmwareRepo.save(firmware);
    this.eventEmitter.emit('iot.firmware.updated', { firmware: saved });
    return saved;
  }

  async deleteFirmware(organizationId: string, firmwareId: string): Promise<void> {
    const firmware = await this.getFirmware(organizationId, firmwareId);

    if (firmware.status === FirmwareStatus.PUBLISHED) {
      throw new BadRequestException('Cannot delete published firmware. Deprecate it instead.');
    }

    await this.firmwareRepo.remove(firmware);
    this.eventEmitter.emit('iot.firmware.deleted', { firmwareId, organizationId });
  }

  // ============================================================
  // Publishing & Campaigns
  // ============================================================

  async publishFirmware(dto: PublishFirmwareDto): Promise<FirmwareEntity> {
    const firmware = await this.firmwareRepo.findOne({ where: { id: dto.firmwareId } });
    if (!firmware) throw new NotFoundException('Firmware not found');

    if (firmware.status === FirmwareStatus.PUBLISHED) {
      throw new BadRequestException('Firmware is already published');
    }

    firmware.status = FirmwareStatus.PUBLISHED;
    firmware.publishedAt = new Date();
    firmware.updatedBy = dto.publishedBy;

    if (dto.campaign) {
      firmware.campaign = dto.campaign;
      // Validate campaign
      await this.validateCampaign(firmware.campaign, firmware.templateId);
    }

    const saved = await this.firmwareRepo.save(firmware);

    // Start campaign if configured
    if (saved.campaign) {
      await this.startCampaign(saved);
    }

    this.eventEmitter.emit('iot.firmware.published', { firmware: saved });
    return saved;
  }

  async deprecateFirmware(organizationId: string, firmwareId: string, replacementId?: string): Promise<FirmwareEntity> {
    const firmware = await this.getFirmware(organizationId, firmwareId);

    if (firmware.status !== FirmwareStatus.PUBLISHED) {
      throw new BadRequestException('Can only deprecate published firmware');
    }

    firmware.status = FirmwareStatus.DEPRECATED;
    firmware.deprecatedAt = new Date();

    if (replacementId) {
      const replacement = await this.firmwareRepo.findOne({ where: { id: replacementId } });
      if (!replacement) throw new NotFoundException('Replacement firmware not found');
      if (replacement.templateId !== firmware.templateId) {
        throw new BadRequestException('Replacement firmware must be for the same template');
      }
      firmware.replacementFirmwareId = replacementId;
    }

    const saved = await this.firmwareRepo.save(firmware);
    this.eventEmitter.emit('iot.firmware.deprecated', { firmware: saved });
    return saved;
  }

  private async validateCampaign(campaign: FirmwareUpdateCampaign, templateId: string): Promise<void> {
    if (!campaign.strategy) {
      throw new BadRequestException('Campaign strategy is required');
    }

    if (campaign.strategy === UpdateStrategy.STAGED && !campaign.stagedRollout) {
      throw new BadRequestException('Staged rollout configuration required for staged strategy');
    }

    if (campaign.strategy === UpdateStrategy.CANARY && !campaign.canaryConfig) {
      throw new BadRequestException('Canary configuration required for canary strategy');
    }

    // Validate target devices exist
    if (campaign.targetDevices?.length) {
      const count = await this.deviceRepo
        .createQueryBuilder('d')
        .where('d.id IN (:...ids)', { ids: campaign.targetDevices })
        .andWhere('d.templateId = :templateId', { templateId })
        .getCount();

      if (count !== campaign.targetDevices.length) {
        throw new BadRequestException('Some target devices not found or not matching template');
      }
    }

    if (campaign.targetGroups?.length) {
      // Validate groups exist and have devices
    }
  }

  private async startCampaign(firmware: FirmwareEntity): Promise<void> {
    if (!firmware.campaign) return;

    this.logger.log(`Starting firmware update campaign for ${firmware.metadata.version}`);

    const targetDevices = await this.getCampaignTargetDevices(firmware);

    // Initialize progress tracking
    const progress = new Map<string, DeviceUpdateProgress>();
    for (const device of targetDevices) {
      progress.set(device.id, {
        deviceId: device.id,
        status: FirmwareUpdateStatus.PENDING,
        currentVersion: device.metrics?.firmwareVersion || 'unknown',
        targetVersion: firmware.metadata.version,
        retryCount: 0,
      });
    }

    this.activeCampaigns.set(firmware.id, { firmware, progress });

    // Execute based on strategy
    switch (firmware.campaign.strategy) {
      case UpdateStrategy.IMMEDIATE:
        await this.executeImmediateRollout(firmware, targetDevices);
        break;
      case UpdateStrategy.SCHEDULED:
        await this.executeScheduledRollout(firmware, targetDevices);
        break;
      case UpdateStrategy.STAGED:
        await this.executeStagedRollout(firmware, targetDevices);
        break;
      case UpdateStrategy.CANARY:
        await this.executeCanaryRollout(firmware, targetDevices);
        break;
      case UpdateStrategy.MAINTENANCE_WINDOW:
        await this.executeMaintenanceWindowRollout(firmware, targetDevices);
        break;
    }

    this.eventEmitter.emit('iot.firmware.campaign_started', { firmwareId: firmware.id, deviceCount: targetDevices.length });
  }

  private async getCampaignTargetDevices(firmware: FirmwareEntity): Promise<DeviceEntity[]> {
    const qb = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.templateId = :templateId', { templateId: firmware.templateId })
      .andWhere('d.status IN (:...statuses)', {
        statuses: [DeviceStatus.ONLINE, DeviceStatus.ACTIVATED, DeviceStatus.OFFLINE]
      });

    if (firmware.campaign?.targetDevices?.length) {
      qb.andWhere('d.id IN (:...ids)', { ids: firmware.campaign.targetDevices });
    }

    if (firmware.campaign?.targetGroups?.length) {
      // Join with device groups
      qb.innerJoin('d.groups', 'g', 'g.id IN (:...groupIds)', {
        groupIds: firmware.campaign.targetGroups
      });
    }

    if (firmware.campaign?.exclusionDevices?.length) {
      qb.andWhere('d.id NOT IN (:...ids)', { ids: firmware.campaign.exclusionDevices });
    }

    return qb.getMany();
  }

  private async executeImmediateRollout(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    this.logger.log(`Executing immediate rollout to ${devices.length} devices`);

    for (const device of devices) {
      await this.updateDeviceFirmware(firmware, device);
    }
  }

  private async executeScheduledRollout(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    this.logger.log(`Scheduling rollout to ${devices.length} devices`);
    // Commands will be sent via scheduled command mechanism
    for (const device of devices) {
      await this.scheduleDeviceUpdate(firmware, device);
    }
  }

  private async executeStagedRollout(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    const stages = firmware.campaign?.stagedRollout?.stages || [];
    if (stages.length === 0) {
      throw new BadRequestException('No stages defined for staged rollout');
    }

    this.logger.log(`Starting staged rollout with ${stages.length} stages`);

    let remainingDevices = [...devices];

    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      const stageDeviceCount = Math.ceil(remainingDevices.length * (stage.percentage / 100));
      const stageDevices = remainingDevices.splice(0, stageDeviceCount);

      this.logger.log(`Stage ${i + 1}: Updating ${stageDevices.length} devices (${stage.percentage}%)`);

      for (const device of stageDevices) {
        await this.updateDeviceFirmware(firmware, device);
      }

      // Wait for stage duration
      await this.waitForStageCompletion(firmware, stage);

      // Check success criteria
      if (stage.successCriteria && !firmware.campaign?.stagedRollout?.autoPromote) {
        const success = await this.evaluateStageSuccess(firmware, stage);
        if (!success) {
          this.logger.error(`Stage ${i + 1} failed success criteria, halting rollout`);
          await this.haltCampaign(firmware, `Stage ${i + 1} failed`);
          return;
        }
      }
    }
  }

  private async executeCanaryRollout(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    const canaryConfig = firmware.campaign?.canaryConfig;
    if (!canaryConfig) throw new BadRequestException('Canary config required');

    const canaryDevices = devices.filter(d => canaryConfig.deviceIds.includes(d.id));
    const remainingDevices = devices.filter(d => !canaryConfig.deviceIds.includes(d.id));

    this.logger.log(`Starting canary rollout to ${canaryDevices.length} devices`);

    // Update canary devices
    for (const device of canaryDevices) {
      await this.updateDeviceFirmware(firmware, device);
    }

    // Wait for canary period
    await this.waitForCanaryCompletion(firmware, canaryConfig);

    // Evaluate canary success
    const success = await this.evaluateCanarySuccess(firmware, canaryConfig);

    if (success) {
      this.logger.log('Canary successful, proceeding with full rollout');
      for (const device of remainingDevices) {
        await this.updateDeviceFirmware(firmware, device);
      }
    } else {
      this.logger.error('Canary failed, rolling back');
      await this.rollbackCanary(firmware, canaryDevices);
    }
  }

  private async executeMaintenanceWindowRollout(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    this.logger.log(`Scheduling maintenance window rollout for ${devices.length} devices`);
    // Schedule updates during maintenance windows
    for (const device of devices) {
      await this.scheduleDeviceUpdateInWindow(firmware, device);
    }
  }

  private async updateDeviceFirmware(firmware: FirmwareEntity, device: DeviceEntity): Promise<void> {
    const campaign = this.activeCampaigns.get(firmware.id);
    const progress = campaign?.progress.get(device.id);

    if (progress) {
      progress.status = FirmwareUpdateStatus.IN_PROGRESS;
      progress.startedAt = new Date().toISOString();
    }

    try {
      // Send firmware update command
      await this.commandDispatcher.sendCommand({
        deviceId: device.id,
        type: 'direct' as any,
        priority: 100,
        payload: {
          method: 'firmware.update',
          params: {
            version: firmware.metadata.version,
            downloadUrl: firmware.metadata.downloadUrl,
            checksum: firmware.metadata.checksum,
            checksumAlgorithm: firmware.metadata.checksumAlgorithm,
            sizeBytes: firmware.metadata.sizeBytes,
          },
        },
        options: {
          timeoutSeconds: 3600, // 1 hour
          requiresAck: true,
          retryPolicy: { maxRetries: 3, backoffMs: 5000, backoffMultiplier: 2 },
        },
        createdBy: 'firmware-campaign',
      });

      if (progress) {
        progress.status = FirmwareUpdateStatus.DOWNLOADING;
      }
    } catch (error) {
      this.logger.error(`Failed to initiate firmware update for device ${device.id}:`, error);
      if (progress) {
        progress.status = FirmwareUpdateStatus.FAILED;
        progress.error = error.message;
      }
    }
  }

  private async scheduleDeviceUpdate(firmware: FirmwareEntity, device: DeviceEntity): Promise<void> {
    // Schedule command for later execution
  }

  private async scheduleDeviceUpdateInWindow(firmware: FirmwareEntity, device: DeviceEntity): Promise<void> {
    // Schedule during maintenance window
  }

  private async waitForStageCompletion(firmware: FirmwareEntity, stage: any): Promise<void> {
    const durationMs = stage.durationHours * 3600000;
    await new Promise(resolve => setTimeout(resolve, durationMs));
  }

  private async evaluateStageSuccess(firmware: FirmwareEntity, stage: any): Promise<boolean> {
    const campaign = this.activeCampaigns.get(firmware.id);
    if (!campaign) return false;

    const stageDevices = Array.from(campaign.progress.values());
    const completed = stageDevices.filter(d => d.status === FirmwareUpdateStatus.COMPLETED).length;
    const failed = stageDevices.filter(d => d.status === FirmwareUpdateStatus.FAILED).length;
    const total = stageDevices.length;

    if (total === 0) return true;

    const successRate = completed / total;
    const errorRate = failed / total;

    return successRate >= stage.successCriteria.minSuccessRate &&
           errorRate <= stage.successCriteria.maxErrorRate;
  }

  private async waitForCanaryCompletion(firmware: FirmwareEntity, canaryConfig: any): Promise<void> {
    const durationMs = canaryConfig.durationHours * 3600000;
    await new Promise(resolve => setTimeout(resolve, durationMs));
  }

  private async evaluateCanarySuccess(firmware: FirmwareEntity, canaryConfig: any): Promise<boolean> {
    const campaign = this.activeCampaigns.get(firmware.id);
    if (!campaign) return false;

    const canaryDevices = Array.from(campaign.progress.values())
      .filter(d => canaryConfig.deviceIds.includes(d.deviceId));

    const completed = canaryDevices.filter(d => d.status === FirmwareUpdateStatus.COMPLETED).length;
    const failed = canaryDevices.filter(d => d.status === FirmwareUpdateStatus.FAILED).length;
    const total = canaryDevices.length;

    if (total === 0) return true;

    const successRate = completed / total;
    const errorRate = failed / total;

    return successRate >= canaryConfig.successCriteria.minSuccessRate &&
           errorRate <= canaryConfig.successCriteria.maxErrorRate;
  }

  private async rollbackCanary(firmware: FirmwareEntity, devices: DeviceEntity[]): Promise<void> {
    // Send rollback command to canary devices
    for (const device of devices) {
      await this.commandDispatcher.sendCommand({
        deviceId: device.id,
        type: 'direct' as any,
        priority: 200,
        payload: {
          method: 'firmware.rollback',
          params: {
            targetVersion: firmware.metadata.previousVersion,
          },
        },
        options: { requiresAck: true },
        createdBy: 'firmware-rollback',
      });
    }
  }

  private async haltCampaign(firmware: FirmwareEntity, reason: string): Promise<void> {
    this.activeCampaigns.delete(firmware.id);
    this.eventEmitter.emit('iot.firmware.campaign_halted', { firmwareId: firmware.id, reason });
  }

  // ============================================================
  // Device Update Status
  // ============================================================

  async reportUpdateProgress(deviceId: string, update: DeviceUpdateProgress): Promise<void> {
    // Find active campaign for this device
    for (const [firmwareId, campaign] of this.activeCampaigns) {
      const progress = campaign.progress.get(deviceId);
      if (progress) {
        progress.status = update.status;
        progress.progress = update.progress;
        progress.error = update.error;
        progress.lastAttemptAt = new Date().toISOString();

        if (update.status === FirmwareUpdateStatus.COMPLETED) {
          progress.completedAt = new Date().toISOString();

          const device = await this.deviceRepo.findOne({
            where: { id: deviceId, organizationId: campaign.firmware.organizationId },
          });
          if (device) {
            const firmwareVersion = campaign.firmware.metadata.version;
            device.metrics = { ...device.metrics, firmwareVersion };
            device.currentState = { ...device.currentState, firmwareVersion };
            await this.deviceRepo.save(device);
            progress.currentVersion = firmwareVersion;
          } else {
            this.logger.warn(`Firmware update completed for missing device ${deviceId}`);
          }
        }

        this.eventEmitter.emit('iot.firmware.device_progress', {
          firmwareId,
          deviceId,
          progress
        });
        break;
      }
    }
  }

  async getCampaignProgress(firmwareId: string): Promise<{
    firmware: FirmwareEntity;
    totalDevices: number;
    byStatus: Record<FirmwareUpdateStatus, number>;
    devices: DeviceUpdateProgress[];
  }> {
    const firmware = await this.firmwareRepo.findOne({ where: { id: firmwareId } });
    if (!firmware) throw new NotFoundException('Firmware not found');

    const campaign = this.activeCampaigns.get(firmwareId);
    const devices = campaign ? Array.from(campaign.progress.values()) : [];

    const byStatus: Record<FirmwareUpdateStatus, number> = {
      [FirmwareUpdateStatus.PENDING]: 0,
      [FirmwareUpdateStatus.SCHEDULED]: 0,
      [FirmwareUpdateStatus.IN_PROGRESS]: 0,
      [FirmwareUpdateStatus.DOWNLOADING]: 0,
      [FirmwareUpdateStatus.VERIFYING]: 0,
      [FirmwareUpdateStatus.INSTALLING]: 0,
      [FirmwareUpdateStatus.REBOOTING]: 0,
      [FirmwareUpdateStatus.COMPLETED]: 0,
      [FirmwareUpdateStatus.FAILED]: 0,
      [FirmwareUpdateStatus.ROLLED_BACK]: 0,
      [FirmwareUpdateStatus.CANCELLED]: 0,
    };

    for (const d of devices) {
      byStatus[d.status]++;
    }

    return {
      firmware,
      totalDevices: devices.length,
      byStatus,
      devices,
    };
  }

  // ============================================================
  // Scheduled Tasks
  // ============================================================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkCampaignProgress(): Promise<void> {
    for (const [firmwareId, campaign] of this.activeCampaigns) {
      // Check for stalled updates
      const stalledThreshold = new Date(Date.now() - 2 * 3600000); // 2 hours

      for (const [deviceId, progress] of campaign.progress) {
        if (progress.status === FirmwareUpdateStatus.IN_PROGRESS ||
            progress.status === FirmwareUpdateStatus.DOWNLOADING ||
            progress.status === FirmwareUpdateStatus.INSTALLING) {

          if (progress.lastAttemptAt && new Date(progress.lastAttemptAt) < stalledThreshold) {
            progress.retryCount++;
            progress.status = FirmwareUpdateStatus.FAILED;
            progress.error = 'Update stalled';

            this.eventEmitter.emit('iot.firmware.device_stalled', {
              firmwareId,
              deviceId,
              retryCount: progress.retryCount
            });
          }
        }
      }

      // Check if campaign complete
      const allTerminal = Array.from(campaign.progress.values()).every(
        d => [FirmwareUpdateStatus.COMPLETED, FirmwareUpdateStatus.FAILED, FirmwareUpdateStatus.CANCELLED, FirmwareUpdateStatus.ROLLED_BACK].includes(d.status)
      );

      if (allTerminal) {
        this.activeCampaigns.delete(firmwareId);
        this.eventEmitter.emit('iot.firmware.campaign_completed', { firmwareId });
      }
    }
  }

  // ============================================================
  // Template Firmware Management
  // ============================================================

  async getTemplateFirmwareVersions(templateId: string): Promise<FirmwareEntity[]> {
    return this.firmwareRepo.find({
      where: { templateId },
      order: { createdAt: 'DESC' },
    });
  }

  async getLatestFirmwareForTemplate(templateId: string): Promise<FirmwareEntity | null> {
    return this.firmwareRepo
      .createQueryBuilder('fw')
      .where('fw.templateId = :templateId', { templateId })
      .andWhere('fw.status = :status', { status: FirmwareStatus.PUBLISHED })
      .orderBy("fw.metadata ->> 'version'", 'DESC')
      .getOne();
  }

  async checkDeviceNeedsUpdate(deviceId: string): Promise<{
    needsUpdate: boolean;
    currentVersion?: string;
    latestVersion?: string;
    firmwareId?: string;
    isSecurityUpdate?: boolean;
  }> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device || !device.templateId) {
      return { needsUpdate: false };
    }

    const latest = await this.getLatestFirmwareForTemplate(device.templateId);
    if (!latest) return { needsUpdate: false };

    const currentVersion = device.metrics?.firmwareVersion;
    const latestVersion = latest.metadata.version;

    if (!currentVersion || currentVersion !== latestVersion) {
      return {
        needsUpdate: true,
        currentVersion,
        latestVersion,
        firmwareId: latest.id,
        isSecurityUpdate: latest.metadata.securityUpdate,
      };
    }

    return { needsUpdate: false, currentVersion, latestVersion };
  }
}
