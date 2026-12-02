import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { IoTDevice } from './entities/iot-device.entity';
import {
  DEVICE_STATUS,
  DEVICE_TYPE,
} from './entities/iot-device.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class IoTEdgeService {
  private readonly logger = new Logger(IoTEdgeService.name);

  constructor(
    @InjectRepository(IoTDevice)
    private readonly deviceRepo: Repository<IoTDevice>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listDevices(orgId: string, filters: {
    status?: string;
    deviceType?: string;
    facilityId?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.deviceType) {
      qb.andWhere('d.device_type = :deviceType', {
        deviceType: filters.deviceType,
      });
    }
    if (filters.facilityId) {
      qb.andWhere('d.facility_id = :facilityId', {
        facilityId: filters.facilityId,
      });
    }
    const [devices, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      devices,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createDevice(actor: any, body: {
    device_id: string;
    device_name: string;
    device_type: string;
    facility_id?: string | null;
    facility_name?: string | null;
    location?: Record<string, unknown>;
    configuration?: any;
    capabilities?: Record<string, unknown>;
    ip_address?: string | null;
    mac_address?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['device_id', 'device_name', 'device_type']);
    const deviceId = requireString(body.device_id, 'device_id', {
      min: 1,
      max: 200,
    });
    const deviceName = requireString(
      body.device_name,
      'device_name',
      { min: 1, max: 200 },
    );
    const deviceType = requireEnum(
      body.device_type,
      'device_type',
      DEVICE_TYPE,
    );

    const existing = await this.deviceRepo.findOne({
      where: { organization_id: orgId, device_id: deviceId },
    });
    if (existing) {
      throw new BadRequestException(
        'A device with this device_id already exists',
      );
    }

    const saved = await this.deviceRepo.save(
      this.deviceRepo.create({
        organization_id: orgId,
        device_id: deviceId,
        device_name: deviceName,
        device_type: deviceType,
        status: 'offline',
        facility_id: body.facility_id || null,
        facility_name: body.facility_name || null,
        location: body.location || {},
        configuration: {
          polling_interval_seconds: 60,
          alert_thresholds: {},
          calibration_offset: {},
          firmware_version: '1.0.0',
          ...body.configuration,
        },
        telemetry: [],
        capabilities: body.capabilities || {},
        ip_address: body.ip_address || null,
        mac_address: body.mac_address || null,
        firmware_version: body.configuration?.firmware_version || '1.0.0',
        last_seen_at: null,
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot.device_create',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: {
        device_id: saved.device_id,
        device_name: saved.device_name,
        device_type: saved.device_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'iot.device_created', {
      device_id: saved.id,
      device_id_value: saved.device_id,
      device_name: saved.device_name,
      device_type: saved.device_type,
    });

    return saved;
  }

  async getDevice(orgId: string, id: string) {
    const device = await this.deviceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');
    return device;
  }

  async ingestTelemetry(
    orgId: string,
    deviceId: string,
    actor: any,
    body: {
      timestamp: string;
      values: Record<string, unknown>;
      quality?: number;
    },
  ) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    requireFields(body, ['timestamp', 'values']);

    const telemetry = device.telemetry || [];
    const newTelemetry = {
      timestamp: body.timestamp,
      values: body.values,
      quality: requireNumber(body.quality, 'quality') || 100,
      ingested_at: new Date().toISOString(),
    };
    telemetry.push(newTelemetry);

    const maxTelemetry = 1000;
    if (telemetry.length > maxTelemetry) {
      telemetry.splice(0, telemetry.length - maxTelemetry);
    }

    device.telemetry = telemetry;
    device.status = 'online';
    device.last_seen_at = body.timestamp;
    device.version += 1;
    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot.telemetry_ingest',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: {
        device_id: saved.device_id,
        timestamp: body.timestamp,
        value_count: Object.keys(body.values).length,
      },
    });

    return saved;
  }

  async getTelemetry(
    orgId: string,
    deviceId: string,
    limit: number,
  ) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    const telemetry = (device.telemetry || [])
      .slice(-limit)
      .reverse();

    return {
      device_id: device.id,
      device_name: device.device_name,
      telemetry,
      total_returned: telemetry.length,
      total_available: device.telemetry?.length || 0,
    };
  }

  async sendCommand(
    orgId: string,
    deviceId: string,
    actor: any,
    body: {
      command: string;
      parameters?: Record<string, unknown>;
      priority?: string;
    },
  ) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    requireFields(body, ['command']);

    const commandRecord = {
      id: `cmd-${Date.now()}`,
      command: body.command,
      parameters: body.parameters || {},
      priority: body.priority || 'normal',
      status: 'pending',
      sent_at: new Date().toISOString(),
      sent_by: actor.id,
    };

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot.command_send',
      resource_type: 'iot_device',
      resource_id: device.id,
      metadata: {
        device_id: device.device_id,
        command: body.command,
        priority: body.priority || 'normal',
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'iot.command_sent', {
      device_id: device.id,
      device_id_value: device.device_id,
      command: body.command,
      command_id: commandRecord.id,
    });

    return commandRecord;
  }

  async getSummary(orgId: string) {
    const devices = await this.deviceRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byFacility: Record<string, number> = {};

    for (const d of devices) {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      byType[d.device_type] = (byType[d.device_type] || 0) + 1;
      if (d.facility_id) {
        byFacility[d.facility_id] = (byFacility[d.facility_id] || 0) + 1;
      }
    }

    const onlineCount = byStatus['online'] || 0;
    const offlineCount = byStatus['offline'] || 0;
    const errorCount = byStatus['error'] || 0;

    return {
      total_devices: devices.length,
      online_devices: onlineCount,
      offline_devices: offlineCount,
      maintenance_devices: byStatus['maintenance'] || 0,
      error_devices: errorCount,
      decommissioned_devices: byStatus['decommissioned'] || 0,
      devices_by_status: byStatus,
      devices_by_type: byType,
      devices_by_facility: byFacility,
      connectivity_rate: devices.length > 0
        ? round2((onlineCount / devices.length) * 100)
        : 0,
    };
  }

  async getOfflineDevices(orgId: string) {
    const devices = await this.deviceRepo.find({
      where: { organization_id: orgId, status: 'offline' },
    });

    return {
      offline_devices: devices.map((d) => ({
        device_id: d.id,
        device_id_value: d.device_id,
        device_name: d.device_name,
        device_type: d.device_type,
        facility_id: d.facility_id,
        facility_name: d.facility_name,
        last_seen_at: d.last_seen_at,
      })),
      total_offline: devices.length,
      generated_at: new Date().toISOString(),
    };
  }

  async setMaintenance(
    orgId: string,
    deviceId: string,
    actor: any,
    body: { maintenance: boolean },
  ) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    device.status = body.maintenance ? 'maintenance' : 'online';
    device.version += 1;
    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot.device_maintenance',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: {
        device_id: saved.device_id,
        maintenance: body.maintenance,
        new_status: saved.status,
      },
    });

    return saved;
  }

  async archiveDevice(
    orgId: string,
    deviceId: string,
    actor: any,
  ) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    device.status = 'decommissioned';
    device.version += 1;
    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot.device_archive',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: {
        device_id: saved.device_id,
        device_name: saved.device_name,
      },
    });

    return saved;
  }
}
