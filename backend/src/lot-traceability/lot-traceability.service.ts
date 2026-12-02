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
import {
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  LOT_ALERT_STATUSES,
  LOT_LINK_TYPES,
  LOT_MOVEMENT_TYPES,
  LOT_STATUSES,
  Lot,
  LotAlert,
  LotAlertStatus,
  LotAlertType,
  LotLink,
  LotMovement,
  LotMovementType,
  LotStatus,
  SerialNumber,
  SerialStatus,
  SERIAL_STATUSES,
} from './entities';
import {
  daysToExpiry,
  expiryAlertLevel,
  expiryBuckets,
  fefoAllocate,
  fefoOrder,
  recallScope,
  round4,
  trace,
} from './lot-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;

const LOT_STATUS_TRANSITIONS: Record<LotStatus, LotStatus[]> = {
  quarantined: ['available', 'blocked', 'consumed'],
  available: ['blocked', 'quarantined', 'recalled', 'consumed', 'expired'],
  blocked: ['quarantined', 'available', 'recalled'],
  recalled: ['blocked'],
  expired: ['blocked'],
  consumed: [],
};

export interface LotActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Lot/serial traceability: FEFO-aware ledger, genealogy links, serial registry,
 * expiry alerts and recall scope. Stock valuation remains with inventory.
 */
@Injectable()
export class LotTraceabilityService {
  private readonly logger = new Logger(LotTraceabilityService.name);

  constructor(
    @InjectRepository(Lot) private readonly lots: Repository<Lot>,
    @InjectRepository(LotMovement) private readonly movements: Repository<LotMovement>,
    @InjectRepository(LotLink) private readonly links: Repository<LotLink>,
    @InjectRepository(SerialNumber) private readonly serials: Repository<SerialNumber>,
    @InjectRepository(LotAlert) private readonly alerts: Repository<LotAlert>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- helpers

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private requireDate(value: unknown, field: string): string | null {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    if (!Number.isFinite(new Date(`${value}T00:00:00Z`).getTime())) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value;
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Lot event ${topic} dispatch failed: ${String(error)}`);
    }
  }

  private async log(
    actor: LotActor,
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
      this.logger.warn(`Lot audit ${action} failed: ${String(error)}`);
    }
  }

  private async lotOrFail(org: string, id: string): Promise<Lot> {
    requireUuid(id, 'lot_id');
    const lot = await this.lots.findOne({ where: { id, organization_id: org } });
    if (!lot) throw new NotFoundException('Lot not found');
    return lot;
  }

  private withDerived(lot: Lot) {
    const days = daysToExpiry(lot.expiry_date, this.today());
    return {
      ...lot,
      quantity: Number(lot.quantity),
      days_to_expiry: days,
      alert_level: expiryAlertLevel(days),
    };
  }

  // ---------------------------------------------------------------- summary

  async summary(org: string) {
    const lots = await this.lots.find({ where: { organization_id: org }, take: MAX_ROWS });
    const byStatus = lots.reduce<Record<string, number>>((acc, l) => {
      acc[l.status] = (acc[l.status] ?? 0) + 1;
      return acc;
    }, {});
    return {
      lot_count: lots.length,
      total_quantity: round4(lots.reduce((s, l) => s + Number(l.quantity), 0)),
      by_status: byStatus,
      expiry: expiryBuckets(lots, this.today()),
      open_alerts: await this.alerts.count({ where: { organization_id: org, status: 'open' } }),
      serial_count: await this.serials.count({ where: { organization_id: org } }),
      genealogy_links: await this.links.count({ where: { organization_id: org } }),
    };
  }

  // ------------------------------------------------------------------- lots

  async listLots(
    org: string,
    filters: { status?: LotStatus; sku?: string; expiringWithin?: number },
  ) {
    const qb = this.lots
      .createQueryBuilder('l')
      .where('l.organization_id = :org', { org })
      .orderBy('l.expiry_date', 'ASC')
      .take(MAX_ROWS);
    if (filters.status) qb.andWhere('l.status = :status', { status: filters.status });
    if (filters.sku) qb.andWhere('l.product_sku = :sku', { sku: filters.sku });
    if (filters.expiringWithin !== undefined) {
      const limit = new Date(Date.now() + filters.expiringWithin * 86_400_000)
        .toISOString()
        .slice(0, 10);
      qb.andWhere('l.expiry_date IS NOT NULL AND l.expiry_date <= :limit', { limit });
    }
    return (await qb.getMany()).map((l) => this.withDerived(l));
  }

  async getLot(org: string, id: string) {
    return this.withDerived(await this.lotOrFail(org, id));
  }

  /** Register a lot with an optional opening receipt movement. */
  async createLot(actor: LotActor, body: LooseBody) {
    const lotNumber = requireString(body.lot_number, 'lot_number', {
      min: 1, max: 80, required: true,
    })!;
    const sku = requireString(body.product_sku, 'product_sku', {
      min: 1, max: 120, required: true,
    })!;
    const quantity = requireNumber(body.quantity ?? 0, 'quantity', { min: 0 }) ?? 0;
    const mfgDate = this.requireDate(body.mfg_date, 'mfg_date');
    const expiryDate = this.requireDate(body.expiry_date, 'expiry_date');
    if (mfgDate && expiryDate && expiryDate < mfgDate) {
      throw new BadRequestException('expiry_date must be on or after mfg_date');
    }
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Lot);
      if (await repo.findOne({ where: { organization_id: actor.organization_id, lot_number: lotNumber } })) {
        throw new ConflictException('Lot number already exists');
      }
      const lot = await repo.save(
        repo.create({
          organization_id: actor.organization_id,
          lot_number: lotNumber,
          product_sku: sku,
          product_name: requireString(body.product_name ?? '', 'product_name', { max: 300 }) ?? '',
          quantity: round4(quantity),
          uom: requireString(body.uom ?? 'EA', 'uom', { max: 20 }) ?? 'EA',
          status: 'quarantined',
          quality_status: 'pending',
          mfg_date: mfgDate,
          expiry_date: expiryDate,
          received_date: this.requireDate(body.received_date, 'received_date') ?? this.today(),
          site_code: requireString(body.site_code ?? 'MAIN', 'site_code', { max: 120 }) ?? 'MAIN',
          location: requireString(body.location ?? '', 'location', { max: 120 }) ?? '',
          supplier_lot_ref: requireString(body.supplier_lot_ref ?? '', 'supplier_lot_ref', { max: 160 }) ?? '',
          supplier_id: body.supplier_id ? String(body.supplier_id) : null,
          notes: requireString(body.notes ?? '', 'notes', { max: 2000 }) ?? '',
          created_by: actor.id,
        }),
      );
      if (quantity > 0) {
        await this.postMovement(manager, actor, lot, 'receive', quantity, { note: 'Opening receipt' });
      }
      await this.log(actor, 'lot.created', 'lot', lot.id, { lot_number: lotNumber, quantity });
      await this.emit(actor.organization_id, 'lot.created', { lot_id: lot.id, lot_number: lotNumber });
      return this.withDerived(lot);
    });
  }

  async updateLot(actor: LotActor, id: string, body: LooseBody) {
    const lot = await this.lotOrFail(actor.organization_id, id);
    const patch = pickDefined<Lot>(body, [
      'product_name', 'location', 'supplier_lot_ref', 'notes', 'mfg_date', 'expiry_date',
    ]);
    if (patch.mfg_date !== undefined) patch.mfg_date = this.requireDate(patch.mfg_date, 'mfg_date');
    if (patch.expiry_date !== undefined) patch.expiry_date = this.requireDate(patch.expiry_date, 'expiry_date');
    Object.assign(lot, patch);
    const saved = await this.lots.save(lot);
    await this.log(actor, 'lot.updated', 'lot', saved.id, patch);
    return this.withDerived(saved);
  }

  async transitionLot(actor: LotActor, id: string, to: LotStatus, body: LooseBody = {}) {
    const lot = await this.lotOrFail(actor.organization_id, id);
    const target = requireEnum(to, 'status', LOT_STATUSES);
    if (!LOT_STATUS_TRANSITIONS[lot.status].includes(target)) {
      throw new BadRequestException(`Cannot transition lot from ${lot.status} to ${target}`);
    }
    if (target === 'available' && lot.quality_status === 'pending') {
      throw new BadRequestException('Quality status must be set before releasing a lot');
    }
    const movementType: Partial<Record<LotStatus, LotMovementType>> = {
      quarantined: 'quarantine',
      available: 'release',
      blocked: 'block',
      recalled: 'recall',
      expired: 'block',
    };
    return this.dataSource.transaction(async (manager) => {
      lot.status = target;
      const saved = await manager.getRepository(Lot).save(lot);
      if (movementType[target]) {
        await this.postMovement(manager, actor, saved, movementType[target]!, 0, {
          note: requireString(body.note ?? `Status -> ${target}`, 'note', { max: 500 }) ?? '',
        });
      }
      await this.log(actor, `lot.${target}`, 'lot', saved.id, {
        note: requireString(body.note ?? '', 'note', { max: 500 }) ?? '',
      });
      await this.emit(actor.organization_id, `lot.${target}`, {
        lot_id: saved.id, lot_number: saved.lot_number, status: target,
      });
      return this.withDerived(saved);
    });
  }

  async setQuality(actor: LotActor, id: string, body: LooseBody) {
    const lot = await this.lotOrFail(actor.organization_id, id);
    const quality = requireEnum(body.quality_status, 'quality_status', [
      'pending', 'passed', 'failed',
    ] as const);
    lot.quality_status = quality;
    await this.lots.save(lot);
    if (quality === 'failed' && lot.status === 'available') {
      await this.transitionLot(actor, id, 'quarantined', { note: 'Quality check failed' });
    }
    await this.log(actor, 'lot.quality_set', 'lot', lot.id, { quality_status: quality });
    return this.withDerived(await this.lotOrFail(actor.organization_id, id));
  }

  // -------------------------------------------------------------- movements

  private async postMovement(
    manager: DataSource['manager'],
    actor: LotActor,
    lot: Lot,
    type: LotMovementType,
    delta: number,
    opts: {
      note?: string; referenceType?: string; referenceId?: string | null;
      fromSite?: string; toSite?: string;
    } = {},
  ): Promise<LotMovement> {
    const newBalance = round4(Number(lot.quantity) + delta);
    if (newBalance < 0) {
      throw new BadRequestException(
        `Movement would drive lot ${lot.lot_number} below zero (${newBalance})`,
      );
    }
    lot.quantity = newBalance;
    const movementRepo = manager.getRepository(LotMovement);
    return movementRepo.save(
      movementRepo.create({
        organization_id: actor.organization_id,
        movement_number: await this.nextNumber(movementRepo, actor.organization_id, 'movement_number', 'LOTMV'),
        lot_id: lot.id,
        movement_type: type,
        quantity_delta: round4(delta),
        balance_after: newBalance,
        from_site: opts.fromSite ?? '',
        to_site: opts.toSite ?? '',
        reference_type: opts.referenceType ?? '',
        reference_id: opts.referenceId ?? null,
        note: opts.note ?? '',
        created_by: actor.id,
      }),
    );
  }

  /** Post a signed movement with state-machine and non-negative-balance guards. */
  async move(actor: LotActor, id: string, body: LooseBody) {
    const type = requireEnum(body.movement_type, 'movement_type', LOT_MOVEMENT_TYPES);
    const quantityTypes: LotMovementType[] = [
      'receive', 'adjust_in', 'adjust_out', 'consume', 'transfer',
    ];
    const quantity = quantityTypes.includes(type)
      ? requireNumber(body.quantity, 'quantity', { min: 0, required: true })!
      : 0;
    const delta = type === 'adjust_out' || type === 'consume' ? -quantity : quantity;
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Lot);
      const lot = await repo.findOne({
        where: { id, organization_id: actor.organization_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lot) throw new NotFoundException('Lot not found');
      if (
        (type === 'consume' || type === 'adjust_out') &&
        !['available', 'quarantined'].includes(lot.status)
      ) {
        throw new BadRequestException(`Cannot consume a ${lot.status} lot`);
      }
      optionalUuid(body.reference_id, 'reference_id');
      const movement = await this.postMovement(manager, actor, lot, type, delta, {
        note: requireString(body.note ?? '', 'note', { max: 500 }) ?? '',
        referenceType: requireString(body.reference_type ?? '', 'reference_type', { max: 40 }) ?? '',
        referenceId: (body.reference_id as string) ?? null,
        fromSite: requireString(body.from_site ?? '', 'from_site', { max: 120 }) ?? '',
        toSite: requireString(body.to_site ?? '', 'to_site', { max: 120 }) ?? '',
      });
      if (type === 'transfer' && body.to_site) lot.site_code = String(body.to_site);
      if (Number(lot.quantity) === 0 && lot.status === 'available') lot.status = 'consumed';
      const saved = await repo.save(lot);
      await this.log(actor, 'lot_movement.posted', 'lot', saved.id, {
        movement_type: type, quantity: delta, balance_after: Number(saved.quantity),
      });
      await this.emit(actor.organization_id, 'lot.movement', {
        lot_id: saved.id, movement_type: type, quantity: delta,
      });
      return { movement, lot: this.withDerived(saved) };
    });
  }

  async listMovements(org: string, lotId?: string, type?: LotMovementType) {
    const qb = this.movements
      .createQueryBuilder('m')
      .where('m.organization_id = :org', { org })
      .orderBy('m.created_at', 'DESC')
      .take(MAX_ROWS);
    if (lotId) {
      requireUuid(lotId, 'lot_id');
      qb.andWhere('m.lot_id = :lotId', { lotId });
    }
    if (type) qb.andWhere('m.movement_type = :type', { type });
    return qb.getMany();
  }

  /** Read-only FEFO allocation proposal. */
  async fefoProposal(org: string, body: LooseBody) {
    const sku = requireString(body.product_sku, 'product_sku', { required: true })!;
    const quantity = requireNumber(body.quantity, 'quantity', { min: 0.0001, required: true })!;
    const lots = await this.lots.find({
      where: { organization_id: org, product_sku: sku }, take: MAX_ROWS,
    });
    const ranked = fefoOrder(lots.map((l) => ({
      id: l.id,
      expiry_date: l.expiry_date,
      received_date: l.received_date,
      quantity: Number(l.quantity),
      status: l.status,
    })));
    return {
      product_sku: sku,
      requested: round4(quantity),
      ranked_lots: ranked.map((r) => r.id),
      ...fefoAllocate(ranked, quantity),
    };
  }

  // ------------------------------------------------------------- genealogy

  async createLink(actor: LotActor, body: LooseBody) {
    const parentId = requireString(body.parent_lot_id, 'parent_lot_id', { required: true })!;
    const childId = requireString(body.child_lot_id, 'child_lot_id', { required: true })!;
    requireUuid(parentId, 'parent_lot_id');
    requireUuid(childId, 'child_lot_id');
    if (parentId === childId) throw new BadRequestException('A lot cannot link to itself');
    const linkType = requireEnum(body.link_type, 'link_type', LOT_LINK_TYPES);
    const quantity = requireNumber(body.quantity, 'quantity', { min: 0.0001, required: true })!;
    const parent = await this.lotOrFail(actor.organization_id, parentId);
    await this.lotOrFail(actor.organization_id, childId);
    if (Number(parent.quantity) < quantity && linkType !== 'merge') {
      throw new BadRequestException('Link quantity exceeds the parent lot balance');
    }
    const link = await this.links
      .save(this.links.create({
        organization_id: actor.organization_id,
        parent_lot_id: parentId,
        child_lot_id: childId,
        link_type: linkType,
        quantity: round4(quantity),
        reference: requireString(body.reference ?? '', 'reference', { max: 80 }) ?? '',
      }))
      .catch(() => { throw new ConflictException('This genealogy link already exists'); });
    await this.log(actor, 'lot_link.created', 'lot_link', link.id, {
      parent_lot_id: parentId, child_lot_id: childId, quantity,
    });
    return link;
  }

  async listLinks(org: string) {
    return this.links.find({
      where: { organization_id: org }, order: { created_at: 'DESC' }, take: MAX_ROWS,
    });
  }

  async traceLot(org: string, id: string, direction: 'forward' | 'backward') {
    const lot = await this.lotOrFail(org, id);
    const links = await this.links.find({ where: { organization_id: org }, take: MAX_ROWS });
    const result = trace(
      lot.id,
      links.map((l) => ({
        parent_lot_id: l.parent_lot_id,
        child_lot_id: l.child_lot_id,
        quantity: Number(l.quantity),
      })),
      direction,
    );
    const lots = await this.lots.find({
      where: result.lots.map((lotId) => ({ organization_id: org, id: lotId })),
      take: MAX_ROWS,
    });
    const serials = await this.serials.find({ where: { organization_id: org }, take: MAX_ROWS });
    return {
      ...result,
      lots: lots.map((l) => this.withDerived(l)),
      serials: serials.filter((s) => result.lots.includes(s.lot_id)),
    };
  }

  async recallPreview(org: string, id: string) {
    const lot = await this.lotOrFail(org, id);
    const links = await this.links.find({ where: { organization_id: org }, take: MAX_ROWS });
    const allLots = await this.lots.find({ where: { organization_id: org }, take: MAX_ROWS });
    const serials = await this.serials.find({ where: { organization_id: org }, take: MAX_ROWS });
    const quantities = allLots.reduce<Record<string, number>>((acc, l) => {
      acc[l.id] = Number(l.quantity);
      return acc;
    }, {});
    return recallScope(
      [lot.id],
      links.map((l) => ({
        parent_lot_id: l.parent_lot_id,
        child_lot_id: l.child_lot_id,
        quantity: Number(l.quantity),
      })),
      serials,
      quantities,
    );
  }

  // ---------------------------------------------------------------- serials

  async listSerials(org: string, lotId?: string, status?: SerialStatus) {
    const qb = this.serials
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org })
      .orderBy('s.created_at', 'DESC')
      .take(MAX_ROWS);
    if (lotId) qb.andWhere('s.lot_id = :lotId', { lotId });
    if (status) qb.andWhere('s.status = :status', { status });
    return qb.getMany();
  }

  async registerSerial(actor: LotActor, body: LooseBody) {
    const serialNumber = requireString(body.serial_number, 'serial_number', {
      min: 1, max: 120, required: true,
    })!;
    const lot = await this.lotOrFail(actor.organization_id, String(body.lot_id ?? ''));
    const status = body.status
      ? requireEnum(body.status, 'status', SERIAL_STATUSES)
      : 'in_stock';
    const serial = await this.serials
      .save(this.serials.create({
        organization_id: actor.organization_id,
        serial_number: serialNumber,
        lot_id: lot.id,
        product_sku: lot.product_sku,
        status: status as SerialStatus,
        customer_ref: requireString(body.customer_ref ?? '', 'customer_ref', { max: 240 }) ?? '',
        shipment_id: body.shipment_id ? String(body.shipment_id) : null,
        notes: requireString(body.notes ?? '', 'notes', { max: 1000 }) ?? '',
      }))
      .catch(() => { throw new ConflictException('Serial number already exists in this organisation'); });
    await this.log(actor, 'serial.registered', 'serial_number', serial.id, {
      serial_number: serialNumber, lot_id: lot.id,
    });
    return serial;
  }

  async updateSerialStatus(actor: LotActor, id: string, body: LooseBody) {
    requireUuid(id, 'serial_id');
    const serial = await this.serials.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!serial) throw new NotFoundException('Serial number not found');
    serial.status = requireEnum(body.status, 'status', SERIAL_STATUSES) as SerialStatus;
    if (body.customer_ref !== undefined) {
      serial.customer_ref = requireString(body.customer_ref, 'customer_ref', { max: 240 }) ?? '';
    }
    if (body.shipment_id !== undefined) {
      serial.shipment_id = body.shipment_id ? String(body.shipment_id) : null;
    }
    const saved = await this.serials.save(serial);
    await this.log(actor, 'serial.status_updated', 'serial_number', saved.id, { status: saved.status });
    return saved;
  }

  // ----------------------------------------------------------------- alerts

  /** Idempotent generation of expiry/quarantine/quality alerts. */
  async generateAlerts(actor: LotActor, body: LooseBody = {}) {
    const warningDays = parseBoundedInt(body.warning_days, 30, 1, 365);
    const criticalDays = parseBoundedInt(body.critical_days, 7, 1, 365);
    if (criticalDays > warningDays) {
      throw new BadRequestException('critical_days must be <= warning_days');
    }
    const lots = await this.lots.find({
      where: { organization_id: actor.organization_id }, take: MAX_ROWS,
    });
    const existing = await this.alerts.find({
      where: { organization_id: actor.organization_id, status: 'open' }, take: MAX_ROWS,
    });
    const existingKeys = new Set(existing.map((a) => `${a.lot_id}:${a.alert_type}`));
    const created: LotAlert[] = [];
    for (const lot of lots) {
      const days = daysToExpiry(lot.expiry_date, this.today());
      const candidates: { type: LotAlertType; days: number | null; message: string }[] = [];
      const level = expiryAlertLevel(days, warningDays, criticalDays);
      if (level !== 'none' && days !== null) {
        candidates.push({
          type: level as LotAlertType,
          days,
          message: `Lot ${lot.lot_number} expires in ${days} day(s)`,
        });
      }
      if (lot.status === 'quarantined') {
        candidates.push({ type: 'quarantine', days: null, message: `Lot ${lot.lot_number} is quarantined` });
      }
      if (lot.status === 'blocked') {
        candidates.push({ type: 'blocked', days: null, message: `Lot ${lot.lot_number} is blocked` });
      }
      if (lot.quality_status === 'failed') {
        candidates.push({ type: 'quality_failed', days: null, message: `Lot ${lot.lot_number} failed quality` });
      }
      for (const c of candidates) {
        const key = `${lot.id}:${c.type}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        created.push(this.alerts.create({
          organization_id: actor.organization_id,
          alert_number: await this.nextNumber(this.alerts, actor.organization_id, 'alert_number', 'LOTALT'),
          lot_id: lot.id,
          lot_number: lot.lot_number,
          alert_type: c.type,
          days_to_expiry: c.days,
          message: c.message,
          status: 'open',
        }));
      }
    }
    const saved = created.length ? await this.alerts.save(created) : [];
    if (saved.length) {
      await this.log(actor, 'lot_alerts.generated', 'lot_alert', 'bulk', { count: saved.length });
      await this.emit(actor.organization_id, 'lot.alerts.generated', { count: saved.length });
    }
    return { generated: saved.length, alerts: saved };
  }

  async listAlerts(org: string, filters: { lotId?: string; status?: LotAlertStatus }) {
    const qb = this.alerts
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.lotId) qb.andWhere('a.lot_id = :lotId', { lotId: filters.lotId });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    return qb.getMany();
  }

  async transitionAlert(actor: LotActor, id: string, body: LooseBody) {
    requireUuid(id, 'alert_id');
    const alert = await this.alerts.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!alert) throw new NotFoundException('Lot alert not found');
    const status = requireEnum(body.status, 'status', LOT_ALERT_STATUSES);
    alert.status = status;
    if (status === 'acknowledged') {
      alert.acknowledged_by = actor.id;
      alert.acknowledged_at = new Date();
    }
    const saved = await this.alerts.save(alert);
    await this.log(actor, `lot_alert.${status}`, 'lot_alert', saved.id, {});
    return saved;
  }
}
