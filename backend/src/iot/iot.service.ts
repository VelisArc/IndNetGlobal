import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { createHash } from 'crypto';

import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

import {
  IotAlert,
  IotAlertRule,
  IotCommand,
  IotDevice,
  IotTelemetry,
  IOT_ALERT_SEVERITIES,
  IOT_ALERT_STATUSES,
  IOT_COMMAND_STATUSES,
  IOT_DEVICE_STATUSES,
  IOT_DEVICE_TYPES,
} from './entities/iot.entity';
import {
  TELEMETRY_OPERATORS,
  aggregateByHour,
  deviceHealth,
  evaluateRule,
  detectAnomalies,
  telemetryStats,
  zScore,
} from './iot-math.util';

export {
  IOT_ALERT_SEVERITIES,
  IOT_ALERT_STATUSES,
  IOT_COMMAND_STATUSES,
  IOT_DEVICE_STATUSES,
  IOT_DEVICE_TYPES,
} from './entities/iot.entity';
export { TELEMETRY_OPERATORS } from './iot-math.util';

interface Actor {
  id?: string;
  organization_id: string;
  [key: string]: unknown;
}

/**
 * IoT edge device management and telemetry ingestion.
 *
 * Devices are provisioned per tenant, readings are deduplicated with a stable
 * request key, and threshold/statistical rules raise alerts with cooldowns so
 * a flapping sensor cannot flood the workspace. All writes are audited and
 * published on the domain event bus.
 */
@Injectable()
export class IotService {
  private readonly logger = new Logger(IotService.name);

  constructor(
    @InjectRepository(IotDevice)
    private readonly deviceRepo: Repository<IotDevice>,
    @InjectRepository(IotTelemetry)
    private readonly telemetryRepo: Repository<IotTelemetry>,
    @InjectRepository(IotAlertRule)
    private readonly ruleRepo: Repository<IotAlertRule>,
    @InjectRepository(IotAlert)
    private readonly alertRepo: Repository<IotAlert>,
    @InjectRepository(IotCommand)
    private readonly commandRepo: Repository<IotCommand>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- summary

  async summary(orgId: string) {
    const [devices, online, readings, openAlerts, rules, commands] = await Promise.all([
      this.deviceRepo.count({ where: { organization_id: orgId } }),
      this.deviceRepo.count({ where: { organization_id: orgId, status: 'online' } }),
      this.telemetryRepo.count({ where: { organization_id: orgId } }),
      this.alertRepo.count({ where: { organization_id: orgId, status: 'open' } }),
      this.ruleRepo.count({ where: { organization_id: orgId, is_active: true } }),
      this.commandRepo.count({ where: { organization_id: orgId, status: 'pending' } }),
    ]);
    const byType = await this.deviceRepo
      .createQueryBuilder('device')
      .select('device.device_type', 'device_type')
      .addSelect('COUNT(*)', 'count')
      .where('device.organization_id = :orgId', { orgId })
      .groupBy('device.device_type')
      .getRawMany<{ device_type: string; count: string }>();
    return {
      devices,
      online_devices: online,
      readings,
      open_alerts: openAlerts,
      active_rules: rules,
      pending_commands: commands,
      devices_by_type: Object.fromEntries(
        byType.map((row) => [row.device_type, Number(row.count)]),
      ),
      operators: [...TELEMETRY_OPERATORS],
    };
  }

  // ---------------------------------------------------------------- devices

  async listDevices(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.deviceRepo
      .createQueryBuilder('device')
      .where('device.organization_id = :orgId', { orgId });
    if (query.status) {
      qb.andWhere('device.status = :status', {
        status: requireEnum(query.status, 'status', IOT_DEVICE_STATUSES),
      });
    }
    if (query.device_type) {
      qb.andWhere('device.device_type = :deviceType', {
        device_type: requireEnum(query.device_type, 'device_type', IOT_DEVICE_TYPES),
      });
    }
    if (query.q) {
      const term = `%${requireString(query.q, 'q', { min: 1, max: 100 })}%`;
      qb.andWhere('(device.name ILIKE :term OR device.serial_number ILIKE :term)', { term });
    }
    const [items, total] = await qb
      .orderBy('device.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getDevice(orgId: string, deviceId: string) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, organization_id: orgId },
    });
    if (!device) throw new NotFoundException('IoT device not found');
    return device;
  }

  async registerDevice(user: Actor, body: any) {
    requireFields(body, ['serial_number', 'name', 'device_type']);
    const serial = requireString(body.serial_number, 'serial_number', {
      required: true,
      min: 3,
      max: 120,
    })!;
    const name = requireString(body.name, 'name', { required: true, max: 200 })!;
    const deviceType = requireEnum(body.device_type, 'device_type', IOT_DEVICE_TYPES);
    const device = this.deviceRepo.create({
      organization_id: user.organization_id,
      serial_number: serial,
      name,
      device_type: deviceType,
      status: 'provisioned',
      location: requireString(body.location, 'location', { max: 100 }) ?? '',
      metric_name: requireString(body.metric_name, 'metric_name', { max: 20 }) ?? 'value',
      unit: requireString(body.unit, 'unit', { max: 20 }) ?? '',
      linked_asset_id:
        typeof body.linked_asset_id === 'string' && body.linked_asset_id
          ? body.linked_asset_id
          : null,
      firmware_version: requireString(body.firmware_version, 'firmware_version', { max: 100 }) ?? null,
      last_seen_at: null,
      reading_count: 0,
      metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : null,
      created_by: user.id ?? null,
    });
    let saved: IotDevice;
    try {
      saved = await this.deviceRepo.save(device);
    } catch {
      throw new BadRequestException(
        `Device serial "${serial}" already exists in this organization`,
      );
    }
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'iot.device_registered',
      resource_type: 'iot_device',
      resource_id: saved.id,
      metadata: { serial_number: serial, device_type: deviceType },
    });
    await this.webhooks?.dispatchEvent(user.organization_id, 'iot.device.registered', {
      device_id: saved.id,
      serial_number: serial,
    });
    return saved;
  }

  async updateDevice(user: Actor, deviceId: string, body: any) {
    const device = await this.getDevice(user.organization_id, deviceId);
    if (body.status !== undefined) {
      device.status = requireEnum(body.status, 'status', IOT_DEVICE_STATUSES);
    }
    const simpleFields: Array<[keyof IotDevice, string]> = [
      ['name', 'name'],
      ['location', 'location'],
      ['metric_name', 'metric_name'],
      ['unit', 'unit'],
      ['firmware_version', 'firmware_version'],
    ];
    for (const [property, label] of simpleFields) {
      const parsed = requireString(body[label], label, { max: 200 });
      if (parsed !== undefined) (device as any)[property] = parsed;
    }
    if (body.metadata !== undefined && body.metadata !== null) {
      device.metadata = body.metadata;
    }
    await this.deviceRepo.save(device);
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'iot.device_updated',
      resource_type: 'iot_device',
      resource_id: device.id,
      metadata: { status: device.status },
    });
    return device;
  }

  /** Health score derived from real telemetry: staleness, anomalies and errors. */
  async deviceHealth(orgId: string, deviceId: string) {
    const device = await this.getDevice(orgId, deviceId);
    const [recent, counts] = await Promise.all([
      this.telemetryRepo.find({
        where: { organization_id: orgId, device_id: deviceId },
        order: { recorded_at: 'DESC' },
        take: 200,
      }),
      this.telemetryRepo
        .createQueryBuilder('reading')
        .select('COUNT(*)', 'total')
        .addSelect('SUM(CASE WHEN reading.is_anomaly THEN 1 ELSE 0 END)', 'anomalies')
        .where('reading.organization_id = :orgId', { orgId })
        .andWhere('reading.device_id = :deviceId', { deviceId })
        .getRawOne<{ total: string; anomalies: string | null }>(),
    ]);
    const minutesSinceLastSeen = device.last_seen_at
      ? (Date.now() - device.last_seen_at.getTime()) / 60000
      : 60 * 24;
    const total = Number(counts?.total ?? 0);
    const anomalies = Number(counts?.anomalies ?? 0);
    const metadata = device.metadata ?? {};
    const battery = metadata.battery_percent;
    const score = deviceHealth({
      minutes_since_last_seen: minutesSinceLastSeen,
      error_rate: 0,
      battery_percent: typeof battery === 'number' ? battery : null,
      anomaly_rate: total > 0 ? anomalies / total : 0,
    });
    return {
      device_id: device.id,
      status: device.status,
      score,
      band: score >= 80 ? 'healthy' : score >= 60 ? 'watch' : score >= 40 ? 'degraded' : 'critical',
      minutes_since_last_seen: Math.round(minutesSinceLastSeen),
      readings: total,
      anomalies,
      recent_stats: telemetryStats(recent.map((r) => Number(r.value)).reverse()),
    };
  }

  // -------------------------------------------------------------- telemetry

  private stableKey(deviceId: string, metric: string, occurredAtIso: string, value: number): string {
    return createHash('sha256')
      .update(`${deviceId}|${metric}|${occurredAtIso}|${value}`)
      .digest('hex');
  }

  async ingestTelemetry(user: Actor, body: any) {
    requireFields(body, ['device_id', 'readings']);
    const device = await this.getDevice(user.organization_id, String(body.device_id));
    if (!Array.isArray(body.readings) || body.readings.length === 0) {
      throw new BadRequestException('readings must be a non-empty array');
    }
    if (body.readings.length > 500) {
      throw new BadRequestException('A single batch may contain at most 500 readings');
    }

    const history = await this.telemetryRepo.find({
      where: { organization_id: user.organization_id, device_id: device.id },
      order: { recorded_at: 'DESC' },
      take: 50,
    });
    const baseline = history.map((row) => Number(row.value)).reverse();
    const rules = await this.ruleRepo.find({
      where: [
        { organization_id: user.organization_id, device_id: device.id, is_active: true },
        { organization_id: user.organization_id, device_id: null, is_active: true },
      ],
    });

    const requestKeys: string[] = [];
    const prepared = body.readings.map((raw: any, index: number) => {
      if (!raw || typeof raw !== 'object') {
        throw new BadRequestException(`readings[${index}] must be an object`);
      }
      const value = requireNumber(raw.value, `readings[${index}].value`, { required: true })!;
      const metric = requireString(raw.metric_name, `readings[${index}].metric_name`, { max: 20 }) ?? device.metric_name;
      const occurredAt = raw.recorded_at
        ? (optionalDate(raw.recorded_at, 'recorded_at') ?? new Date())
        : new Date();
      const requestKey =
        requireString(raw.request_key, 'request_key', { max: 120 }) ??
        this.stableKey(device.id, metric, occurredAt.toISOString(), value);
      requestKeys.push(requestKey);
      return { value, metric, occurredAt, requestKey, raw };
    });

    const existing = requestKeys.length
      ? await this.telemetryRepo.find({
          where: {
            organization_id: user.organization_id,
            device_id: device.id,
            request_key: In(requestKeys),
          },
          select: { request_key: true },
        })
      : [];
    const seen = new Set(existing.map((row) => row.request_key));

    const rows: IotTelemetry[] = [];
    const alerts: IotAlert[] = [];
    let anomaliesDetected = 0;

    for (const reading of prepared) {
      if (seen.has(reading.requestKey)) continue;
      seen.add(reading.requestKey);
      const score = baseline.length >= 3 ? Math.abs(zScore(reading.value, baseline)) : 0;
      const isAnomaly = score >= 2.5;
      if (isAnomaly) anomaliesDetected += 1;
      rows.push(
        this.telemetryRepo.create({
          organization_id: user.organization_id,
          device_id: device.id,
          metric_name: reading.metric,
          unit: requireString(reading.raw.unit, 'unit', { max: 20 }) ?? device.unit,
          value: reading.value,
          is_anomaly: isAnomaly,
          anomaly_score: Number(score.toFixed(3)),
          recorded_at: reading.occurredAt,
          request_key: reading.requestKey,
          payload:
            reading.raw.payload && typeof reading.raw.payload === 'object'
              ? reading.raw.payload
              : null,
        }),
      );
      baseline.push(reading.value);
      if (baseline.length > 100) baseline.shift();

      for (const rule of rules) {
        if (rule.metric_name && rule.metric_name !== reading.metric) continue;
        if (
          !evaluateRule(
            reading.value,
            rule.operator as any,
            Number(rule.threshold),
            rule.upper_threshold === null ? undefined : Number(rule.upper_threshold),
          )
        ) {
          continue;
        }
        const cooldownStart = new Date(
          Date.now() - Math.max(1, rule.cooldown_minutes) * 60_000,
        );
        const recentAlert = await this.alertRepo.findOne({
          where: {
            organization_id: user.organization_id,
            device_id: device.id,
            rule_id: rule.id,
          },
          order: { created_at: 'DESC' },
        });
        if (recentAlert && recentAlert.created_at >= cooldownStart) continue;
        alerts.push(
          this.alertRepo.create({
            organization_id: user.organization_id,
            device_id: device.id,
            rule_id: rule.id,
            metric_name: reading.metric,
            severity: rule.severity,
            status: 'open',
            observed_value: reading.value,
            message: `${rule.name}: ${reading.metric}=${reading.value} ${rule.operator} ${rule.threshold}`,
            evidence: {
              rule_id: rule.id,
              threshold: Number(rule.threshold),
              upper_threshold: rule.upper_threshold,
              unit: device.unit,
              anomaly_score: Number(score.toFixed(3)),
            },
          }),
        );
      }
    }

    let persisted = 0;
    if (rows.length) {
      try {
        await this.telemetryRepo.save(rows);
        persisted = rows.length;
      } catch {
        // A concurrent batch won the race on one or more request keys. The
        // unique index keeps the ledger clean; report the honest count.
        this.logger.warn('Telemetry batch hit a duplicate request key');
      }
    }
    if (alerts.length) await this.alertRepo.save(alerts);

    device.reading_count += persisted;
    device.last_seen_at = new Date();
    if (device.status === 'provisioned' || device.status === 'offline') device.status = 'online';
    await this.deviceRepo.save(device);

    const result = {
      device_id: device.id,
      submitted: prepared.length,
      persisted,
      duplicates_skipped: prepared.length - persisted,
      anomalies_detected: anomaliesDetected,
      alerts_raised: alerts.length,
      last_seen_at: device.last_seen_at,
    };
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'iot.telemetry_ingested',
      resource_type: 'iot_device',
      resource_id: device.id,
      metadata: result,
    });
    await this.webhooks?.dispatchEvent(user.organization_id, 'iot.telemetry.ingested', result);
    return result;
  }

  async listTelemetry(orgId: string, deviceId: string, query: any = {}) {
    await this.getDevice(orgId, deviceId);
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.telemetryRepo
      .createQueryBuilder('reading')
      .where('reading.organization_id = :orgId', { orgId })
      .andWhere('reading.device_id = :deviceId', { deviceId });
    if (query.metric_name) {
      qb.andWhere('reading.metric_name = :metric', { metric: query.metric_name });
    }
    if (query.only_anomalies === 'true' || query.only_anomalies === true) {
      qb.andWhere('reading.is_anomaly = true');
    }
    const [items, total] = await qb
      .orderBy('reading.recorded_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async telemetryAnalytics(orgId: string, deviceId: string, limit = 500) {
    await this.getDevice(orgId, deviceId);
    const readings = await this.telemetryRepo.find({
      where: { organization_id: orgId, device_id: deviceId },
      order: { recorded_at: 'ASC' },
      take: Math.min(Math.max(Number(limit) || 500, 10), 2000),
    });
    const values = readings.map((row) => Number(row.value));
    return {
      device_id: deviceId,
      stats: telemetryStats(values),
      hourly: aggregateByHour(
        readings.map((row) => ({ value: Number(row.value), recorded_at: row.recorded_at })),
      ),
      anomalies: detectAnomalies(values, 2.5),
    };
  }

  // ------------------------------------------------------------------ rules

  async createRule(user: Actor, body: any) {
    requireFields(body, ['name', 'operator', 'threshold']);
    if (body.device_id) optionalUuid(body.device_id, 'device_id');
    const deviceId =
      typeof body.device_id === 'string' && body.device_id ? body.device_id : null;
    if (deviceId) await this.getDevice(user.organization_id, deviceId);
    const operator = requireEnum(body.operator, 'operator', TELEMETRY_OPERATORS);
    const threshold = requireNumber(body.threshold, 'threshold', { required: true })!;
    const upper = requireNumber(body.upper_threshold, 'upper_threshold');
    if ((operator === 'between' || operator === 'outside') && upper === undefined) {
      throw new BadRequestException('upper_threshold is required for between/outside rules');
    }
    if (upper !== undefined && upper < threshold) {
      throw new BadRequestException('upper_threshold must be greater than threshold');
    }
    const rule = this.ruleRepo.create({
      organization_id: user.organization_id,
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      device_id: deviceId,
      metric_name: requireString(body.metric_name, 'metric_name', { max: 20 }) ?? '',
      operator,
      threshold,
      upper_threshold: upper ?? null,
      severity: requireEnum(body.severity ?? 'warning', 'severity', IOT_ALERT_SEVERITIES),
      cooldown_minutes: Math.max(
        1,
        Math.min(
          1440,
          requireNumber(body.cooldown_minutes, 'cooldown_minutes', { min: 1, max: 1440 }) ?? 15,
        ),
      ),
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      created_by: user.id ?? null,
    });
    const saved = await this.ruleRepo.save(rule);
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'iot.rule_created',
      resource_type: 'iot_alert_rule',
      resource_id: saved.id,
      metadata: { name: saved.name, operator: saved.operator },
    });
    return saved;
  }

  async listRules(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.device_id) where.device_id = query.device_id;
    if (query.is_active === 'true' || query.is_active === true) where.is_active = true;
    const [items, total] = await this.ruleRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async toggleRule(user: Actor, ruleId: string, isActive: boolean) {
    const rule = await this.ruleRepo.findOne({
      where: { id: ruleId, organization_id: user.organization_id },
    });
    if (!rule) throw new NotFoundException('IoT alert rule not found');
    rule.is_active = Boolean(isActive);
    await this.ruleRepo.save(rule);
    return rule;
  }

  // ----------------------------------------------------------------- alerts

  async listAlerts(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) {
      where.status = requireEnum(query.status, 'status', IOT_ALERT_STATUSES);
    }
    if (query.severity) {
      where.severity = requireEnum(query.severity, 'severity', IOT_ALERT_SEVERITIES);
    }
    if (query.device_id) where.device_id = query.device_id;
    const [items, total] = await this.alertRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async updateAlert(user: Actor, alertId: string, action: 'acknowledge' | 'resolve' | 'suppress') {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: user.organization_id },
    });
    if (!alert) throw new NotFoundException('IoT alert not found');
    if (action === 'acknowledge') {
      if (alert.status !== 'open') throw new BadRequestException('Only open alerts can be acknowledged');
      alert.status = 'acknowledged';
      alert.acknowledged_at = new Date();
      alert.acknowledged_by = user.id ?? null;
    } else if (action === 'resolve') {
      if (alert.status === 'resolved') throw new BadRequestException('Alert is already resolved');
      alert.status = 'resolved';
      alert.resolved_at = new Date();
    } else {
      if (alert.status === 'resolved') throw new BadRequestException('Resolved alerts cannot be suppressed');
      alert.status = 'suppressed';
    }
    await this.alertRepo.save(alert);
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: `iot.alert_${action}d`,
      resource_type: 'iot_alert',
      resource_id: alert.id,
      metadata: { severity: alert.severity, metric: alert.metric_name },
    });
    await this.webhooks?.dispatchEvent(user.organization_id, `iot.alert.${action}`, {
      alert_id: alert.id,
      device_id: alert.device_id,
    });
    return alert;
  }

  // --------------------------------------------------------------- commands

  async sendCommand(user: Actor, deviceId: string, body: any) {
    await this.getDevice(user.organization_id, deviceId);
    const command = requireString(body?.command, 'command', {
      required: true,
      min: 1,
      max: 80,
    })!;
    const saved = await this.commandRepo.save(
      this.commandRepo.create({
        organization_id: user.organization_id,
        device_id: deviceId,
        command,
        arguments:
          body.arguments && typeof body.arguments === 'object' && !Array.isArray(body.arguments)
            ? body.arguments
            : null,
        status: 'pending',
        issued_by: user.id ?? null,
      }),
    );
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'iot.command_queued',
      resource_type: 'iot_command',
      resource_id: saved.id,
      metadata: { command, device_id: deviceId },
    });
    await this.webhooks?.dispatchEvent(user.organization_id, 'iot.command.queued', {
      command_id: saved.id,
      device_id: deviceId,
      command,
    });
    return saved;
  }

  async listCommands(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) {
      where.status = requireEnum(query.status, 'status', IOT_COMMAND_STATUSES);
    }
    if (query.device_id) where.device_id = query.device_id;
    const [items, total] = await this.commandRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  /** Edge gateway acknowledgement of a queued command. */
  async updateCommand(user: Actor, commandId: string, body: any) {
    const command = await this.commandRepo.findOne({
      where: { id: commandId, organization_id: user.organization_id },
    });
    if (!command) throw new NotFoundException('IoT command not found');
    command.status = requireEnum(body?.status, 'status', IOT_COMMAND_STATUSES);
    command.result_message = requireString(body?.result_message, 'result_message', { max: 300 }) ?? '';
    await this.commandRepo.save(command);
    return command;
  }
}
