import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { InventoryItem, InventoryMovement } from './entities';
import { InventoryReservation, InventoryReservationRelease } from './entities/reservation.entity';
import { MAX_STOCK_QUANTITY, stockQuantity, stockUnits } from '../utils/quantity.util';

/** Manages reference-owned stock without changing historical aggregate balances on upgrade. */
@Injectable()
export class InventoryReservationsService {
  constructor(private readonly db: DataSource) {}

  private units(quantity: number): number {
    const units = stockUnits(quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_STOCK_QUANTITY ||
        !Number.isSafeInteger(units) || Math.abs(quantity - stockQuantity(units)) > 1e-9) {
      throw new BadRequestException('Quantity must be positive with at most four decimal places');
    }
    return units;
  }

  private reference(value: string, max: number): string {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
      throw new BadRequestException('A valid reservation reference and type are required');
    }
    return value.trim();
  }

  private async item(manager: EntityManager, org: string, id: string, lock: boolean) {
    if (!org) throw new NotFoundException('Inventory item not found');
    const qb = manager.getRepository(InventoryItem).createQueryBuilder('item')
      .innerJoin('item.warehouse', 'warehouse')
      .where('item.id = :id AND warehouse.organization_id = :org', { id, org });
    if (lock && manager.connection.options.type === 'postgres') {
      qb.setLock('pessimistic_write', undefined, ['item']);
    }
    const item = await qb.getOne();
    if (!item) throw new NotFoundException('Inventory item not found');
    return item;
  }

  private async allocated(manager: EntityManager, itemId: string): Promise<number> {
    const row = await manager.getRepository(InventoryReservation).createQueryBuilder('r')
      .select('COALESCE(SUM(r.quantity - r.released_quantity), 0)', 'quantity')
      .where('r.item_id = :itemId', { itemId }).getRawOne<{ quantity: string }>();
    return stockUnits(row?.quantity || 0);
  }

  private async balance(manager: EntityManager, item: InventoryItem) {
    const allocated = await this.allocated(manager, item.id);
    const reserved = stockUnits(item.quantity_reserved);
    if (allocated < 0 || allocated > reserved) {
      throw new ConflictException('Reservation ledger exceeds the stock balance. Reconcile the item before continuing.');
    }
    return { reserved, unallocated: reserved - allocated };
  }

  private async saveBalance(manager: EntityManager, item: InventoryItem, reserved: number) {
    const onHand = stockUnits(item.quantity_on_hand);
    if (reserved < 0 || reserved > onHand) throw new ConflictException('Invalid reserved stock balance');
    const available = onHand - reserved;
    item.quantity_reserved = stockQuantity(reserved);
    item.quantity_available = stockQuantity(available);
    item.status = onHand <= 0 ? 'out_of_stock' : available <= 0 ? 'reserved' :
      available <= stockUnits(item.reorder_point || 0) ? 'low_stock' : 'in_stock';
    return manager.getRepository(InventoryItem).save(item);
  }

  private async movement(manager: EntityManager, item: InventoryItem, type: string,
    quantity: number, reference: string, referenceType: string, actor?: string) {
    const repo = manager.getRepository(InventoryMovement);
    await repo.save(repo.create({ item_id: item.id, warehouse_id: item.warehouse_id,
      movement_type: type, quantity, reference, reference_type: referenceType,
      performed_by: actor || null, status: 'completed' }));
  }

  async list(org: string, itemId: string, page = 1) {
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    return this.db.transaction(async manager => {
      const item = await this.item(manager, org, itemId, true);
      const balance = await this.balance(manager, item);
      const [reservations, total] = await manager.getRepository(InventoryReservation).findAndCount({
        where: { item_id: item.id }, order: { created_at: 'DESC', id: 'DESC' },
        skip: (page - 1) * 25, take: 25,
      });
      return { reservations, total, page, unallocated_quantity: stockQuantity(balance.unallocated) };
    });
  }

  async releases(org: string, itemId: string, reservationId: string, page = 1) {
    await this.item(this.db.manager, org, itemId, false);
    const reservation = await this.db.getRepository(InventoryReservation)
      .findOne({ where: { id: reservationId, item_id: itemId } });
    if (!reservation) throw new NotFoundException('Reservation not found');
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    const [releases, total] = await this.db.getRepository(InventoryReservationRelease).findAndCount({
      where: { reservation_id: reservation.id }, order: { created_at: 'DESC', id: 'DESC' },
      skip: (page - 1) * 25, take: 25,
    });
    return { releases, total, page };
  }

  async reserve(org: string, itemId: string, quantity: number, reference: string,
    referenceType: string, actor?: string, legacy = false) {
    const qty = this.units(quantity);
    reference = this.reference(reference, 200);
    referenceType = this.reference(referenceType, 50);
    return this.db.transaction(async (manager) => {
      const item = await this.item(manager, org, itemId, true);
      const repo = manager.getRepository(InventoryReservation);
      const existing = await repo.findOne({ where: { item_id: itemId, reference, reference_type: referenceType } });
      if (existing) {
        if (stockUnits(existing.quantity) !== qty || existing.origin !== (legacy ? 'legacy' : 'managed')) {
          throw new ConflictException('Reservation reference was already used with different details');
        }
        return item;
      }
      const balance = await this.balance(manager, item);
      if (legacy) {
        if (qty > balance.unallocated) throw new ConflictException('Quantity exceeds unallocated legacy reservations');
      } else {
        if (!item.is_active || qty > stockUnits(item.quantity_on_hand) - balance.reserved) {
          throw new BadRequestException('Insufficient available stock');
        }
      }
      await repo.save(repo.create({ item_id: itemId, reference, reference_type: referenceType,
        quantity: stockQuantity(qty), released_quantity: 0, origin: legacy ? 'legacy' : 'managed',
        created_by: actor || null }));
      const saved = legacy ? item : await this.saveBalance(manager, item, balance.reserved + qty);
      await this.movement(manager, item, legacy ? 'reservation_claim' : 'reservation',
        stockQuantity(qty), reference, referenceType, actor);
      return saved;
    });
  }

  async release(org: string, itemId: string, quantity: number, reference: string,
    actor?: string, referenceType?: string, requestId?: string) {
    const qty = this.units(quantity);
    reference = this.reference(reference, 200);
    if (referenceType) referenceType = this.reference(referenceType, 50);
    if (requestId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
      throw new BadRequestException('Invalid release request ID');
    }
    const id = requestId || randomUUID();
    return this.db.transaction(async (manager) => {
      const item = await this.item(manager, org, itemId, true);
      const matches = await manager.getRepository(InventoryReservation).find({
        where: { item_id: itemId, reference, ...(referenceType ? { reference_type: referenceType } : {}) },
      });
      if (!matches.length) throw new NotFoundException('Reservation not found. Claim legacy stock before releasing it.');
      if (matches.length !== 1) throw new ConflictException('Specify the reservation reference type');
      const reservation = matches[0];
      const releases = manager.getRepository(InventoryReservationRelease);
      const prior = await releases.findOne({ where: { reservation_id: reservation.id, request_id: id } });
      if (prior) {
        if (stockUnits(prior.quantity) !== qty) throw new ConflictException('Release request ID was used with a different quantity');
        return item;
      }
      const balance = await this.balance(manager, item);
      const remaining = stockUnits(reservation.quantity) - stockUnits(reservation.released_quantity);
      if (qty > remaining || qty > balance.reserved) throw new ConflictException('Release exceeds the remaining reservation');
      reservation.released_quantity = stockQuantity(stockUnits(reservation.released_quantity) + qty);
      await manager.getRepository(InventoryReservation).save(reservation);
      await releases.save(releases.create({ reservation_id: reservation.id, request_id: id,
        quantity: stockQuantity(qty), created_by: actor || null }));
      const saved = await this.saveBalance(manager, item, balance.reserved - qty);
      await this.movement(manager, item, 'reservation_release', stockQuantity(qty),
        reference, reservation.reference_type, actor);
      return saved;
    });
  }
}
