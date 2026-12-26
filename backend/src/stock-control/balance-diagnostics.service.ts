import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../inventory/entities';
import { stockQuantity, stockUnits } from '../utils/quantity.util';
import { OPEN_INBOUND_STATUSES } from '../inbound/entities/inbound.entity';

@Injectable()
export class BalanceDiagnosticsService {
  constructor(private readonly db: DataSource) {}

  async list(actor: { organization_id?: string }, page = 1) {
    if (!actor.organization_id) throw new ForbiddenException('A workspace is required');
    const org = actor.organization_id;
    const incoming = `(SELECT COALESCE(SUM(p.expected_quantity - p.accepted_quantity), 0)
      FROM inventory_inbound_plans p WHERE p.item_id = item.id
      AND p.organization_id = :orgText AND p.status IN (:...open))`;
    const qb = this.db.getRepository(InventoryItem).createQueryBuilder('item')
      .innerJoin('item.warehouse', 'warehouse')
      .where('warehouse.organization_id = :org', { org, orgText: String(org), open: OPEN_INBOUND_STATUSES })
      .andWhere(`(ROUND(item.quantity_on_hand - item.quantity_reserved - item.quantity_available, 4) <> 0
        OR ROUND(item.quantity_on_hand - item.quantity_reserved, 4) < 0
        OR ROUND(item.quantity_on_order - ${incoming}, 4) < 0)`)
      .select('item.id', 'id')
      .addSelect('item.sku', 'sku')
      .addSelect('item.name', 'name')
      .addSelect('item.warehouse_id', 'warehouse_id')
      .addSelect('warehouse.name', 'warehouse_name')
      .addSelect('item.unit_of_measure', 'unit')
      .addSelect('item.quantity_on_hand', 'on_hand')
      .addSelect('item.quantity_reserved', 'reserved')
      .addSelect('item.quantity_available', 'available')
      .addSelect('item.quantity_on_order', 'on_order')
      .addSelect(incoming, 'tracked_incoming');
    const total = await qb.getCount();
    const rows = await qb.orderBy('item.sku', 'ASC').addOrderBy('item.id', 'ASC')
      .offset((page - 1) * 25).limit(25).getRawMany();
    const items = rows.map(row => {
      const available = stockUnits(row.on_hand) - stockUnits(row.reserved);
      const gap = stockUnits(row.on_order) - stockUnits(row.tracked_incoming);
      const issues: string[] = [];
      if (available !== stockUnits(row.available)) issues.push('available_mismatch');
      if (available < 0) issues.push('over_reserved');
      if (gap < 0) issues.push('incoming_underfunded');
      return { ...row, on_hand: Number(row.on_hand), reserved: Number(row.reserved),
        available: Number(row.available), on_order: Number(row.on_order),
        tracked_incoming: Number(row.tracked_incoming), incoming_gap: stockQuantity(gap), issues };
    });
    return { items, total, page, pages: Math.ceil(total / 25), evaluated_at: new Date().toISOString() };
  }
}
