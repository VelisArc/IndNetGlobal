import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  RmaInspection,
  RmaPickup,
  RmaRefund,
  RmaReturn,
  RmaReturnLine,
  RMA_STATUS,
  REFUND_METHOD,
  RETURN_REASON,
} from './entities/index';

type Actor = { id?: string; user_id?: string; organization_id: string };

const RETURN_TRANSITIONS: Record<string, string[]> = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['pickup_scheduled', 'rejected', 'cancelled'],
  rejected: [],
  pickup_scheduled: ['in_transit', 'cancelled'],
  in_transit: ['received', 'cancelled'],
  received: ['inspected', 'cancelled'],
  inspected: ['refunded', 'replaced', 'restocked', 'rejected'],
  refunded: ['closed'],
  replaced: ['closed'],
  restocked: ['closed'],
  closed: [],
  cancelled: [],
};

const PICKUP_TRANSITIONS: Record<string, string[]> = {
  scheduled: ['dispatched', 'picked_up', 'failed', 'cancelled'],
  dispatched: ['picked_up', 'failed', 'cancelled'],
  picked_up: ['completed', 'failed'],
  failed: ['scheduled', 'cancelled'],
  completed: [],
  cancelled: [],
};

@Injectable()
export class ReturnManagementService {
  constructor(
    @InjectRepository(RmaReturn) private readonly returns: Repository<RmaReturn>,
    @InjectRepository(RmaReturnLine)
    private readonly lines: Repository<RmaReturnLine>,
    @InjectRepository(RmaPickup) private readonly pickups: Repository<RmaPickup>,
    @InjectRepository(RmaInspection)
    private readonly inspections: Repository<RmaInspection>,
    @InjectRepository(RmaRefund) private readonly refunds: Repository<RmaRefund>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(orgId: string, topic: string, data: Record<string, unknown>): void {
    try {
      this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch {
      // Event delivery must never roll back a return operation.
    }
  }

  private async nextNumber(
    prefix: string,
    orgId: string,
    repo: Repository<any>,
    field: string,
  ): Promise<string> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const stamp = `${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}`;
    let sequence = (await repo.count({ where: { organization_id: orgId } })) + 1;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const number = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      const existing = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${field} = :number`, { number })
        .getOne();
      if (!existing) return number;
      sequence += 1;
    }
    throw new ConflictException('Unable to allocate a unique document number');
  }

  private async getReturn(orgId: string, id: string): Promise<RmaReturn> {
    const ret = await this.returns.findOne({ where: { id, organization_id: orgId } });
    if (!ret) throw new NotFoundException('Return not found');
    return ret;
  }

  // ---------------------------------------------------------------------
  // Returns (RMA)
  // ---------------------------------------------------------------------

  async createReturn(actor: Actor, body: any): Promise<RmaReturn> {
    requireFields(body, ['order_ref', 'customer_name', 'line_items', 'reason', 'total_amount']);
    if (!Array.isArray(body.line_items) || body.line_items.length === 0) {
      throw new BadRequestException('line_items must be a non-empty array');
    }
    const lines = body.line_items.map((raw: any, index: number) => {
      requireFields(raw, ['sku', 'quantity', 'reason']);
      return {
        sku: requireString(raw.sku, `line_items[${index}].sku`, { required: true, max: 100 }),
        product_name: requireString(raw.product_name ?? '', `line_items[${index}].product_name`, { max: 240 }),
        quantity: requireNumber(raw.quantity, `line_items[${index}].quantity`, { required: true, min: 1 }),
        unit_price: this.round2(requireNumber(raw.unit_price ?? 0, `line_items[${index}].unit_price`, { min: 0 })),
        reason: requireEnum(raw.reason, `line_items[${index}].reason`, RETURN_REASON),
        condition: requireString(raw.condition ?? 'pending', `line_items[${index}].condition`, { max: 40 }),
        photos: Array.isArray(raw.photos) ? raw.photos.map((p: unknown) => requireString(p, `line_items[${index}].photos`, { max: 500 })) : [],
      };
    });

    const totalAmount = this.round2(
      requireNumber(body.total_amount, 'total_amount', { required: true, min: 0 }),
    );
    const lineTotal = this.round2(
      lines.reduce((sum, line) => sum + line.quantity * line.unit_price, 0),
    );
    if (Math.abs(totalAmount - lineTotal) > 0.01) {
      throw new BadRequestException('total_amount must match the sum of the return line items');
    }
    const refundMethod = requireEnum(body.refund_method ?? 'original_payment', 'refund_method', REFUND_METHOD);

    const ret = this.returns.create({
      organization_id: actor.organization_id,
      return_number: await this.nextNumber('RMA', actor.organization_id, this.returns, 'return_number'),
      order_id: this.providedUuid(body.order_id, 'order_id') ? body.order_id : null,
      order_ref: requireString(body.order_ref, 'order_ref', { required: true, max: 160 }),
      customer_id: this.providedUuid(body.customer_id, 'customer_id') ? body.customer_id : null,
      customer_name: requireString(body.customer_name, 'customer_name', { required: true, max: 160 }),
      customer_email: requireString(body.customer_email ?? '', 'customer_email', { max: 240 }),
      line_items: lines,
      total_amount: totalAmount,
      status: 'requested',
      reason: requireEnum(body.reason, 'reason', RETURN_REASON),
      description: requireString(body.description ?? '', 'description', { max: 2000 }),
      admin_notes: requireString(body.admin_notes ?? '', 'admin_notes', { max: 2000 }),
      refund_method: refundMethod,
      // Refunds are counted only when they are actually recorded by processRefund.
      refund_amount: 0,
      restocking_fee: this.round2(requireNumber(body.restocking_fee ?? 0, 'restocking_fee', { min: 0 })),
      requested_at: new Date(),
      created_by: actor.id || actor.user_id || null,
    } as unknown as RmaReturn);
    const saved = await this.dataSource.transaction(async (manager) => {
      const returnRepo = manager.getRepository(RmaReturn);
      const lineRepo = manager.getRepository(RmaReturnLine);
      const createdReturn = (await returnRepo.save(ret)) as RmaReturn;
      await lineRepo.save(
        lines.map((line) => lineRepo.create({
          organization_id: actor.organization_id,
          return_id: createdReturn.id,
          sku: line.sku,
          product_name: line.product_name,
          quantity: line.quantity,
          unit_price: line.unit_price,
          reason: line.reason,
          condition: line.condition,
          photos: line.photos,
          refund_amount: this.round2(line.quantity * line.unit_price),
          restocked: false,
        })),
      );
      return createdReturn;
    });

    await this.writeAudit(actor, 'rma.return.created', 'rma_return', saved.id, {
      return_number: saved.return_number,
      order_ref: saved.order_ref,
      total_amount: saved.total_amount,
    });
    this.emit(actor.organization_id, 'rma.return.created', { id: saved.id, return_number: saved.return_number });
    return saved;
  }

  async listReturns(orgId: string, filters: {
    status?: string;
    reason?: string;
    customer_name?: string;
    order_ref?: string;
    from?: string;
    to?: string;
    q?: string;
  } = {}): Promise<RmaReturn[]> {
    const qb = this.returns.createQueryBuilder('ret').where('ret.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('ret.status = :status', { status: filters.status });
    if (filters.reason) qb.andWhere('ret.reason = :reason', { reason: filters.reason });
    if (filters.order_ref) qb.andWhere('ret.order_ref ILIKE :orderRef', { orderRef: `%${filters.order_ref}%` });
    if (filters.customer_name) qb.andWhere('ret.customer_name ILIKE :customerName', { customerName: `%${filters.customer_name}%` });
    if (filters.from) qb.andWhere('ret.created_at >= :from', { from: optionalDate(filters.from, 'from') });
    if (filters.to) qb.andWhere('ret.created_at <= :to', { to: optionalDate(filters.to, 'to') });
    if (filters.q) qb.andWhere('(ret.return_number ILIKE :q OR ret.customer_name ILIKE :q OR ret.order_ref ILIKE :q)', { q: `%${filters.q}%` });
    return qb.orderBy('ret.created_at', 'DESC').getMany();
  }

  async getReturnDetail(orgId: string, id: string): Promise<{
    return: RmaReturn;
    lines: RmaReturnLine[];
    pickup: RmaPickup | null;
    inspection: RmaInspection | null;
    refund: RmaRefund | null;
  }> {
    const ret = await this.getReturn(orgId, id);
    const [lines, pickup, inspection, refund] = await Promise.all([
      this.lines.find({ where: { organization_id: orgId, return_id: id }, order: { created_at: 'ASC' } }),
      this.pickups.findOne({ where: { organization_id: orgId, return_id: id } }),
      this.inspections.findOne({ where: { organization_id: orgId, return_id: id } }),
      this.refunds.findOne({ where: { organization_id: orgId, return_id: id } }),
    ]);
    return { return: ret, lines, pickup, inspection, refund };
  }

  async approveReturn(actor: Actor, id: string, body: any): Promise<RmaReturn> {
    const ret = await this.getReturn(actor.organization_id, id);
    if (ret.status !== 'requested') throw new ConflictException('Only a requested return can be approved');
    const allowedNext = RETURN_TRANSITIONS[ret.status];
    if (!allowedNext.includes('approved')) throw new ConflictException(`Cannot approve return in status ${ret.status}`);

    ret.status = 'approved';
    ret.approved_at = new Date();
    ret.approved_by = actor.id || actor.user_id || null;
    ret.admin_notes = requireString(body?.admin_notes ?? ret.admin_notes, 'admin_notes', { max: 2000 });
    const saved = await this.returns.save(ret);
    await this.writeAudit(actor, 'rma.return.approved', 'rma_return', saved.id, {
      refund_amount: saved.refund_amount,
      restocking_fee: saved.restocking_fee,
    });
    this.emit(actor.organization_id, 'rma.return.approved', { id: saved.id });
    return saved;
  }

  async rejectReturn(actor: Actor, id: string, body: any): Promise<RmaReturn> {
    const ret = await this.getReturn(actor.organization_id, id);
    if (ret.status !== 'requested' && ret.status !== 'approved') {
      throw new ConflictException('Only a requested or approved return can be rejected');
    }
    requireFields(body, ['rejection_reason']);
    ret.status = 'rejected';
    ret.rejected_at = new Date();
    ret.rejected_by = actor.id || actor.user_id || null;
    ret.rejection_reason = requireString(body.rejection_reason, 'rejection_reason', { required: true, max: 1000 });
    const saved = await this.returns.save(ret);
    await this.writeAudit(actor, 'rma.return.rejected', 'rma_return', saved.id, {
      rejection_reason: saved.rejection_reason,
    });
    this.emit(actor.organization_id, 'rma.return.rejected', { id: saved.id });
    return saved;
  }

  async schedulePickup(actor: Actor, id: string, body: any): Promise<{ return: RmaReturn; pickup: RmaPickup }> {
    const ret = await this.getReturn(actor.organization_id, id);
    if (!['approved', 'pickup_scheduled'].includes(ret.status)) {
      throw new ConflictException('Only an approved return can have a pickup scheduled');
    }
    requireFields(body, ['scheduled_at']);
    const scheduledAt = requireDate(body.scheduled_at, 'scheduled_at');
    if (scheduledAt <= new Date()) throw new BadRequestException('scheduled_at must be in the future');

    const existing = await this.pickups.findOne({ where: { organization_id: actor.organization_id, return_id: id } });
    if (existing) throw new ConflictException('A pickup is already scheduled for this return');

    const pickup = this.pickups.create({
      organization_id: actor.organization_id,
      return_id: ret.id,
      pickup_number: await this.nextNumber('RPU', actor.organization_id, this.pickups, 'pickup_number'),
      carrier_name: requireString(body.carrier_name ?? '', 'carrier_name', { max: 160 }),
      vehicle_number: requireString(body.vehicle_number ?? '', 'vehicle_number', { max: 60 }),
      driver_name: requireString(body.driver_name ?? '', 'driver_name', { max: 160 }),
      scheduled_at: scheduledAt,
      status: 'scheduled',
      notes: requireString(body.notes ?? '', 'notes', { max: 1000 }),
    });
    const { savedPickup, savedReturn } = await this.dataSource.transaction(async (manager) => {
      const pickupRepo = manager.getRepository(RmaPickup);
      const returnRepo = manager.getRepository(RmaReturn);
      const savedPickup = (await pickupRepo.save(pickup)) as RmaPickup;
      ret.status = 'pickup_scheduled';
      ret.pickup_scheduled_at = new Date();
      const savedReturn = (await returnRepo.save(ret)) as RmaReturn;
      return { savedPickup, savedReturn };
    });

    await this.writeAudit(actor, 'rma.pickup.scheduled', 'rma_pickup', savedPickup.id, {
      return_id: ret.id,
      scheduled_at: scheduledAt.toISOString(),
    });
    this.emit(actor.organization_id, 'rma.pickup.scheduled', { id: savedPickup.id, return_id: ret.id });
    return { return: savedReturn, pickup: savedPickup };
  }

  async transitionPickup(actor: Actor, id: string, status: string): Promise<RmaPickup> {
    const next = requireEnum(status, 'status', Object.keys(PICKUP_TRANSITIONS) as any);
    const { saved, updatedReturn } = await this.dataSource.transaction(async (manager) => {
      const pickupRepo = manager.getRepository(RmaPickup);
      const returnRepo = manager.getRepository(RmaReturn);
      const pickupOptions: any = { where: { id, organization_id: actor.organization_id } };
      if (this.dataSource.options?.type === 'postgres') {
        pickupOptions.lock = { mode: 'pessimistic_write' };
      }
      const pickup = (await pickupRepo.findOne(pickupOptions)) as RmaPickup | null;
      if (!pickup) throw new NotFoundException('Pickup not found');
      if (!PICKUP_TRANSITIONS[pickup.status]?.includes(next)) {
        throw new ConflictException(`Cannot move pickup from ${pickup.status} to ${next}`);
      }

      let updatedReturn: RmaReturn | null = null;
      if (next === 'picked_up') {
        const returnOptions: any = {
          where: { id: pickup.return_id, organization_id: actor.organization_id },
        };
        if (this.dataSource.options?.type === 'postgres') {
          returnOptions.lock = { mode: 'pessimistic_write' };
        }
        const ret = (await returnRepo.findOne(returnOptions)) as RmaReturn | null;
        if (!ret) throw new NotFoundException('Return not found');
        if (ret.status !== 'pickup_scheduled') {
          throw new ConflictException('The return is no longer waiting for pickup');
        }
        ret.status = 'in_transit';
        updatedReturn = (await returnRepo.save(ret)) as RmaReturn;
      }

      pickup.status = next;
      if (next === 'picked_up') pickup.picked_up_at = new Date();
      const saved = (await pickupRepo.save(pickup)) as RmaPickup;
      return { saved, updatedReturn };
    });

    if (updatedReturn) {
      this.emit(actor.organization_id, 'rma.return.in_transit', { id: updatedReturn.id });
    }

    await this.writeAudit(actor, 'rma.pickup.transitioned', 'rma_pickup', saved.id, {
      status: next,
      return_id: saved.return_id,
    });
    this.emit(actor.organization_id, 'rma.pickup.transitioned', { id: saved.id, status: next });
    return saved;
  }

  async receiveReturn(actor: Actor, id: string, body: any): Promise<RmaReturn> {
    const ret = await this.getReturn(actor.organization_id, id);
    if (!['in_transit', 'pickup_scheduled'].includes(ret.status)) {
      throw new ConflictException('Only an in-transit return can be received');
    }
    ret.status = 'received';
    ret.received_at = new Date();
    ret.received_by = actor.id || actor.user_id || null;
    const saved = await this.returns.save(ret);
    await this.writeAudit(actor, 'rma.return.received', 'rma_return', saved.id, {});
    this.emit(actor.organization_id, 'rma.return.received', { id: saved.id });
    return saved;
  }

  async inspectReturn(actor: Actor, id: string, body: any): Promise<{ return: RmaReturn; inspection: RmaInspection }> {
    requireFields(body, ['result', 'findings']);
    const result = requireEnum(body.result, 'result', ['pass', 'fail', 'partial', 'repaired', 'scrapped', 'returned_to_stock'] as const);

    const resultRecord = await this.dataSource.transaction(async (manager) => {
      const returnRepo = manager.getRepository(RmaReturn);
      const inspectionRepo = manager.getRepository(RmaInspection);
      const returnOptions: any = { where: { id, organization_id: actor.organization_id } };
      if (this.dataSource.options?.type === 'postgres') {
        returnOptions.lock = { mode: 'pessimistic_write' };
      }
      const ret = (await returnRepo.findOne(returnOptions)) as RmaReturn | null;
      if (!ret) throw new NotFoundException('Return not found');
      if (ret.status !== 'received') {
        throw new ConflictException('Only a received return can be inspected');
      }

      const inspection = inspectionRepo.create({
        organization_id: actor.organization_id,
        return_id: ret.id,
        result,
        findings: requireString(body.findings, 'findings', { required: true, max: 2000 }),
        recommended_action: requireString(body.recommended_action ?? '', 'recommended_action', { max: 1000 }),
        estimated_repair_cost: this.round2(requireNumber(body.estimated_repair_cost ?? 0, 'estimated_repair_cost', { min: 0 })),
        requires_repair: Boolean(body.requires_repair),
        can_restock: Boolean(body.can_restock),
        inspected_by: actor.id || actor.user_id || null,
        inspected_at: new Date(),
      });
      const savedInspection = (await inspectionRepo.save(inspection)) as RmaInspection;
      ret.status = 'inspected';
      ret.inspected_at = new Date();
      ret.inspected_by = actor.id || actor.user_id || null;
      const savedReturn = (await returnRepo.save(ret)) as RmaReturn;
      return { return: savedReturn, inspection: savedInspection };
    });

    await this.writeAudit(actor, 'rma.return.inspected', 'rma_inspection', resultRecord.inspection.id, {
      return_id: resultRecord.return.id,
      result,
      can_restock: resultRecord.inspection.can_restock,
    });
    this.emit(actor.organization_id, 'rma.return.inspected', { id: resultRecord.return.id, result });
    return resultRecord;
  }

  async processRefund(actor: Actor, id: string, body: any): Promise<{ return: RmaReturn; refund: RmaRefund }> {
    requireFields(body, ['amount']);
    const amount = this.round2(requireNumber(body.amount, 'amount', { required: true, min: 0.01 }));
    const method = requireEnum(
      body.method ?? body.refund_method ?? 'original_payment',
      'method',
      REFUND_METHOD,
    );
    const transactionId = requireString(body.transaction_id ?? '', 'transaction_id', { max: 100 });

    const result = await this.dataSource.transaction(async (manager) => {
      const returnRepo = manager.getRepository(RmaReturn);
      const refundRepo = manager.getRepository(RmaRefund);
      const findOptions: any = {
        where: { id, organization_id: actor.organization_id },
      };
      if (this.dataSource.options?.type === 'postgres') {
        findOptions.lock = { mode: 'pessimistic_write' };
      }
      const ret = (await returnRepo.findOne(findOptions)) as RmaReturn | null;
      if (!ret) throw new NotFoundException('Return not found');
      if (!['inspected', 'replaced', 'restocked'].includes(ret.status)) {
        throw new ConflictException('Only an inspected/replaced/restocked return can be refunded');
      }

      const alreadyRefunded = this.round2(Number(ret.refund_amount) || 0);
      const remaining = this.round2(Math.max(0, Number(ret.total_amount) - alreadyRefunded));
      if (amount > remaining) {
        throw new BadRequestException(`Refund amount cannot exceed the remaining balance of ${remaining}`);
      }
      const pending = await refundRepo.findOne({
        where: { organization_id: actor.organization_id, return_id: id, status: 'processing' },
      });
      if (pending) throw new ConflictException('A refund is already being processed for this return');

      const refund = refundRepo.create({
        organization_id: actor.organization_id,
        return_id: ret.id,
        refund_number: await this.nextNumber('RFD', actor.organization_id, refundRepo, 'refund_number'),
        amount,
        method,
        status: 'completed',
        transaction_id: transactionId,
        processed_at: new Date(),
        processed_by: actor.id || actor.user_id || null,
      });
      const savedRefund = (await refundRepo.save(refund)) as RmaRefund;

      ret.refund_amount = this.round2(alreadyRefunded + amount);
      if (ret.refund_amount >= this.round2(Number(ret.total_amount))) {
        ret.status = 'refunded';
        ret.refunded_at = new Date();
      }
      const savedReturn = (await returnRepo.save(ret)) as RmaReturn;
      return { return: savedReturn, refund: savedRefund };
    });

    await this.writeAudit(actor, 'rma.refund.processed', 'rma_refund', result.refund.id, {
      return_id: result.return.id,
      amount: result.refund.amount,
      method: result.refund.method,
    });
    this.emit(actor.organization_id, 'rma.refund.processed', {
      id: result.refund.id,
      return_id: result.return.id,
      amount,
    });
    return result;
  }

  async restockReturn(actor: Actor, id: string, body: any): Promise<RmaReturn> {
    const { saved, lineCount } = await this.dataSource.transaction(async (manager) => {
      const returnRepo = manager.getRepository(RmaReturn);
      const lineRepo = manager.getRepository(RmaReturnLine);
      const ret = (await returnRepo.findOne({
        where: { id, organization_id: actor.organization_id },
      })) as RmaReturn | null;
      if (!ret) throw new NotFoundException('Return not found');
      if (!['inspected', 'replaced'].includes(ret.status)) {
        throw new ConflictException('Only an inspected/replaced return can be restocked');
      }
      const lines = await lineRepo.find({ where: { organization_id: actor.organization_id, return_id: id } });
      const restockable = lines.filter((line) => !line.restocked);
      if (restockable.length === 0) throw new BadRequestException('No line items available for restocking');
      for (const line of restockable) {
        line.restocked = true;
        await lineRepo.save(line);
      }
      ret.status = 'restocked';
      return {
        saved: (await returnRepo.save(ret)) as RmaReturn,
        lineCount: restockable.length,
      };
    });
    await this.writeAudit(actor, 'rma.return.restocked', 'rma_return', saved.id, { lines: lineCount });
    this.emit(actor.organization_id, 'rma.return.restocked', { id: saved.id });
    return saved;
  }

  async closeReturn(actor: Actor, id: string): Promise<RmaReturn> {
    const ret = await this.getReturn(actor.organization_id, id);
    if (!['refunded', 'replaced', 'restocked', 'rejected'].includes(ret.status)) {
      throw new ConflictException('Return must be in a terminal state before closing');
    }
    ret.status = 'closed';
    ret.closed_at = new Date();
    const saved = await this.returns.save(ret);
    await this.writeAudit(actor, 'rma.return.closed', 'rma_return', saved.id, {});
    this.emit(actor.organization_id, 'rma.return.closed', { id: saved.id });
    return saved;
  }

  async getSummary(orgId: string): Promise<Record<string, unknown>> {
    const all = await this.returns.find({ where: { organization_id: orgId } });
    const byStatus = all.reduce<Record<string, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});
    const totalAmount = all.reduce((sum, r) => sum + Number(r.total_amount), 0);
    const refundedAmount = all.reduce((sum, r) => sum + Number(r.refund_amount), 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 86_400_000);
    return {
      total_returns: all.length,
      by_status: byStatus,
      total_amount: this.round2(totalAmount),
      refunded_amount: this.round2(refundedAmount),
      pending_approvals: all.filter((r) => r.status === 'requested').length,
      in_transit: all.filter((r) => r.status === 'in_transit').length,
      received_today: all.filter((r) => r.received_at && r.received_at >= today && r.received_at < tomorrow).length,
      refunded_today: all.filter((r) => r.refunded_at && r.refunded_at >= today && r.refunded_at < tomorrow).length,
    };
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private providedUuid(value: unknown, field: string): boolean {
    if (value === undefined || value === null || value === '') return false;
    try {
      optionalUuid(value, field);
      return true;
    } catch {
      return false;
    }
  }
}
