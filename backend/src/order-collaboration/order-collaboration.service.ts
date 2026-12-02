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
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ACK_LINE_STATUSES,
  AcknowledgementLine,
  AdvanceShippingNotice,
  APPOINTMENT_STATUSES,
  APPOINTMENT_TRANSITIONS,
  AppointmentStatus,
  AsnPackage,
  CollaborationEvent,
  DeliveryAppointment,
  OrderAcknowledgement,
} from './entities';
import { checkAsn, deliveryWindowScore, reconcileAcknowledgement, round4, OrderedLine } from './collaboration-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;

export interface CollaborationActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Supplier-side order collaboration: binding PO acknowledgement, advance
 * shipping notices and dock appointments. Documents are advisory pre-advice;
 * they never post an inventory receipt or change PO received quantities.
 */
@Injectable()
export class OrderCollaborationService {
  private readonly logger = new Logger(OrderCollaborationService.name);

  constructor(
    @InjectRepository(OrderAcknowledgement)
    private readonly acknowledgements: Repository<OrderAcknowledgement>,
    @InjectRepository(AcknowledgementLine)
    private readonly ackLines: Repository<AcknowledgementLine>,
    @InjectRepository(AdvanceShippingNotice)
    private readonly asns: Repository<AdvanceShippingNotice>,
    @InjectRepository(AsnPackage)
    private readonly packages: Repository<AsnPackage>,
    @InjectRepository(DeliveryAppointment)
    private readonly appointments: Repository<DeliveryAppointment>,
    @InjectRepository(CollaborationEvent)
    private readonly events: Repository<CollaborationEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async nextNumber(repo: Repository<any>, org: string, field: string, prefix: string) {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private parseArray(value: unknown, field: string): LooseBody[] {
    if (value === undefined || value === null || value === '') return [];
    if (Array.isArray(value)) return value as LooseBody[];
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        throw new BadRequestException(`${field} must be an array`);
      }
    }
    throw new BadRequestException(`${field} must be an array`);
  }

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Order collaboration event ${topic} failed: ${String(error)}`);
    }
  }

  private async log(
    actor: CollaborationActor,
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
      this.logger.warn(`Order collaboration audit ${action} failed: ${String(error)}`);
    }
  }

  private async addEvent(
    manager: any,
    actor: CollaborationActor,
    entityType: string,
    entityId: string,
    eventType: string,
    summary: string,
  ): Promise<void> {
    const repo = manager.getRepository(CollaborationEvent);
    await repo.save(
      repo.create({
        organization_id: actor.organization_id,
        entity_type: entityType,
        entity_id: entityId,
        event_type: eventType,
        summary: summary.slice(0, 500),
        actor_user_id: actor.id,
      }),
    );
  }

  private async getAcknowledgementOrFail(org: string, id: string): Promise<OrderAcknowledgement> {
    requireUuid(id, 'id');
    const ack = await this.acknowledgements.findOne({ where: { id, organization_id: org } });
    if (!ack) throw new NotFoundException('Order acknowledgement not found');
    return ack;
  }

  private async getAsnOrFail(org: string, id: string): Promise<AdvanceShippingNotice> {
    requireUuid(id, 'id');
    const asn = await this.asns.findOne({ where: { id, organization_id: org } });
    if (!asn) throw new NotFoundException('Advance shipping notice not found');
    return asn;
  }

  // ---------- acknowledgements ----------

  async listAcknowledgements(org: string): Promise<OrderAcknowledgement[]> {
    return this.acknowledgements
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  async getAcknowledgement(org: string, id: string) {
    const ack = await this.getAcknowledgementOrFail(org, id);
    const lines = await this.ackLines.find({
      where: { organization_id: org, acknowledgement_id: ack.id },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
    return { ...ack, lines };
  }

  async createAcknowledgement(actor: CollaborationActor, body: LooseBody): Promise<OrderAcknowledgement> {
    requireFields(body, ['purchase_order_id', 'supplier_id'], 'acknowledgement');
    requireUuid(body.purchase_order_id, 'purchase_order_id');
    requireUuid(body.supplier_id, 'supplier_id');
    const lines = this.parseArray(body.lines, 'lines');
    if (lines.length === 0) throw new BadRequestException('At least one order line is required');
    const duplicate = await this.acknowledgements.findOne({
      where: { organization_id: actor.organization_id, purchase_order_id: body.purchase_order_id },
    });
    if (duplicate) throw new ConflictException('An acknowledgement already exists for this purchase order');
    const normalized = lines.map((line) => {
      requireFields(line, ['product_sku', 'ordered_qty'], 'line');
      return {
        product_sku: requireString(line.product_sku, 'product_sku', { required: true, max: 120 }) as string,
        product_name: requireString(line.product_name, 'product_name', { max: 300 }) || '',
        po_line_id: line.po_line_id,
        ordered_qty: round4(
          requireNumber(line.ordered_qty, 'ordered_qty', { required: true, min: 0 }) as number,
        ),
      };
    });
    if (normalized.some((line) => line.ordered_qty <= 0)) {
      throw new BadRequestException('ordered_qty must be greater than zero');
    }
    optionalUuid(normalized[0].po_line_id, 'po_line_id');
    return this.dataSource.transaction(async (manager) => {
      const ackRepo = manager.getRepository(OrderAcknowledgement);
      const ack = ackRepo.create({
        organization_id: actor.organization_id,
        acknowledgement_number: await this.nextNumber(
          ackRepo,
          actor.organization_id,
          'acknowledgement_number',
          'ACK',
        ),
        purchase_order_id: body.purchase_order_id,
        po_number: requireString(body.po_number, 'po_number', { max: 80 }) || '',
        supplier_id: body.supplier_id,
        supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 240 }) || '',
        status: 'pending',
        reconciliation: {},
      });
      const saved = await ackRepo.save(ack);
      const lineRepo = manager.getRepository(AcknowledgementLine);
      for (const line of normalized) {
        await lineRepo.save(
          lineRepo.create({
            ...line,
            organization_id: actor.organization_id,
            acknowledgement_id: saved.id,
            po_line_id: line.po_line_id || null,
            confirmed_qty: 0,
            status: 'pending',
          }),
        );
      }
      await this.addEvent(manager, actor, 'acknowledgement', saved.id, 'created', `Acknowledgement ${saved.acknowledgement_number} requested`);
      await this.log(actor, 'collab.acknowledgement.created', 'order_acknowledgement', saved.id, {
        purchase_order_id: saved.purchase_order_id,
        lines: normalized.length,
      });
      return saved;
    });
  }

  async confirmAcknowledgement(
    actor: CollaborationActor,
    id: string,
    body: LooseBody,
  ): Promise<OrderAcknowledgement> {
    const ack = await this.getAcknowledgementOrFail(actor.organization_id, id);
    if (ack.status !== 'pending') throw new ConflictException('Only pending acknowledgements can be confirmed');
    const lines = this.parseArray(body?.lines, 'lines');
    if (lines.length === 0) throw new BadRequestException('Confirmed lines are required');
    const confirmedDate = requireString(body.confirmed_date, 'confirmed_date', { required: true }) as string;
    if (!DATE_RE.test(confirmedDate)) throw new BadRequestException('confirmed_date must be YYYY-MM-DD');
    const result = await this.dataSource.transaction(async (manager) => {
      const lineRepo = manager.getRepository(AcknowledgementLine);
      const existing = await lineRepo.find({
        where: { organization_id: actor.organization_id, acknowledgement_id: ack.id },
        take: MAX_ROWS,
      });
      const byId = new Map(existing.map((line) => [line.id, line]));
      const bySku = new Map(existing.map((line) => [line.product_sku, line]));
      const orderedLines: OrderedLine[] = [];
      for (const input of lines) {
        const line = (input.line_id && byId.get(input.line_id)) || bySku.get(String(input.product_sku || ''));
        if (!line) throw new BadRequestException(`Unknown acknowledgement line: ${input.line_id || input.product_sku}`);
        const qty = round4(
          requireNumber(input.confirmed_qty, 'confirmed_qty', { required: true, min: 0 }) as number,
        );
        const status = requireEnum(input.status || 'confirmed', 'status', ACK_LINE_STATUSES);
        if (status === 'rejected' && qty > 0) {
          throw new BadRequestException('A rejected line must have confirmed_qty = 0');
        }
        if (status === 'confirmed' && qty <= 0) {
          throw new BadRequestException('A confirmed line must have a positive confirmed_qty');
        }
        line.confirmed_qty = qty;
        line.confirmed_date = input.confirmed_date ? String(input.confirmed_date) : confirmedDate;
        line.status = status;
        line.notes = requireString(input.notes, 'notes', { max: 1000 }) || '';
        await lineRepo.save(line);
        orderedLines.push({
          line_id: line.id,
          product_sku: line.product_sku,
          ordered_qty: Number(line.ordered_qty),
          confirmed_qty: qty,
          status,
          confirmed_date: line.confirmed_date,
        });
      }
      const reconciliation = reconcileAcknowledgement(orderedLines, ack.confirmed_date || undefined);
      ack.status = 'confirmed';
      ack.confirmed_date = confirmedDate;
      ack.confirmed_at = new Date();
      ack.reason = requireString(body.reason, 'reason', { max: 1000 }) || '';
      ack.reconciliation = reconciliation as unknown as Record<string, unknown>;
      const saved = await manager.getRepository(OrderAcknowledgement).save(ack);
      await this.addEvent(manager, actor, 'acknowledgement', saved.id, 'confirmed', `Confirmed with ${reconciliation.shortfall_qty} shortfall`);
      return saved;
    });
    await this.log(actor, 'collab.acknowledgement.confirmed', 'order_acknowledgement', result.id, {
      reconciliation: result.reconciliation,
    });
    await this.emit(actor.organization_id, 'collab.acknowledgement.confirmed', {
      acknowledgement_id: result.id,
      purchase_order_id: ack.purchase_order_id,
    });
    return result;
  }

  async rejectAcknowledgement(
    actor: CollaborationActor,
    id: string,
    body: LooseBody,
  ): Promise<OrderAcknowledgement> {
    const ack = await this.getAcknowledgementOrFail(actor.organization_id, id);
    if (ack.status !== 'pending') throw new ConflictException('Only pending acknowledgements can be rejected');
    ack.reason = requireString(body?.reason, 'reason', { required: true, min: 3, max: 1000 }) as string;
    ack.status = 'rejected';
    const saved = await this.dataSource.transaction(async (manager) => {
      const persisted = await manager.getRepository(OrderAcknowledgement).save(ack);
      await this.addEvent(manager, actor, 'acknowledgement', persisted.id, 'rejected', ack.reason);
      return persisted;
    });
    await this.log(actor, 'collab.acknowledgement.rejected', 'order_acknowledgement', saved.id, {
      reason: ack.reason,
    });
    return saved;
  }

  // ---------- advance shipping notices ----------

  async listAsns(org: string): Promise<AdvanceShippingNotice[]> {
    return this.asns
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  async getAsn(org: string, id: string) {
    const asn = await this.getAsnOrFail(org, id);
    const [packages, appointments] = await Promise.all([
      this.packages.find({
        where: { organization_id: org, asn_id: asn.id },
        order: { created_at: 'ASC' },
        take: MAX_ROWS,
      }),
      this.appointments.find({
        where: { organization_id: org, asn_id: asn.id },
        order: { slot_start: 'ASC' },
        take: MAX_ROWS,
      }),
    ]);
    return { ...asn, packages, appointments };
  }

  async createAsn(actor: CollaborationActor, body: LooseBody): Promise<AdvanceShippingNotice> {
    requireFields(body, ['purchase_order_id', 'shipment_date'], 'ASN');
    requireUuid(body.purchase_order_id, 'purchase_order_id');
    optionalUuid(body.acknowledgement_id, 'acknowledgement_id');
    const shipmentDate = requireString(body.shipment_date, 'shipment_date', { required: true }) as string;
    if (!DATE_RE.test(shipmentDate)) throw new BadRequestException('shipment_date must be YYYY-MM-DD');
    let expectedQuantity: number | undefined;
    if (body.acknowledgement_id) {
      const ack = await this.getAcknowledgementOrFail(actor.organization_id, body.acknowledgement_id);
      if (ack.status !== 'confirmed') {
        throw new ConflictException('An ASN requires a confirmed acknowledgement');
      }
      const reconciliation = ack.reconciliation as { confirmed_qty?: number } | null;
      if (reconciliation?.confirmed_qty !== undefined) {
        expectedQuantity = Number(reconciliation.confirmed_qty);
      }
    }
    const packages = this.parseArray(body.packages, 'packages').map((pkg, index) => {
      requireFields(pkg, ['quantity'], 'package');
      return {
        package_number: requireString(pkg.package_number, 'package_number', { max: 80 }) || `PKG-${index + 1}`,
        quantity: round4(
          requireNumber(pkg.quantity, 'quantity', { required: true, min: 0 }) as number,
        ),
        weight_kg: round4(requireNumber(pkg.weight_kg, 'weight_kg', { min: 0 }) || 0),
        length_cm: round4(requireNumber(pkg.length_cm, 'length_cm', { min: 0 }) || 0),
        width_cm: round4(requireNumber(pkg.width_cm, 'width_cm', { min: 0 }) || 0),
        height_cm: round4(requireNumber(pkg.height_cm, 'height_cm', { min: 0 }) || 0),
        contents: this.parseArray(pkg.contents, 'contents'),
        tracking_number: requireString(pkg.tracking_number, 'tracking_number', { max: 120 }) || '',
      };
    });
    const check = checkAsn(packages, expectedQuantity);
    return this.dataSource.transaction(async (manager) => {
      const asnRepo = manager.getRepository(AdvanceShippingNotice);
      const asn = asnRepo.create({
        organization_id: actor.organization_id,
        asn_number: await this.nextNumber(asnRepo, actor.organization_id, 'asn_number', 'ASN'),
        purchase_order_id: body.purchase_order_id,
        acknowledgement_id: body.acknowledgement_id || null,
        supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 240 }) || '',
        carrier_name: requireString(body.carrier_name, 'carrier_name', { max: 120 }) || '',
        tracking_number: requireString(body.tracking_number, 'tracking_number', { max: 120 }) || '',
        shipment_date: shipmentDate,
        estimated_arrival: body.estimated_arrival
          ? String(requireString(body.estimated_arrival, 'estimated_arrival', { required: true }))
          : null,
        package_count: check.package_count,
        total_quantity: check.total_quantity,
        total_weight_kg: check.total_weight_kg,
        validation_issues: check.issues.map((issue) => ({ message: issue })),
        status: 'draft',
        notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
        created_by: actor.id,
      });
      const saved = await asnRepo.save(asn);
      const packageRepo = manager.getRepository(AsnPackage);
      for (const pkg of packages) {
        await packageRepo.save(
          packageRepo.create({
            ...pkg,
            organization_id: actor.organization_id,
            asn_id: saved.id,
          }),
        );
      }
      await this.addEvent(manager, actor, 'asn', saved.id, 'created', `ASN ${saved.asn_number} drafted`);
      await this.log(actor, 'collab.asn.created', 'advance_shipping_notice', saved.id, {
        package_count: check.package_count,
        issues: check.issues.length,
      });
      return saved;
    });
  }

  async setAsnStatus(
    actor: CollaborationActor,
    id: string,
    status: 'sent' | 'received' | 'cancelled',
  ): Promise<AdvanceShippingNotice> {
    const asn = await this.getAsnOrFail(actor.organization_id, id);
    if (status === asn.status) throw new ConflictException(`ASN is already ${status}`);
    if (asn.status === 'received' || asn.status === 'cancelled') {
      throw new ConflictException(`A ${asn.status} ASN is terminal`);
    }
    if (status === 'sent') {
      if (!asn.carrier_name) throw new BadRequestException('carrier_name is required to dispatch an ASN');
      if ((asn.validation_issues || []).length > 0) {
        throw new BadRequestException('ASN validation issues must be resolved before dispatch');
      }
      asn.sent_at = new Date();
    }
    if (status === 'received') asn.received_at = new Date();
    asn.status = status;
    const saved = await this.dataSource.transaction(async (manager) => {
      const persisted = await manager.getRepository(AdvanceShippingNotice).save(asn);
      await this.addEvent(manager, actor, 'asn', persisted.id, status, `ASN ${persisted.asn_number} ${status}`);
      return persisted;
    });
    await this.log(actor, `collab.asn.${status}`, 'advance_shipping_notice', saved.id, {});
    await this.emit(actor.organization_id, `collab.asn.${status}`, {
      asn_id: saved.id,
      purchase_order_id: asn.purchase_order_id,
    });
    return saved;
  }

  // ---------- dock appointments ----------

  async listAppointments(org: string, asnId?: string): Promise<DeliveryAppointment[]> {
    optionalUuid(asnId, 'asn_id');
    const qb = this.appointments
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.slot_start', 'ASC')
      .take(MAX_ROWS);
    if (asnId) qb.andWhere('a.asn_id = :asnId', { asnId });
    return qb.getMany();
  }

  async scheduleDelivery(
    actor: CollaborationActor,
    asnId: string,
    body: LooseBody,
  ): Promise<DeliveryAppointment> {
    const asn = await this.getAsnOrFail(actor.organization_id, asnId);
    if (asn.status !== 'sent') throw new ConflictException('Only sent ASNs can book a delivery slot');
    requireFields(body, ['site_code', 'dock_code', 'slot_start', 'slot_end'], 'appointment');
    const slotStart = optionalDate(body.slot_start, 'slot_start') as Date;
    const slotEnd = optionalDate(body.slot_end, 'slot_end') as Date;
    if (slotEnd.getTime() <= slotStart.getTime()) {
      throw new BadRequestException('slot_end must be after slot_start');
    }
    const siteCode = requireString(body.site_code, 'site_code', { required: true, max: 120 }) as string;
    const dockCode = requireString(body.dock_code, 'dock_code', { required: true, max: 80 }) as string;
    const overlap = await this.appointments
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org: actor.organization_id })
      .andWhere('a.site_code = :siteCode', { siteCode })
      .andWhere('a.dock_code = :dockCode', { dockCode })
      .andWhere('a.status NOT IN (:...statuses)', {
        statuses: ['cancelled', 'missed', 'completed'],
      })
      .andWhere('a.slot_start < :slotEnd', { slotEnd })
      .andWhere('a.slot_end > :slotStart', { slotStart })
      .getOne();
    if (overlap) throw new ConflictException('The requested dock window overlaps an existing booking');
    const appointment = this.appointments.create({
      organization_id: actor.organization_id,
      asn_id: asn.id,
      site_code: siteCode,
      dock_code: dockCode,
      slot_start: slotStart,
      slot_end: slotEnd,
      status: 'requested',
      notes: requireString(body.notes, 'notes', { max: 1000 }) || '',
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const persisted = await manager.getRepository(DeliveryAppointment).save(appointment);
      await this.addEvent(manager, actor, 'appointment', persisted.id, 'requested', `${dockCode} window requested`);
      return persisted;
    });
    await this.log(actor, 'collab.appointment.requested', 'delivery_appointment', saved.id, {
      asn_id: asn.id,
      dock_code: dockCode,
    });
    return saved;
  }

  async transitionAppointment(
    actor: CollaborationActor,
    id: string,
    status: AppointmentStatus,
    body: LooseBody = {},
  ): Promise<DeliveryAppointment> {
    requireUuid(id, 'id');
    const appointment = await this.appointments.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!appointment) throw new NotFoundException('Delivery appointment not found');
    const next = requireEnum(status, 'status', APPOINTMENT_STATUSES);
    if (!APPOINTMENT_TRANSITIONS[appointment.status].includes(next)) {
      throw new ConflictException(
        `Cannot change appointment from ${appointment.status} to ${next}`,
      );
    }
    if (next === 'checked_in') {
      const arrival = optionalDate(body.checked_in_at, 'checked_in_at') || new Date();
      appointment.checked_in_at = arrival;
      const score = deliveryWindowScore(
        appointment.slot_start,
        appointment.slot_end,
        arrival,
      );
      appointment.punctuality_score = score.score;
    }
    if (next === 'missed') appointment.punctuality_score = 0;
    appointment.status = next;
    const saved = await this.dataSource.transaction(async (manager) => {
      const persisted = await manager.getRepository(DeliveryAppointment).save(appointment);
      await this.addEvent(manager, actor, 'appointment', persisted.id, next, `Appointment ${next}`);
      return persisted;
    });
    await this.log(actor, `collab.appointment.${next}`, 'delivery_appointment', saved.id, {
      punctuality_score: Number(saved.punctuality_score),
    });
    await this.emit(actor.organization_id, `collab.appointment.${next}`, {
      appointment_id: saved.id,
      asn_id: saved.asn_id,
    });
    return saved;
  }

  async listEvents(org: string, entityType?: string, entityId?: string): Promise<CollaborationEvent[]> {
    optionalUuid(entityId, 'entity_id');
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org })
      .orderBy('e.created_at', 'DESC')
      .take(MAX_ROWS);
    if (entityType) qb.andWhere('e.entity_type = :entityType', { entityType });
    if (entityId) qb.andWhere('e.entity_id = :entityId', { entityId });
    return qb.getMany();
  }

  async summary(org: string): Promise<Record<string, number>> {
    const [acknowledgements, pendingAcks, confirmedAcks, asns, sentAsns, appointments, events] =
      await Promise.all([
        this.acknowledgements.count({ where: { organization_id: org } }),
        this.acknowledgements.count({ where: { organization_id: org, status: 'pending' } }),
        this.acknowledgements.count({ where: { organization_id: org, status: 'confirmed' } }),
        this.asns.count({ where: { organization_id: org } }),
        this.asns.count({ where: { organization_id: org, status: 'sent' } }),
        this.appointments.count({ where: { organization_id: org } }),
        this.events.count({ where: { organization_id: org } }),
      ]);
    return {
      acknowledgements,
      pending_acknowledgements: pendingAcks,
      confirmed_acknowledgements: confirmedAcks,
      asns,
      sent_asns: sentAsns,
      appointments,
      events,
    };
  }
}
