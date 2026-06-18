import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  Warehouse,
  InventoryItem,
  InventoryMovement,
  InventoryAdjustment,
  InventoryLot,
} from './entities';

export interface CreateWarehouseDto {
  organization_id: string;
  name: string;
  code: string;
  description?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
  latitude?: number;
  longitude?: number;
  warehouse_type?: string;
  capacity?: any;
}

export interface StockMovementDto {
  item_id: string;
  warehouse_id: string;
  movement_type: string;
  quantity: number;
  reference?: string;
  reference_type?: string;
  notes?: string;
  performed_by?: string;
  source_warehouse_id?: string;
  destination_warehouse_id?: string;
}

export interface StockAdjustmentDto {
  warehouse_id: string;
  adjustments: { item_id: string; quantity_change: number; reason: string }[];
  reason: string;
  adjustment_type: string;
  performed_by?: string;
  notes?: string;
}

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(InventoryItem)
    private readonly itemRepo: Repository<InventoryItem>,
    @InjectRepository(InventoryMovement)
    private readonly movementRepo: Repository<InventoryMovement>,
    @InjectRepository(InventoryAdjustment)
    private readonly adjustmentRepo: Repository<InventoryAdjustment>,
    @InjectRepository(InventoryLot)
    private readonly lotRepo: Repository<InventoryLot>,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  // ============================================================
  // Warehouse Operations
  // ============================================================

  async createWarehouse(
    data: CreateWarehouseDto,
    actorId?: string,
  ): Promise<Warehouse> {
    const existing = await this.warehouseRepo.findOne({
      where: { organization_id: data.organization_id, code: data.code },
    });
    if (existing) throw new ConflictException('Warehouse code already exists');

    const warehouse = this.warehouseRepo.create(data);
    const saved = await this.warehouseRepo.save(warehouse);

    if (actorId) {
      await this.auditService.log({
        organization_id: data.organization_id,
        actor_user_id: actorId,
        action: 'warehouse.create',
        resource_type: 'warehouse',
        resource_id: saved.id,
        metadata: { name: data.name },
      });
    }

    return saved;
  }

  async getWarehouse(id: string): Promise<Warehouse> {
    const warehouse = await this.warehouseRepo.findOne({
      where: { id },
      relations: ['organization'],
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  async getWarehouses(orgId: string): Promise<Warehouse[]> {
    return this.warehouseRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async updateWarehouse(
    id: string,
    data: Partial<Warehouse>,
    actorId?: string,
  ): Promise<Warehouse> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    Object.assign(warehouse, data);
    warehouse.updated_at = new Date();
    const saved = await this.warehouseRepo.save(warehouse);

    if (actorId && warehouse.organization_id) {
      await this.auditService.log({
        organization_id: warehouse.organization_id,
        actor_user_id: actorId,
        action: 'warehouse.update',
        resource_type: 'warehouse',
        resource_id: id,
      });
    }

    return saved;
  }

  async deleteWarehouse(id: string, actorId?: string): Promise<void> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    warehouse.status = 'inactive';
    warehouse.updated_at = new Date();
    await this.warehouseRepo.save(warehouse);

    if (actorId && warehouse.organization_id) {
      await this.auditService.log({
        organization_id: warehouse.organization_id,
        actor_user_id: actorId,
        action: 'warehouse.delete',
        resource_type: 'warehouse',
        resource_id: id,
      });
    }
  }

  // ============================================================
  // Warehouse Stock Summary
  // ============================================================

  async getWarehouseStockSummary(warehouseId: string): Promise<{
    warehouse: Warehouse;
    total_items: number;
    total_quantity_on_hand: number;
    total_quantity_reserved: number;
    total_quantity_available: number;
    total_value: number;
    low_stock_count: number;
    out_of_stock_count: number;
    in_stock_count: number;
    status_breakdown: Record<string, number>;
  }> {
    const warehouse = await this.getWarehouse(warehouseId);
    const items = await this.itemRepo.find({
      where: { warehouse_id: warehouseId, is_active: true },
    });

    let total_quantity_on_hand = 0;
    let total_quantity_reserved = 0;
    let total_quantity_available = 0;
    let total_value = 0;
    let low_stock_count = 0;
    let out_of_stock_count = 0;
    let in_stock_count = 0;
    const status_breakdown: Record<string, number> = {};

    for (const item of items) {
      const qoh = parseFloat(String(item.quantity_on_hand)) || 0;
      const qr = parseFloat(String(item.quantity_reserved)) || 0;
      const qa = parseFloat(String(item.quantity_available)) || 0;
      const cost = parseFloat(String(item.average_cost || item.unit_cost)) || 0;

      total_quantity_on_hand += qoh;
      total_quantity_reserved += qr;
      total_quantity_available += qa;
      total_value += qoh * cost;

      status_breakdown[item.status] = (status_breakdown[item.status] || 0) + 1;

      if (item.status === 'low_stock') low_stock_count++;
      else if (item.status === 'out_of_stock') out_of_stock_count++;
      else if (item.status === 'in_stock') in_stock_count++;
    }

    return {
      warehouse,
      total_items: items.length,
      total_quantity_on_hand,
      total_quantity_reserved,
      total_quantity_available,
      total_value,
      low_stock_count,
      out_of_stock_count,
      in_stock_count,
      status_breakdown,
    };
  }

  // ============================================================
  // Inventory Item Operations
  // ============================================================

  async addInventoryItem(
    data: {
      warehouse_id: string;
      product_id?: string;
      sku: string;
      name: string;
      description?: string;
      quantity_on_hand?: number;
      unit_cost?: number;
      selling_price?: number;
      location_zone?: string;
      location_aisle?: string;
      location_bin?: string;
      location_shelf?: string;
      unit_of_measure?: string;
      reorder_point?: number;
      reorder_quantity?: number;
      batch_info?: any;
    },
    actorId?: string,
  ): Promise<InventoryItem> {
    const item = this.itemRepo.create({
      ...data,
      quantity_on_hand: data.quantity_on_hand || 0,
      quantity_reserved: 0,
      quantity_available: data.quantity_on_hand || 0,
      quantity_on_order: 0,
      quantity_damaged: 0,
      status: 'in_stock',
    });
    const saved = await this.itemRepo.save(item);

    const warehouse = await this.warehouseRepo.findOne({
      where: { id: data.warehouse_id },
    });
    if (actorId && warehouse) {
      await this.auditService.log({
        organization_id: warehouse.organization_id,
        actor_user_id: actorId,
        action: 'inventory_item.create',
        resource_type: 'inventory_item',
        resource_id: saved.id,
        metadata: { sku: data.sku, quantity: data.quantity_on_hand },
      });
    }

    return saved;
  }

  async getInventoryItems(
    warehouseId: string,
    filters?: {
      sku?: string;
      status?: string;
      product_id?: string;
      low_stock?: boolean;
    },
  ): Promise<InventoryItem[]> {
    const where: any = { warehouse_id: warehouseId, is_active: true };

    if (filters?.sku) where.sku = filters.sku;
    if (filters?.status) where.status = filters.status;
    if (filters?.product_id) where.product_id = filters.product_id;

    return this.itemRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async getInventoryItemById(id: string): Promise<InventoryItem> {
    const item = await this.itemRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Inventory item not found');
    return item;
  }

  async updateInventoryItem(
    id: string,
    data: Partial<InventoryItem>,
  ): Promise<InventoryItem> {
    const item = await this.itemRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Inventory item not found');

    Object.assign(item, data);
    item.updated_at = new Date();
    return this.itemRepo.save(item);
  }

  async deleteInventoryItem(id: string): Promise<void> {
    const item = await this.itemRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Inventory item not found');

    item.is_active = false;
    item.updated_at = new Date();
    await this.itemRepo.save(item);
  }

  // ============================================================
  // Stock Movements
  // ============================================================

  async recordStockMovement(
    data: StockMovementDto,
    actorId?: string,
  ): Promise<InventoryMovement> {
    return await this.dataSource.transaction(async (manager) => {
      const movementRepo = manager.getRepository(InventoryMovement);
      const warehouseRepo = manager.getRepository(Warehouse);

      const movement = movementRepo.create({
        ...data,
        status: 'completed',
      });
      const saved = await movementRepo.save(movement);

      await this.processStockMovementTransactional(saved, manager);

      const warehouse = await warehouseRepo.findOne({
        where: { id: data.warehouse_id },
      });
      if (actorId && warehouse) {
        await this.auditService.log({
          organization_id: warehouse.organization_id,
          actor_user_id: actorId,
          action: 'stock_movement.create',
          resource_type: 'inventory_movement',
          resource_id: saved.id,
          metadata: { type: data.movement_type, quantity: data.quantity },
        });
      }

      return saved;
    });
  }

  async getStockMovements(filters?: {
    warehouse_id?: string;
    item_id?: string;
    movement_type?: string;
    reference?: string;
    start_date?: Date;
    end_date?: Date;
  }): Promise<InventoryMovement[]> {
    const where: any = {};

    if (filters?.warehouse_id) where.warehouse_id = filters.warehouse_id;
    if (filters?.item_id) where.item_id = filters.item_id;
    if (filters?.movement_type) where.movement_type = filters.movement_type;
    if (filters?.reference) where.reference = filters.reference;
    if (filters?.start_date && filters?.end_date) {
      where.created_at = Between(filters.start_date, filters.end_date);
    }

    return this.movementRepo.find({ where, order: { created_at: 'DESC' } });
  }

  // ============================================================
  // Stock Adjustments
  // ============================================================

  async createStockAdjustment(
    data: StockAdjustmentDto,
    actorId?: string,
  ): Promise<InventoryAdjustment> {
    return await this.dataSource.transaction(async (manager) => {
      const adjustmentRepo = manager.getRepository(InventoryAdjustment);
      const itemRepo = manager.getRepository(InventoryItem);
      const warehouseRepo = manager.getRepository(Warehouse);

      const adjustment = adjustmentRepo.create(data);
      const saved = await adjustmentRepo.save(adjustment);

      for (const adj of data.adjustments) {
        const item = await itemRepo.findOne({
          where: { id: adj.item_id, warehouse_id: data.warehouse_id },
        });
        if (item) {
          item.quantity_on_hand =
            (parseFloat(String(item.quantity_on_hand)) || 0) +
            adj.quantity_change;
          if (item.quantity_on_hand < 0) item.quantity_on_hand = 0;
          item.quantity_available =
            item.quantity_on_hand -
            (parseFloat(String(item.quantity_reserved)) || 0);
          item.updated_at = new Date();
          await itemRepo.save(item);
        }
      }

      const warehouse = await warehouseRepo.findOne({
        where: { id: data.warehouse_id },
      });
      if (actorId && warehouse) {
        await this.auditService.log({
          organization_id: warehouse.organization_id,
          actor_user_id: actorId,
          action: 'stock_adjustment.create',
          resource_type: 'inventory_adjustment',
          resource_id: saved.id,
          metadata: {
            reason: data.reason,
            adjustments_count: data.adjustments.length,
          },
        });
      }

      return saved;
    });
  }

  // ============================================================
  // Low Stock Alerts
  // ============================================================

  async getLowStockItems(
    warehouseId?: string,
    orgId?: string,
  ): Promise<InventoryItem[]> {
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .where('item.is_active = true');

    if (warehouseId) {
      qb.andWhere('item.warehouse_id = :whId', { whId: warehouseId });
    } else if (orgId) {
      const warehouses = await this.warehouseRepo.find({
        where: { organization_id: orgId },
      });
      if (warehouses.length === 0) return [];
      qb.andWhere('item.warehouse_id IN (:...whIds)', {
        whIds: warehouses.map((w) => w.id),
      });
    }

    qb.andWhere('item.quantity_available <= item.reorder_point');

    return qb.getMany();
  }

  // ============================================================
  // Stock Valuation
  // ============================================================

  async getStockValuation(warehouseId: string): Promise<{
    total_items: number;
    total_quantity: number;
    total_value: number;
    items: any[];
  }> {
    const items = await this.itemRepo.find({
      where: { warehouse_id: warehouseId, is_active: true },
    });

    const result = {
      total_items: items.length,
      total_quantity: 0,
      total_value: 0,
      items: [] as any[],
    };

    for (const item of items) {
      const qty = parseFloat(String(item.quantity_on_hand)) || 0;
      const cost = parseFloat(String(item.average_cost || item.unit_cost)) || 0;
      const value = qty * cost;
      result.total_quantity += qty;
      result.total_value += value;
      result.items.push({
        sku: item.sku,
        name: item.name,
        quantity: item.quantity_on_hand,
        unit_cost: cost,
        value,
        status: item.status,
      });
    }

    return result;
  }

  // ============================================================
  // Private Helpers
  // ============================================================

  private async processStockMovement(
    movement: InventoryMovement,
  ): Promise<void> {
    await this.processStockMovementTransactional(
      movement,
      this.itemRepo.manager,
    );
  }

  private async processStockMovementTransactional(
    movement: InventoryMovement,
    manager: any,
  ): Promise<void> {
    const itemRepo = manager.getRepository(InventoryItem);
    const item = await itemRepo.findOne({
      where: { id: movement.item_id },
    });
    if (!item) return;

    const qoh = parseFloat(String(item.quantity_on_hand)) || 0;
    const qr = parseFloat(String(item.quantity_reserved)) || 0;

    switch (movement.movement_type) {
      case 'in':
        item.quantity_on_hand = qoh + movement.quantity;
        break;
      case 'out':
        item.quantity_on_hand = Math.max(0, qoh - movement.quantity);
        break;
      case 'transfer':
        item.quantity_on_hand = Math.max(0, qoh - movement.quantity);
        if (movement.destination_warehouse_id) {
          let destItem = await itemRepo.findOne({
            where: {
              warehouse_id: movement.destination_warehouse_id,
              sku: item.sku,
            },
          });
          if (!destItem) {
            destItem = itemRepo.create({
              warehouse_id: movement.destination_warehouse_id,
              sku: item.sku,
              name: item.name,
              description: item.description,
              quantity_on_hand: movement.quantity,
              quantity_available: movement.quantity,
              unit_cost: item.unit_cost,
              average_cost: item.average_cost,
              status: 'in_stock',
              is_active: true,
            });
          } else {
            const dq = parseFloat(String(destItem.quantity_on_hand)) || 0;
            const dqr = parseFloat(String(destItem.quantity_reserved)) || 0;
            destItem.quantity_on_hand = dq + movement.quantity;
            destItem.quantity_available = destItem.quantity_on_hand - dqr;
          }
          await itemRepo.save(destItem);
        }
        break;
      case 'adjustment':
        item.quantity_on_hand = qoh + movement.quantity;
        break;
      case 'return':
        item.quantity_on_hand = qoh + movement.quantity;
        break;
      case 'damage':
        item.quantity_damaged =
          (parseFloat(String(item.quantity_damaged)) || 0) + movement.quantity;
        break;
    }

    item.quantity_available =
      (parseFloat(String(item.quantity_on_hand)) || 0) - qr;

    if (item.quantity_on_hand <= 0) item.status = 'out_of_stock';
    else if (item.quantity_available <= (item.reorder_point || 0))
      item.status = 'low_stock';
    else item.status = 'in_stock';

    item.updated_at = new Date();
    await itemRepo.save(item);
  }

  // ============================================================
  // Lot / Batch Tracking
  // ============================================================

  async createLot(
    orgId: string,
    data: {
      item_id: string;
      batch_number: string;
      lot_number?: string;
      quantity: number;
      manufacturing_date?: string;
      expiry_date?: string;
      supplier_id?: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<any> {
    const item = await this.itemRepo.findOne({ where: { id: data.item_id } });
    if (!item) throw new NotFoundException('Item not found');

    const lot = this.lotRepo.create({
      item_id: data.item_id,
      batch_number: data.batch_number,
      lot_number: data.lot_number || `lot-${Date.now()}`,
      quantity: data.quantity,
      manufacturing_date: data.manufacturing_date
        ? new Date(data.manufacturing_date)
        : null,
      expiry_date: data.expiry_date ? new Date(data.expiry_date) : null,
    });
    const savedLot = await this.lotRepo.save(lot);

    item.quantity_on_hand =
      (parseFloat(String(item.quantity_on_hand)) || 0) + data.quantity;
    item.quantity_available =
      (parseFloat(String(item.quantity_on_hand)) || 0) -
      (parseFloat(String(item.quantity_reserved)) || 0);
    await this.itemRepo.save(item);

    return savedLot;
  }

  async getLots(orgId: string, itemId: string): Promise<InventoryLot[]> {
    return this.lotRepo.find({
      where: { item_id: itemId },
      order: { created_at: 'DESC' },
    });
  }

  async getExpiringLots(orgId: string, daysAhead: number = 30): Promise<any[]> {
    const cutoff = new Date(Date.now() + daysAhead * 86400000);
    const lots = await this.lotRepo
      .createQueryBuilder('lot')
      .leftJoinAndSelect('lot.item', 'item')
      .leftJoinAndSelect('item.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('lot.expiry_date IS NOT NULL')
      .andWhere('lot.expiry_date <= :cutoff', { cutoff })
      .getMany();

    return lots
      .map((lot) => ({
        id: lot.id,
        item_id: lot.item_id,
        batch_number: lot.batch_number,
        lot_number: lot.lot_number,
        quantity: Number(lot.quantity),
        manufacturing_date: lot.manufacturing_date?.toISOString(),
        expiry_date: lot.expiry_date?.toISOString(),
        item_sku: lot.item?.sku,
        item_name: lot.item?.name,
        warehouse_id: lot.item?.warehouse_id,
        status: 'active',
      }))
      .sort(
        (a, b) =>
          new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime(),
      );
  }

  // ============================================================
  // Stock Reservation
  // ============================================================

  async reserveStock(
    orgId: string,
    itemId: string,
    quantity: number,
    reference: string,
    referenceType: string,
    actorId?: string,
  ): Promise<InventoryItem> {
    let retries = 3;
    while (retries > 0) {
      try {
        const item = await this.itemRepo.findOne({ where: { id: itemId } });
        if (!item) throw new NotFoundException('Item not found');
        const available = parseFloat(String(item.quantity_available)) || 0;
        if (available < quantity)
          throw new BadRequestException(
            `Insufficient available stock. Available: ${available}, requested: ${quantity}`,
          );
        item.quantity_reserved =
          (parseFloat(String(item.quantity_reserved)) || 0) + quantity;
        item.quantity_available =
          (parseFloat(String(item.quantity_on_hand)) || 0) -
          item.quantity_reserved;
        if (item.quantity_available <= 0) item.status = 'reserved';

        const savedItem = await this.itemRepo.save(item);

        await this.movementRepo.save(
          this.movementRepo.create({
            item_id: itemId,
            warehouse_id: item.warehouse_id,
            movement_type: 'reservation',
            quantity,
            reference,
            reference_type: referenceType,
            performed_by: actorId,
            status: 'active',
          } as any),
        );
        return savedItem;
      } catch (err: any) {
        if (err.name === 'OptimisticLockVersionMismatchError') {
          retries--;
          if (retries === 0) {
            throw new BadRequestException(
              'Transaction conflict: Please try again.',
            );
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
        } else {
          throw err;
        }
      }
    }
  }

  async releaseReservation(
    orgId: string,
    itemId: string,
    quantity: number,
    reference: string,
    actorId?: string,
  ): Promise<InventoryItem> {
    let retries = 3;
    while (retries > 0) {
      try {
        const item = await this.itemRepo.findOne({ where: { id: itemId } });
        if (!item) throw new NotFoundException('Item not found');
        const reserved = parseFloat(String(item.quantity_reserved)) || 0;
        item.quantity_reserved = Math.max(0, reserved - quantity);
        item.quantity_available =
          (parseFloat(String(item.quantity_on_hand)) || 0) -
          item.quantity_reserved;
        if (item.status === 'reserved' && item.quantity_available > 0)
          item.status = 'in_stock';

        return await this.itemRepo.save(item);
      } catch (err: any) {
        if (err.name === 'OptimisticLockVersionMismatchError') {
          retries--;
          if (retries === 0) {
            throw new BadRequestException(
              'Transaction conflict: Please try again.',
            );
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
        } else {
          throw err;
        }
      }
    }
  }

  // ============================================================
  // Cycle Count
  // ============================================================

  async createCycleCount(
    orgId: string,
    data: {
      warehouse_id: string;
      counts: Array<{ item_id: string; counted_quantity: number }>;
      notes?: string;
    },
    actorId?: string,
  ): Promise<any> {
    return await this.dataSource.transaction(async (manager) => {
      const itemRepo = manager.getRepository(InventoryItem);
      const movementRepo = manager.getRepository(InventoryMovement);

      const adjustments: any[] = [];
      let totalVariance = 0;
      for (const count of data.counts) {
        const item = await itemRepo.findOne({
          where: { id: count.item_id, warehouse_id: data.warehouse_id },
        });
        if (!item) continue;
        const systemQty = parseFloat(String(item.quantity_on_hand)) || 0;
        const variance = count.counted_quantity - systemQty;
        totalVariance += Math.abs(variance);
        if (variance !== 0) {
          item.quantity_on_hand = count.counted_quantity;
          item.quantity_available =
            count.counted_quantity -
            (parseFloat(String(item.quantity_reserved)) || 0);
          await itemRepo.save(item);
          await movementRepo.save(
            movementRepo.create({
              item_id: item.id,
              warehouse_id: data.warehouse_id,
              movement_type: 'adjustment',
              quantity: variance,
              reference: `Cycle count: ${new Date().toISOString().split('T')[0]}`,
              reference_type: 'adjustment',
              performed_by: actorId,
              status: 'completed',
            } as any),
          );
        }
        adjustments.push({
          item_id: item.id,
          sku: item.sku,
          system_qty: systemQty,
          counted_qty: count.counted_quantity,
          variance,
        });
      }
      return {
        warehouse_id: data.warehouse_id,
        total_variance: totalVariance,
        items: adjustments,
        performed_by: actorId,
        performed_at: new Date(),
      };
    });
  }

  // ============================================================
  // Reorder Suggestions
  // ============================================================

  async getReorderSuggestions(orgId: string): Promise<any[]> {
    const items = await this.getLowStockItems(undefined, orgId);
    return items.map((item) => {
      const recommended = Math.max(
        Number(item.reorder_quantity) || 1,
        Number(item.reorder_point) * 2 - Number(item.quantity_on_hand),
      );
      let urgency: 'critical' | 'high' | 'medium' = 'medium';
      if (Number(item.quantity_on_hand) <= 0) urgency = 'critical';
      else if (Number(item.quantity_on_hand) < Number(item.reorder_point) * 0.5)
        urgency = 'high';
      return { item, recommended_quantity: recommended, urgency };
    });
  }

  // ============================================================
  // ABC Analysis
  // ============================================================

  async performAbcAnalysis(orgId: string, daysBack: number = 90): Promise<any> {
    const startDate = new Date(Date.now() - daysBack * 86400000);
    const movements = await this.movementRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('m.created_at >= :start', { start: startDate })
      .andWhere("m.movement_type = 'out'")
      .getMany();
    const usage: Record<
      string,
      {
        item_id: string;
        sku: string;
        name: string;
        total_value: number;
        total_qty: number;
        count: number;
      }
    > = {};
    for (const m of movements) {
      const item = await this.itemRepo.findOne({ where: { id: m.item_id } });
      if (!item) continue;
      const cost = parseFloat(String(item.average_cost || item.unit_cost)) || 0;
      const value = m.quantity * cost;
      if (!usage[m.item_id])
        usage[m.item_id] = {
          item_id: m.item_id,
          sku: item.sku,
          name: item.name,
          total_value: 0,
          total_qty: 0,
          count: 0,
        };
      usage[m.item_id].total_value += value;
      usage[m.item_id].total_qty += m.quantity;
      usage[m.item_id].count += 1;
    }
    const sorted = Object.values(usage).sort(
      (a, b) => b.total_value - a.total_value,
    );
    const totalValue = sorted.reduce((s, i) => s + i.total_value, 0);
    let cumulative = 0;
    const classified = sorted.map((i) => {
      cumulative += i.total_value;
      const pct = totalValue > 0 ? (i.total_value / totalValue) * 100 : 0;
      const cumPct = totalValue > 0 ? (cumulative / totalValue) * 100 : 0;
      let classification: 'A' | 'B' | 'C' = 'C';
      if (cumPct <= 80) classification = 'A';
      else if (cumPct <= 95) classification = 'B';
      return {
        ...i,
        pct: Number(pct.toFixed(2)),
        cumulative_pct: Number(cumPct.toFixed(2)),
        classification,
      };
    });
    const aCount = classified.filter((c) => c.classification === 'A').length;
    const bCount = classified.filter((c) => c.classification === 'B').length;
    const cCount = classified.filter((c) => c.classification === 'C').length;
    return {
      total_value: totalValue,
      total_items: classified.length,
      a_count: aCount,
      b_count: bCount,
      c_count: cCount,
      items: classified,
    };
  }

  // ============================================================
  // Stock Aging Report
  // ============================================================

  async getStockAgingReport(
    orgId: string,
    daysBuckets: number[] = [30, 60, 90, 180],
  ): Promise<any> {
    const items = await this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('item.is_active = true')
      .getMany();
    const buckets: Record<
      string,
      { count: number; value: number; items: any[] }
    > = {};
    for (const d of daysBuckets)
      buckets[`${d}d`] = { count: 0, value: 0, items: [] };
    buckets['older'] = { count: 0, value: 0, items: [] };
    const now = Date.now();
    for (const item of items) {
      const ageDays = item.created_at
        ? Math.floor((now - new Date(item.created_at).getTime()) / 86400000)
        : 0;
      const value =
        Number(item.quantity_on_hand) *
        Number(item.average_cost || item.unit_cost || 0);
      let bucket = 'older';
      for (const d of daysBuckets) {
        if (ageDays <= d) {
          bucket = `${d}d`;
          break;
        }
      }
      buckets[bucket].count += 1;
      buckets[bucket].value += value;
      buckets[bucket].items.push({
        sku: item.sku,
        name: item.name,
        quantity: item.quantity_on_hand,
        value,
        age_days: ageDays,
      });
    }
    return buckets;
  }

  // ============================================================
  // Inventory Turnover
  // ============================================================

  async getInventoryTurnover(
    orgId: string,
    daysBack: number = 365,
  ): Promise<any> {
    const startDate = new Date(Date.now() - daysBack * 86400000);
    const movements = await this.movementRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('m.created_at >= :start', { start: startDate })
      .andWhere("m.movement_type = 'out'")
      .getMany();
    let cogs = 0;
    for (const m of movements) {
      const item = await this.itemRepo.findOne({ where: { id: m.item_id } });
      if (item)
        cogs += m.quantity * Number(item.average_cost || item.unit_cost || 0);
    }
    const valuation = await this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .getMany();
    let avgInventory = 0;
    for (const item of valuation) {
      avgInventory +=
        Number(item.quantity_on_hand) *
        Number(item.average_cost || item.unit_cost || 0);
    }
    const turnover = avgInventory > 0 ? cogs / avgInventory : 0;
    const daysOfStock = turnover > 0 ? Math.round(daysBack / turnover) : 0;
    return {
      cogs,
      avg_inventory_value: avgInventory,
      turnover_ratio: Number(turnover.toFixed(2)),
      days_of_stock: daysOfStock,
      period_days: daysBack,
    };
  }

  // ============================================================
  // Multi-warehouse Transfer (with in-transit tracking)
  // ============================================================

  async createTransferOrder(
    orgId: string,
    data: {
      from_warehouse_id: string;
      to_warehouse_id: string;
      items: Array<{ item_id: string; quantity: number }>;
      expected_arrival?: Date;
      carrier?: string;
      tracking_number?: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<any> {
    const transferId = `TR-${Date.now()}`;
    const movements: InventoryMovement[] = [];
    for (const ti of data.items) {
      const item = await this.itemRepo.findOne({
        where: { id: ti.item_id, warehouse_id: data.from_warehouse_id },
      });
      if (!item)
        throw new NotFoundException(
          `Item ${ti.item_id} not found in source warehouse`,
        );
      if (Number(item.quantity_available) < ti.quantity)
        throw new BadRequestException(`Insufficient stock for ${item.sku}`);
      const movement = this.movementRepo.create({
        item_id: ti.item_id,
        warehouse_id: data.from_warehouse_id,
        movement_type: 'transfer',
        quantity: ti.quantity,
        source_warehouse_id: data.from_warehouse_id,
        destination_warehouse_id: data.to_warehouse_id,
        reference: transferId,
        reference_type: 'transfer_order',
        status: 'in_transit',
        performed_by: actorId,
      } as any);
      const saved = (await this.movementRepo.save(
        movement,
      )) as unknown as InventoryMovement;
      movements.push(saved);
      item.quantity_on_hand =
        (parseFloat(String(item.quantity_on_hand)) || 0) - ti.quantity;
      item.quantity_available =
        item.quantity_on_hand -
        (parseFloat(String(item.quantity_reserved)) || 0);
      item.status = 'in_transit';
      await this.itemRepo.save(item);
    }
    return {
      transfer_id: transferId,
      status: 'in_transit',
      movements,
      from_warehouse_id: data.from_warehouse_id,
      to_warehouse_id: data.to_warehouse_id,
      expected_arrival: data.expected_arrival,
      carrier: data.carrier,
      tracking_number: data.tracking_number,
    };
  }

  async receiveTransferOrder(
    orgId: string,
    transferId: string,
    actorId?: string,
  ): Promise<any> {
    const movements = await this.movementRepo.find({
      where: { reference: transferId, reference_type: 'transfer_order' },
    });
    if (movements.length === 0)
      throw new NotFoundException('Transfer not found');
    const received: any[] = [];
    for (const m of movements) {
      m.status = 'completed';
      await this.movementRepo.save(m);
      const sourceItem = await this.itemRepo.findOne({
        where: { id: m.item_id, warehouse_id: m.warehouse_id },
      });
      if (sourceItem) {
        sourceItem.status =
          sourceItem.quantity_on_hand > 0 ? 'in_stock' : 'out_of_stock';
        await this.itemRepo.save(sourceItem);
      }
      if (m.destination_warehouse_id) {
        let destItem = await this.itemRepo.findOne({
          where: {
            warehouse_id: m.destination_warehouse_id,
            sku: sourceItem?.sku,
          },
        });
        if (!destItem && sourceItem) {
          destItem = this.itemRepo.create({
            warehouse_id: m.destination_warehouse_id,
            sku: sourceItem.sku,
            name: sourceItem.name,
            description: sourceItem.description,
            product_id: sourceItem.product_id,
            quantity_on_hand: m.quantity,
            quantity_available: m.quantity,
            unit_cost: sourceItem.unit_cost,
            average_cost: sourceItem.average_cost,
            status: 'in_stock',
            is_active: true,
          } as any) as unknown as InventoryItem;
        } else if (destItem) {
          destItem.quantity_on_hand =
            (parseFloat(String(destItem.quantity_on_hand)) || 0) +
            Number(m.quantity);
          destItem.quantity_available =
            destItem.quantity_on_hand -
            (parseFloat(String(destItem.quantity_reserved)) || 0);
        }
        if (destItem) await this.itemRepo.save(destItem);
      }
      received.push({
        movement_id: m.id,
        item_id: m.item_id,
        quantity: m.quantity,
      });
    }
    return { transfer_id: transferId, status: 'completed', received };
  }

  // ============================================================
  // Bulk operations
  // ============================================================

  async bulkUpdateItems(
    orgId: string,
    itemIds: string[],
    update: Record<string, any>,
    actorId?: string,
  ): Promise<{ updated: number }> {
    const items = await this.itemRepo.findByIds(itemIds);
    for (const item of items) Object.assign(item, update);
    const saved = await this.itemRepo.save(items);
    return { updated: Array.isArray(saved) ? saved.length : 1 };
  }

  async bulkCreateItems(
    orgId: string,
    warehouseId: string,
    items: any[],
    actorId?: string,
  ): Promise<InventoryItem[]> {
    const created: InventoryItem[] = [];
    for (const data of items) {
      const item = this.itemRepo.create({
        ...data,
        warehouse_id: warehouseId,
        is_active: true,
        status: 'in_stock',
      }) as unknown as InventoryItem;
      const savedArr = await this.itemRepo.save([item]);
      const savedItem = Array.isArray(savedArr) ? savedArr[0] : savedArr;
      created.push(savedItem);
    }
    return created;
  }

  // ============================================================
  // Stock Alerts (Low + Overstock)
  // ============================================================

  async getOverstockItems(
    orgId: string,
    thresholdMultiplier: number = 3,
  ): Promise<InventoryItem[]> {
    const items = await this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('item.is_active = true')
      .andWhere('item.reorder_point > 0')
      .andWhere('item.quantity_on_hand >= item.reorder_point * :mult', {
        mult: thresholdMultiplier,
      })
      .getMany();
    return items;
  }

  async getStockAlerts(
    orgId: string,
  ): Promise<{ low_stock: any[]; overstock: any[]; expiring_lots: any[] }> {
    const [lowStock, overstock, expiringLots] = await Promise.all([
      this.getReorderSuggestions(orgId),
      this.getOverstockItems(orgId),
      this.getExpiringLots(orgId, 30),
    ]);
    return { low_stock: lowStock, overstock, expiring_lots: expiringLots };
  }
}
