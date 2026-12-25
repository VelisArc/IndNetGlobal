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
import {
  optionalDate,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { csvFilename, parseCsv, serializeCsv } from '../utils/csv.util';
import { MAX_STOCK_QUANTITY } from '../utils/quantity.util';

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
  // Tenant guards
  // ============================================================

  private async requireWarehouse(
    warehouseId: string,
    orgId?: string,
  ): Promise<Warehouse> {
    const warehouse = await this.warehouseRepo.findOne({
      where: { id: warehouseId },
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    if (orgId && warehouse.organization_id !== orgId) {
      throw new NotFoundException('Warehouse not found');
    }
    return warehouse;
  }

  private async requireItem(
    itemId: string,
    orgId?: string,
  ): Promise<InventoryItem> {
    const item = await this.itemRepo.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Inventory item not found');
    if (orgId) {
      const warehouse = await this.warehouseRepo.findOne({
        where: { id: item.warehouse_id },
      });
      if (!warehouse || warehouse.organization_id !== orgId) {
        throw new NotFoundException('Inventory item not found');
      }
    }
    return item;
  }

  private async orgWarehouseIds(orgId: string): Promise<string[]> {
    const warehouses = await this.warehouseRepo.find({
      where: { organization_id: orgId },
      select: ['id'],
    });
    return warehouses.map((warehouse) => warehouse.id);
  }

  // ============================================================
  // Warehouse Operations
  // ============================================================

  async createWarehouse(
    data: CreateWarehouseDto,
    actorId?: string,
  ): Promise<Warehouse> {
    requireFields(data, ['name', 'code']);
    const name = requireString(data.name, 'name', { min: 1, max: 300 });
    const code = requireString(data.code, 'code', { min: 1, max: 100 });
    const existing = await this.warehouseRepo.findOne({
      where: { organization_id: data.organization_id, code },
    });
    if (existing) throw new ConflictException('Warehouse code already exists');

    const warehouse = this.warehouseRepo.create({ ...data, name, code });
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

  async getWarehouse(id: string, orgId?: string): Promise<Warehouse> {
    await this.requireWarehouse(id, orgId);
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
    orgId?: string,
  ): Promise<Warehouse> {
    const warehouse = await this.requireWarehouse(id, orgId);

    const allowed: Array<keyof Warehouse> = [
      'name',
      'description',
      'address',
      'city',
      'state',
      'country',
      'pin_code',
      'latitude',
      'longitude',
      'warehouse_type',
      'capacity',
      'status',
    ] as any;
    for (const key of allowed) {
      if (data[key] !== undefined) (warehouse as any)[key] = data[key];
    }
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

  async deleteWarehouse(
    id: string,
    actorId?: string,
    orgId?: string,
  ): Promise<void> {
    const warehouse = await this.requireWarehouse(id, orgId);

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

  async getWarehouseStockSummary(
    warehouseId: string,
    orgId?: string,
  ): Promise<{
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
    const warehouse = await this.getWarehouse(warehouseId, orgId);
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
    orgId?: string,
  ): Promise<InventoryItem> {
    requireFields(data, ['warehouse_id', 'sku', 'name']);
    requireUuid(data.warehouse_id, 'warehouse_id');
    const sku = requireString(data.sku, 'sku', { min: 1, max: 100 });
    const name = requireString(data.name, 'name', { min: 1, max: 300 });
    const quantity =
      requireNumber(data.quantity_on_hand, 'quantity_on_hand', { min: 0 }) ?? 0;
    requireNumber(data.unit_cost, 'unit_cost', { min: 0 });
    requireNumber(data.selling_price, 'selling_price', { min: 0 });
    const warehouse = await this.requireWarehouse(data.warehouse_id, orgId);
    const item = this.itemRepo.create({
      ...data,
      sku,
      name,
      quantity_on_hand: quantity,
      quantity_reserved: 0,
      quantity_available: quantity,
      quantity_on_order: 0,
      quantity_damaged: 0,
      status: 'in_stock',
    });
    const saved = await this.itemRepo.save(item);

    if (actorId) {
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
    warehouseId: string | undefined,
    filters:
      | {
          sku?: string;
          status?: string;
          product_id?: string;
          low_stock?: boolean;
        }
      | undefined,
    orgId: string,
  ): Promise<InventoryItem[]> {
    // When no warehouse is supplied, scope to every warehouse owned by the
    // caller's organisation. Passing `warehouse_id: undefined` to TypeORM
    // would silently return items from every tenant.
    let warehouseIds: string[];
    if (warehouseId) {
      await this.requireWarehouse(warehouseId, orgId);
      warehouseIds = [warehouseId];
    } else {
      warehouseIds = await this.orgWarehouseIds(orgId);
      if (warehouseIds.length === 0) return [];
    }

    const where: any = {
      warehouse_id: In(warehouseIds),
      is_active: true,
    };

    if (filters?.sku) where.sku = filters.sku;
    if (filters?.status) where.status = filters.status;
    if (filters?.product_id) where.product_id = filters.product_id;

    return this.itemRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async getInventoryItemById(
    id: string,
    orgId?: string,
  ): Promise<InventoryItem> {
    return this.requireItem(id, orgId);
  }

  async updateInventoryItem(
    id: string,
    data: Partial<InventoryItem>,
    orgId?: string,
  ): Promise<InventoryItem> {
    const item = await this.requireItem(id, orgId);

    const allowed: Array<keyof InventoryItem> = [
      'sku',
      'name',
      'description',
      'unit_cost',
      'selling_price',
      'location_zone',
      'location_aisle',
      'location_bin',
      'location_shelf',
      'unit_of_measure',
      'reorder_point',
      'reorder_quantity',
      'batch_info',
      'status',
    ] as any;
    for (const key of allowed) {
      if (data[key] !== undefined) (item as any)[key] = data[key];
    }
    item.updated_at = new Date();
    return this.itemRepo.save(item);
  }

  async deleteInventoryItem(id: string, orgId?: string): Promise<void> {
    const item = await this.requireItem(id, orgId);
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
    orgId?: string,
  ): Promise<InventoryMovement> {
    const item = await this.requireItem(data.item_id, orgId);

    // Warehouse is optional for clients that only know the item: derive it
    // from the item, but never let a movement target a foreign warehouse.
    const warehouseId = data.warehouse_id || item.warehouse_id;
    await this.requireWarehouse(warehouseId, orgId);
    if (warehouseId !== item.warehouse_id) {
      throw new BadRequestException(
        'Item does not belong to the supplied warehouse',
      );
    }

    const quantity = Number(data.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException('Quantity must be greater than zero');
    }
    const allowedTypes = [
      'in',
      'out',
      'transfer',
      'adjustment',
      'return',
      'damage',
    ];
    if (!allowedTypes.includes(data.movement_type)) {
      throw new BadRequestException(
        `Unsupported movement type. Allowed: ${allowedTypes.join(', ')}`,
      );
    }
    if (data.movement_type === 'transfer' && !data.destination_warehouse_id) {
      throw new BadRequestException(
        'destination_warehouse_id is required for transfers',
      );
    }
    if (
      data.destination_warehouse_id &&
      data.destination_warehouse_id === warehouseId
    ) {
      throw new BadRequestException(
        'Source and destination warehouses must be different',
      );
    }
    if (data.destination_warehouse_id) {
      await this.requireWarehouse(data.destination_warehouse_id, orgId);
    }

    const normalized: StockMovementDto = {
      ...data,
      warehouse_id: warehouseId,
      quantity,
    };

    return await this.dataSource.transaction(async (manager) => {
      const movementRepo = manager.getRepository(InventoryMovement);
      const warehouseRepo = manager.getRepository(Warehouse);

      const movement = movementRepo.create({
        ...normalized,
        status: 'completed',
      });
      const saved = await movementRepo.save(movement);

      await this.processStockMovementTransactional(saved, manager);

      const warehouse = await warehouseRepo.findOne({
        where: { id: warehouseId },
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

  async getStockMovements(
    filters:
      | {
          warehouse_id?: string;
          item_id?: string;
          movement_type?: string;
          reference?: string;
          start_date?: Date;
          end_date?: Date;
        }
      | undefined,
    orgId: string,
  ): Promise<InventoryMovement[]> {
    const where: any = {};

    if (filters?.warehouse_id) {
      await this.requireWarehouse(filters.warehouse_id, orgId);
      where.warehouse_id = filters.warehouse_id;
    } else {
      const warehouseIds = await this.orgWarehouseIds(orgId);
      if (warehouseIds.length === 0) return [];
      where.warehouse_id = In(warehouseIds);
    }
    if (filters?.item_id) {
      await this.requireItem(filters.item_id, orgId);
      where.item_id = filters.item_id;
    }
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
    orgId?: string,
  ): Promise<InventoryAdjustment> {
    await this.requireWarehouse(data.warehouse_id, orgId);
    for (const adjustment of data.adjustments || []) {
      await this.requireItem(adjustment.item_id, orgId);
    }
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

  async getStockValuation(
    warehouseId: string,
    orgId?: string,
  ): Promise<{
    total_items: number;
    total_quantity: number;
    total_value: number;
    items: any[];
  }> {
    await this.requireWarehouse(warehouseId, orgId);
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
    // Postgres returns `decimal` columns as strings; coerce before any `+`
    // arithmetic or stock silently turns into string concatenation.
    const qty = Number(movement.quantity) || 0;

    if (
      (movement.movement_type === 'out' ||
        movement.movement_type === 'transfer') &&
      qty > qoh
    ) {
      throw new BadRequestException(
        `Insufficient stock: requested ${qty}, available ${qoh}`,
      );
    }

    switch (movement.movement_type) {
      case 'in':
        item.quantity_on_hand = qoh + qty;
        break;
      case 'out':
        item.quantity_on_hand = Math.max(0, qoh - qty);
        break;
      case 'transfer':
        item.quantity_on_hand = Math.max(0, qoh - qty);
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
              quantity_on_hand: qty,
              quantity_available: qty,
              unit_cost: item.unit_cost,
              average_cost: item.average_cost,
              status: 'in_stock',
              is_active: true,
            });
          } else {
            const dq = parseFloat(String(destItem.quantity_on_hand)) || 0;
            const dqr = parseFloat(String(destItem.quantity_reserved)) || 0;
            destItem.quantity_on_hand = dq + qty;
            destItem.quantity_available = destItem.quantity_on_hand - dqr;
          }
          await itemRepo.save(destItem);
        }
        break;
      case 'adjustment':
        item.quantity_on_hand = qoh + qty;
        break;
      case 'return':
        item.quantity_on_hand = qoh + qty;
        break;
      case 'damage':
        item.quantity_damaged =
          (parseFloat(String(item.quantity_damaged)) || 0) + qty;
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
    const item = await this.requireItem(data.item_id, orgId);
    const quantity = Number(data.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException('Lot quantity must be greater than zero');
    }

    // The lot row and the stock increment must commit together; separate
    // saves left lot/stock inconsistent when the second write failed.
    return await this.dataSource.transaction(async (manager) => {
      const lotRepo = manager.getRepository(InventoryLot);
      const itemRepo = manager.getRepository(InventoryItem);
      const lockedItem =
        this.dataSource.options.type === 'postgres'
          ? await itemRepo.findOne({
              where: { id: item.id },
              lock: { mode: 'pessimistic_write' },
            })
          : await itemRepo.findOne({ where: { id: item.id } });
      if (!lockedItem) throw new NotFoundException('Inventory item not found');

      const lot = lotRepo.create({
        item_id: data.item_id,
        batch_number: data.batch_number,
        lot_number: data.lot_number || `lot-${Date.now()}`,
        quantity,
        manufacturing_date: optionalDate(
          data.manufacturing_date,
          'manufacturing_date',
        ),
        expiry_date: optionalDate(data.expiry_date, 'expiry_date'),
      });
      const savedLot = await lotRepo.save(lot);

      lockedItem.quantity_on_hand =
        (parseFloat(String(lockedItem.quantity_on_hand)) || 0) + quantity;
      lockedItem.quantity_available =
        (parseFloat(String(lockedItem.quantity_on_hand)) || 0) -
        (parseFloat(String(lockedItem.quantity_reserved)) || 0);
      await itemRepo.save(lockedItem);

      return savedLot;
    });
  }

  async getLots(orgId: string, itemId: string): Promise<InventoryLot[]> {
    await this.requireItem(itemId, orgId);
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
        const item = await this.requireItem(itemId, orgId);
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
        const item = await this.requireItem(itemId, orgId);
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
    await this.requireWarehouse(data.warehouse_id, orgId);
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
    // One lookup for every touched item instead of a query per movement.
    const trackedItemIds = [
      ...new Set(movements.map((m) => m.item_id).filter(Boolean)),
    ];
    const trackedItems = trackedItemIds.length
      ? await this.itemRepo.find({ where: { id: In(trackedItemIds) } })
      : [];
    const itemById = new Map(trackedItems.map((item) => [item.id, item]));
    for (const m of movements) {
      const item = itemById.get(m.item_id);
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
      // `decimal` is a string on Postgres; use `-`/Number so this never
      // turns into "10" + "5" = "105".
      usage[m.item_id].total_qty += Number(m.quantity) || 0;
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
    // Cost lookup is batched: the previous per-movement findOne issued one
    // query for every stock movement in the period.
    const movementItemIds = [
      ...new Set(movements.map((m) => m.item_id).filter(Boolean)),
    ];
    const movementItems = movementItemIds.length
      ? await this.itemRepo.find({ where: { id: In(movementItemIds) } })
      : [];
    const costByItemId = new Map(
      movementItems.map((item) => [
        item.id,
        Number(item.average_cost || item.unit_cost || 0),
      ]),
    );
    let cogs = 0;
    for (const m of movements) {
      const cost = costByItemId.get(m.item_id);
      if (cost !== undefined) cogs += Number(m.quantity || 0) * cost;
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
    await this.requireWarehouse(data.from_warehouse_id, orgId);
    await this.requireWarehouse(data.to_warehouse_id, orgId);
    if (data.from_warehouse_id === data.to_warehouse_id) {
      throw new BadRequestException(
        'Source and destination warehouses must differ',
      );
    }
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
    const reference = String(transferId || '').trim();
    if (!reference || reference.length > 100) {
      throw new BadRequestException('Invalid transfer id');
    }
    const orgWarehouses = await this.orgWarehouseIds(orgId);
    const movements = await this.movementRepo.find({
      where: { reference, reference_type: 'transfer_order' },
    });
    if (movements.length === 0)
      throw new NotFoundException('Transfer not found');
    if (
      movements.some(
        (movement) => !orgWarehouses.includes(movement.warehouse_id),
      )
    ) {
      throw new NotFoundException('Transfer not found');
    }
    if (movements.every((movement) => movement.status === 'completed')) {
      // Idempotent replay: a double-click must not add stock twice.
      return {
        transfer_id: reference,
        status: 'completed',
        received: [],
        already_received: true,
      };
    }
    const received: any[] = [];
    for (const m of movements) {
      if (m.status === 'completed') continue;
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
    const warehouses = await this.orgWarehouseIds(orgId);
    if (warehouses.length === 0) return { updated: 0 };
    const items = await this.itemRepo.find({
      where: { id: In(itemIds), warehouse_id: In(warehouses) },
    });
    const allowed = [
      'name',
      'description',
      'unit_cost',
      'selling_price',
      'reorder_point',
      'reorder_quantity',
      'location_zone',
      'location_aisle',
      'location_bin',
      'location_shelf',
      'status',
    ];
    for (const item of items) {
      for (const key of allowed) {
        if (update[key] !== undefined) (item as any)[key] = update[key];
      }
    }
    const saved = await this.itemRepo.save(items);
    return { updated: Array.isArray(saved) ? saved.length : 1 };
  }

  async bulkCreateItems(
    orgId: string,
    warehouseId: string,
    items: any[],
    actorId?: string,
  ): Promise<InventoryItem[]> {
    await this.requireWarehouse(warehouseId, orgId);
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

  // ============================================================
  // Validated Bulk Import & Safe Server-Side CSV Exports
  // ============================================================

  async exportItemsCsv(
    orgId: string,
    warehouseId: string | undefined,
    filters: { sku?: string; status?: string; low_stock?: boolean },
    actorId?: string,
  ) {
    let warehouseIds: string[];
    if (warehouseId) {
      await this.requireWarehouse(warehouseId, orgId);
      warehouseIds = [warehouseId];
    } else {
      warehouseIds = await this.orgWarehouseIds(orgId);
      if (warehouseIds.length === 0) {
        return {
          filename: csvFilename('inventory-items'),
          content: serializeCsv(
            [
              { header: 'SKU', key: 'sku' },
              { header: 'Name', key: 'name' },
            ],
            [],
          ),
          count: 0,
          truncated: false,
        };
      }
    }
    const warehouses = await this.warehouseRepo.find({
      where: { id: In(warehouseIds) },
    });
    const whMap = new Map(warehouses.map((w) => [w.id, w.name]));
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .where('item.warehouse_id IN (:...warehouseIds) AND item.is_active = :active', {
        warehouseIds,
        active: true,
      });
    if (filters.sku) qb.andWhere('item.sku = :sku', { sku: filters.sku });
    if (filters.status) qb.andWhere('item.status = :status', { status: filters.status });
    if (filters.low_stock) {
      qb.andWhere('item.quantity_available <= item.reorder_point');
    }
    const limit = 10_000;
    const rows = await qb
      .orderBy('item.sku', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .take(limit + 1)
      .getMany();
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit);
    const content = serializeCsv(
      [
        { header: 'Warehouse', key: (r) => whMap.get(String(r.warehouse_id)) || '' },
        { header: 'SKU', key: 'sku' },
        { header: 'Name', key: 'name' },
        { header: 'Status', key: 'status' },
        { header: 'Unit of Measure', key: 'unit_of_measure' },
        { header: 'On Hand', key: 'quantity_on_hand' },
        { header: 'Reserved', key: 'quantity_reserved' },
        { header: 'Available', key: 'quantity_available' },
        { header: 'On Order', key: 'quantity_on_order' },
        { header: 'Damaged', key: 'quantity_damaged' },
        { header: 'Unit Cost', key: 'unit_cost' },
        { header: 'Selling Price', key: 'selling_price' },
        { header: 'Reorder Point', key: 'reorder_point' },
        { header: 'Reorder Quantity', key: 'reorder_quantity' },
        { header: 'Zone', key: 'location_zone' },
        { header: 'Aisle', key: 'location_aisle' },
        { header: 'Shelf', key: 'location_shelf' },
        { header: 'Bin', key: 'location_bin' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'inventory.items_exported',
      resource_type: 'inventory_item',
      resource_id: warehouseId || 'all',
      metadata: { count: data.length, truncated },
    });
    return {
      filename: csvFilename('inventory-items'),
      content,
      count: data.length,
      truncated,
    };
  }

  async exportMovementsCsv(
    orgId: string,
    filters: {
      warehouse_id?: string;
      item_id?: string;
      movement_type?: string;
      start_date?: Date;
      end_date?: Date;
    },
    actorId?: string,
  ) {
    let warehouseIds: string[];
    if (filters.warehouse_id) {
      await this.requireWarehouse(filters.warehouse_id, orgId);
      warehouseIds = [filters.warehouse_id];
    } else {
      warehouseIds = await this.orgWarehouseIds(orgId);
      if (warehouseIds.length === 0) {
        return {
          filename: csvFilename('inventory-movements'),
          content: serializeCsv([{ header: 'Date', key: 'created_at' }], []),
          count: 0,
          truncated: false,
        };
      }
    }
    const qb = this.movementRepo
      .createQueryBuilder('m')
      .where('m.warehouse_id IN (:...warehouseIds)', { warehouseIds });
    if (filters.item_id) qb.andWhere('m.item_id = :itemId', { itemId: filters.item_id });
    if (filters.movement_type) {
      qb.andWhere('m.movement_type = :type', { type: filters.movement_type });
    }
    if (filters.start_date && filters.end_date) {
      qb.andWhere('m.created_at BETWEEN :start AND :end', {
        start: filters.start_date,
        end: filters.end_date,
      });
    }
    const limit = 10_000;
    const rows = await qb
      .orderBy('m.created_at', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit);
    const itemIds = [...new Set(data.map((m) => m.item_id).filter(Boolean))];
    const items = itemIds.length
      ? await this.itemRepo.find({ where: { id: In(itemIds) } })
      : [];
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const warehouses = await this.warehouseRepo.find({
      where: { id: In(warehouseIds) },
    });
    const whMap = new Map(warehouses.map((w) => [w.id, w.name]));

    const content = serializeCsv(
      [
        { header: 'Date', key: 'created_at' },
        { header: 'Warehouse', key: (r) => whMap.get(String(r.warehouse_id)) || '' },
        { header: 'SKU', key: (r) => itemMap.get(String(r.item_id))?.sku || '' },
        { header: 'Item', key: (r) => itemMap.get(String(r.item_id))?.name || '' },
        { header: 'Type', key: 'movement_type' },
        { header: 'Quantity', key: 'quantity' },
        { header: 'Reference', key: 'reference' },
        { header: 'Reference Type', key: 'reference_type' },
        { header: 'Status', key: 'status' },
        { header: 'Notes', key: 'notes' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'inventory.movements_exported',
      resource_type: 'inventory_movement',
      resource_id: filters.warehouse_id || 'all',
      metadata: { count: data.length, truncated },
    });
    return {
      filename: csvFilename('inventory-movements'),
      content,
      count: data.length,
      truncated,
    };
  }

  private parseInventoryImportRows(payload: {
    csv?: string;
    rows?: Record<string, unknown>[];
  }): Record<string, string>[] {
    if (payload.csv && payload.rows) {
      throw new BadRequestException('Provide either csv or rows, not both');
    }
    if (payload.csv) {
      try {
        return parseCsv(payload.csv, { maxRows: 500 }).rows;
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Invalid CSV content',
        );
      }
    }
    if (Array.isArray(payload.rows) && payload.rows.length > 0) {
      if (payload.rows.length > 500) {
        throw new BadRequestException('A maximum of 500 rows is allowed per import');
      }
      return payload.rows.map((row) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(row || {})) {
          out[k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')] =
            v === null || v === undefined ? '' : String(v).trim();
        }
        return out;
      });
    }
    throw new BadRequestException('Provide CSV text or a non-empty rows array');
  }

  async validateItemsImport(
    orgId: string,
    payload: {
      warehouse_id: string;
      csv?: string;
      rows?: Record<string, unknown>[];
      update_existing?: boolean;
    },
  ) {
    requireUuid(payload.warehouse_id, 'warehouse_id');
    const warehouse = await this.requireWarehouse(payload.warehouse_id, orgId);
    const rawRows = this.parseInventoryImportRows(payload);
    const existing = await this.itemRepo.find({
      where: { warehouse_id: warehouse.id, is_active: true },
    });
    const bySku = new Map(existing.map((item) => [item.sku.trim().toLowerCase(), item]));
    const seenSkus = new Set<string>();
    const updateExisting = payload.update_existing !== false;

    const results: Array<{
      row: number;
      sku: string;
      action: 'create' | 'update' | 'skip';
      valid: boolean;
      errors: string[];
      warnings: string[];
      parsed?: {
        sku: string;
        name: string;
        unit_of_measure: string | null;
        quantity_on_hand: number;
        unit_cost: number | null;
        selling_price: number | null;
        reorder_point: number;
        reorder_quantity: number;
        location_zone: string | null;
        location_aisle: string | null;
        location_shelf: string | null;
        location_bin: string | null;
      };
    }> = [];

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const errors: string[] = [];
      const warnings: string[] = [];
      const sku = r.sku || '';
      const skuKey = sku.toLowerCase();
      if (!sku) errors.push('sku is required');
      else if (sku.length > 100) errors.push('sku exceeds 100 characters');
      else if (seenSkus.has(skuKey)) errors.push(`Duplicate SKU "${sku}" inside import payload`);
      else seenSkus.add(skuKey);

      const match = sku ? bySku.get(skuKey) : undefined;
      const action: 'create' | 'update' | 'skip' = match
        ? updateExisting
          ? 'update'
          : 'skip'
        : 'create';

      const name = r.name || r.item_name || (match ? match.name : '');
      if (!name) errors.push('name is required');
      else if (name.length > 300) errors.push('name exceeds 300 characters');

      const parseNum = (val: string, field: string, fallback: number | null, max?: number) => {
        if (!val) return fallback;
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0 || (max !== undefined && n > max)) {
          errors.push(`${field} must be a non-negative number${max ? ` <= ${max}` : ''}`);
          return fallback;
        }
        return n;
      };

      const qty = parseNum(r.quantity_on_hand || r.on_hand || r.opening_stock || '', 'quantity_on_hand', 0, MAX_STOCK_QUANTITY) ?? 0;
      const unitCost = parseNum(r.unit_cost || r.cost || '', 'unit_cost', null);
      const sellingPrice = parseNum(r.selling_price || r.price || '', 'selling_price', null);
      const reorderPoint = Math.round(parseNum(r.reorder_point || '', 'reorder_point', match ? match.reorder_point : 0) ?? 0);
      const reorderQuantity = Math.round(parseNum(r.reorder_quantity || '', 'reorder_quantity', match ? match.reorder_quantity : 0) ?? 0);

      if (match && (r.quantity_on_hand || r.on_hand || r.opening_stock)) {
        warnings.push('Existing item live stock balance is preserved; use Stock Control or Movements to adjust quantities.');
      }

      results.push({
        row: i + 1,
        sku,
        action,
        valid: errors.length === 0,
        errors,
        warnings,
        ...(errors.length === 0
          ? {
              parsed: {
                sku,
                name,
                unit_of_measure: (r.unit_of_measure || r.unit || '').slice(0, 50) || null,
                quantity_on_hand: Number(qty.toFixed(4)),
                unit_cost: unitCost !== null ? Number(unitCost.toFixed(2)) : null,
                selling_price: sellingPrice !== null ? Number(sellingPrice.toFixed(2)) : null,
                reorder_point: reorderPoint,
                reorder_quantity: reorderQuantity,
                location_zone: (r.location_zone || r.zone || '').slice(0, 100) || null,
                location_aisle: (r.location_aisle || r.aisle || '').slice(0, 100) || null,
                location_shelf: (r.location_shelf || r.shelf || '').slice(0, 100) || null,
                location_bin: (r.location_bin || r.bin || '').slice(0, 100) || null,
              },
            }
          : {}),
      });
    }

    const validCount = results.filter((r) => r.valid).length;
    return {
      warehouse: { id: warehouse.id, name: warehouse.name, code: warehouse.code },
      total: results.length,
      valid_count: validCount,
      invalid_count: results.length - validCount,
      create_count: results.filter((r) => r.valid && r.action === 'create').length,
      update_count: results.filter((r) => r.valid && r.action === 'update').length,
      skip_count: results.filter((r) => r.valid && r.action === 'skip').length,
      rows: results,
    };
  }

  async commitItemsImport(
    orgId: string,
    payload: {
      warehouse_id: string;
      csv?: string;
      rows?: Record<string, unknown>[];
      update_existing?: boolean;
      atomic?: boolean;
    },
    actorId?: string,
  ) {
    const preview = await this.validateItemsImport(orgId, payload);
    const atomic = payload.atomic !== false;
    if (atomic && preview.invalid_count > 0) {
      throw new BadRequestException({
        message: `Import aborted: ${preview.invalid_count} invalid row(s) found`,
        preview,
      });
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(InventoryItem);
      for (const row of preview.rows) {
        if (!row.valid || !row.parsed || row.action === 'skip') {
          skipped++;
          continue;
        }
        const existing = await repo.findOne({
          where: { warehouse_id: preview.warehouse.id, sku: row.parsed.sku, is_active: true },
        });
        if (existing) {
          existing.name = row.parsed.name;
          if (row.parsed.unit_of_measure !== null) existing.unit_of_measure = row.parsed.unit_of_measure;
          if (row.parsed.unit_cost !== null) existing.unit_cost = row.parsed.unit_cost;
          if (row.parsed.selling_price !== null) existing.selling_price = row.parsed.selling_price;
          existing.reorder_point = row.parsed.reorder_point;
          existing.reorder_quantity = row.parsed.reorder_quantity;
          if (row.parsed.location_zone !== null) existing.location_zone = row.parsed.location_zone;
          if (row.parsed.location_aisle !== null) existing.location_aisle = row.parsed.location_aisle;
          if (row.parsed.location_shelf !== null) existing.location_shelf = row.parsed.location_shelf;
          if (row.parsed.location_bin !== null) existing.location_bin = row.parsed.location_bin;
          await repo.save(existing);
          updated++;
        } else {
          const item = repo.create({
            warehouse_id: preview.warehouse.id,
            sku: row.parsed.sku,
            name: row.parsed.name,
            unit_of_measure: row.parsed.unit_of_measure,
            quantity_on_hand: row.parsed.quantity_on_hand,
            quantity_reserved: 0,
            quantity_available: row.parsed.quantity_on_hand,
            quantity_on_order: 0,
            quantity_damaged: 0,
            unit_cost: row.parsed.unit_cost,
            selling_price: row.parsed.selling_price,
            reorder_point: row.parsed.reorder_point,
            reorder_quantity: row.parsed.reorder_quantity,
            location_zone: row.parsed.location_zone,
            location_aisle: row.parsed.location_aisle,
            location_shelf: row.parsed.location_shelf,
            location_bin: row.parsed.location_bin,
            status: row.parsed.quantity_on_hand <= 0 ? 'out_of_stock' : row.parsed.quantity_on_hand <= row.parsed.reorder_point ? 'low_stock' : 'in_stock',
            is_active: true,
          });
          await repo.save(item);
          created++;
        }
      }
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'inventory.items_imported',
      resource_type: 'inventory_item',
      resource_id: preview.warehouse.id,
      metadata: { created, updated, skipped, invalid: preview.invalid_count },
    });
    return { created, updated, skipped, invalid_count: preview.invalid_count };
  }
}
