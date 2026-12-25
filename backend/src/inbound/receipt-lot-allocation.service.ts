import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { InboundEvent, InboundPlan, InboundReceipt } from './entities/inbound.entity';
import { ACTIVE_RETURN_STATUSES, InboundReturn } from './entities/inbound-return.entity';
import { ReceiptLotAllocation } from './entities/receipt-lot-allocation.entity';
import { InventoryItem, InventoryLot } from '../inventory/entities';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { requireString, requireUuid } from '../utils/validation.util';
import { isUniqueViolation } from '../utils/db-error.util';
import { stockUnits } from '../utils/quantity.util';

type Actor = { id: string; organization_id: string; first_name?: string; last_name?: string };
type AllocationInput = {
  client_request_id: string; lot_number: string; batch_number?: string;
  manufacturing_date?: string; expiry_date?: string; reason: string; physical_stock_confirmed: boolean;
};

@Injectable()
export class ReceiptLotAllocationService {
  constructor(private readonly db: DataSource) {}

  private async context(manager: EntityManager, actor: Actor, receiptId: string) {
    if (!actor?.organization_id || !actor.id) throw new BadRequestException('Workspace and actor required');
    const receiptQuery = manager.getRepository(InboundReceipt).createQueryBuilder('r')
      .where('r.id = :id AND r.organization_id = :org', { id: receiptId, org: actor.organization_id });
    if (this.db.options.type === 'postgres') receiptQuery.setLock('pessimistic_write');
    const receipt = await receiptQuery.getOne();
    if (!receipt) throw new NotFoundException('Receipt not found');
    const plan = await manager.getRepository(InboundPlan).findOneBy({ id: receipt.plan_id, organization_id: actor.organization_id });
    if (!plan) throw new NotFoundException('Incoming plan not found');
    const itemQuery = manager.getRepository(InventoryItem).createQueryBuilder('i')
      .where('i.id = :id AND i.warehouse_id = :warehouse', { id: plan.item_id, warehouse: plan.warehouse_id });
    if (this.db.options.type === 'postgres') itemQuery.setLock('pessimistic_write');
    const item = await itemQuery.getOne();
    if (!item?.is_active) throw new ConflictException('Active inventory item required');
    return { receipt, plan, item };
  }

  private async activeReturns(manager: EntityManager, org: string, receipt: string) {
    return manager.getRepository(InboundReturn).createQueryBuilder('r')
      .where('r.organization_id = :org AND r.receipt_id = :receipt AND r.status IN (:...statuses)', {
        org, receipt, statuses: ACTIVE_RETURN_STATUSES,
      }).getCount();
  }

  private async event(manager: EntityManager, actor: Actor, plan: InboundPlan, kind: string, message: string, allocation: ReceiptLotAllocation) {
    await manager.getRepository(InboundEvent).save({
      organization_id: actor.organization_id, plan_id: plan.id, actor_id: actor.id,
      actor_name: [actor.first_name, actor.last_name].filter(Boolean).join(' ').slice(0, 200) || 'Workspace member',
      kind, message, metadata: { allocation_id: allocation.id, receipt_id: allocation.receipt_id, lot_id: allocation.lot_id },
    });
    await manager.getRepository(AuditLog).save({
      organization_id: actor.organization_id, actor_user_id: actor.id, action: 'inbound.' + kind,
      resource_type: 'inbound_receipt', resource_id: allocation.receipt_id,
      metadata: { allocation_id: allocation.id, lot_id: allocation.lot_id },
    });
  }

  async history(actor: Actor, receiptId: string) {
    if (!actor?.organization_id || !await this.db.getRepository(InboundReceipt).findOneBy({
      id: receiptId, organization_id: actor.organization_id,
    })) throw new NotFoundException('Receipt not found');
    const allocations = await this.db.getRepository(ReceiptLotAllocation).find({
      where: { organization_id: actor.organization_id, receipt_id: receiptId }, order: { created_at: 'DESC', id: 'DESC' },
    });
    const lots = allocations.length ? await this.db.getRepository(InventoryLot).findBy({ id: In(allocations.map(a => a.lot_id)) }) : [];
    const byId = new Map(lots.map(lot => [lot.id, lot]));
    return allocations.map(a => ({ ...a, lot: byId.get(a.lot_id) || null }));
  }

  async allocate(actor: Actor, receiptId: string, input: AllocationInput) {
    requireUuid(input.client_request_id, 'client_request_id');
    const lotNumber = requireString(input.lot_number, 'lot_number', { required: true, min: 1, max: 100 });
    const reason = requireString(input.reason, 'reason', { required: true, min: 3, max: 2000 });
    const batch = input.batch_number ? requireString(input.batch_number, 'batch_number', { required: true, min: 1, max: 100 }) : null;
    const date = (value: string | undefined, field: string) => {
      if (!value) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value) throw new BadRequestException('Invalid ' + field);
      return value;
    };
    const manufactured = date(input.manufacturing_date, 'manufacturing_date');
    const expiry = date(input.expiry_date, 'expiry_date');
    if (input.physical_stock_confirmed !== true) throw new BadRequestException('Confirm the full receipt is physically present');
    if (manufactured && manufactured > new Date().toISOString().slice(0, 10) || manufactured && expiry && expiry < manufactured) {
      throw new BadRequestException('Invalid lot date order');
    }
    const fingerprint = createHash('sha256').update(JSON.stringify([receiptId, actor.id, lotNumber, batch, manufactured, expiry, reason])).digest('hex');
    return this.db.transaction(async manager => {
      const { receipt, plan, item } = await this.context(manager, actor, receiptId);
      const repo = manager.getRepository(ReceiptLotAllocation);
      const previous = await repo.findOneBy({ organization_id: actor.organization_id, client_request_id: input.client_request_id });
      if (previous) {
        if (previous.request_fingerprint !== fingerprint) throw new ConflictException('Request ID was used for another allocation');
        return previous;
      }
      if (receipt.lot_id || stockUnits(receipt.accepted_quantity) <= 0) throw new ConflictException('Receipt must contain accepted stock without an original lot');
      if (await repo.findOneBy({ organization_id: actor.organization_id, receipt_id: receipt.id, revoked_at: IsNull() })) {
        throw new ConflictException('Receipt already has a lot allocation');
      }
      if (await this.activeReturns(manager, actor.organization_id, receipt.id)) throw new ConflictException('Resolve active receipt returns before allocating a lot');
      const lots = manager.getRepository(InventoryLot);
      if (await lots.findOneBy({ item_id: item.id, lot_number: lotNumber })) throw new ConflictException('Lot number already exists for this item');
      const sum = await lots.createQueryBuilder('l').select('COALESCE(SUM(l.quantity), 0)', 'quantity')
        .addSelect('COALESCE(MIN(l.quantity), 0)', 'minimum')
        .where('l.item_id = :item', { item: item.id }).getRawOne();
      const untracked = stockUnits(item.quantity_on_hand) - stockUnits(item.quantity_reserved) - stockUnits(sum.quantity);
      if (!Number.isSafeInteger(untracked) || Number(sum.minimum) < 0 || untracked < stockUnits(receipt.accepted_quantity)) {
        throw new ConflictException('Insufficient untracked, unreserved stock for the full receipt');
      }
      const lot = await lots.save({ item_id: item.id, lot_number: lotNumber, batch_number: batch,
        quantity: receipt.accepted_quantity, manufacturing_date: manufactured ? new Date(manufactured) : null,
        expiry_date: expiry ? new Date(expiry) : null });
      const allocation = await repo.save(repo.create({
        organization_id: actor.organization_id, receipt_id: receipt.id, lot_id: lot.id,
        client_request_id: input.client_request_id, request_fingerprint: fingerprint,
        quantity: receipt.accepted_quantity, reason, allocated_by: actor.id,
      }));
      await this.event(manager, actor, plan, 'lot_allocated', 'Existing stock assigned to lot ' + lotNumber + '. ' + reason, allocation);
      return allocation;
    }).catch(error => {
      if (isUniqueViolation(error)) throw new ConflictException('Allocation request or receipt was used concurrently');
      throw error;
    });
  }

  async revoke(actor: Actor, receiptId: string, allocationId: string, reason: string) {
    requireUuid(allocationId, 'allocation_id');
    const note = requireString(reason, 'reason', { required: true, min: 3, max: 2000 });
    return this.db.transaction(async manager => {
      const { plan, item } = await this.context(manager, actor, receiptId);
      const repo = manager.getRepository(ReceiptLotAllocation);
      const allocation = await repo.findOneBy({ id: allocationId, organization_id: actor.organization_id, receipt_id: receiptId });
      if (!allocation) throw new NotFoundException('Lot allocation not found');
      if (allocation.revoked_at) return allocation;
      if (await this.activeReturns(manager, actor.organization_id, receiptId)) throw new ConflictException('Resolve active receipt returns before revoking the lot');
      const query = manager.getRepository(InventoryLot).createQueryBuilder('l')
        .where('l.id = :id AND l.item_id = :item', { id: allocation.lot_id, item: item.id });
      if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
      const lot = await query.getOne();
      if (!lot || stockUnits(lot.quantity) !== stockUnits(allocation.quantity)) throw new ConflictException('Allocated lot quantity changed; reconcile stock before revocation');
      allocation.revoked_at = new Date(); allocation.revoked_by = actor.id; allocation.revoke_reason = note;
      await repo.save(allocation);
      await manager.getRepository(InventoryLot).update(lot.id, { quantity: 0 });
      await this.event(manager, actor, plan, 'lot_allocation_revoked', 'Lot allocation revoked. ' + note, allocation);
      return allocation;
    });
  }
}
