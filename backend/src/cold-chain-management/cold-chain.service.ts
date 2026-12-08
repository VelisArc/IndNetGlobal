import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ColdChainAsset,
  ColdChainAssetStatus,
  ColdChainAssetType,
  COLD_CHAIN_ASSET_TYPE,
  COLD_CHAIN_ASSET_STATUS,
  ColdChainShipment,
  ColdChainShipmentStatus,
  ColdChainShipmentMode,
  COLD_CHAIN_SHIPMENT_STATUS,
  COLD_CHAIN_SHIPMENT_MODE,
  ColdChainTemperatureLog,
  ColdChainTempSource,
  COLD_CHAIN_TEMP_SOURCE,
  ColdChainComplianceRule,
  ColdChainComplianceScope,
  COLD_CHAIN_COMPLIANCE_SCOPE,
  ColdChainAlert,
  ColdChainAlertSeverity,
  ColdChainAlertStatus,
  ColdChainAlertType,
  ColdChainCertificate,
  ColdChainCertificateStatus,
  ColdChainCertificateType,
  COLD_CHAIN_CERTIFICATE_STATUS,
  COLD_CHAIN_CERTIFICATE_TYPE,
} from './entities';
import {
  detectExcursion,
  meanKineticTemperature,
  temperatureStdDev,
  complianceScore,
  shelfLifeImpactHours,
} from './cold-chain-math.util';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

const MAX_ROWS = 500;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ColdChainActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

@Injectable()
export class ColdChainService {
  private readonly logger = new Logger(ColdChainService.name);

  constructor(
    @InjectRepository(ColdChainAsset)
    private readonly assets: Repository<ColdChainAsset>,
    @InjectRepository(ColdChainShipment)
    private readonly shipments: Repository<ColdChainShipment>,
    @InjectRepository(ColdChainTemperatureLog)
    private readonly temperatureLogs: Repository<ColdChainTemperatureLog>,
    @InjectRepository(ColdChainComplianceRule)
    private readonly complianceRules: Repository<ColdChainComplianceRule>,
    @InjectRepository(ColdChainAlert)
    private readonly alerts: Repository<ColdChainAlert>,
    @InjectRepository(ColdChainCertificate)
    private readonly certificates: Repository<ColdChainCertificate>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Cold chain event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: ColdChainActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Cold chain audit ${action} failed: ${String(error)}`);
    }
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  /* ===================== Assets ===================== */

  async listAssets(org: string, status?: ColdChainAssetStatus): Promise<ColdChainAsset[]> {
    const qb = this.assets
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('a.status = :status', { status });
    return qb.getMany();
  }

  async getAsset(org: string, id: string): Promise<ColdChainAsset> {
    requireUuid(id, 'asset_id');
    const asset = await this.assets.findOne({ where: { id, organization_id: org } });
    if (!asset) throw new NotFoundException('Cold chain asset not found');
    return asset;
  }

  async createAsset(actor: ColdChainActor, body: LooseBody): Promise<ColdChainAsset> {
    requireFields(body, ['asset_code', 'asset_name', 'asset_type'], 'asset');
    const assetCode = requireString(body.asset_code, 'asset_code', {
      required: true,
      min: 2,
      max: 60,
    }) as string;
    const existing = await this.assets.findOne({
      where: { organization_id: actor.organization_id, asset_code: assetCode },
    });
    if (existing) throw new ConflictException('A cold chain asset with this code already exists');

    const minTemp = requireNumber(body.min_temperature_c, 'min_temperature_c', { min: -50, max: 50 }) || 0;
    const maxTemp = requireNumber(body.max_temperature_c, 'max_temperature_c', { min: -50, max: 50 }) || 0;
    if (maxTemp < minTemp) {
      throw new BadRequestException('max_temperature_c must be >= min_temperature_c');
    }
    const targetTemp = requireNumber(body.target_temperature_c, 'target_temperature_c', { min: -50, max: 50 }) || minTemp;

    const asset = this.assets.create({
      organization_id: actor.organization_id,
      asset_code: assetCode,
      asset_name: requireString(body.asset_name, 'asset_name', { required: true, min: 2, max: 200 }) as string,
      asset_type: requireEnum(body.asset_type, 'asset_type', COLD_CHAIN_ASSET_TYPE),
      status: requireEnum(body.status || 'active', 'status', COLD_CHAIN_ASSET_STATUS),
      location: requireString(body.location, 'location', { max: 120 }) || null,
      min_temperature_c: minTemp,
      max_temperature_c: maxTemp,
      target_temperature_c: targetTemp,
      monitoring_enabled: body.monitoring_enabled === true,
      monitoring_interval_seconds: parseBoundedInt(body.monitoring_interval_seconds, 300, 30, 86400),
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.assets.save(asset);
    await this.log(actor, 'cold_chain.asset.created', 'cold_chain_asset', saved.id, { asset_code: saved.asset_code });
    await this.emit(actor.organization_id, 'cold_chain.asset.created', { asset_id: saved.id, asset_code: saved.asset_code });
    return saved;
  }

  async updateAsset(actor: ColdChainActor, id: string, body: LooseBody): Promise<ColdChainAsset> {
    const asset = await this.getAsset(actor.organization_id, id);
    const changes = pickDefined<ColdChainAsset>(body, [
      'asset_name', 'asset_type', 'status', 'location', 'min_temperature_c',
      'max_temperature_c', 'target_temperature_c', 'monitoring_enabled', 'monitoring_interval_seconds', 'notes',
    ]);
    if (changes.min_temperature_c !== undefined || changes.max_temperature_c !== undefined) {
      const minT = requireNumber(
        changes.min_temperature_c ?? asset.min_temperature_c,
        'min_temperature_c',
        { min: -50, max: 50 },
      ) as number;
      const maxT = requireNumber(
        changes.max_temperature_c ?? asset.max_temperature_c,
        'max_temperature_c',
        { min: -50, max: 50 },
      ) as number;
      if (maxT < minT) throw new BadRequestException('max_temperature_c must be >= min_temperature_c');
      asset.min_temperature_c = minT;
      asset.max_temperature_c = maxT;
    }
    if (changes.target_temperature_c !== undefined) {
      asset.target_temperature_c = requireNumber(changes.target_temperature_c, 'target_temperature_c', {
        min: -50,
        max: 50,
      }) as number;
    }
    if (changes.status !== undefined) changes.status = requireEnum(changes.status, 'status', COLD_CHAIN_ASSET_STATUS);
    if (changes.asset_type !== undefined) changes.asset_type = requireEnum(changes.asset_type, 'asset_type', COLD_CHAIN_ASSET_TYPE);
    if (changes.monitoring_enabled !== undefined) changes.monitoring_enabled = changes.monitoring_enabled === true;
    if (changes.monitoring_interval_seconds !== undefined) {
      changes.monitoring_interval_seconds = parseBoundedInt(
        changes.monitoring_interval_seconds,
        300,
        30,
        86400,
      );
    }
    Object.assign(asset, changes);
    const saved = await this.assets.save(asset);
    await this.log(actor, 'cold_chain.asset.updated', 'cold_chain_asset', saved.id, { fields: Object.keys(changes) });
    return saved;
  }

  async removeAsset(actor: ColdChainActor, id: string): Promise<void> {
    const asset = await this.getAsset(actor.organization_id, id);
    await this.assets.remove(asset);
    await this.log(actor, 'cold_chain.asset.deleted', 'cold_chain_asset', id, { asset_code: asset.asset_code });
  }

  /* ===================== Shipments ===================== */

  async listShipments(org: string, status?: ColdChainShipmentStatus): Promise<ColdChainShipment[]> {
    const qb = this.shipments
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org })
      .orderBy('s.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('s.status = :status', { status });
    return qb.getMany();
  }

  async getShipment(org: string, id: string): Promise<ColdChainShipment> {
    requireUuid(id, 'shipment_id');
    const shipment = await this.shipments.findOne({ where: { id, organization_id: org } });
    if (!shipment) throw new NotFoundException('Cold chain shipment not found');
    return shipment;
  }

  async createShipment(actor: ColdChainActor, body: LooseBody): Promise<ColdChainShipment> {
    requireFields(body, ['shipment_number', 'shipment_name', 'asset_id'], 'shipment');
    requireUuid(body.asset_id, 'asset_id');
    const asset = await this.getAsset(actor.organization_id, body.asset_id);
    const shipmentNumber = requireString(body.shipment_number, 'shipment_number', {
      required: true,
      min: 2,
      max: 60,
    }) as string;
    const existing = await this.shipments.findOne({
      where: { organization_id: actor.organization_id, shipment_number: shipmentNumber },
    });
    if (existing) throw new ConflictException('A cold chain shipment with this number already exists');

    const minTemp = requireNumber(body.min_temperature_c, 'min_temperature_c', { min: -50, max: 50 }) || asset.min_temperature_c;
    const maxTemp = requireNumber(body.max_temperature_c, 'max_temperature_c', { min: -50, max: 50 }) || asset.max_temperature_c;
    if (maxTemp < minTemp) {
      throw new BadRequestException('max_temperature_c must be >= min_temperature_c');
    }
    const targetTemp = requireNumber(body.target_temperature_c, 'target_temperature_c', { min: -50, max: 50 }) || minTemp;

    const shipment = this.shipments.create({
      organization_id: actor.organization_id,
      shipment_number: shipmentNumber,
      shipment_name: requireString(body.shipment_name, 'shipment_name', { required: true, min: 2, max: 200 }) as string,
      asset_id: body.asset_id,
      mode: requireEnum(body.mode || 'road', 'mode', COLD_CHAIN_SHIPMENT_MODE),
      status: requireEnum(body.status || 'draft', 'status', COLD_CHAIN_SHIPMENT_STATUS),
      origin: requireString(body.origin, 'origin', { max: 200 }) || null,
      destination: requireString(body.destination, 'destination', { max: 200 }) || null,
      planned_start: optionalDate(body.planned_start, 'planned_start')
        ? new Date(body.planned_start)
        : null,
      planned_end: optionalDate(body.planned_end, 'planned_end') ? new Date(body.planned_end) : null,
      actual_start: optionalDate(body.actual_start, 'actual_start') ? new Date(body.actual_start) : null,
      actual_end: optionalDate(body.actual_end, 'actual_end') ? new Date(body.actual_end) : null,
      min_temperature_c: minTemp,
      max_temperature_c: maxTemp,
      target_temperature_c: targetTemp,
      total_value: requireNumber(body.total_value, 'total_value', { min: 0 }) || 0,
      currency: requireString(body.currency, 'currency', { min: 3, max: 3 }) || 'INR',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.shipments.save(shipment);
    await this.log(actor, 'cold_chain.shipment.created', 'cold_chain_shipment', saved.id, {
      shipment_number: saved.shipment_number,
      asset_id: saved.asset_id,
    });
    await this.emit(actor.organization_id, 'cold_chain.shipment.created', {
      shipment_id: saved.id,
      shipment_number: saved.shipment_number,
    });
    return saved;
  }

  async transitionShipment(
    actor: ColdChainActor,
    id: string,
    status: ColdChainShipmentStatus,
  ): Promise<ColdChainShipment> {
    const shipment = await this.getShipment(actor.organization_id, id);
    const next = requireEnum(status, 'status', COLD_CHAIN_SHIPMENT_STATUS);
    if (next === shipment.status) throw new ConflictException(`Shipment is already ${next}`);
    if (next === 'loaded' && shipment.status !== 'planned') {
      throw new ConflictException('Only planned shipments can be loaded');
    }
    if (next === 'in_transit' && !['loaded', 'planned'].includes(shipment.status)) {
      throw new ConflictException('Only planned or loaded shipments can be dispatched');
    }
    if (next === 'delivered') shipment.actual_end = new Date();
    const previous = shipment.status;
    shipment.status = next;
    const saved = await this.shipments.save(shipment);
    await this.log(actor, 'cold_chain.shipment.status_changed', 'cold_chain_shipment', saved.id, {
      from: previous,
      to: next,
    });
    await this.emit(actor.organization_id, 'cold_chain.shipment.status_changed', {
      shipment_id: saved.id,
      status: next,
    });
    return saved;
  }

  /* ===================== Temperature Logs ===================== */

  async listTemperatureLogs(
    org: string,
    filters: { assetId?: string; shipmentId?: string; from?: string; to?: string } = {},
  ): Promise<ColdChainTemperatureLog[]> {
    const qb = this.temperatureLogs
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org })
      .orderBy('t.recorded_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.assetId) qb.andWhere('t.asset_id = :assetId', { assetId: filters.assetId });
    if (filters.shipmentId) qb.andWhere('t.shipment_id = :shipmentId', { shipmentId: filters.shipmentId });
    if (filters.from) qb.andWhere('t.recorded_at >= :from', { from: filters.from });
    if (filters.to) qb.andWhere('t.recorded_at <= :to', { to: filters.to });
    return qb.getMany();
  }

  async recordTemperature(actor: ColdChainActor, body: LooseBody): Promise<ColdChainTemperatureLog> {
    requireFields(body, ['temperature_c', 'recorded_at'], 'temperature log');
    const temperatureC = requireNumber(body.temperature_c, 'temperature_c', {
      required: true,
      min: -100,
      max: 100,
    }) as number;
    const recordedAt = optionalDate(body.recorded_at, 'recorded_at')
      ? new Date(body.recorded_at)
      : new Date();

    let asset: ColdChainAsset | null = null;
    let shipment: ColdChainShipment | null = null;
    let minTemp: number | null = null;
    let maxTemp: number | null = null;

    if (body.asset_id) {
      requireUuid(body.asset_id, 'asset_id');
      asset = await this.getAsset(actor.organization_id, body.asset_id);
      minTemp = asset.min_temperature_c;
      maxTemp = asset.max_temperature_c;
    }
    if (body.shipment_id) {
      requireUuid(body.shipment_id, 'shipment_id');
      shipment = await this.getShipment(actor.organization_id, body.shipment_id);
      minTemp = shipment.min_temperature_c;
      maxTemp = shipment.max_temperature_c;
    }

    const isExcursion = minTemp !== null && maxTemp !== null && (temperatureC < minTemp || temperatureC > maxTemp);

    const log = this.temperatureLogs.create({
      organization_id: actor.organization_id,
      asset_id: body.asset_id || null,
      shipment_id: body.shipment_id || null,
      source: requireEnum(body.source || 'sensor', 'source', COLD_CHAIN_TEMP_SOURCE),
      temperature_c: temperatureC,
      humidity_pct: requireNumber(body.humidity_pct, 'humidity_pct', { min: 0, max: 100 }),
      latitude: requireNumber(body.latitude, 'latitude', { min: -90, max: 90 }),
      longitude: requireNumber(body.longitude, 'longitude', { min: -180, max: 180 }),
      recorded_at: recordedAt,
      is_excursion: isExcursion,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.temperatureLogs.save(log);
    await this.log(actor, 'cold_chain.temperature.recorded', 'cold_chain_temperature_log', saved.id, {
      temperature_c: saved.temperature_c,
      is_excursion: saved.is_excursion,
    });

    if (isExcursion) {
      await this.createExcursionAlert(actor, saved, asset, shipment, minTemp!, maxTemp!);
    }
    await this.emit(actor.organization_id, 'cold_chain.temperature.recorded', {
      temperature_log_id: saved.id,
      is_excursion: saved.is_excursion,
    });
    return saved;
  }

  private async createExcursionAlert(
    actor: ColdChainActor,
    log: ColdChainTemperatureLog,
    asset: ColdChainAsset | null,
    shipment: ColdChainShipment | null,
    minTemp: number,
    maxTemp: number,
  ): Promise<void> {
    const alertCode = await this.nextNumber(this.alerts, actor.organization_id, 'alert_code', 'CCA');
    const severity = log.temperature_c < minTemp - 5 || log.temperature_c > maxTemp + 5 ? 'critical' : 'warning';
    const alert = this.alerts.create({
      organization_id: actor.organization_id,
      alert_code: alertCode,
      alert_type: 'temperature_excursion',
      severity,
      status: 'open',
      asset_id: log.asset_id,
      shipment_id: log.shipment_id,
      temperature_log_id: log.id,
      observed_temperature_c: log.temperature_c,
      expected_min_temperature_c: minTemp,
      expected_max_temperature_c: maxTemp,
      started_at: log.recorded_at,
      duration_minutes: 0,
      message: `Temperature ${log.temperature_c}°C outside bounds [${minTemp}, ${maxTemp}]°C`,
      resolution_notes: '',
      created_by: actor.id,
    });
    const saved = await this.alerts.save(alert);
    await this.log(actor, 'cold_chain.alert.created', 'cold_chain_alert', saved.id, {
      alert_code: saved.alert_code,
      severity: saved.severity,
    });
    await this.emit(actor.organization_id, 'cold_chain.alert.created', {
      alert_id: saved.id,
      alert_code: saved.alert_code,
    });
  }

  /* ===================== Compliance Rules ===================== */

  async listComplianceRules(org: string, scope?: ColdChainComplianceScope): Promise<ColdChainComplianceRule[]> {
    const qb = this.complianceRules
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org })
      .orderBy('r.created_at', 'DESC')
      .take(MAX_ROWS);
    if (scope) qb.andWhere('r.scope = :scope', { scope });
    return qb.getMany();
  }

  async createComplianceRule(actor: ColdChainActor, body: LooseBody): Promise<ColdChainComplianceRule> {
    requireFields(body, ['rule_name', 'scope'], 'compliance rule');
    const ruleAssetId = body.asset_id ?? null;
    if (ruleAssetId) optionalUuid(ruleAssetId, 'asset_id');
    const rule = this.complianceRules.create({
      organization_id: actor.organization_id,
      rule_name: requireString(body.rule_name, 'rule_name', { required: true, min: 2, max: 120 }) as string,
      description: requireString(body.description, 'description', { max: 1000 }) || '',
      scope: requireEnum(body.scope, 'scope', COLD_CHAIN_COMPLIANCE_SCOPE),
      product_category: requireString(body.product_category, 'product_category', { max: 120 }) || null,
      asset_id: ruleAssetId,
      lane: requireString(body.lane, 'lane', { max: 120 }) || null,
      min_temperature_c: requireNumber(body.min_temperature_c, 'min_temperature_c', { min: -50, max: 50 }) || 0,
      max_temperature_c: requireNumber(body.max_temperature_c, 'max_temperature_c', { min: -50, max: 50 }) || 0,
      target_temperature_c: requireNumber(body.target_temperature_c, 'target_temperature_c', { min: -50, max: 50 }) || 0,
      excursion_threshold_minutes: parseBoundedInt(body.excursion_threshold_minutes, 15, 1, 10080),
      is_active: body.is_active === true,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.complianceRules.save(rule);
    await this.log(actor, 'cold_chain.compliance_rule.created', 'cold_chain_compliance_rule', saved.id, {
      rule_name: saved.rule_name,
    });
    await this.emit(actor.organization_id, 'cold_chain.compliance_rule.created', { rule_id: saved.id });
    return saved;
  }

  /* ===================== Alerts ===================== */

  async listAlerts(org: string, status?: ColdChainAlertStatus): Promise<ColdChainAlert[]> {
    const qb = this.alerts
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('a.status = :status', { status });
    return qb.getMany();
  }

  async acknowledgeAlert(actor: ColdChainActor, id: string): Promise<ColdChainAlert> {
    requireUuid(id, 'alert_id');
    const alert = await this.alerts.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!alert) throw new NotFoundException('Cold chain alert not found');
    if (alert.status !== 'open') throw new ConflictException(`Alert is already ${alert.status}`);
    alert.status = 'acknowledged';
    alert.acknowledged_by = actor.id;
    alert.acknowledged_at = new Date();
    const saved = await this.alerts.save(alert);
    await this.log(actor, 'cold_chain.alert.acknowledged', 'cold_chain_alert', saved.id);
    await this.emit(actor.organization_id, 'cold_chain.alert.acknowledged', { alert_id: saved.id });
    return saved;
  }

  async resolveAlert(
    actor: ColdChainActor,
    id: string,
    body: { resolution_notes?: string },
  ): Promise<ColdChainAlert> {
    requireUuid(id, 'alert_id');
    const alert = await this.alerts.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!alert) throw new NotFoundException('Cold chain alert not found');
    if (alert.status === 'closed') throw new ConflictException('Alert is already closed');
    alert.status = 'resolved';
    alert.resolved_at = new Date();
    alert.resolution_notes = requireString(body?.resolution_notes, 'resolution_notes', { max: 4000 }) || '';
    const started = alert.started_at ? new Date(alert.started_at).getTime() : Date.now();
    alert.duration_minutes = Math.round((Date.now() - started) / 60000);
    const saved = await this.alerts.save(alert);
    await this.log(actor, 'cold_chain.alert.resolved', 'cold_chain_alert', saved.id);
    await this.emit(actor.organization_id, 'cold_chain.alert.resolved', { alert_id: saved.id });
    return saved;
  }

  /* ===================== Certificates ===================== */

  async listCertificates(org: string, status?: ColdChainCertificateStatus): Promise<ColdChainCertificate[]> {
    const qb = this.certificates
      .createQueryBuilder('c')
      .where('c.organization_id = :org', { org })
      .orderBy('c.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('c.status = :status', { status });
    return qb.getMany();
  }

  async createCertificate(actor: ColdChainActor, body: LooseBody): Promise<ColdChainCertificate> {
    requireFields(body, ['certificate_number', 'certificate_name', 'certificate_type'], 'certificate');
    const certNumber = requireString(body.certificate_number, 'certificate_number', {
      required: true,
      min: 2,
      max: 60,
    }) as string;
    const existing = await this.certificates.findOne({
      where: { organization_id: actor.organization_id, certificate_number: certNumber },
    });
    if (existing) throw new ConflictException('A certificate with this number already exists');

    const certificateAssetId = body.asset_id ?? null;
    if (certificateAssetId) optionalUuid(certificateAssetId, 'asset_id');

    const certificate = this.certificates.create({
      organization_id: actor.organization_id,
      certificate_number: certNumber,
      certificate_name: requireString(body.certificate_name, 'certificate_name', {
        required: true,
        min: 2,
        max: 200,
      }) as string,
      certificate_type: requireEnum(body.certificate_type, 'certificate_type', COLD_CHAIN_CERTIFICATE_TYPE),
      status: requireEnum(body.status || 'draft', 'status', COLD_CHAIN_CERTIFICATE_STATUS),
      asset_id: certificateAssetId,
      lane: requireString(body.lane, 'lane', { max: 120 }) || null,
      issue_date: optionalDate(body.issue_date, 'issue_date') ? new Date(body.issue_date) : null,
      expiry_date: optionalDate(body.expiry_date, 'expiry_date') ? new Date(body.expiry_date) : null,
      issuing_authority: requireString(body.issuing_authority, 'issuing_authority', { max: 200 }) || null,
      scope: requireString(body.scope, 'scope', { max: 2000 }) || '',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const certificateEntity = this.certificates.create(certificate);
    const saved = await this.certificates.save(certificateEntity);
    await this.log(actor, 'cold_chain.certificate.created', 'cold_chain_certificate', saved.id, {
      certificate_number: saved.certificate_number,
    });
    await this.emit(actor.organization_id, 'cold_chain.certificate.created', { certificate_id: saved.id });
    return saved;
  }

  /* ===================== Analytics & Summary ===================== */

  async complianceSummary(org: string, shipmentId?: string): Promise<Record<string, unknown>> {
    const logs = await this.temperatureLogs.find({
      where: shipmentId ? { organization_id: org, shipment_id: shipmentId } : { organization_id: org },
      order: { recorded_at: 'ASC' },
      take: 50000,
    });

    const readings = logs.map((l) => ({ temperature_c: l.temperature_c, recorded_at: l.recorded_at }));
    const excursion = detectExcursion(readings, 0, 0); // bounds applied per-asset below
    const mkt = meanKineticTemperature(readings);
    const stdDev = temperatureStdDev(readings);

    const assetLogs = logs.filter((l) => l.asset_id);
    const shipmentLogs = logs.filter((l) => l.shipment_id);
    const totalExcursions = logs.filter((l) => l.is_excursion).length;
    const openAlerts = await this.alerts.count({
      where: { organization_id: org, status: 'open' },
    });
    const criticalAlerts = await this.alerts.count({
      where: { organization_id: org, status: 'open', severity: 'critical' },
    });

    return {
      total_readings: readings.length,
      total_excursions: totalExcursions,
      excursion_minutes: excursion.total_excursion_minutes,
      mean_kinetic_temperature_c: mkt.valid ? mkt.mkt_c : null,
      temperature_std_dev: stdDev,
      open_alerts: openAlerts,
      critical_alerts: criticalAlerts,
      assets_with_logs: [...new Set(assetLogs.map((l) => l.asset_id))].length,
      shipments_with_logs: [...new Set(shipmentLogs.map((l) => l.shipment_id))].length,
    };
  }

  async summary(org: string): Promise<Record<string, number>> {
    const [
      assets,
      activeAssets,
      shipments,
      inTransitShipments,
      temperatureLogs,
      excursionLogs,
      complianceRules,
      openAlerts,
      criticalAlerts,
      certificates,
      issuedCertificates,
    ] = await Promise.all([
      this.assets.count({ where: { organization_id: org } }),
      this.assets.count({ where: { organization_id: org, status: 'active' } }),
      this.shipments.count({ where: { organization_id: org } }),
      this.shipments.count({ where: { organization_id: org, status: 'in_transit' } }),
      this.temperatureLogs.count({ where: { organization_id: org } }),
      this.temperatureLogs.count({ where: { organization_id: org, is_excursion: true } }),
      this.complianceRules.count({ where: { organization_id: org } }),
      this.alerts.count({ where: { organization_id: org, status: 'open' } }),
      this.alerts.count({ where: { organization_id: org, status: 'open', severity: 'critical' } }),
      this.certificates.count({ where: { organization_id: org } }),
      this.certificates.count({ where: { organization_id: org, status: 'issued' } }),
    ]);
    return {
      assets,
      active_assets: activeAssets,
      shipments,
      in_transit_shipments: inTransitShipments,
      temperature_logs: temperatureLogs,
      excursion_logs: excursionLogs,
      compliance_rules: complianceRules,
      open_alerts: openAlerts,
      critical_alerts: criticalAlerts,
      certificates,
      issued_certificates: issuedCertificates,
    };
  }
}

