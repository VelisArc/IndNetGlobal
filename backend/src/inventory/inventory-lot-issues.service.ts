import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { InventoryItem, InventoryLot, InventoryMovement } from './entities';
import { InventoryLotIssue } from './entities/lot-issue.entity';
import { AuditService } from '../audit/audit.service';
import { requireString, requireUuid } from '../utils/validation.util';
import { MAX_STOCK_QUANTITY, stockQuantity, stockUnits } from '../utils/quantity.util';
import { isUniqueViolation } from '../utils/db-error.util';
import { InboundReceipt } from '../inbound/entities/inbound.entity';
import { InboundReturn } from '../inbound/entities/inbound-return.entity';
import { ReceiptLotAllocation } from '../inbound/entities/receipt-lot-allocation.entity';
import { InventoryReservation } from './entities/reservation.entity';
import { InventoryTransferLot } from './entities/transfer-lot.entity';

type IssueInput = { client_request_id: string; lot_id?: string; reservation_id?: string; quantity: number; reference: string; reason: string };
const DISPOSAL_CATEGORIES = ['expired', 'damaged', 'contaminated', 'recalled', 'other'];
const TRACE_SECTIONS = ['receipts', 'allocations', 'returns', 'issues', 'transfers'] as const;
type TraceSection = typeof TRACE_SECTIONS[number];

@Injectable()
export class InventoryLotIssuesService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private async item(manager: EntityManager, org: string, id: string, lock = true) {
    if (!org) throw new NotFoundException('Inventory item not found');
    const query = manager.getRepository(InventoryItem).createQueryBuilder('i')
      .innerJoin('i.warehouse', 'w').where('i.id = :id AND w.organization_id = :org', { id, org });
    if (lock && this.db.options.type === 'postgres') query.setLock('pessimistic_write', undefined, ['i']);
    const item = await query.getOne();
    if (!item) throw new NotFoundException('Inventory item not found');
    return item;
  }
  private async lot(manager: EntityManager, itemId: string, lotId: string) {
    const query = manager.getRepository(InventoryLot).createQueryBuilder('l')
      .where('l.id = :lotId AND l.item_id = :itemId', { lotId, itemId });
    if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    const lot = await query.getOne();
    if (!lot) throw new NotFoundException('Inventory lot not found');
    return lot;
  }
  private async tracked(manager: EntityManager, id: string) {
    const row = await manager.getRepository(InventoryLot).createQueryBuilder('l')
      .select('COALESCE(SUM(l.quantity), 0)', 'qty').addSelect('COALESCE(MIN(l.quantity), 0)', 'minimum')
      .where('l.item_id = :id', { id }).getRawOne();
    if (Number(row.minimum) < 0) throw new ConflictException('Negative lot balance; reconcile stock first');
    return stockUnits(row.qty);
  }
  private async saveItem(manager: EntityManager, item: InventoryItem, onHand: number) {
    const reserved = stockUnits(item.quantity_reserved);
    if (onHand < reserved || onHand > stockUnits(MAX_STOCK_QUANTITY)) throw new ConflictException('Stock balance would exceed its limits');
    item.quantity_on_hand = stockQuantity(onHand);
    item.quantity_available = stockQuantity(onHand - reserved);
    item.status = onHand <= 0 ? 'out_of_stock' : onHand === reserved ? 'reserved' :
      onHand - reserved <= stockUnits(item.reorder_point || 0) ? 'low_stock' : 'in_stock';
    await manager.getRepository(InventoryItem).save(item);
  }
  private async reservation(manager: EntityManager, itemId: string, id: string) {
    const query = manager.getRepository(InventoryReservation).createQueryBuilder('r')
      .where('r.id = :id AND r.item_id = :itemId', { id, itemId });
    if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    const reservation = await query.getOne();
    if (!reservation) throw new NotFoundException('Reservation not found for this item');
    return reservation;
  }
  private async checkReservationBalance(manager: EntityManager, item: InventoryItem) {
    const row = await manager.getRepository(InventoryReservation).createQueryBuilder('r')
      .select('COALESCE(SUM(r.quantity - r.released_quantity), 0)', 'allocated')
      .where('r.item_id = :id', { id: item.id }).getRawOne();
    if (stockUnits(row.allocated) > stockUnits(item.quantity_reserved)) {
      throw new ConflictException('Reservation ledger exceeds the stock balance; reconcile first');
    }
  }
  private async movement(manager: EntityManager, item: InventoryItem, type: string, quantity: number, reference: string, actor: string) {
    return manager.getRepository(InventoryMovement).save({ item_id: item.id, warehouse_id: item.warehouse_id,
      movement_type: type, quantity: stockQuantity(quantity), reference, reference_type: type === 'out' ? 'lot_issue' : 'lot_issue_reversal',
      performed_by: actor, status: 'completed' });
  }
  private expired(lot: InventoryLot) {
    return !!lot.expiry_date && new Date(lot.expiry_date).toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10);
  }
  private async auditEvent(manager: EntityManager, org: string, actor: string, issue: InventoryLotIssue, action: string) {
    await this.audit.log({ organization_id: org, actor_user_id: actor, action, resource_type: 'inventory_lot_issue',
      resource_id: issue.id, metadata: { item_id: issue.item_id, lot_id: issue.lot_id, quantity: issue.quantity,
        reservation_id: issue.reservation_id || null } }, manager);
  }

  async list(org: string, itemId: string, page = 1) {
    await this.item(this.db.manager, org, itemId, false);
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    const [issues, total] = await this.db.getRepository(InventoryLotIssue).findAndCount({
      where: { item_id: itemId }, order: { created_at: 'DESC', id: 'DESC' }, take: 25, skip: (page - 1) * 25,
    });
    const lotIds = issues.map(i => i.lot_id).filter((id): id is string => !!id);
    const lots = lotIds.length ? await this.db.getRepository(InventoryLot).findBy({ id: In(lotIds) }) : [];
    const byId = new Map(lots.map(l => [l.id, l.lot_number]));
    const reservationIds = issues.map(i => i.reservation_id).filter(Boolean);
    const reservations = reservationIds.length ? await this.db.getRepository(InventoryReservation).findBy({ id: In(reservationIds), item_id: itemId }) : [];
    const refs = new Map(reservations.map(r => [r.id, r.reference]));
    return { items: issues.map(i => ({ ...i, lot_number: i.lot_id ? byId.get(i.lot_id) : null, reservation_reference: refs.get(i.reservation_id) || null })), total, page };
  }

  async fulfillments(org: string, itemId: string, reservationId: string, page = 1) {
    await this.item(this.db.manager, org, itemId, false);
    const reservation = await this.db.getRepository(InventoryReservation).findOneBy({ id: reservationId, item_id: itemId });
    if (!reservation) throw new NotFoundException('Reservation not found');
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    const [items, total] = await this.db.getRepository(InventoryLotIssue).findAndCount({
      where: { item_id: itemId, reservation_id: reservationId }, order: { created_at: 'DESC', id: 'DESC' },
      take: 25, skip: (page - 1) * 25,
    });
    return { items, total, page };
  }

  async tracePage(org: string, itemId: string, lotId: string, section: string, page = 1, limit = 100) {
    if (!TRACE_SECTIONS.includes(section as TraceSection)) throw new BadRequestException('Invalid trace section');
    const selected = section as TraceSection;
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    limit = Math.min(100, Math.max(1, Math.trunc(limit) || 100));
    const trace = await this.trace(org, itemId, lotId, selected, page, limit);
    const counts = { receipts: trace.receipt_count, allocations: trace.allocation_count,
      returns: trace.return_count, issues: trace.issue_count, transfers: trace.transfer_count };
    return { items: trace[selected], total: counts[selected], page, limit };
  }

  async trace(org: string, itemId: string, lotId: string, section?: TraceSection, page = 1, limit = 100) {
    await this.item(this.db.manager, org, itemId, false);
    const lot = await this.db.getRepository(InventoryLot).findOneBy({ id: lotId, item_id: itemId });
    if (!lot) throw new NotFoundException('Inventory lot not found');
    const select = <T>(key: TraceSection, query: () => Promise<[T[], number]>): Promise<[T[], number]> =>
      !section || section === key ? query() : Promise.resolve([[], 0]);
    const paging = { take: limit, skip: (page - 1) * limit };
    const [direct, allocations, returns, issues, transfers] = await Promise.all([
      select('receipts', () => this.db.getRepository(InboundReceipt).findAndCount({ where: { organization_id: org, lot_id: lotId },
        order: { created_at: 'DESC', id: 'DESC' }, ...paging })),
      select('allocations', () => this.db.getRepository(ReceiptLotAllocation).findAndCount({ where: { organization_id: org, lot_id: lotId },
        order: { created_at: 'DESC', id: 'DESC' }, ...paging })),
      select('returns', () => this.db.getRepository(InboundReturn).findAndCount({ where: { organization_id: org, lot_id: lotId },
        order: { created_at: 'DESC', id: 'DESC' }, ...paging })),
      select('issues', () => this.db.getRepository(InventoryLotIssue).findAndCount({ where: { item_id: itemId, lot_id: lotId },
        order: { created_at: 'DESC', id: 'DESC' }, ...paging })),
      select('transfers', () => this.db.getRepository(InventoryTransferLot).createQueryBuilder('t')
        .where('t.source_lot_id = :lot OR t.destination_lot_id = :lot', { lot: lotId })
        .orderBy('t.created_at', 'DESC').addOrderBy('t.movement_id', 'DESC').take(limit).skip(paging.skip).getManyAndCount()),
    ]);
    const transferMovements = transfers[0].length ? await this.db.getRepository(InventoryMovement)
      .findBy({ id: In(transfers[0].map(t => t.movement_id)) }) : [];
    const allocatedReceipts = allocations[0].length ? await this.db.getRepository(InboundReceipt).findBy({
      organization_id: org, id: In(allocations[0].map(a => a.receipt_id)),
    }) : [];
    return { lot, receipts: direct[0].map(r => ({ id: r.id, plan_id: r.plan_id, quantity: r.accepted_quantity,
      delivery_reference: r.delivery_reference, created_at: r.created_at })), receipt_count: direct[1],
      allocations: allocations[0].map(a => ({ id: a.id, receipt_id: a.receipt_id, quantity: a.quantity,
        reason: a.reason, created_at: a.created_at, revoked_at: a.revoked_at,
        delivery_reference: allocatedReceipts.find(r => r.id === a.receipt_id)?.delivery_reference || '' })),
      allocation_count: allocations[1],
      returns: returns[0].map(r => ({ id: r.id, return_number: r.return_number, receipt_id: r.receipt_id,
        quantity: r.returned_quantity, status: r.status, created_at: r.created_at })), return_count: returns[1],
      issues: issues[0].map(i => ({ id: i.id, disposition: i.disposition, disposal_category: i.disposal_category, reference: i.reference, quantity: i.quantity,
        reservation_id: i.reservation_id, created_at: i.created_at, reversed_at: i.reversed_at })), issue_count: issues[1],
      transfers: transfers[0].map(t => ({ movement_id: t.movement_id, quantity: t.quantity, destination_lot_id: t.destination_lot_id,
        reference: transferMovements.find(m => m.id === t.movement_id)?.reference || '',
        status: t.received_at ? 'received' : 'in_transit', created_at: t.created_at })), transfer_count: transfers[1] };
  }

  async dispose(org: string, itemId: string, actor: string, input: IssueInput & { physical_disposal_confirmed: boolean; disposal_category: string }) {
    if (!input || input.physical_disposal_confirmed !== true || input.reservation_id) {
      throw new BadRequestException('Confirm physical disposal of unreserved stock');
    }
    if (!DISPOSAL_CATEGORIES.includes(input.disposal_category)) throw new BadRequestException('Select a disposal category');
    return this.issue(org, itemId, actor, input, 'disposal', input.disposal_category);
  }

  async fulfillUntracked(org: string, itemId: string, reservationId: string, actor: string, input: IssueInput) {
    requireUuid(reservationId, 'reservation_id');
    if (!input || input.lot_id || input.reservation_id) throw new BadRequestException('Provide fulfillment details without a lot or reservation ID');
    return this.issue(org, itemId, actor, { ...input, reservation_id: reservationId }, 'issue', null, true);
  }

  async issue(org: string, itemId: string, actor: string, input: IssueInput, disposition: 'issue' | 'disposal' = 'issue', category: string | null = null, untracked = false) {
    if (!actor) throw new BadRequestException('Actor required');
    if (!input || typeof input !== 'object') throw new BadRequestException('Issue details required');
    requireUuid(input.client_request_id, 'client_request_id');
    if (!untracked) requireUuid(input.lot_id, 'lot_id');
    if (untracked && !input.reservation_id) throw new BadRequestException('A reservation is required for untracked fulfillment');
    if (input.reservation_id) requireUuid(input.reservation_id, 'reservation_id');
    const reference = requireString(input.reference, 'reference', { required: true, min: 1, max: 200 });
    const reason = requireString(input.reason, 'reason', { required: true, min: 3, max: 2000 });
    const qty = stockUnits(input.quantity);
    if (typeof input.quantity !== 'number' || !Number.isSafeInteger(qty) || qty <= 0 ||
        qty > stockUnits(MAX_STOCK_QUANTITY) || Math.abs(input.quantity - stockQuantity(qty)) > 1e-9) {
      throw new BadRequestException('Quantity must be positive with at most four decimal places');
    }
    const fingerprintParts: unknown[] = [actor, input.lot_id || null, qty, reference, reason];
    if (input.reservation_id) fingerprintParts.push(input.reservation_id);
    if (disposition === 'disposal') fingerprintParts.push('disposal', category);
    const fingerprint = createHash('sha256').update(JSON.stringify(fingerprintParts)).digest('hex');
    return this.db.transaction(async manager => {
      const item = await this.item(manager, org, itemId);
      const repo = manager.getRepository(InventoryLotIssue);
      const prior = await repo.findOneBy({ item_id: itemId, client_request_id: input.client_request_id });
      if (prior) {
        if (prior.request_fingerprint !== fingerprint) throw new ConflictException('Request ID was used for a different issue');
        return prior;
      }
      if (!item.is_active && disposition !== 'disposal') throw new ConflictException('Inventory item is inactive');
      const lot = untracked ? null : await this.lot(manager, item.id, input.lot_id!);
      if (lot && disposition === 'issue' && this.expired(lot)) throw new ConflictException('Expired lots cannot be issued');
      if (lot && disposition === 'disposal' && category === 'expired' && !this.expired(lot)) {
        throw new ConflictException('The lot has not expired');
      }
      const onHand = stockUnits(item.quantity_on_hand), reserved = stockUnits(item.quantity_reserved);
      const tracked = await this.tracked(manager, item.id);
      if (tracked > onHand) throw new ConflictException('Tracked lots exceed on-hand stock; reconcile first');
      if (untracked && qty > onHand - tracked) throw new ConflictException('Insufficient stock without a lot record');
      let reservation: InventoryReservation | null = null;
      if (input.reservation_id) {
        await this.checkReservationBalance(manager, item);
        reservation = await this.reservation(manager, itemId, input.reservation_id);
        const remaining = stockUnits(reservation.quantity) - stockUnits(reservation.released_quantity);
        if (qty > remaining || qty > reserved) throw new ConflictException('Issue exceeds the remaining reservation');
      } else if (qty > onHand - reserved) throw new ConflictException('Insufficient unreserved stock');
      if (lot && qty > stockUnits(lot.quantity)) throw new ConflictException('Insufficient stock in this lot');
      if (lot) await manager.getRepository(InventoryLot).update(lot.id, { quantity: stockQuantity(stockUnits(lot.quantity) - qty) });
      if (reservation) {
        reservation.released_quantity = stockQuantity(stockUnits(reservation.released_quantity) + qty);
        await manager.getRepository(InventoryReservation).save(reservation);
        item.quantity_reserved = stockQuantity(reserved - qty);
      }
      await this.saveItem(manager, item, onHand - qty);
      const movement = await this.movement(manager, item, 'out', qty, reference, actor);
      const issue = await repo.save(repo.create({ item_id: item.id, lot_id: lot?.id || null, disposition, disposal_category: category, reservation_id: reservation?.id || null,
        client_request_id: input.client_request_id,
        request_fingerprint: fingerprint, quantity: stockQuantity(qty), reference, reason, movement_id: movement.id, issued_by: actor }));
      await this.auditEvent(manager, org, actor, issue, disposition === 'disposal' ? 'inventory.lot_disposal' : 'inventory.lot_issue');
      return issue;
    }).catch(error => {
      if (isUniqueViolation(error)) throw new ConflictException('Issue request was used concurrently');
      throw error;
    });
  }

  async reverse(org: string, itemId: string, issueId: string, actor: string, reason: string, confirmed: boolean) {
    const note = requireString(reason, 'reason', { required: true, min: 3, max: 2000 });
    if (!actor || confirmed !== true) throw new BadRequestException('Confirm the physical return of the issued stock');
    return this.db.transaction(async manager => {
      const item = await this.item(manager, org, itemId);
      const repo = manager.getRepository(InventoryLotIssue);
      const issue = await repo.findOneBy({ id: issueId, item_id: itemId });
      if (!issue) throw new NotFoundException('Lot issue not found');
      if (issue.disposition === 'disposal') throw new ConflictException('Physical disposals cannot be reversed');
      if (issue.reversed_at) return issue;
      const lot = issue.lot_id ? await this.lot(manager, itemId, issue.lot_id) : null;
      if (!item.is_active || (lot && this.expired(lot))) throw new ConflictException('Reconcile inactive or expired stock before reversing');
      if (await this.tracked(manager, itemId) > stockUnits(item.quantity_on_hand)) {
        throw new ConflictException('Tracked lots exceed on-hand stock; reconcile first');
      }
      const qty = stockUnits(issue.quantity), nextLot = lot ? stockUnits(lot.quantity) + qty : 0;
      if (nextLot > stockUnits(MAX_STOCK_QUANTITY)) throw new ConflictException('Lot exceeds supported capacity');
      if (issue.reservation_id) {
        await this.checkReservationBalance(manager, item);
        const reservation = await this.reservation(manager, itemId, issue.reservation_id);
        const released = stockUnits(reservation.released_quantity);
        if (released < qty) throw new ConflictException('Reservation ledger requires reconciliation');
        reservation.released_quantity = stockQuantity(released - qty);
        await manager.getRepository(InventoryReservation).save(reservation);
        item.quantity_reserved = stockQuantity(stockUnits(item.quantity_reserved) + qty);
      }
      if (lot) await manager.getRepository(InventoryLot).update(lot.id, { quantity: stockQuantity(nextLot) });
      await this.saveItem(manager, item, stockUnits(item.quantity_on_hand) + qty);
      const movement = await this.movement(manager, item, 'in', qty, issue.reference, actor);
      issue.reversed_at = new Date(); issue.reversed_by = actor; issue.reversal_reason = note; issue.reversal_movement_id = movement.id;
      const saved = await repo.save(issue);
      await this.auditEvent(manager, org, actor, saved, 'inventory.lot_issue_reversal');
      return saved;
    });
  }
}
