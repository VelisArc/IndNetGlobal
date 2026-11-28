import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import {
  IoTDevice,
  DeviceStatus,
  DeviceType,
  Protocol,
  DeviceTelemetry,
  DeviceEvent,
  DeviceAlert,
  AlertSeverity,
  DeviceCommand,
  Firmware,
  FirmwareUpdate,
  FirmwareStatus,
  IoTGateway,
  DeviceGroup,
  DeviceGroupMember,
  TelemetryAggregate,
  TelemetryAggregation,
  DigitalTwin,
} from '../entities/iot.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';

@Injectable()
export class IoTIntegrationService {
  private readonly logger = new Logger(IoTIntegrationService.name);
  private mqttClients: Map<string, any> = new Map();
  private coapClients: Map<string, any> = new Map();
  private httpClients: Map<string, any> = new Map();

  constructor(
    @InjectRepository(IoTDevice)
    private readonly deviceRepo: Repository<IoTDevice>,
    @InjectRepository(DeviceTelemetry)
    private readonly telemetryRepo: Repository<DeviceTelemetry>,
    @InjectRepository(DeviceEvent)
    private readonly eventRepo: Repository<DeviceEvent>,
    @InjectRepository(DeviceAlert)
    private readonly alertRepo: Repository<DeviceAlert>,
    @InjectRepository(DeviceCommand)
    private readonly commandRepo: Repository<DeviceCommand>,
    @InjectRepository(Firmware)
    private readonly firmwareRepo: Repository<Firmware>,
    @InjectRepository(FirmwareUpdate)
    private readonly firmwareUpdateRepo: Repository<FirmwareUpdate>,
    @InjectRepository(IoTGateway)
    private readonly gatewayRepo: Repository<IoTGateway>,
    @InjectRepository(DeviceGroup)
    private readonly groupRepo: Repository<DeviceGroup>,
    @InjectRepository(DeviceGroupMember)
    private readonly groupMemberRepo: Repository<DeviceGroupMember>,
    @InjectRepository(TelemetryAggregate)
    private readonly aggregateRepo: Repository<TelemetryAggregate>,
    @InjectRepository(DigitalTwin)
    private readonly digitalTwinRepo: Repository<DigitalTwin>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Device Management
  // ============================================================

  async registerDevice(
    dto: {
      name: string;
      serialNumber: string;
      macAddress?: string;
      deviceType: DeviceType;
      model?: string;
      manufacturer?: string;
      firmwareVersion?: string;
      hardwareVersion?: string;
      protocol: Protocol;
      connectionConfig?: any;
      deviceConfig?: any;
      gatewayId?: string;
      parentDeviceId?: string;
      siteId?: string;
      assetId?: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<IoTDevice> {
    // Check for duplicates
    const existingSerial = await this.deviceRepo.findOne({
      where: { organization_id: organizationId, serial_number: dto.serialNumber },
    });
    if (existingSerial) {
      throw new ConflictException('Device with this serial number already exists');
    }

    if (dto.macAddress) {
      const existingMac = await this.deviceRepo.findOne({
        where: { organization_id: organizationId, mac_address: dto.macAddress },
      });
      if (existingMac) {
        throw new ConflictException('Device with this MAC address already exists');
      }
    }

    // Validate gateway if provided
    if (dto.gatewayId) {
      const gateway = await this.deviceRepo.findOne({
        where: { id: dto.gatewayId, organization_id: organizationId },
      });
      if (!gateway) throw new NotFoundException('Gateway device not found');
      if (gateway.device_type !== DeviceType.GATEWAY) {
        throw new BadRequestException('Parent device must be a gateway');
      }
    }

    const device = this.deviceRepo.create({
      ...dto,
      serial_number: dto.serialNumber,
      mac_address: dto.macAddress,
      device_type: dto.deviceType,
      protocol: dto.protocol,
      connection_config: dto.connectionConfig || this.getDefaultConnectionConfig(dto.protocol),
      device_config: dto.deviceConfig || {},
      gateway_id: dto.gatewayId,
      parent_device_id: dto.parentDeviceId,
      site_id: dto.siteId,
      asset_id: dto.assetId,
      organization_id: organizationId,
      created_by_id: actorId,
      status: DeviceStatus.PROVISIONING,
    });

    const saved = await this.deviceRepo.save(device);

    // Create digital twin
    await this.createDigitalTwin(saved.id, organizationId);

    // Initialize connection
    await this.initializeDeviceConnection(saved);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_device.register',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: { name: saved.name, serial_number: saved.serial_number, device_type: saved.device_type },
    });

    return saved;
  }

  async getDevice(organizationId: string, id: string): Promise<IoTDevice> {
    const device = await this.deviceRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['gateway', 'parentDevice'],
    });
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  async listDevices(
    organizationId: string,
    filters?: {
      deviceType?: DeviceType;
      status?: DeviceStatus;
      gatewayId?: string;
      siteId?: string;
      assetId?: string;
      search?: string;
    },
    page = 1,
    limit = 50,
  ): Promise<{ items: IoTDevice[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.deviceType) where.device_type = filters.deviceType;
    if (filters?.status) where.status = filters.status;
    if (filters?.gatewayId) where.gateway_id = filters.gatewayId;
    if (filters?.siteId) where.site_id = filters.siteId;
    if (filters?.assetId) where.asset_id = filters.assetId;

    const qb = this.deviceRepo.createQueryBuilder('d').where(where);

    if (filters?.search) {
      qb.andWhere('(d.name ILIKE :search OR d.serial_number ILIKE :search OR d.model ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    qb.orderBy('d.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateDevice(
    organizationId: string,
    id: string,
    dto: Partial<{
      name: string;
      model: string;
      manufacturer: string;
      firmwareVersion: string;
      hardwareVersion: string;
      connectionConfig: any;
      deviceConfig: any;
      gatewayId: string;
      siteId: string;
      assetId: string;
      status: DeviceStatus;
    }>,
    actorId: string,
  ): Promise<IoTDevice> {
    const device = await this.getDevice(organizationId, id);

    const allowedFields = [
      'name', 'model', 'manufacturer', 'firmware_version', 'hardware_version',
      'connection_config', 'device_config', 'gateway_id', 'site_id', 'asset_id', 'status',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (device as any)[key] = dto[key];
    }

    device.updated_at = new Date();
    const saved = await this.deviceRepo.save(device);

    // Reinitialize connection if config changed
    if (dto.connectionConfig || dto.gatewayId) {
      await this.initializeDeviceConnection(saved);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_device.update',
      resource_type: 'iot_device',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteDevice(organizationId: string, id: string, actorId: string): Promise<void> {
    const device = await this.getDevice(organizationId, id);

    // Close connections
    await this.closeDeviceConnection(device.id);

    device.status = DeviceStatus.DECOMMISSIONED;
    await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_device.delete',
      resource_type: 'iot_device',
      resource_id: id,
    });
  }

  async bulkUpdateDevices(
    organizationId: string,
    deviceIds: string[],
    dto: Partial<{ status: DeviceStatus; siteId: string; assetId: string; deviceConfig: any }>,
    actorId: string,
  ): Promise<{ updated: number; failed: string[] }> {
    let updated = 0;
    const failed: string[] = [];

    for (const id of deviceIds) {
      try {
        await this.updateDevice(organizationId, id, dto, actorId);
        updated++;
      } catch (error) {
        failed.push(id);
      }
    }

    return { updated, failed };
  }

  // ============================================================
  // Telemetry Ingestion
  // ============================================================

  async ingestTelemetry(
    dto: {
      deviceId: string;
      metrics: Array<{
        metricName: string;
        value: number | string | boolean | Record<string, any>;
        unit?: string;
        timestamp?: Date;
        tags?: Record<string, string>;
      }>;
    },
    organizationId: string,
  ): Promise<{ accepted: number; rejected: number; errors: string[] }> {
    const device = await this.deviceRepo.findOne({
      where: { id: dto.deviceId, organization_id: organizationId },
    });
    if (!device) throw new NotFoundException('Device not found');

    let accepted = 0;
    let rejected = 0;
    const errors: string[] = [];

    const telemetryEntities: DeviceTelemetry[] = [];

    for (const metric of dto.metrics) {
      try {
        const entity = this.telemetryRepo.create({
          device_id: device.id,
          metric_name: metric.metricName,
          data_type: typeof metric.value === 'number' ? 'numeric' :
                       typeof metric.value === 'string' ? 'string' :
                       typeof metric.value === 'boolean' ? 'boolean' : 'json',
          numeric_value: typeof metric.value === 'number' ? metric.value : null,
          string_value: typeof metric.value === 'string' ? metric.value : null,
          boolean_value: typeof metric.value === 'boolean' ? metric.value : null,
          json_value: typeof metric.value === 'object' ? metric.value : null,
          unit: metric.unit,
          timestamp: metric.timestamp || new Date(),
          tags: metric.tags,
          organization_id: organizationId,
        });
        telemetryEntities.push(entity);
        accepted++;
      } catch (error) {
        rejected++;
        errors.push(`${metric.metricName}: ${error.message}`);
      }
    }

    if (telemetryEntities.length > 0) {
      await this.telemetryRepo.save(telemetryEntities);

      // Update device stats
      device.last_telemetry_at = new Date();
      device.last_seen_at = new Date();
      device.telemetry_count += accepted;
      if (device.status === DeviceStatus.OFFLINE) {
        device.status = DeviceStatus.ONLINE;
      }
      await this.deviceRepo.save(device);

      // Check alert conditions
      await this.checkAlertConditions(device, telemetryEntities);
    }

    return { accepted, rejected, errors };
  }

  async getTelemetry(
    organizationId: string,
    deviceId: string,
    metricName?: string,
    startDate?: Date,
    endDate?: Date,
    limit = 1000,
  ): Promise<DeviceTelemetry[]> {
    const where: any = { device_id: deviceId, organization_id: organizationId };
    if (metricName) where.metric_name = metricName;
    if (startDate && endDate) where.timestamp = Between(startDate, endDate);

    return this.telemetryRepo.find({
      where,
      order: { timestamp: 'DESC' },
      take: limit,
    });
  }

  async getTelemetryAggregates(
    organizationId: string,
    deviceId: string,
    metricName: string,
    aggregation: TelemetryAggregation,
    windowStart: Date,
    windowEnd: Date,
  ): Promise<TelemetryAggregate[]> {
    return this.aggregateRepo.find({
      where: {
        device_id: deviceId,
        metric_name: metricName,
        aggregation,
        window_start: MoreThanOrEqual(windowStart),
        window_end: LessThanOrEqual(windowEnd),
        organization_id: organizationId,
      },
      order: { window_start: 'ASC' },
    });
  }

  // ============================================================
  // Event Management
  // ============================================================

  async recordEvent(
    dto: {
      deviceId: string;
      eventType: string;
      description?: string;
      payload?: Record<string, any>;
      severity?: 'info' | 'warning' | 'error' | 'critical';
      timestamp?: Date;
    },
    organizationId: string,
  ): Promise<DeviceEvent> {
    const device = await this.deviceRepo.findOne({
      where: { id: dto.deviceId, organization_id: organizationId },
    });
    if (!device) throw new NotFoundException('Device not found');

    const event = this.eventRepo.create({
      device_id: device.id,
      event_type: dto.eventType,
      description: dto.description,
      payload: dto.payload,
      severity: dto.severity || 'info',
      timestamp: dto.timestamp || new Date(),
      organization_id: organizationId,
    });

    const saved = await this.eventRepo.save(event);

    device.event_count += 1;
    device.last_seen_at = new Date();
    await this.deviceRepo.save(device);

    return saved;
  }

  async getEvents(
    organizationId: string,
    deviceId: string,
    eventType?: string,
    severity?: string,
    startDate?: Date,
    endDate?: Date,
    limit = 100,
  ): Promise<DeviceEvent[]> {
    const where: any = { device_id: deviceId, organization_id: organizationId };
    if (eventType) where.event_type = eventType;
    if (severity) where.severity = severity;
    if (startDate && endDate) where.timestamp = Between(startDate, endDate);

    return this.eventRepo.find({
      where,
      order: { timestamp: 'DESC' },
      take: limit,
    });
  }

  async acknowledgeEvent(
    organizationId: string,
    eventId: string,
    actorId: string,
  ): Promise<DeviceEvent> {
    const event = await this.eventRepo.findOne({
      where: { id: eventId, organization_id: organizationId },
    });
    if (!event) throw new NotFoundException('Event not found');

    event.acknowledged = true;
    event.acknowledged_by_id = actorId;
    event.acknowledged_at = new Date();
    return this.eventRepo.save(event);
  }

  // ============================================================
  // Alert Management
  // ============================================================

  async createAlertRule(
    dto: {
      deviceId: string;
      alertType: string;
      title: string;
      message: string;
      severity: AlertSeverity;
      triggerCondition: {
        metric: string;
        operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'change';
        threshold: number;
        durationSeconds?: number;
        aggregation?: TelemetryAggregation;
      };
    },
    actorId: string,
    organizationId: string,
  ): Promise<DeviceAlert> {
    const device = await this.getDevice(organizationId, dto.deviceId);

    // Check if similar alert already exists and is active
    const existing = await this.alertRepo.findOne({
      where: {
        device_id: device.id,
        alert_type: dto.alertType,
        status: In(['active', 'acknowledged']),
      },
    });
    if (existing) {
      throw new ConflictException('Similar alert already active');
    }

    const alert = this.alertRepo.create({
      device_id: device.id,
      alert_type: dto.alertType,
      title: dto.title,
      message: dto.message,
      severity: dto.severity,
      trigger_condition: dto.triggerCondition,
      organization_id: organizationId,
      status: 'active',
      triggered_at: new Date(),
    });

    const saved = await this.alertRepo.save(alert);

    device.alert_count += 1;
    await this.deviceRepo.save(device);

    // Send notification
    await this.sendAlertNotification(device, saved);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_alert.create',
      resource_type: 'iot_alert',
      resource_id: saved.id,
      metadata: { device_id: device.id, alert_type: dto.alertType, severity: dto.severity },
    });

    return saved;
  }

  async getAlerts(
    organizationId: string,
    deviceId?: string,
    status?: string,
    severity?: AlertSeverity,
    page = 1,
    limit = 50,
  ): Promise<{ items: DeviceAlert[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (deviceId) where.device_id = deviceId;
    if (status) where.status = status;
    if (severity) where.severity = severity;

    const [items, total] = await this.alertRepo.findAndCount({
      where,
      order: { triggered_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['device', 'acknowledgedBy', 'resolvedBy'],
    });

    return { items, total };
  }

  async acknowledgeAlert(
    organizationId: string,
    alertId: string,
    actorId: string,
  ): Promise<DeviceAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'acknowledged';
    alert.acknowledged_by_id = actorId;
    alert.acknowledged_at = new Date();
    return this.alertRepo.save(alert);
  }

  async resolveAlert(
    organizationId: string,
    alertId: string,
    actorId: string,
    notes?: string,
  ): Promise<DeviceAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'resolved';
    alert.resolved_by_id = actorId;
    alert.resolved_at = new Date();
    alert.resolution_notes = notes;
    return this.alertRepo.save(alert);
  }

  private async checkAlertConditions(device: IoTDevice, telemetry: DeviceTelemetry[]): Promise<void> {
    // In production, evaluate alert rules against incoming telemetry
    // For now, check simple threshold conditions from device config
    if (device.device_config?.thresholds) {
      for (const [metric, threshold] of Object.entries(device.device_config.thresholds)) {
        const relevantTelemetry = telemetry.find(t => t.metric_name === metric);
        if (!relevantTelemetry || relevantTelemetry.numeric_value === null) continue;

        const value = relevantTelemetry.numeric_value;
        let triggered = false;

        if (threshold.min !== undefined && value < threshold.min) triggered = true;
        if (threshold.max !== undefined && value > threshold.max) triggered = true;

        if (triggered) {
          await this.createAlertRule(
            {
              deviceId: device.id,
              alertType: `threshold_${metric}`,
              title: `Threshold breached: ${metric}`,
              message: `${metric} value ${value} ${threshold.unit} is outside threshold range`,
              severity: AlertSeverity.WARNING,
              triggerCondition: {
                metric,
                operator: value < (threshold.min || 0) ? 'lt' : 'gt',
                threshold: value < (threshold.min || 0) ? threshold.min! : threshold.max!,
              },
            },
            'system',
            device.organization_id,
          );
        }
      }
    }
  }

  private async sendAlertNotification(device: IoTDevice, alert: DeviceAlert): Promise<void> {
    await this.notificationService.sendNotification({
      organization_id: device.organization_id,
      type: 'iot_alert',
      title: alert.title,
      message: `${alert.message} (Device: ${device.name})`,
      priority: alert.severity === AlertSeverity.CRITICAL || alert.severity === AlertSeverity.EMERGENCY ? 'critical' : 'high',
      channels: ['in_app', 'email', 'sms'],
      metadata: { device_id: device.id, alert_id: alert.id, severity: alert.severity },
    });
  }

  // ============================================================
  // Command & Control
  // ============================================================

  async sendCommand(
    dto: {
      deviceId: string;
      command: string;
      parameters?: Record<string, any>;
      correlationId?: string;
      issuedById?: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<DeviceCommand> {
    const device = await this.getDevice(organizationId, dto.deviceId);

    if (!device.is_online) {
      throw new BadRequestException('Device is offline');
    }

    const command = this.commandRepo.create({
      device_id: device.id,
      command: dto.command,
      parameters: dto.parameters,
      correlation_id: dto.correlationId,
      issued_by_id: dto.issuedById || actorId,
      organization_id: organizationId,
      status: 'pending',
    });

    const saved = await this.commandRepo.save(command);

    // Send command to device
    await this.deliverCommand(device, saved);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_command.send',
      resource_type: 'iot_command',
      resource_id: saved.id,
      metadata: { device_id: device.id, command: dto.command },
    });

    return saved;
  }

  private async deliverCommand(device: IoTDevice, command: DeviceCommand): Promise<void> {
    try {
      command.status = 'sent';
      command.sent_at = new Date();
      await this.commandRepo.save(command);

      // In production, send via MQTT/CoAP/HTTP based on device protocol
      // For now, simulate delivery
      await this.simulateCommandDelivery(device, command);

      command.status = 'acknowledged';
      command.completed_at = new Date();
      await this.commandRepo.save(command);
    } catch (error) {
      command.status = 'failed';
      command.error_message = error.message;
      command.completed_at = new Date();
      await this.commandRepo.save(command);
      throw error;
    }
  }

  private async simulateCommandDelivery(device: IoTDevice, command: DeviceCommand): Promise<void> {
    this.logger.log(`Simulating command delivery to ${device.name}: ${command.command}`);
    // In production, implement actual protocol-specific delivery
    return Promise.resolve();
  }

  async getCommandStatus(
    organizationId: string,
    commandId: string,
  ): Promise<DeviceCommand> {
    const command = await this.commandRepo.findOne({
      where: { id: commandId, organization_id: organizationId },
      relations: ['device'],
    });
    if (!command) throw new NotFoundException('Command not found');
    return command;
  }

  // ============================================================
  // Firmware Management
  // ============================================================

  async createFirmware(
    dto: {
      name: string;
      version: string;
      deviceType: DeviceType;
      manufacturer?: string;
      model?: string;
      description?: string;
      releaseNotes?: string;
      fileUrl: string;
      fileHash: string;
      fileSizeBytes: number;
      compatibility?: {
        minHardwareVersion?: string;
        maxHardwareVersion?: string;
        supportedModels?: string[];
        requiredFirmwareVersion?: string;
      };
    },
    actorId: string,
    organizationId: string,
  ): Promise<Firmware> {
    const firmware = this.firmwareRepo.create({
      name: dto.name,
      version: dto.version,
      device_type: dto.deviceType,
      manufacturer: dto.manufacturer,
      model: dto.model,
      description: dto.description,
      release_notes: dto.releaseNotes,
      file_url: dto.fileUrl,
      file_hash: dto.fileHash,
      file_size_bytes: dto.fileSizeBytes,
      compatibility: dto.compatibility
        ? {
            min_hardware_version: dto.compatibility.minHardwareVersion,
            max_hardware_version: dto.compatibility.maxHardwareVersion,
            supported_models: dto.compatibility.supportedModels,
            required_firmware_version: dto.compatibility.requiredFirmwareVersion,
          }
        : undefined,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'draft',
    });

    const saved = await this.firmwareRepo.save(firmware);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_firmware.create',
      resource_type: 'iot_firmware',
      resource_id: saved.id,
      metadata: { name: saved.name, version: saved.version, device_type: saved.device_type },
    });

    return saved;
  }

  async initiateFirmwareUpdate(
    dto: {
      deviceIds: string[];
      firmwareId: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<FirmwareUpdate[]> {
    const firmware = await this.firmwareRepo.findOne({
      where: { id: dto.firmwareId, organization_id: organizationId },
    });
    if (!firmware) throw new NotFoundException('Firmware not found');

    if (firmware.status !== 'production') {
      throw new BadRequestException('Firmware must be in production status');
    }

    const updates: FirmwareUpdate[] = [];

    for (const deviceId of dto.deviceIds) {
      const device = await this.getDevice(organizationId, deviceId);

      // Check compatibility
      if (!this.isFirmwareCompatible(device, firmware)) {
        this.logger.warn(`Firmware ${firmware.version} not compatible with device ${device.name}`);
        continue;
      }

      const update = this.firmwareUpdateRepo.create({
        device_id: device.id,
        firmware_id: firmware.id,
        status: FirmwareStatus.PENDING,
        initiated_by_id: actorId,
        organization_id: organizationId,
      });

      updates.push(update);
    }

    const saved = await this.firmwareUpdateRepo.save(updates);

    // Start updates asynchronously
    for (const update of saved) {
      this.executeFirmwareUpdate(update.id).catch((err) =>
        this.logger.error(`Firmware update failed: ${err.message}`),
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_firmware.update_initiated',
      resource_type: 'iot_firmware_update',
      metadata: { firmware_id: firmware.id, device_count: saved.length },
    });

    return saved;
  }

  private async executeFirmwareUpdate(updateId: string): Promise<void> {
    const update = await this.firmwareUpdateRepo.findOne({
      where: { id: updateId },
      relations: ['device', 'firmware'],
    });
    if (!update) return;

    try {
      update.status = FirmwareStatus.DOWNLOADING;
      update.progress_percentage = 10;
      await this.firmwareUpdateRepo.save(update);

      // Simulate download
      await new Promise(resolve => setTimeout(resolve, 2000));
      update.status = FirmwareStatus.VERIFYING;
      update.progress_percentage = 30;
      await this.firmwareUpdateRepo.save(update);

      // Simulate verification
      await new Promise(resolve => setTimeout(resolve, 1000));
      update.status = FirmwareStatus.INSTALLING;
      update.progress_percentage = 50;
      await this.firmwareUpdateRepo.save(update);

      // Simulate installation
      await new Promise(resolve => setTimeout(resolve, 3000));
      update.status = FirmwareStatus.COMPLETED;
      update.progress_percentage = 100;
      update.completed_at = new Date();

      // Update device firmware version
      update.device.firmware_version = update.firmware.version;
      await this.deviceRepo.save(update.device);

      await this.firmwareUpdateRepo.save(update);
    } catch (error) {
      update.status = FirmwareStatus.FAILED;
      update.error_message = error.message;
      update.completed_at = new Date();
      await this.firmwareUpdateRepo.save(update);
    }
  }

  private isFirmwareCompatible(device: IoTDevice, firmware: Firmware): boolean {
    if (device.device_type !== firmware.device_type) return false;
    if (firmware.compatibility?.supported_models?.length &&
        !firmware.compatibility.supported_models.includes(device.model || '')) return false;
    return true;
  }

  async getFirmwareUpdates(
    organizationId: string,
    deviceId?: string,
    firmwareId?: string,
    status?: FirmwareStatus,
  ): Promise<FirmwareUpdate[]> {
    const where: any = { organization_id: organizationId };
    if (deviceId) where.device_id = deviceId;
    if (firmwareId) where.firmware_id = firmwareId;
    if (status) where.status = status;

    return this.firmwareUpdateRepo.find({
      where,
      order: { created_at: 'DESC' },
      relations: ['device', 'firmware'],
    });
  }

  // ============================================================
  // Gateway Management
  // ============================================================

  async registerGateway(
    dto: {
      name: string;
      serialNumber: string;
      macAddress?: string;
      model?: string;
      manufacturer?: string;
      firmwareVersion?: string;
      networkConfig?: any;
      protocols?: any;
      edgeComputing?: any;
      siteId?: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<IoTGateway> {
    const existing = await this.gatewayRepo.findOne({
      where: { organization_id: organizationId, serial_number: dto.serialNumber },
    });
    if (existing) throw new ConflictException('Gateway with this serial number already exists');

    const gateway = this.gatewayRepo.create({
      ...dto,
      serial_number: dto.serialNumber,
      mac_address: dto.macAddress,
      network_config: dto.networkConfig || {},
      protocols: dto.protocols || this.getDefaultGatewayProtocols(),
      edge_computing: dto.edgeComputing || { enabled: false },
      site_id: dto.siteId,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'offline',
    });

    const saved = await this.gatewayRepo.save(gateway);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'iot_gateway.register',
      resource_type: 'iot_gateway',
      resource_id: saved.id,
      metadata: { name: saved.name, serial_number: saved.serial_number },
    });

    return saved;
  }

  async getGateway(organizationId: string, id: string): Promise<IoTGateway> {
    const gateway = await this.gatewayRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!gateway) throw new NotFoundException('Gateway not found');
    return gateway;
  }

  async listGateways(organizationId: string, siteId?: string): Promise<IoTGateway[]> {
    const where: any = { organization_id: organizationId };
    if (siteId) where.site_id = siteId;
    return this.gatewayRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async updateGatewayHeartbeat(
    organizationId: string,
    gatewayId: string,
    metrics?: { cpu?: number; memory?: number; disk?: number; connectedDevices?: number },
  ): Promise<IoTGateway> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    gateway.last_heartbeat_at = new Date();
    gateway.status = 'online';
    if (metrics) {
      gateway.cpu_usage = metrics.cpu;
      gateway.memory_usage = metrics.memory;
      gateway.disk_usage = metrics.disk;
      gateway.connected_devices = metrics.connectedDevices || 0;
    }
    gateway.messages_processed += 1;

    return this.gatewayRepo.save(gateway);
  }

  // ============================================================
  // Device Groups
  // ============================================================

  async createDeviceGroup(
    dto: {
      name: string;
      description?: string;
      filters?: {
        deviceTypes?: DeviceType[];
        statuses?: DeviceStatus[];
        siteIds?: string[];
        assetIds?: string[];
        tags?: Record<string, string>;
        customQuery?: string;
      };
      isDynamic?: boolean;
    },
    actorId: string,
    organizationId: string,
  ): Promise<DeviceGroup> {
    const existing = await this.groupRepo.findOne({
      where: { organization_id: organizationId, name: dto.name },
    });
    if (existing) throw new ConflictException('Device group with this name already exists');

    const group = this.groupRepo.create({
      ...dto,
      filters: dto.filters || {},
      is_dynamic: dto.isDynamic || false,
      organization_id: organizationId,
      created_by_id: actorId,
    });

    const saved = await this.groupRepo.save(group);

    // If dynamic, populate members
    if (saved.is_dynamic) {
      await this.populateDynamicGroup(saved);
    }

    return saved;
  }

  private async populateDynamicGroup(group: DeviceGroup): Promise<void> {
    const where: any = { organization_id: group.organization_id };

    if (group.filters?.device_types?.length) where.device_type = In(group.filters.device_types);
    if (group.filters?.statuses?.length) where.status = In(group.filters.statuses);
    if (group.filters?.site_ids?.length) where.site_id = In(group.filters.site_ids);
    if (group.filters?.asset_ids?.length) where.asset_id = In(group.filters.asset_ids);

    const devices = await this.deviceRepo.find({ where });

    const members = devices.map(device =>
      this.groupMemberRepo.create({
        group_id: group.id,
        device_id: device.id,
        organization_id: group.organization_id,
      }),
    );

    if (members.length > 0) {
      await this.groupMemberRepo.save(members);
    }
  }

  async getDeviceGroup(organizationId: string, id: string): Promise<DeviceGroup> {
    const group = await this.groupRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['members', 'members.device'],
    });
    if (!group) throw new NotFoundException('Device group not found');
    return group;
  }

  async listDeviceGroups(organizationId: string): Promise<DeviceGroup[]> {
    return this.groupRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async addDeviceToGroup(
    organizationId: string,
    groupId: string,
    deviceId: string,
  ): Promise<DeviceGroupMember> {
    const group = await this.getDeviceGroup(organizationId, groupId);
    if (group.is_dynamic) {
      throw new BadRequestException('Cannot manually add devices to dynamic group');
    }

    const device = await this.getDevice(organizationId, deviceId);

    const existing = await this.groupMemberRepo.findOne({
      where: { group_id: groupId, device_id: deviceId },
    });
    if (existing) throw new ConflictException('Device already in group');

    const member = this.groupMemberRepo.create({
      group_id: groupId,
      device_id: deviceId,
      organization_id: organizationId,
    });

    return this.groupMemberRepo.save(member);
  }

  async removeDeviceFromGroup(
    organizationId: string,
    groupId: string,
    deviceId: string,
  ): Promise<void> {
    const member = await this.groupMemberRepo.findOne({
      where: { group_id: groupId, device_id: deviceId, organization_id: organizationId },
    });
    if (!member) throw new NotFoundException('Device not in group');

    await this.groupMemberRepo.remove(member);
  }

  // ============================================================
  // Digital Twins
  // ============================================================

  async createDigitalTwin(
    deviceId: string,
    organizationId: string,
  ): Promise<DigitalTwin> {
    const device = await this.getDevice(organizationId, deviceId);

    const existing = await this.digitalTwinRepo.findOne({
      where: { device_id: deviceId, organization_id: organizationId },
    });
    if (existing) return existing;

    const twin = this.digitalTwinRepo.create({
      device_id: deviceId,
      asset_id: device.asset_id,
      name: `${device.name} Twin`,
      model: {
        type: device.device_type,
        properties: {},
        relationships: [],
      },
      state: {},
      organization_id: organizationId,
      sync_status: 'out_of_sync',
    });

    return this.digitalTwinRepo.save(twin);
  }

  async updateDigitalTwinState(
    organizationId: string,
    deviceId: string,
    state: Record<string, any>,
  ): Promise<DigitalTwin> {
    const twin = await this.digitalTwinRepo.findOne({
      where: { device_id: deviceId, organization_id: organizationId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    twin.state = { ...twin.state, ...state };
    twin.last_synced_at = new Date();
    twin.sync_status = 'synced';
    return this.digitalTwinRepo.save(twin);
  }

  async getDigitalTwin(organizationId: string, deviceId: string): Promise<DigitalTwin> {
    const twin = await this.digitalTwinRepo.findOne({
      where: { device_id: deviceId, organization_id: organizationId },
      relations: ['device'],
    });
    if (!twin) throw new NotFoundException('Digital twin not found');
    return twin;
  }

  // ============================================================
  // Analytics & Aggregation
  // ============================================================

  async computeAggregates(
    organizationId: string,
    deviceId: string,
    metricName: string,
    aggregation: TelemetryAggregation,
    windowStart: Date,
    windowEnd: Date,
  ): Promise<TelemetryAggregate> {
    const telemetry = await this.getTelemetry(organizationId, deviceId, metricName, windowStart, windowEnd);

    if (telemetry.length === 0) {
      throw new BadRequestException('No telemetry data for the specified window');
    }

    const values = telemetry.map(t => t.numeric_value).filter((v): v is number => v !== null);

    if (values.length === 0) {
      throw new BadRequestException('No numeric values for aggregation');
    }

    let aggregatedValue: number;
    switch (aggregation) {
      case TelemetryAggregation.MIN:
        aggregatedValue = Math.min(...values);
        break;
      case TelemetryAggregation.MAX:
        aggregatedValue = Math.max(...values);
        break;
      case TelemetryAggregation.AVG:
        aggregatedValue = values.reduce((a, b) => a + b, 0) / values.length;
        break;
      case TelemetryAggregation.SUM:
        aggregatedValue = values.reduce((a, b) => a + b, 0);
        break;
      case TelemetryAggregation.COUNT:
        aggregatedValue = values.length;
        break;
      case TelemetryAggregation.FIRST:
        aggregatedValue = values[0];
        break;
      case TelemetryAggregation.LAST:
        aggregatedValue = values[values.length - 1];
        break;
      case TelemetryAggregation.PERCENTILE_50:
        aggregatedValue = this.percentile(values, 50);
        break;
      case TelemetryAggregation.PERCENTILE_95:
        aggregatedValue = this.percentile(values, 95);
        break;
      case TelemetryAggregation.PERCENTILE_99:
        aggregatedValue = this.percentile(values, 99);
        break;
      default:
        aggregatedValue = values.reduce((a, b) => a + b, 0) / values.length;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

    const aggregate = this.aggregateRepo.create({
      device_id: deviceId,
      metric_name: metricName,
      aggregation,
      window_start: windowStart,
      window_end: windowEnd,
      value: aggregatedValue,
      sample_count: values.length,
      min_value: min,
      max_value: max,
      std_dev: stdDev,
      unit: telemetry[0]?.unit,
      organization_id: organizationId,
    });

    return this.aggregateRepo.save(aggregate);
  }

  private percentile(values: number[], p: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil(p / 100 * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  async getDeviceHealth(organizationId: string, deviceId: string): Promise<{
    status: DeviceStatus;
    isOnline: boolean;
    lastSeen: Date | null;
    lastTelemetry: Date | null;
    telemetryCount: number;
    eventCount: number;
    alertCount: number;
    batteryLevel: number | null;
    signalStrength: number | null;
    healthMetrics: any;
  }> {
    const device = await this.getDevice(organizationId, deviceId);
    return {
      status: device.status,
      isOnline: device.is_online,
      lastSeen: device.last_seen_at,
      lastTelemetry: device.last_telemetry_at,
      telemetryCount: device.telemetry_count,
      eventCount: device.event_count,
      alertCount: device.alert_count,
      batteryLevel: device.battery_level,
      signalStrength: device.signal_strength,
      healthMetrics: device.health_metrics,
    };
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private async initializeDeviceConnection(device: IoTDevice): Promise<void> {
    this.logger.log(`Initializing connection for device ${device.name} (${device.protocol})`);

    // In production, establish actual protocol connections
    switch (device.protocol) {
      case Protocol.MQTT:
        await this.connectMQTT(device);
        break;
      case Protocol.COAP:
        await this.connectCoAP(device);
        break;
      case Protocol.HTTP:
      case Protocol.HTTPS:
        await this.connectHTTP(device);
        break;
      case Protocol.WEBSOCKET:
        await this.connectWebSocket(device);
        break;
      default:
        this.logger.warn(`Unsupported protocol: ${device.protocol}`);
    }

    device.status = DeviceStatus.ONLINE;
    device.last_seen_at = new Date();
    await this.deviceRepo.save(device);
  }

  private async connectMQTT(device: IoTDevice): Promise<void> {
    // In production, use MQTT.js or similar
    this.mqttClients.set(device.id, { connected: true });
  }

  private async connectCoAP(device: IoTDevice): Promise<void> {
    // In production, use node-coap
    this.coapClients.set(device.id, { connected: true });
  }

  private async connectHTTP(device: IoTDevice): Promise<void> {
    // In production, configure HTTP client
    this.httpClients.set(device.id, { connected: true });
  }

  private async connectWebSocket(device: IoTDevice): Promise<void> {
    // In production, establish WebSocket connection
  }

  private async closeDeviceConnection(deviceId: string): Promise<void> {
    const mqtt = this.mqttClients.get(deviceId);
    if (mqtt) {
      // await mqtt.disconnect();
      this.mqttClients.delete(deviceId);
    }

    const coap = this.coapClients.get(deviceId);
    if (coap) {
      // await coap.close();
      this.coapClients.delete(deviceId);
    }

    const http = this.httpClients.get(deviceId);
    if (http) {
      this.httpClients.delete(deviceId);
    }
  }

  private getDefaultConnectionConfig(protocol: Protocol): any {
    const configs: Record<Protocol, any> = {
      [Protocol.MQTT]: { port: 1883, qos: 1, keepalive: 60, clean_session: true },
      [Protocol.COAP]: { port: 5683 },
      [Protocol.HTTP]: { port: 80 },
      [Protocol.HTTPS]: { port: 443 },
      [Protocol.WEBSOCKET]: { port: 8080 },
      [Protocol.MODBUS]: { port: 502 },
      [Protocol.OPC_UA]: { port: 4840, security_policy: 'Basic256Sha256' },
      [Protocol.BACNET]: { port: 47808 },
      [Protocol.LORAWAN]: { frequency_plan: 'EU868' },
      [Protocol.SIGFOX]: {},
      [Protocol.NB_IOT]: {},
      [Protocol.ZIGBEE]: {},
      [Protocol.ZWAVE]: {},
      [Protocol.BLUETOOTH]: {},
      [Protocol.THREAD]: {},
      [Protocol.CUSTOM]: {},
    };
    return configs[protocol] || {};
  }

  private getDefaultGatewayProtocols(): any {
    return {
      mqtt: { enabled: true, port: 1883, ssl: false },
      coap: { enabled: false, port: 5683 },
      http: { enabled: true, port: 8080, ssl: false },
      modbus: { enabled: false, port: 502 },
      opc_ua: { enabled: false, port: 4840, security_policy: 'Basic256Sha256' },
      lorawan: { enabled: false, frequency_plan: 'EU868' },
    };
  }
}
