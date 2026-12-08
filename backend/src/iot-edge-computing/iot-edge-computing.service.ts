import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { EdgeDevice, DeviceStatus, DeviceType } from './entities/edge-device.entity';
import { EdgeDeployment, DeploymentStatus, DeploymentType } from './entities/edge-deployment.entity';
import { EdgeTelemetry } from './entities/edge-telemetry.entity';
import { EdgeCommand, CommandStatus, CommandType, CommandPriority } from './entities/edge-command.entity';
import { EdgeAlert, AlertStatus, AlertSeverity } from './entities/edge-alert.entity';
import { AlertType } from './entities/edge-alert.entity';

export interface DeviceSummary {
  total_devices: number;
  by_status: Record<DeviceStatus, number>;
  by_type: Record<DeviceType, number>;
  online_devices: number;
  offline_devices: number;
  error_devices: number;
}

export interface DeploymentSummary {
  total_deployments: number;
  by_status: Record<DeploymentStatus, number>;
  failed_deployments: number;
  pending_deployments: number;
}

export interface CommandSummary {
  total_commands: number;
  by_status: Record<CommandStatus, number>;
  pending_commands: number;
  failed_commands: number;
}

export interface AlertSummary {
  total_alerts: number;
  open_alerts: number;
  critical_alerts: number;
  acknowledged_alerts: number;
}

@Injectable()
export class IotEdgeComputingService {
  private readonly logger = new Logger(IotEdgeComputingService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(EdgeDevice)
    private readonly deviceRepo: Repository<EdgeDevice>,
    @InjectRepository(EdgeDeployment)
    private readonly deploymentRepo: Repository<EdgeDeployment>,
    @InjectRepository(EdgeTelemetry)
    private readonly telemetryRepo: Repository<EdgeTelemetry>,
    @InjectRepository(EdgeCommand)
    private readonly commandRepo: Repository<EdgeCommand>,
    @InjectRepository(EdgeAlert)
    private readonly alertRepo: Repository<EdgeAlert>,
    private readonly audit: AuditService,
    @Inject(WebhooksService) private readonly webhooks?: WebhooksService,
  ) {}

  private async log(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`IoT Edge audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    orgId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`IoT Edge event ${topic} failed: ${String(error)}`);
    }
  }

  // ============================================================
  // Edge Devices
  // ============================================================

  async createDevice(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeDevice> {
    const existing = await this.deviceRepo.findOne({
      where: { deviceId: dto.device_id, isActive: true },
    });
    if (existing) {
      throw new ConflictException(`Device with ID ${dto.device_id} already exists`);
    }

    const device = this.deviceRepo.create({
      organizationId: orgId,
      deviceId: dto.device_id,
      name: dto.name,
      description: dto.description || null,
      deviceType: dto.device_type,
      connectionType: dto.connection_type,
      endpointUrl: dto.endpoint_url || null,
      capabilities: dto.capabilities || [],
      configuration: dto.configuration || {},
      location: dto.location || {},
      firmwareVersion: dto.firmware_version || null,
      softwareVersion: dto.software_version || null,
      hardwareModel: dto.hardware_model || null,
      tags: dto.tags || [],
      metadata: dto.metadata || {},
      createdBy: actorId || '',
    });

    const saved = await this.deviceRepo.save(device);
    await this.log(orgId, actorId, 'iot.device.created', 'iot_edge_device', saved.id, {
      device_id: saved.deviceId,
      type: saved.deviceType,
    });
    await this.emit(orgId, 'iot.device.created', {
      device_id: saved.deviceId,
      name: saved.name,
      type: saved.deviceType,
    });
    return saved;
  }

  async listDevices(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: DeviceStatus;
      device_type?: DeviceType;
      connection_type?: string;
      search?: string;
      tag?: string;
      is_active?: boolean;
    },
  ): Promise<{ devices: EdgeDevice[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.deviceRepo.createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.device_type) qb.andWhere('d.device_type = :type', { type: query.device_type });
    if (query.connection_type) {
      qb.andWhere('d.connection_type = :conn', { conn: query.connection_type });
    }
    if (query.tag) qb.andWhere('d.tags @> :tag', { tag: JSON.stringify([query.tag]) });
    if (query.is_active !== undefined) {
      qb.andWhere('d.is_active = :isActive', { isActive: query.is_active });
    }
    if (query.search) {
      qb.andWhere('(d.name ILIKE :search OR d.device_id ILIKE :search OR d.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { devices: items, total };
  }

  async getDevice(orgId: string, id: string): Promise<EdgeDevice> {
    const device = await this.deviceRepo.findOne({
      where: { id, organizationId: orgId, isActive: true },
    });
    if (!device) throw new NotFoundException('Edge device not found');
    return device;
  }

  async updateDevice(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeDevice> {
    const device = await this.getDevice(orgId, id);

    if (dto.name !== undefined) device.name = dto.name;
    if (dto.description !== undefined) device.description = dto.description;
    if (dto.status !== undefined) device.status = dto.status;
    if (dto.endpointUrl !== undefined || dto.endpoint_url !== undefined) {
      device.endpointUrl = dto.endpointUrl ?? dto.endpoint_url;
    }
    if (dto.capabilities !== undefined) device.capabilities = dto.capabilities;
    if (dto.configuration !== undefined) device.configuration = dto.configuration;
    if (dto.firmwareVersion !== undefined || dto.firmware_version !== undefined) {
      device.firmwareVersion = dto.firmwareVersion ?? dto.firmware_version;
    }
    if (dto.softwareVersion !== undefined || dto.software_version !== undefined) {
      device.softwareVersion = dto.softwareVersion ?? dto.software_version;
    }
    if (dto.hardwareModel !== undefined || dto.hardware_model !== undefined) {
      device.hardwareModel = dto.hardwareModel ?? dto.hardware_model;
    }
    if (dto.tags !== undefined) device.tags = dto.tags;
    if (dto.metadata !== undefined) device.metadata = dto.metadata;

    const saved = await this.deviceRepo.save(device);
    await this.log(orgId, actorId, 'iot.device.updated', 'iot_edge_device', id, {
      changes: Object.keys(dto),
    });
    return saved;
  }

  async deleteDevice(orgId: string, id: string, actorId?: string): Promise<{ deleted: boolean }> {
    const device = await this.getDevice(orgId, id);
    device.isActive = false;
    await this.deviceRepo.save(device);
    await this.log(orgId, actorId, 'iot.device.deleted', 'iot_edge_device', id, {
      device_id: device.deviceId,
    });
    return { deleted: true };
  }

  async getDeviceSummary(orgId: string): Promise<DeviceSummary> {
    const devices = await this.deviceRepo.find({
      where: { organizationId: orgId, isActive: true },
    });

    const byStatus: Record<DeviceStatus, number> = {
      active: 0,
      inactive: 0,
      offline: 0,
      maintenance: 0,
      decommissioned: 0,
      error: 0,
    };
    const byType: Record<DeviceType, number> = {
      gateway: 0,
      sensor: 0,
      actuator: 0,
      camera: 0,
      plc: 0,
      rfid: 0,
      beacon: 0,
    };

    let onlineCount = 0;
    let offlineCount = 0;
    let errorCount = 0;

    const now = Date.now();
    for (const d of devices) {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      byType[d.deviceType] = (byType[d.deviceType] || 0) + 1;

      if (d.status === DeviceStatus.ACTIVE && d.lastHeartbeat) {
        const minutesSinceHeartbeat = (now - d.lastHeartbeat.getTime()) / (1000 * 60);
        if (minutesSinceHeartbeat > 10) {
          offlineCount++;
        } else {
          onlineCount++;
        }
      } else if (d.status === DeviceStatus.ERROR) {
        errorCount++;
      } else {
        offlineCount++;
      }
    }

    return {
      total_devices: devices.length,
      by_status: byStatus,
      by_type: byType,
      online_devices: onlineCount,
      offline_devices: offlineCount,
      error_devices: errorCount,
    };
  }

  async heartbeat(orgId: string, deviceId: string, metadata?: Record<string, unknown>): Promise<EdgeDevice> {
    const device = await this.deviceRepo.findOne({
      where: { deviceId, organizationId: orgId, isActive: true },
    });
    if (!device) throw new NotFoundException('Edge device not found');

    device.status = DeviceStatus.ACTIVE;
    device.lastHeartbeat = new Date();
    device.lastOnline = new Date();
    if (metadata) device.metadata = { ...device.metadata, ...metadata };

    const saved = await this.deviceRepo.save(device);
    await this.emit(orgId, 'iot.device.heartbeat', {
      device_id: saved.deviceId,
      status: saved.status,
      last_heartbeat: saved.lastHeartbeat,
    });
    return saved;
  }

  // ============================================================
  // Edge Deployments
  // ============================================================

  async createDeployment(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeDeployment> {
    const device = await this.deviceRepo.findOne({
      where: { deviceId: dto.device_id, organizationId: orgId, isActive: true },
    });
    if (!device) throw new NotFoundException('Edge device not found');

    const deployment = this.deploymentRepo.create({
      organizationId: orgId,
      deviceId: dto.device_id,
      deviceName: dto.device_name || device.name,
      deploymentType: dto.deployment_type,
      name: dto.name,
      description: dto.description || null,
      status: DeploymentStatus.PENDING,
      package: dto.package,
      parameters: dto.parameters || {},
      maxRetries: dto.max_retries || 3,
      scheduledAt: dto.scheduled_at || null,
      createdBy: actorId || '',
    });

    const saved = await this.deploymentRepo.save(deployment);
    await this.log(orgId, actorId, 'iot.deployment.created', 'iot_edge_deployment', saved.id, {
      device_id: dto.device_id,
      type: dto.deployment_type,
      name: dto.name,
    });
    await this.emit(orgId, 'iot.deployment.created', {
      deployment_id: saved.id,
      device_id: dto.device_id,
      status: saved.status,
    });
    return saved;
  }

  async listDeployments(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: DeploymentStatus;
      deployment_type?: DeploymentType;
      device_id?: string;
      search?: string;
    },
  ): Promise<{ deployments: EdgeDeployment[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.deploymentRepo.createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.deployment_type) {
      qb.andWhere('d.deployment_type = :type', { type: query.deployment_type });
    }
    if (query.device_id) qb.andWhere('d.device_id = :deviceId', { deviceId: query.device_id });
    if (query.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { deployments: items, total };
  }

  async getDeploymentSummary(orgId: string): Promise<DeploymentSummary> {
    const deployments = await this.deploymentRepo.find({
      where: { organizationId: orgId },
    });

    const byStatus: Record<DeploymentStatus, number> = {
      pending: 0,
      deploying: 0,
      deployed: 0,
      failed: 0,
      rolling_back: 0,
      rolled_back: 0,
      deleting: 0,
    };

    let failedCount = 0;
    let pendingCount = 0;

    for (const d of deployments) {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      if (d.status === DeploymentStatus.FAILED) failedCount++;
      if (d.status === DeploymentStatus.PENDING) pendingCount++;
    }

    return {
      total_deployments: deployments.length,
      by_status: byStatus,
      failed_deployments: failedCount,
      pending_deployments: pendingCount,
    };
  }

  async cancelDeployment(orgId: string, id: string, actorId?: string): Promise<EdgeDeployment> {
    const deployment = await this.deploymentRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!deployment) throw new NotFoundException('Deployment not found');

    if (![DeploymentStatus.PENDING, DeploymentStatus.DEPLOYING].includes(deployment.status)) {
      throw new BadRequestException('Cannot cancel a deployment in current status');
    }

    deployment.status = DeploymentStatus.ROLLED_BACK;
    const saved = await this.deploymentRepo.save(deployment);
    await this.log(orgId, actorId, 'iot.deployment.cancelled', 'iot_edge_deployment', id, {
      name: deployment.name,
    });
    return saved;
  }

  // ============================================================
  // Edge Telemetry
  // ============================================================

  async recordTelemetry(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeTelemetry> {
    const device = await this.deviceRepo.findOne({
      where: { deviceId: dto.device_id, organizationId: orgId, isActive: true },
    });

    const telemetry = this.telemetryRepo.create({
      organizationId: orgId,
      deviceId: dto.device_id,
      deviceName: dto.device_name || (device?.name || null),
      metricName: dto.metric_name,
      value: dto.value,
      unit: dto.unit || null,
      dimensions: dto.dimensions || {},
      metadata: dto.metadata || {},
      timestamp: dto.timestamp ? new Date(dto.timestamp) : new Date(),
      receivedAt: new Date(),
    });

    const saved = await this.telemetryRepo.save(telemetry);

    await this.emit(orgId, 'iot.telemetry.recorded', {
      device_id: dto.device_id,
      metric_name: dto.metric_name,
      value: dto.value,
      timestamp: saved.timestamp,
    });

    return saved;
  }

  async listTelemetry(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      device_id?: string;
      metric_name?: string;
      start_date?: string;
      end_date?: string;
      search?: string;
    },
  ): Promise<{ metrics: EdgeTelemetry[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(1000, Math.max(1, query.limit || 100));
    const skip = (page - 1) * limit;

    const qb = this.telemetryRepo.createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });

    if (query.device_id) qb.andWhere('t.device_id = :deviceId', { deviceId: query.device_id });
    if (query.metric_name) qb.andWhere('t.metric_name = :metricName', { metricName: query.metric_name });
    if (query.start_date) {
      qb.andWhere('t.timestamp >= :startDate', { startDate: new Date(query.start_date) });
    }
    if (query.end_date) {
      qb.andWhere('t.timestamp <= :endDate', { endDate: new Date(query.end_date) });
    }
    if (query.search) {
      qb.andWhere('(t.metric_name ILIKE :search OR t.device_id ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('t.timestamp', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { metrics: items, total };
  }

  // ============================================================
  // Edge Commands
  // ============================================================

  async createCommand(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeCommand> {
    const device = await this.deviceRepo.findOne({
      where: { deviceId: dto.device_id, organizationId: orgId, isActive: true },
    });
    if (!device) throw new NotFoundException('Edge device not found');

    const command = this.commandRepo.create({
      organizationId: orgId,
      deviceId: dto.device_id,
      deviceName: dto.device_name || device.name,
      commandType: dto.command_type,
      name: dto.name,
      description: dto.description || null,
      status: CommandStatus.PENDING,
      priority: dto.priority || CommandPriority.NORMAL,
      payload: dto.payload || {},
      timeoutSeconds: dto.timeout_seconds || 300,
      expiresAt: dto.expires_at || null,
      createdBy: actorId || '',
    });

    const saved = await this.commandRepo.save(command);
    await this.log(orgId, actorId, 'iot.command.created', 'iot_edge_command', saved.id, {
      device_id: dto.device_id,
      type: dto.command_type,
    });
    await this.emit(orgId, 'iot.command.created', {
      command_id: saved.id,
      device_id: dto.device_id,
      type: saved.commandType,
      status: saved.status,
    });
    return saved;
  }

  async listCommands(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: CommandStatus;
      command_type?: CommandType;
      device_id?: string;
      search?: string;
    },
  ): Promise<{ commands: EdgeCommand[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.commandRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.command_type) qb.andWhere('c.command_type = :type', { type: query.command_type });
    if (query.device_id) qb.andWhere('c.device_id = :deviceId', { deviceId: query.device_id });
    if (query.search) {
      qb.andWhere('(c.name ILIKE :search OR c.device_id ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { commands: items, total };
  }

  async getCommandSummary(orgId: string): Promise<CommandSummary> {
    const commands = await this.commandRepo.find({
      where: { organizationId: orgId },
    });

    const byStatus: Record<CommandStatus, number> = {
      pending: 0,
      sent: 0,
      acknowledged: 0,
      executed: 0,
      failed: 0,
      timeout: 0,
      cancelled: 0,
    };

    let pendingCount = 0;
    let failedCount = 0;

    for (const c of commands) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      if (c.status === CommandStatus.PENDING) pendingCount++;
      if (c.status === CommandStatus.FAILED) failedCount++;
    }

    return {
      total_commands: commands.length,
      by_status: byStatus,
      pending_commands: pendingCount,
      failed_commands: failedCount,
    };
  }

  async cancelCommand(orgId: string, id: string, actorId?: string): Promise<EdgeCommand> {
    const command = await this.commandRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!command) throw new NotFoundException('Command not found');

    if (![CommandStatus.PENDING, CommandStatus.SENT].includes(command.status)) {
      throw new BadRequestException('Cannot cancel a command in current status');
    }

    command.status = CommandStatus.CANCELLED;
    const saved = await this.commandRepo.save(command);
    await this.log(orgId, actorId, 'iot.command.cancelled', 'iot_edge_command', id, {
      name: command.name,
    });
    return saved;
  }

  // ============================================================
  // Edge Alerts
  // ============================================================

  async createAlert(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<EdgeAlert> {
    const alert = this.alertRepo.create({
      organizationId: orgId,
      deviceId: dto.device_id,
      deviceName: dto.device_name || null,
      alertType: dto.alert_type,
      name: dto.name,
      description: dto.description || null,
      severity: dto.severity,
      status: AlertStatus.OPEN,
      triggerData: dto.trigger_data || {},
      thresholds: dto.thresholds || {},
      metadata: dto.metadata || {},
    });

    const saved = await this.alertRepo.save(alert);
    await this.log(orgId, actorId, 'iot.alert.created', 'iot_edge_alert', saved.id, {
      device_id: dto.device_id,
      type: dto.alert_type,
      severity: dto.severity,
    });
    await this.emit(orgId, 'iot.alert.created', {
      alert_id: saved.id,
      device_id: dto.device_id,
      severity: saved.severity,
      status: saved.status,
    });
    return saved;
  }

  async listAlerts(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: AlertStatus;
      severity?: AlertSeverity;
      alert_type?: AlertType;
      device_id?: string;
      search?: string;
      acknowledged?: boolean;
    },
  ): Promise<{ alerts: EdgeAlert[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.alertRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.severity) qb.andWhere('a.severity = :severity', { severity: query.severity });
    if (query.alert_type) qb.andWhere('a.alert_type = :type', { type: query.alert_type });
    if (query.device_id) qb.andWhere('a.device_id = :deviceId', { deviceId: query.device_id });
    if (query.acknowledged !== undefined) {
      if (query.acknowledged) {
        qb.andWhere('a.status = :ackStatus', { ackStatus: AlertStatus.ACKNOWLEDGED });
      } else {
        qb.andWhere('a.status != :ackStatus', { ackStatus: AlertStatus.ACKNOWLEDGED });
      }
    }
    if (query.search) {
      qb.andWhere('(a.name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { alerts: items, total };
  }

  async getAlertSummary(orgId: string): Promise<AlertSummary> {
    const alerts = await this.alertRepo.find({
      where: { organizationId: orgId },
    });

    let openCount = 0;
    let criticalCount = 0;
    let acknowledgedCount = 0;

    for (const a of alerts) {
      if (a.status === AlertStatus.OPEN) openCount++;
      if (a.severity === AlertSeverity.CRITICAL || a.severity === AlertSeverity.EMERGENCY) {
        criticalCount++;
      }
      if (a.status === AlertStatus.ACKNOWLEDGED) acknowledgedCount++;
    }

    return {
      total_alerts: alerts.length,
      open_alerts: openCount,
      critical_alerts: criticalCount,
      acknowledged_alerts: acknowledgedCount,
    };
  }

  async acknowledgeAlert(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<EdgeAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedBy = actorId || null;
    alert.acknowledgedAt = new Date();

    const saved = await this.alertRepo.save(alert);
    await this.log(orgId, actorId, 'iot.alert.acknowledged', 'iot_edge_alert', id, {
      name: alert.name,
    });
    return saved;
  }

  async resolveAlert(
    orgId: string,
    id: string,
    notes?: string,
    actorId?: string,
  ): Promise<EdgeAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = AlertStatus.RESOLVED;
    alert.resolvedAt = new Date();
    alert.resolutionNotes = notes || null;

    const saved = await this.alertRepo.save(alert);
    await this.log(orgId, actorId, 'iot.alert.resolved', 'iot_edge_alert', id, {
      name: alert.name,
      notes,
    });
    return saved;
  }
}
