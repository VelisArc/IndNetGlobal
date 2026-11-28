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
  DeviceType,
  ConnectivityType,
  ProvisioningStatus,
  DeviceLocation,
  DeviceConfiguration,
  DeviceCredentials,
  DeviceMetrics,
} from '../entities/device.entity';
import {
  DeviceTemplateEntity,
  DeviceTemplateCapabilities,
  DeviceTemplateConfiguration,
} from '../entities/device-template.entity';
import {
  GatewayEntity,
  GatewayStatus,
  GatewayType,
} from '../entities/gateway.entity';
import { DigitalTwinService } from '../../digital-twin/digital-twin.service';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AuditModule } from '../../audit/audit.module';

interface CreateDeviceDto {
  organizationId: string;
  externalId: string;
  serialNumber?: string;
  name: string;
  description?: string;
  type: DeviceType;
  templateId?: string;
  gatewayId?: string;
  connectivityType?: ConnectivityType;
  connectivityConfig?: Record<string, any>;
  location?: DeviceLocation;
  configuration?: DeviceConfiguration;
  credentials?: DeviceCredentials;
  tags?: string[];
  metadata?: Record<string, any>;
  digitalTwinId?: string;
  digitalTwinAssetId?: string;
  createdBy: string;
  ownedBy?: string;
}

interface UpdateDeviceDto {
  name?: string;
  description?: string;
  status?: DeviceStatus;
  gatewayId?: string;
  connectivityConfig?: Record<string, any>;
  location?: DeviceLocation;
  configuration?: DeviceConfiguration;
  credentials?: DeviceCredentials;
  tags?: string[];
  metadata?: Record<string, any>;
  digitalTwinId?: string;
  digitalTwinAssetId?: string;
  updatedBy: string;
}

interface BulkProvisionDto {
  organizationId: string;
  templateId: string;
  gatewayId?: string;
  devices: Array<{
    externalId: string;
    serialNumber?: string;
    name: string;
    location?: DeviceLocation;
    tags?: string[];
    metadata?: Record<string, any>;
  }>;
  createdBy: string;
}

@Injectable()
export class DeviceRegistryService {
  private readonly logger = new Logger(DeviceRegistryService.name);

  constructor(
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    @InjectRepository(DeviceTemplateEntity)
    private readonly templateRepo: Repository<DeviceTemplateEntity>,
    @InjectRepository(GatewayEntity)
    private readonly gatewayRepo: Repository<GatewayEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => DigitalTwinService))
    private readonly digitalTwinService: DigitalTwinService,
    @Inject(forwardRef(() => NotificationsModule))
    private readonly notificationsModule: NotificationsModule,
    @Inject(forwardRef(() => AuditModule))
    private readonly auditModule: AuditModule,
  ) {}

  // ============================================================
  // Device CRUD
  // ============================================================

  async createDevice(dto: CreateDeviceDto): Promise<DeviceEntity> {
    // Validate template if provided
    if (dto.templateId) {
      const template = await this.templateRepo.findOne({ where: { id: dto.templateId } });
      if (!template) throw new NotFoundException('Device template not found');
      if (template.isDeprecated) throw new BadRequestException('Template is deprecated');
    }

    // Validate gateway if provided
    if (dto.gatewayId) {
      const gateway = await this.gatewayRepo.findOne({ where: { id: dto.gatewayId, organizationId: dto.organizationId } });
      if (!gateway) throw new NotFoundException('Gateway not found');
    }

    // Check external ID uniqueness
    const existing = await this.deviceRepo.findOne({ where: { externalId: dto.externalId } });
    if (existing) throw new ConflictException('Device with this external ID already exists');

    const device = this.deviceRepo.create({
      organizationId: dto.organizationId,
      externalId: dto.externalId,
      serialNumber: dto.serialNumber,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      status: DeviceStatus.PROVISIONED,
      templateId: dto.templateId,
      gatewayId: dto.gatewayId,
      connectivityType: dto.connectivityType,
      connectivityConfig: dto.connectivityConfig,
      location: dto.location,
      configuration: dto.configuration,
      credentials: dto.credentials,
      provisioningStatus: ProvisioningStatus.PENDING,
      tags: dto.tags || [],
      metadata: dto.metadata || {},
      digitalTwinId: dto.digitalTwinId,
      digitalTwinAssetId: dto.digitalTwinAssetId,
      createdBy: dto.createdBy,
      ownedBy: dto.ownedBy,
    });

    const saved = await this.deviceRepo.save(device);

    // Create digital twin asset if linked
    if (dto.digitalTwinId && dto.digitalTwinAssetId) {
      await this.syncWithDigitalTwin(saved);
    }

    this.eventEmitter.emit('iot.device.created', { device: saved });
    return saved;
  }

  async getDevice(organizationId: string, deviceId: string): Promise<DeviceEntity> {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organizationId },
      relations: ['template', 'gateway', 'dataStreams', 'groups'],
    });
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  async getDeviceByExternalId(externalId: string): Promise<DeviceEntity> {
    const device = await this.deviceRepo.findOne({ where: { externalId } });
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  async listDevices(
    organizationId: string,
    filters: {
      type?: DeviceType;
      status?: DeviceStatus;
      templateId?: string;
      gatewayId?: string;
      groupId?: string;
      tags?: string[];
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: DeviceEntity[]; total: number }> {
    const { type, status, templateId, gatewayId, groupId, tags, search, page = 1, limit = 50 } = filters;

    const qb = this.deviceRepo
      .createQueryBuilder('device')
      .where('device.organizationId = :orgId', { orgId: organizationId });

    if (type) qb.andWhere('device.type = :type', { type });
    if (status) qb.andWhere('device.status = :status', { status });
    if (templateId) qb.andWhere('device.templateId = :templateId', { templateId });
    if (gatewayId) qb.andWhere('device.gatewayId = :gatewayId', { gatewayId });
    if (groupId) {
      qb.innerJoin('device.groups', 'group', 'group.id = :groupId', { groupId });
    }
    if (tags?.length) qb.andWhere('device.tags && :tags', { tags });
    if (search) {
      qb.andWhere(
        '(device.name ILIKE :search OR device.externalId ILIKE :search OR device.serialNumber ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    qb.orderBy('device.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateDevice(
    organizationId: string,
    deviceId: string,
    dto: UpdateDeviceDto,
  ): Promise<DeviceEntity> {
    const device = await this.getDevice(organizationId, deviceId);
    const oldStatus = device.status;

    Object.assign(device, dto);
    device.updatedBy = dto.updatedBy;

    const saved = await this.deviceRepo.save(device);

    // Emit status change event
    if (oldStatus !== saved.status) {
      this.eventEmitter.emit('iot.device.status_changed', {
        device: saved,
        oldStatus,
        newStatus: saved.status,
      });
    }

    // Sync with digital twin if linked
    if (saved.digitalTwinId && saved.digitalTwinAssetId) {
      await this.syncWithDigitalTwin(saved);
    }

    this.eventEmitter.emit('iot.device.updated', { device: saved });
    return saved;
  }

  async deleteDevice(organizationId: string, deviceId: string): Promise<void> {
    const device = await this.getDevice(organizationId, deviceId);
    device.deletedAt = new Date();
    device.status = DeviceStatus.DECOMMISSIONED;
    await this.deviceRepo.save(device);
    this.eventEmitter.emit('iot.device.deleted', { deviceId, organizationId });
  }

  // ============================================================
  // Device Provisioning & Activation
  // ============================================================

  async provisionDevice(organizationId: string, deviceId: string, userId: string): Promise<DeviceEntity> {
    const device = await this.getDevice(organizationId, deviceId);

    if (device.provisioningStatus !== ProvisioningStatus.PENDING) {
      throw new BadRequestException('Device is not in provisionable state');
    }

    device.provisioningStatus = ProvisioningStatus.IN_PROGRESS;
    await this.deviceRepo.save(device);

    try {
      // Generate credentials if not provided
      if (!device.credentials) {
        device.credentials = await this.generateCredentials(device);
      }

      // Apply template configuration
      if (device.templateId) {
        const template = await this.templateRepo.findOne({ where: { id: device.templateId } });
        if (template && template.configuration) {
          device.configuration = {
            ...template.configuration.defaultConfiguration,
            ...device.configuration,
          };
        }
      }

      device.provisioningStatus = ProvisioningStatus.COMPLETED;
      device.status = DeviceStatus.ACTIVATED;
      device.activatedAt = new Date();
      await this.deviceRepo.save(device);

      this.eventEmitter.emit('iot.device.provisioned', { device });
      return device;
    } catch (error) {
      device.provisioningStatus = ProvisioningStatus.FAILED;
      await this.deviceRepo.save(device);
      throw error;
    }
  }

  async activateDevice(organizationId: string, deviceId: string): Promise<DeviceEntity> {
    const device = await this.getDevice(organizationId, deviceId);

    if (device.status === DeviceStatus.ONLINE) {
      throw new BadRequestException('Device is already online');
    }

    device.status = DeviceStatus.ONLINE;
    device.lastSeenAt = new Date();
    await this.deviceRepo.save(device);

    this.eventEmitter.emit('iot.device.activated', { device });
    return device;
  }

  async deactivateDevice(organizationId: string, deviceId: string): Promise<DeviceEntity> {
    const device = await this.getDevice(organizationId, deviceId);
    device.status = DeviceStatus.OFFLINE;
    await this.deviceRepo.save(device);

    this.eventEmitter.emit('iot.device.deactivated', { device });
    return device;
  }

  private async generateCredentials(device: DeviceEntity): Promise<DeviceCredentials> {
    const crypto = require('crypto');

    // In production, use proper certificate management
    return {
      type: 'symmetric_key',
      credentials: {
        primaryKey: crypto.randomBytes(32).toString('base64'),
        secondaryKey: crypto.randomBytes(32).toString('base64'),
      },
      rotationPolicy: {
        enabled: true,
        intervalDays: 90,
        gracePeriodDays: 7,
      },
    };
  }

  // ============================================================
  // Bulk Operations
  // ============================================================

  async bulkProvision(dto: BulkProvisionDto): Promise<{
    created: DeviceEntity[];
    failed: Array<{ device: any; error: string }>;
  }> {
    const template = await this.templateRepo.findOne({ where: { id: dto.templateId } });
    if (!template) throw new NotFoundException('Template not found');

    const created: DeviceEntity[] = [];
    const failed: Array<{ device: any; error: string }> = [];

    for (const deviceData of dto.devices) {
      try {
        const device = await this.createDevice({
          organizationId: dto.organizationId,
          externalId: deviceData.externalId,
          serialNumber: deviceData.serialNumber,
          name: deviceData.name,
          type: template.type as DeviceType,
          templateId: dto.templateId,
          gatewayId: dto.gatewayId,
          location: deviceData.location,
          tags: deviceData.tags,
          metadata: deviceData.metadata,
          createdBy: dto.createdBy,
        });
        created.push(device);
      } catch (error) {
        failed.push({ device: deviceData, error: error.message });
      }
    }

    this.eventEmitter.emit('iot.device.bulk_provisioned', { created: created.length, failed: failed.length });
    return { created, failed };
  }

  async bulkUpdateStatus(
    organizationId: string,
    deviceIds: string[],
    status: DeviceStatus,
    userId: string,
  ): Promise<{ updated: number; failed: string[] }> {
    const failed: string[] = [];
    let updated = 0;

    for (const deviceId of deviceIds) {
      try {
        await this.updateDevice(organizationId, deviceId, { status, updatedBy: userId });
        updated++;
      } catch (error) {
        failed.push(deviceId);
      }
    }

    return { updated, failed };
  }

  // ============================================================
  // Device Metrics & Monitoring
  // ============================================================

  async updateDeviceMetrics(deviceId: string, metrics: Partial<DeviceMetrics>): Promise<DeviceEntity> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    device.metrics = { ...device.metrics, ...metrics, lastSeen: new Date() };
    device.lastSeenAt = new Date();

    if (device.status === DeviceStatus.OFFLINE || device.status === DeviceStatus.PROVISIONED) {
      device.status = DeviceStatus.ONLINE;
    }

    await this.deviceRepo.save(device);
    return device;
  }

  async getDeviceHealth(organizationId: string, deviceId: string): Promise<{
    device: DeviceEntity;
    healthScore: number;
    issues: string[];
    recommendations: string[];
  }> {
    const device = await this.getDevice(organizationId, deviceId);
    const issues: string[] = [];
    const recommendations: string[] = [];
    let healthScore = 100;

    // Check connectivity
    if (device.lastSeenAt) {
      const minutesSinceSeen = (Date.now() - device.lastSeenAt.getTime()) / 60000;
      if (minutesSinceSeen > 60) {
        issues.push(`Device offline for ${Math.round(minutesSinceSeen)} minutes`);
        healthScore -= 30;
        recommendations.push('Check network connectivity and power supply');
      } else if (minutesSinceSeen > 15) {
        issues.push(`Device last seen ${Math.round(minutesSinceSeen)} minutes ago`);
        healthScore -= 10;
      }
    } else {
      issues.push('Device has never reported');
      healthScore -= 50;
    }

    // Check metrics
    if (device.metrics) {
      if (device.metrics.batteryLevel !== undefined && device.metrics.batteryLevel < 20) {
        issues.push(`Low battery: ${device.metrics.batteryLevel}%`);
        healthScore -= 20;
        recommendations.push('Schedule battery replacement');
      }
      if (device.metrics.signalStrength !== undefined && device.metrics.signalStrength < -80) {
        issues.push(`Weak signal: ${device.metrics.signalStrength} dBm`);
        healthScore -= 15;
        recommendations.push('Consider relocating device or adding repeater');
      }
      if (device.metrics.errorCount && device.metrics.errorCount > 100) {
        issues.push(`High error count: ${device.metrics.errorCount}`);
        healthScore -= 15;
        recommendations.push('Investigate error logs');
      }
      if (device.metrics.firmwareVersion && device.templateId) {
        const template = await this.templateRepo.findOne({ where: { id: device.templateId } });
        if (template?.firmwareVersions?.length) {
          const latest = template.firmwareVersions[0];
          if (device.metrics.firmwareVersion !== latest.version) {
            issues.push(`Firmware outdated: ${device.metrics.firmwareVersion} -> ${latest.version}`);
            healthScore -= 10;
            recommendations.push('Schedule firmware update');
          }
        }
      }
    }

    healthScore = Math.max(0, healthScore);

    return { device, healthScore, issues, recommendations };
  }

  // ============================================================
  // Digital Twin Sync
  // ============================================================

  private async syncWithDigitalTwin(device: DeviceEntity): Promise<void> {
    if (!device.digitalTwinId || !device.digitalTwinAssetId) return;

    try {
      await this.digitalTwinService.updateAsset(
        device.digitalTwinId,
        device.digitalTwinAssetId,
        {
          status: this.mapDeviceStatusToAssetStatus(device.status),
          currentState: {
            ...device.currentState,
            ...device.metrics,
            last_seen: device.lastSeenAt,
            provisioning_status: device.provisioningStatus,
          },
        },
        'iot-sync',
      );
    } catch (error) {
      this.logger.warn(`Failed to sync device ${device.id} with digital twin:`, error);
    }
  }

  private mapDeviceStatusToAssetStatus(status: DeviceStatus): any {
    const mapping: Record<DeviceStatus, any> = {
      [DeviceStatus.PROVISIONED]: 'commissioning',
      [DeviceStatus.ACTIVATED]: 'active',
      [DeviceStatus.ONLINE]: 'active',
      [DeviceStatus.OFFLINE]: 'inactive',
      [DeviceStatus.MAINTENANCE]: 'maintenance',
      [DeviceStatus.ERROR]: 'fault',
      [DeviceStatus.DECOMMISSIONED]: 'decommissioned',
      [DeviceStatus.QUARANTINED]: 'fault',
    };
    return mapping[status] || 'inactive';
  }

  // ============================================================
  // Scheduled Tasks
  // ============================================================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkDeviceHeartbeats(): Promise<void> {
    const threshold = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes

    const staleDevices = await this.deviceRepo
      .createQueryBuilder('device')
      .where('device.status = :status', { status: DeviceStatus.ONLINE })
      .andWhere('device.last_seen_at < :threshold', { threshold })
      .getMany();

    for (const device of staleDevices) {
      device.status = DeviceStatus.OFFLINE;
      await this.deviceRepo.save(device);
      this.eventEmitter.emit('iot.device.heartbeat_lost', { device });
    }

    if (staleDevices.length > 0) {
      this.logger.log(`Marked ${staleDevices.length} devices as offline due to missed heartbeats`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async rotateCredentials(): Promise<void> {
    const devices = await this.deviceRepo
      .createQueryBuilder('device')
      .where('device.credentials->>\'rotationPolicy\'->>\'enabled\' = \'true\'')
      .andWhere('device.credentials->>\'rotationPolicy\'->>\'intervalDays\' IS NOT NULL')
      .getMany();

    for (const device of devices) {
      const policy = device.credentials?.rotationPolicy;
      if (!policy?.enabled) continue;

      const lastRotated = device.credentials?.credentials?.lastRotatedAt
        ? new Date(device.credentials.credentials.lastRotatedAt)
        : device.createdAt;

      const daysSinceRotation = (Date.now() - lastRotated.getTime()) / 86400000;

      if (daysSinceRotation >= policy.intervalDays) {
        this.logger.log(`Rotating credentials for device ${device.id}`);
        // In production, implement actual key rotation
        device.credentials = await this.generateCredentials(device);
        await this.deviceRepo.save(device);
        this.eventEmitter.emit('iot.device.credentials_rotated', { device });
      }
    }
  }
}
