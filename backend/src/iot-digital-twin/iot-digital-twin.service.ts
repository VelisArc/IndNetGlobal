import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  IoTDevice,
  IoTTelemetry,
  IoTAlert,
  IoTDeviceCommand,
  IoTDigitalTwin,
  IoTTwinTemplate,
  IoTEdgeModule,
  IoTAnalyticsJob,
  IoTFleetManagement,
} from './entities';

function paginate(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class IoTDigitalTwinService {
  constructor(
    @InjectRepository(IoTDevice)
    private readonly deviceRepo: Repository<IoTDevice>,
    @InjectRepository(IoTTelemetry)
    private readonly telemetryRepo: Repository<IoTTelemetry>,
    @InjectRepository(IoTAlert)
    private readonly alertRepo: Repository<IoTAlert>,
    @InjectRepository(IoTDeviceCommand)
    private readonly commandRepo: Repository<IoTDeviceCommand>,
    @InjectRepository(IoTDigitalTwin)
    private readonly twinRepo: Repository<IoTDigitalTwin>,
    @InjectRepository(IoTTwinTemplate)
    private readonly templateRepo: Repository<IoTTwinTemplate>,
    @InjectRepository(IoTEdgeModule)
    private readonly edgeModuleRepo: Repository<IoTEdgeModule>,
    @InjectRepository(IoTAnalyticsJob)
    private readonly jobRepo: Repository<IoTAnalyticsJob>,
    @InjectRepository(IoTFleetManagement)
    private readonly fleetRepo: Repository<IoTFleetManagement>,
    private readonly auditService: AuditService,
  ) {}

  // ------------------------------------------------------------------- devices
  async registerDevice(organizationId: string, actorId: string, data: Partial<IoTDevice>) {
    if (!data.device_id)
      throw new BadRequestException('device_id is required to register a device');
    const existing = await this.deviceRepo.findOne({
      where: { organization_id: organizationId, device_id: data.device_id } as any,
    });
    const device = existing
      ? Object.assign(existing, data, { updated_by_id: actorId } as any)
      : this.deviceRepo.create({
          ...data,
          organization_id: organizationId,
          created_by_id: actorId,
          status: 'registered' as any,
          telemetry_count: 0,
        } as any);
    const saved = await this.deviceRepo.save(device as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: existing ? 'iot.device.update' : 'iot.device.register',
      entityType: 'iot_device',
      entityId: saved.id,
      metadata: { deviceId: saved.device_id, type: saved.type },
    } as any);
    return saved;
  }

  async listDevices(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :org', { org: organizationId });
    if (query.type) qb.andWhere('d.type = :type', { type: query.type });
    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.connectivity)
      qb.andWhere('d.connectivity = :c', { c: query.connectivity });
    if (query.q) qb.andWhere('d.name LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('d.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getDevice(organizationId: string, id: string) {
    const device = await this.deviceRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  async updateDevice(organizationId: string, actorId: string, id: string, data: Partial<IoTDevice>) {
    const device = await this.getDevice(organizationId, id);
    Object.assign(device, data, { updated_by_id: actorId } as any);
    const saved = await this.deviceRepo.save(device as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.device.update',
      entityType: 'iot_device',
      entityId: id,
    } as any);
    return saved;
  }

  // ----------------------------------------------------------------- telemetry
  async ingestTelemetry(
    organizationId: string,
    actorId: string,
    batch: Array<Partial<IoTTelemetry>>,
  ) {
    if (!Array.isArray(batch) || batch.length === 0)
      throw new BadRequestException('A non-empty telemetry batch is required');
    if (batch.length > 1000)
      throw new BadRequestException('Telemetry batches are limited to 1000 readings');

    const rows: IoTTelemetry[] = [];
    const touched = new Map<string, IoTDevice>();
    for (const reading of batch) {
      if (!reading.device_id || reading.value === undefined || !reading.data_type)
        throw new BadRequestException(
          'Each telemetry row needs device_id, data_type and value',
        );
      const device =
        touched.get(reading.device_id) ||
        (await this.deviceRepo.findOne({
          where: { organization_id: organizationId, device_id: reading.device_id } as any,
        }));
      if (!device)
        throw new BadRequestException(`Device ${reading.device_id} is not registered`);
      touched.set(reading.device_id, device as IoTDevice);
      rows.push(
        this.telemetryRepo.create({
          ...reading,
          organization_id: organizationId,
          device_id: (device as IoTDevice).id,
          timestamp: reading.timestamp ? new Date(reading.timestamp) : new Date(),
        } as any),
      );
    }

    const saved = await this.telemetryRepo.save(rows as any);

    // Fold the batch into the device heartbeat fields so the fleet view stays
    // current without a join on every row.
    for (const [deviceId, device] of touched.entries()) {
      (device as IoTDevice).last_seen_at = new Date();
      (device as IoTDevice).last_telemetry_at = new Date();
      (device as IoTDevice).telemetry_count =
        ((device as IoTDevice).telemetry_count || 0) + saved.length;
      await this.deviceRepo.save(device as any);
    }

    return { ingested: saved.length, devices: touched.size };
  }

  async listTelemetry(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query, 500);
    const qb = this.telemetryRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: organizationId });
    if (query.device_id) qb.andWhere('t.device_id = :d', { d: query.device_id });
    if (query.data_type) qb.andWhere('t.data_type = :dt', { dt: query.data_type });
    if (query.since)
      qb.andWhere('t.timestamp >= :since', { since: new Date(query.since) });
    if (query.until)
      qb.andWhere('t.timestamp <= :until', { until: new Date(query.until) });
    qb.skip(skip).take(limit).orderBy('t.timestamp', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async telemetryStats(organizationId: string, deviceId: string, since?: string) {
    const qb = this.telemetryRepo
      .createQueryBuilder('t')
      .select('t.data_type', 'data_type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('MIN(t.value)', 'min')
      .addSelect('MAX(t.value)', 'max')
      .addSelect('AVG(t.value)', 'avg')
      .where('t.organization_id = :org', { org: organizationId })
      .andWhere('t.device_id = :d', { d: deviceId })
      .groupBy('t.data_type');
    if (since) qb.andWhere('t.timestamp >= :since', { since: new Date(since) });
    const rows = await qb.getRawMany();
    return { device_id: deviceId, series: rows };
  }

  // -------------------------------------------------------------------- alerts
  async createAlert(organizationId: string, actorId: string, data: Partial<IoTAlert>) {
    const alert = this.alertRepo.create({
      ...data,
      alert_id: data.alert_id || `ALR-${Date.now()}`,
      triggered_at: new Date(),
      organization_id: organizationId,
    } as any);
    const saved = await this.alertRepo.save(alert as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.alert.create',
      entityType: 'iot_alert',
      entityId: saved.id,
      metadata: { severity: saved.severity, deviceId: saved.device_id },
    } as any);
    return saved;
  }

  async listAlerts(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org: organizationId });
    if (query.device_id) qb.andWhere('a.device_id = :d', { d: query.device_id });
    if (query.severity) qb.andWhere('a.severity = :s', { s: query.severity });
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('a.triggered_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async acknowledgeAlert(organizationId: string, actorId: string, id: string) {
    const alert = await this.alertRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!alert) throw new NotFoundException('Alert not found');
    alert.status = 'acknowledged' as any;
    alert.acknowledged_at = new Date();
    alert.acknowledged_by_id = actorId;
    return this.alertRepo.save(alert);
  }

  async resolveAlert(
    organizationId: string,
    actorId: string,
    id: string,
    resolutionNotes?: string,
  ) {
    const alert = await this.alertRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!alert) throw new NotFoundException('Alert not found');
    alert.status = 'resolved' as any;
    alert.resolved_at = new Date();
    alert.resolved_by_id = actorId;
    if (resolutionNotes) alert.resolution_notes = resolutionNotes;
    const saved = await this.alertRepo.save(alert);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.alert.resolve',
      entityType: 'iot_alert',
      entityId: id,
    } as any);
    return saved;
  }

  // ------------------------------------------------------------------ commands
  async issueCommand(organizationId: string, actorId: string, data: Partial<IoTDeviceCommand>) {
    if (!data.device_id || !data.command_type)
      throw new BadRequestException('device_id and command_type are required');
    const command = this.commandRepo.create({
      ...data,
      command_id: data.command_id || `CMD-${Date.now()}`,
      status: 'queued' as any,
      issued_by_id: actorId,
      retry_count: 0,
    } as any);
    const saved = await this.commandRepo.save(command as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.command.issue',
      entityType: 'iot_device_command',
      entityId: saved.id,
      metadata: { commandType: saved.command_type, deviceId: saved.device_id },
    } as any);
    return saved;
  }

  async listCommands(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.commandRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org: organizationId });
    if (query.device_id) qb.andWhere('c.device_id = :d', { d: query.device_id });
    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('c.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateCommandStatus(
    organizationId: string,
    id: string,
    status: 'sent' | 'executed' | 'failed' | 'cancelled',
  ) {
    const command = await this.commandRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!command) throw new NotFoundException('Command not found');
    const now = new Date();
    command.status = status as any;
    if (status === 'sent') command.sent_at = now;
    if (status === 'executed') command.executed_at = now;
    if (status === 'failed' && command.retry_count < 3) {
      command.retry_count = command.retry_count + 1;
    }
    if (status === 'executed' || status === 'failed') command.completed_at = now;
    return this.commandRepo.save(command);
  }

  // --------------------------------------------------------------------- twins
  async createTwin(organizationId: string, actorId: string, data: Partial<IoTDigitalTwin>) {
    const twin = this.twinRepo.create({
      ...data,
      twin_id: data.twin_id || `TWN-${Date.now()}`,
      status: 'draft' as any,
      organization_id: organizationId,
      owner_id: actorId,
    } as any);
    const saved = await this.twinRepo.save(twin as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.twin.create',
      entityType: 'iot_digital_twin',
      entityId: saved.id,
      metadata: { twinId: saved.twin_id, type: saved.type },
    } as any);
    return saved;
  }

  async listTwins(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.twinRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: organizationId });
    if (query.type) qb.andWhere('t.type = :type', { type: query.type });
    if (query.status) qb.andWhere('t.status = :status', { status: query.status });
    if (query.q) qb.andWhere('t.name LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('t.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateTwin(organizationId: string, id: string, data: Partial<IoTDigitalTwin>) {
    const twin = await this.twinRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!twin) throw new NotFoundException('Digital twin not found');
    Object.assign(twin, data);
    return this.twinRepo.save(twin);
  }

  async createTwinTemplate(
    organizationId: string,
    actorId: string,
    data: Partial<IoTTwinTemplate>,
  ) {
    const template = this.templateRepo.create({
      ...data,
      organization_id: organizationId,
      created_by_id: actorId,
      usage_count: 0,
    } as any);
    return this.templateRepo.save(template as any);
  }

  async listTwinTemplates(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.templateRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: organizationId })
      .andWhere('t.is_active = true');
    if (query.type) qb.andWhere('t.type = :type', { type: query.type });
    qb.skip(skip).take(limit).orderBy('t.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async instantiateTwinFromTemplate(
    organizationId: string,
    actorId: string,
    templateId: string,
    overrides: Partial<IoTDigitalTwin> = {},
  ) {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, organization_id: organizationId } as any,
    });
    if (!template) throw new NotFoundException('Twin template not found');
    const twin = this.twinRepo.create({
      ...overrides,
      twin_id: overrides.twin_id || `TWN-${Date.now()}`,
      name: overrides.name || `${template.name} twin`,
      type: overrides.type || template.type,
      template_id: template.id,
      status: 'draft' as any,
      organization_id: organizationId,
      owner_id: actorId,
    } as any);
    const saved = await this.twinRepo.save(twin as any);
    template.usage_count = (template.usage_count || 0) + 1;
    await this.templateRepo.save(template);
    return saved;
  }

  // -------------------------------------------------------------- edge modules
  async deployEdgeModule(
    organizationId: string,
    actorId: string,
    data: Partial<IoTEdgeModule>,
  ) {
    if (!data.device_id || !data.name)
      throw new BadRequestException('device_id and name are required');
    const mod = this.edgeModuleRepo.create({
      ...data,
      status: 'deploying' as any,
      organization_id: organizationId,
    } as any);
    const saved = await this.edgeModuleRepo.save(mod as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.edge_module.deploy',
      entityType: 'iot_edge_module',
      entityId: saved.id,
      metadata: { deviceId: saved.device_id, name: saved.name },
    } as any);
    return saved;
  }

  async listEdgeModules(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.edgeModuleRepo
      .createQueryBuilder('m')
      .where('m.organization_id = :org', { org: organizationId });
    if (query.device_id) qb.andWhere('m.device_id = :d', { d: query.device_id });
    if (query.status) qb.andWhere('m.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('m.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async reportEdgeModuleHeartbeat(
    organizationId: string,
    id: string,
    reportedProperties: Record<string, any>,
  ) {
    const mod = await this.edgeModuleRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!mod) throw new NotFoundException('Edge module not found');
    mod.reported_properties = { ...(mod.reported_properties || {}), ...reportedProperties };
    mod.last_heartbeat = new Date();
    if (mod.status === 'deploying') mod.status = 'running' as any;
    return this.edgeModuleRepo.save(mod);
  }

  // ------------------------------------------------------------ analytics jobs
  async createAnalyticsJob(organizationId: string, actorId: string, data: Partial<IoTAnalyticsJob>) {
    const job = this.jobRepo.create({
      ...data,
      status: 'draft' as any,
      organization_id: organizationId,
      created_by_id: actorId,
    } as any);
    const saved = await this.jobRepo.save(job as any);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.analytics_job.create',
      entityType: 'iot_analytics_job',
      entityId: saved.id,
      metadata: { type: saved.type },
    } as any);
    return saved;
  }

  async listAnalyticsJobs(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.jobRepo
      .createQueryBuilder('j')
      .where('j.organization_id = :org', { org: organizationId });
    if (query.type) qb.andWhere('j.type = :type', { type: query.type });
    if (query.status) qb.andWhere('j.status = :status', { status: query.status });
    qb.skip(skip).take(limit).orderBy('j.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async runAnalyticsJob(organizationId: string, actorId: string, id: string) {
    const job = await this.jobRepo.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!job) throw new NotFoundException('Analytics job not found');
    const now = new Date();
    job.status = 'active' as any;
    job.last_run_at = now;
    job.next_run_at = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const saved = await this.jobRepo.save(job);
    await this.auditService.log({
      organizationId,
      userId: actorId,
      action: 'iot.analytics_job.run',
      entityType: 'iot_analytics_job',
      entityId: id,
    } as any);
    return saved;
  }

  // -------------------------------------------------------------------- fleets
  async createFleet(organizationId: string, actorId: string, data: Partial<IoTFleetManagement>) {
    const fleet = this.fleetRepo.create({
      ...data,
      fleet_id: data.fleet_id || `FLT-${Date.now()}`,
      status: 'active' as any,
      organization_id: organizationId,
      created_by_id: actorId,
    } as any);
    return this.fleetRepo.save(fleet as any);
  }

  async listFleets(organizationId: string, query: any = {}) {
    const { page, limit, skip } = paginate(query);
    const qb = this.fleetRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :org', { org: organizationId });
    if (query.status) qb.andWhere('f.status = :status', { status: query.status });
    if (query.q) qb.andWhere('f.name LIKE :q', { q: `%${query.q}%` });
    qb.skip(skip).take(limit).orderBy('f.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  // ------------------------------------------------------------------- summary
  async summary(organizationId: string) {
    const [
      devices,
      onlineDevices,
      alerts,
      openAlerts,
      criticalAlerts,
      twins,
      edgeModules,
      jobs,
      fleets,
      telemetryToday,
    ] = await Promise.all([
      this.deviceRepo.count({ where: { organization_id: organizationId } as any }),
      this.deviceRepo.count({
        where: { organization_id: organizationId, status: 'online' } as any,
      }),
      this.alertRepo.count({ where: { organization_id: organizationId } as any }),
      this.alertRepo.count({
        where: { organization_id: organizationId, status: 'open' } as any,
      }),
      this.alertRepo.count({
        where: { organization_id: organizationId, severity: 'critical' } as any,
      }),
      this.twinRepo.count({ where: { organization_id: organizationId } as any }),
      this.edgeModuleRepo.count({ where: { organization_id: organizationId } as any }),
      this.jobRepo.count({ where: { organization_id: organizationId } as any }),
      this.fleetRepo.count({ where: { organization_id: organizationId } as any }),
      this.telemetryRepo
        .createQueryBuilder('t')
        .where('t.organization_id = :org', { org: organizationId })
        .andWhere('t.timestamp >= :since', {
          since: new Date(Date.now() - 24 * 60 * 60 * 1000),
        })
        .getCount(),
    ]);

    const devicesByType = await this.deviceRepo
      .createQueryBuilder('d')
      .select('d.type', 'type')
      .addSelect('COUNT(*)', 'total')
      .where('d.organization_id = :org', { org: organizationId })
      .groupBy('d.type')
      .getRawMany();

    return {
      devices: { total: devices, online: onlineDevices, byType: devicesByType },
      telemetry: { last24h: telemetryToday },
      alerts: { total: alerts, open: openAlerts, critical: criticalAlerts },
      twins: { total: twins },
      edgeModules: { total: edgeModules },
      analyticsJobs: { total: jobs },
      fleets: { total: fleets },
    };
  }
}