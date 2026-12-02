import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { IotDevice, IOT_DEVICE_STATUS, IOT_DEVICE_TYPE, IotDeviceStatus, IotDeviceType } from './entities/iot-device.entity';
import { IotSensorReading, IOT_READING_TYPE, IotReadingType } from './entities/iot-sensor-reading.entity';
import { IotAlertRule, IOT_ALERT_RULE_TYPE, IotAlertRuleType } from './entities/iot-alert-rule.entity';
import { IotAlert, IOT_ALERT_STATUS, IotAlertStatus } from './entities/iot-alert.entity';
import {
  optionalDate,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const round4 = (n: number): number => Math.round((n + Number.EPSILON) * 10000) / 10000;

@Injectable()
export class IotMonitoringService {
  constructor(
    @InjectRepository(IotDevice)
    private readonly deviceRepo: Repository<IotDevice>,
    @InjectRepository(IotSensorReading)
    private readonly readingRepo: Repository<IotSensorReading>,
    @InjectRepository(IotAlertRule)
    private readonly alertRuleRepo: Repository<IotAlertRule>,
    @InjectRepository(IotAlert)
    private readonly alertRepo: Repository<IotAlert>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ========================================================================
  // Summary
  // ========================================================================

  async getSummary(orgId: string) {
    const [devices, readings, rules, alerts] = await Promise.all([
      this.deviceRepo.find({ where: { organization_id: orgId } }),
      this.readingRepo.find({ where: { organization_id: orgId } }),
      this.alertRuleRepo.find({ where: { organization_id: orgId } }),
      this.alertRepo.find({ where: { organization_id: orgId } }),
    ]);

    return {
      total_devices: devices.length,
      online_devices: devices.filter((d) => d.status === 'online').length,
      offline_devices: devices.filter((d) => d.status === 'offline').length,
      error_devices: devices.filter((d) => d.status === 'error').length,
      maintenance_devices: devices.filter((d) => d.status === 'maintenance').length,
      total_readings: readings.length,
      total_rules: rules.length,
      enabled_rules: rules.filter((r) => r.is_enabled).length,
      total_alerts: alerts.length,
      open_alerts: alerts.filter((a) => a.status === 'open').length,
      acknowledged_alerts: alerts.filter((a) => a.status === 'acknowledged').length,
      resolved_alerts: alerts.filter((a) => a.status === 'resolved').length,
      critical_alerts: alerts.filter((a) => a.severity === 'critical' && a.status !== 'resolved').length,
    };
  }

  // ========================================================================
  // Devices
  // ========================================================================

  async listDevices(orgId: string) {
    return this.deviceRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getDeviceDetail(orgId: string, id: string) {
    const device = await this.deviceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');
    const readings = await this.readingRepo.find({
      where: { device_id: id, organization_id: orgId },
      order: { reading_time: 'DESC' },
      take: 100,
    });
    const alerts = await this.alertRepo.find({
      where: { device_id: id, organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 50,
    });
    return { device, readings, alerts };
  }

  async registerDevice(
    actor: any,
    body: {
      device_id: string;
      device_name: string;
      type: IotDeviceType;
      warehouse_id?: string;
      location?: string;
      manufacturer?: string;
      model?: string;
      firmware_version?: string;
      ip_address?: string;
      mac_address?: string;
      capabilities?: Record<string, unknown>;
      config?: Record<string, unknown>;
    },
  ): Promise<IotDevice> {
    const orgId = actor.organization_id;
    requireFields(body, ['device_id', 'device_name', 'type']);

    const deviceId = requireString(body.device_id, 'device_id', {
      min: 2,
      max: 60,
    })!;
    const deviceName = requireString(body.device_name, 'device_name', {
      min: 2,
      max: 120,
    })!;

    const type: IotDeviceType =
      body.type && IOT_DEVICE_TYPE.includes(body.type) ? body.type : 'temperature_sensor';
    requireEnum(body.type ?? type, 'type', IOT_DEVICE_TYPE);

    const existing = await this.deviceRepo.findOne({
      where: { organization_id: orgId, device_id: deviceId },
    });
    if (existing) {
      throw new ConflictException(`Device ${deviceId} already registered`);
    }

    const saved = await this.deviceRepo.save(
      this.deviceRepo.create({
        organization_id: orgId,
        device_id: deviceId,
        device_name: deviceName,
        type,
        status: 'offline',
        warehouse_id: String(body.warehouse_id || '').trim().slice(0, 40),
        location: String(body.location || '').trim().slice(0, 200),
        manufacturer: String(body.manufacturer || '').trim().slice(0, 100),
        model: String(body.model || '').trim().slice(0, 100),
        firmware_version: String(body.firmware_version || '').trim().slice(0, 100),
        ip_address: String(body.ip_address || '').trim().slice(0, 100),
        mac_address: String(body.mac_address || '').trim().slice(0, 100),
        capabilities: body.capabilities || {},
        config: body.config || {},
        installed_by: actor.id || 'system',
        installed_at: new Date(),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.device_register',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: { device_id: saved.device_id, type: saved.type },
    });

    await this.webhooks?.dispatchEvent(orgId, 'iot_monitoring.device_registered', {
      device_id: saved.id,
      device_name: saved.device_name,
      type: saved.type,
    });

    return saved;
  }

  async updateDeviceStatus(
    actor: any,
    deviceId: string,
    body: { status: IotDeviceStatus },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['status']);
    requireEnum(body.status, 'status', IOT_DEVICE_STATUS);

    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    device.status = body.status;
    if (body.status === 'online') {
      device.last_seen_at = new Date();
    }
    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.device_status_update',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: { device_id: saved.device_id, status: saved.status },
    });

    return saved;
  }

  async decommissionDevice(actor: any, deviceId: string) {
    const orgId = actor.organization_id;
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');
    if (device.status === 'decommissioned') {
      throw new ConflictException('Device is already decommissioned');
    }

    device.status = 'decommissioned';
    device.decommissioned_at = new Date();
    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.device_decommission',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: { device_id: saved.device_id },
    });

    return saved;
  }

  // ========================================================================
  // Sensor readings ingestion
  // ========================================================================

  async ingestReading(
    actor: any,
    body: {
      device_id: string;
      type: IotReadingType;
      value: number;
      unit?: string;
      metadata?: Record<string, unknown>;
      reading_time?: string;
    },
  ): Promise<IotSensorReading> {
    const orgId = actor.organization_id;
    requireFields(body, ['device_id', 'type', 'value']);

    const device = await this.deviceRepo.findOne({
      where: { id: body.device_id, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    const readingType: IotReadingType =
      body.type && IOT_READING_TYPE.includes(body.type) ? body.type : 'custom';
    requireEnum(body.type ?? readingType, 'type', IOT_READING_TYPE);

    const value = requireNumber(body.value, 'value')!;
    const readingTime = optionalDate(body.reading_time, 'reading_time') ?? new Date();

    const saved = await this.readingRepo.save(
      this.readingRepo.create({
        organization_id: orgId,
        device_id: body.device_id,
        type: readingType,
        value: round4(value),
        unit: String(body.unit || '').trim().slice(0, 20),
        metadata: body.metadata || {},
        reading_time: readingTime,
        quality: 'good',
      }),
    );

    // Update device last seen
    device.last_seen_at = new Date();
    await this.deviceRepo.save(device);

    // Check alert rules
    await this.checkAlertRules(device, readingType, value);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.reading_ingest',
      resource_type: 'iot_sensor_reading',
      resource_id: saved.id,
      metadata: { device_id: body.device_id, type: readingType, value },
    });

    await this.webhooks?.dispatchEvent(orgId, 'iot_monitoring.reading_ingested', {
      reading_id: saved.id,
      device_id: body.device_id,
      type: readingType,
      value,
    });

    return saved;
  }

  async ingestBatchReadings(
    actor: any,
    body: { readings: Array<{
      device_id: string;
      type: IotReadingType;
      value: number;
      unit?: string;
      metadata?: Record<string, unknown>;
      reading_time?: string;
    }> },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['readings']);
    if (!Array.isArray(body.readings) || body.readings.length === 0) {
      throw new BadRequestException('At least one reading is required');
    }

    const results = [];
    for (const reading of body.readings.slice(0, 1000)) {
      try {
        const result = await this.ingestReading(actor, reading);
        results.push({ success: true, reading_id: result.id });
      } catch (err: any) {
        results.push({ success: false, device_id: reading.device_id, error: err.message });
      }
    }
    return { results, processed: results.length, succeeded: results.filter((r) => r.success).length };
  }

  async listReadings(
    orgId: string,
    deviceId?: string,
    type?: string,
  ) {
    const where: any = { organization_id: orgId };
    if (deviceId) where.device_id = deviceId;
    if (type) where.type = type;
    return this.readingRepo.find({
      where,
      order: { reading_time: 'DESC' },
      take: 500,
    });
  }

  // ========================================================================
  // Alert rules
  // ========================================================================

  async listAlertRules(orgId: string) {
    return this.alertRuleRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createAlertRule(
    actor: any,
    body: {
      rule_name: string;
      description?: string;
      device_id: string;
      type: IotAlertRuleType;
      condition: Record<string, unknown>;
      severity?: 'low' | 'medium' | 'high' | 'critical';
    },
  ): Promise<IotAlertRule> {
    const orgId = actor.organization_id;
    requireFields(body, ['rule_name', 'device_id', 'type', 'condition']);

    const ruleName = requireString(body.rule_name, 'rule_name', {
      min: 2,
      max: 120,
    })!;

    const ruleType: IotAlertRuleType =
      body.type && IOT_ALERT_RULE_TYPE.includes(body.type) ? body.type : 'threshold_above';
    requireEnum(body.type ?? ruleType, 'type', IOT_ALERT_RULE_TYPE);

    const device = await this.deviceRepo.findOne({
      where: { id: body.device_id, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');

    const severity: IotAlertSeverity =
      body.severity && IOT_ALERT_SEVERITY.includes(body.severity)
        ? body.severity
        : 'medium';

    const saved = await this.alertRuleRepo.save(
      this.alertRuleRepo.create({
        organization_id: orgId,
        rule_name: ruleName,
        description: String(body.description || '').trim().slice(0, 1000),
        device_id: body.device_id,
        type: ruleType,
        condition: body.condition || {},
        severity,
        is_enabled: true,
        trigger_count: 0,
        created_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.alert_rule_create',
      resource_type: 'iot_alert_rule',
      resource_id: saved.id,
      metadata: { rule_name: saved.rule_name, type: saved.type, device_id: saved.device_id },
    });

    return saved;
  }

  async toggleAlertRule(actor: any, ruleId: string, body: { is_enabled: boolean }) {
    const orgId = actor.organization_id;
    requireFields(body, ['is_enabled']);

    const rule = await this.alertRuleRepo.findOne({
      where: { id: ruleId, organization_id: orgId },
    });
    if (!rule) throw new NotFoundException('Alert rule not found');

    rule.is_enabled = body.is_enabled;
    const saved = await this.alertRuleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.alert_rule_toggle',
      resource_type: 'iot_alert_rule',
      resource_id: saved.id,
      metadata: { rule_name: saved.rule_name, is_enabled: saved.is_enabled },
    });

    return saved;
  }

  // ========================================================================
  // Alert evaluation
  // ========================================================================

  private async checkAlertRules(
    device: IotDevice,
    readingType: IotReadingType,
    value: number,
  ) {
    const rules = await this.alertRuleRepo.find({
      where: { device_id: device.id, organization_id: device.organization_id, is_enabled: true },
    });

    for (const rule of rules) {
      const triggered = this.evaluateRule(rule, readingType, value);
      if (triggered) {
        await this.createAlert(device.organization_id, device, rule, value);
        rule.trigger_count = (rule.trigger_count || 0) + 1;
        rule.last_triggered_at = new Date();
        await this.alertRuleRepo.save(rule);
      }
    }
  }

  private evaluateRule(rule: IotAlertRule, readingType: IotReadingType, value: number): boolean {
    const condition = rule.condition || {};
    const conditionType = condition.condition_type || rule.type;

    switch (conditionType) {
      case 'threshold_above': {
        const threshold = Number(condition.threshold ?? 0);
        return value > threshold;
      }
      case 'threshold_below': {
        const threshold = Number(condition.threshold ?? 0);
        return value < threshold;
      }
      case 'threshold_range': {
        const min = Number(condition.min ?? 0);
        const max = Number(condition.max ?? 0);
        return value < min || value > max;
      }
      case 'device_offline':
        return false;
      default:
        return false;
    }
  }

  private async createAlert(
    orgId: string,
    device: IotDevice,
    rule: IotAlertRule,
    value: number,
  ) {
    const existing = await this.alertRepo.findOne({
      where: {
        organization_id: orgId,
        device_id: device.id,
        alert_rule_id: rule.id,
        status: 'open',
      },
      order: { created_at: 'DESC' },
    });
    if (existing) return;

    const alert = await this.alertRepo.save(
      this.alertRepo.create({
        organization_id: orgId,
        device_id: device.id,
        alert_rule_id: rule.id,
        title: `${device.device_name} - ${rule.rule_name}`,
        description: `Reading value ${value} triggered rule "${rule.rule_name}" on device ${device.device_name}`,
        severity: rule.severity,
        status: 'open',
        trigger_data: { device_id: device.id, reading_type: 'sensor', value, rule_id: rule.id },
        escalation_level: 0,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: null,
      action: 'iot_monitoring.alert_create',
      resource_type: 'iot_alert',
      resource_id: alert.id,
      metadata: { device_id: device.id, rule_id: rule.id, severity: alert.severity, value },
    });

    await this.webhooks?.dispatchEvent(orgId, 'iot_monitoring.alert_created', {
      alert_id: alert.id,
      device_id: device.id,
      device_name: device.device_name,
      rule_id: rule.id,
      severity: alert.severity,
      value,
    });

    return alert;
  }

  // ========================================================================
  // Alerts management
  // ========================================================================

  async listAlerts(orgId: string, status?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.alertRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  async acknowledgeAlert(actor: any, alertId: string) {
    const orgId = actor.organization_id;
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    if (alert.status !== 'open') {
      throw new ConflictException(`Cannot acknowledge alert in status ${alert.status}`);
    }

    alert.status = 'acknowledged';
    alert.acknowledged_by = actor.id || 'system';
    alert.acknowledged_at = new Date();
    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.alert_acknowledge',
      resource_type: 'iot_alert',
      resource_id: saved.id,
      metadata: { title: saved.title },
    });

    return saved;
  }

  async resolveAlert(actor: any, alertId: string, body: { resolution_note?: string }) {
    const orgId = actor.organization_id;
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    if (alert.status === 'resolved') {
      throw new ConflictException('Alert is already resolved');
    }

    alert.status = 'resolved';
    alert.resolved_by = actor.id || null;
    alert.resolved_at = new Date();
    alert.resolution_note = String(body?.resolution_note || '').trim().slice(0, 1000);
    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.alert_resolve',
      resource_type: 'iot_alert',
      resource_id: saved.id,
      metadata: { title: saved.title },
    });

    return saved;
  }

  async suppressAlert(actor: any, alertId: string) {
    const orgId = actor.organization_id;
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'suppressed';
    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'iot_monitoring.alert_suppress',
      resource_type: 'iot_alert',
      resource_id: saved.id,
      metadata: { title: saved.title },
    });

    return saved;
  }
}

type IotAlertSeverity = 'low' | 'medium' | 'high' | 'critical';
const IOT_ALERT_SEVERITY: IotAlertSeverity[] = ['low', 'medium', 'high', 'critical'];
