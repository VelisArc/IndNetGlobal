import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, DataSource } from 'typeorm';
import { EntityManager } from 'typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { InventoryTransfer } from './entities/reservation.entity';
import { InventoryTransferLot } from './entities/transfer-lot.entity';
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
import { MAX_STOCK_QUANTITY, stockQuantity, stockUnits } from '../utils/quantity.util';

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
      if (normalized.movement_type === 'transfer') {
        await this.lockTransferWarehouses(manager, orgId, [warehouseId, normalized.destination_warehouse_id]);
      }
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
        }, manager);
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
          const next = stockUnits(item.quantity_on_hand) + stockUnits(adj.quantity_change);
          const reserved = stockUnits(item.quantity_reserved);
          if (next < reserved || next > stockUnits(MAX_STOCK_QUANTITY)) {
            throw new BadRequestException('Adjustment would exceed stock limits or consume reserved stock');
          }
          item.quantity_on_hand = stockQuantity(next);
          item.quantity_available = stockQuantity(next - reserved);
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

    const qoh = stockUnits(item.quantity_on_hand);
    const qr = stockUnits(item.quantity_reserved);
    // Postgres returns `decimal` columns as strings; coerce before any `+`
    // arithmetic or stock silently turns into string concatenation.
    const qty = stockUnits(movement.quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > stockUnits(MAX_STOCK_QUANTITY) ||
        Math.abs(Number(movement.quantity) - stockQuantity(qty)) > 1e-9) {
      throw new BadRequestException('Movement quantity must be positive with at most four decimal places');
    }
    if (['in', 'return', 'adjustment'].includes(movement.movement_type) && qoh + qty > stockUnits(MAX_STOCK_QUANTITY)) {
      throw new BadRequestException('Movement exceeds the maximum supported stock quantity');
    }

    if (
      (movement.movement_type === 'out' ||
        movement.movement_type === 'transfer') &&
      qty > qoh - qr
    ) {
      throw new BadRequestException(
        `Insufficient unreserved stock: requested ${stockQuantity(qty)}, available ${stockQuantity(qoh - qr)}`,
      );
    }

    switch (movement.movement_type) {
      case 'in':
        item.quantity_on_hand = stockQuantity(qoh + qty);
        break;
      case 'out':
        item.quantity_on_hand = stockQuantity(qoh - qty);
        break;
      case 'transfer':
        item.quantity_on_hand = stockQuantity(qoh - qty);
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
              quantity_on_hand: stockQuantity(qty),
              quantity_available: stockQuantity(qty),
              unit_cost: item.unit_cost,
              average_cost: item.average_cost,
              status: 'in_stock',
              is_active: true,
            });
          } else {
            const dq = stockUnits(destItem.quantity_on_hand);
            const dqr = stockUnits(destItem.quantity_reserved);
            destItem.quantity_on_hand = stockQuantity(dq + qty);
            destItem.quantity_available = stockQuantity(dq + qty - dqr);
          }
          if (stockUnits(destItem.quantity_on_hand) > stockUnits(MAX_STOCK_QUANTITY)) {
            throw new BadRequestException('Destination stock exceeds the maximum supported quantity');
          }
          await itemRepo.save(destItem);
        }
        break;
      case 'adjustment':
        item.quantity_on_hand = stockQuantity(qoh + qty);
        break;
      case 'return':
        item.quantity_on_hand = stockQuantity(qoh + qty);
        break;
      case 'damage':
        item.quantity_damaged =
          stockQuantity(stockUnits(item.quantity_damaged || 0) + qty);
        break;
    }

    item.quantity_available = stockQuantity(stockUnits(item.quantity_on_hand) - qr);

    if (item.quantity_on_hand <= 0) item.status = 'out_of_stock';
    else if (item.quantity_available <= 0) item.status = 'reserved';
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

  private async lockTransferWarehouses(manager: EntityManager, orgId: string, ids: string[]) {
    if (!orgId) throw new NotFoundException('Warehouse not found');
    const qb = manager.getRepository(Warehouse).createQueryBuilder('w')
      .where('w.id IN (:...ids) AND w.organization_id = :orgId', { ids: [...new Set(ids)].sort(), orgId })
      .orderBy('w.id', 'ASC');
    if (manager.connection.options.type === 'postgres') qb.setLock('pessimistic_write');
    const warehouses = await qb.getMany();
    if (warehouses.length !== new Set(ids).size) throw new NotFoundException('Warehouse not found');
  }

  async listTransferOrders(orgId: string, page = 1) {
    if (!orgId) throw new NotFoundException('Workspace not found');
    page = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    const base = () => this.movementRepo.createQueryBuilder('m')
      .innerJoin('m.warehouse', 'w')
      .where('w.organization_id = :orgId AND m.reference_type = :type', { orgId, type: 'transfer_order' });
    const count = await base().select('COUNT(DISTINCT m.reference)', 'total').getRawOne<{ total: string }>();
    const groups = await base().select('m.reference', 'reference').addSelect('MAX(m.created_at)', 'created_at')
      .groupBy('m.reference').orderBy('MAX(m.created_at)', 'DESC').addOrderBy('m.reference', 'DESC')
      .offset((page - 1) * 25).limit(25).getRawMany<{ reference: string; created_at: Date }>();
    const rows = groups.length ? await base().andWhere('m.reference IN (:...refs)', { refs: groups.map(g => g.reference) })
      .orderBy('m.id', 'ASC').getMany() : [];
    const headers = groups.length ? await this.dataSource.getRepository(InventoryTransfer).find({
      where: { organization_id: orgId, reference: In(groups.map(g => g.reference)) },
    }) : [];
    const lotLinks = rows.length ? await this.dataSource.getRepository(InventoryTransferLot).findBy({ movement_id: In(rows.map(r => r.id)) }) : [];
    const byMovement = new Map(lotLinks.map(l => [l.movement_id, l]));
    return { total: Number(count?.total || 0), page, transfers: groups.map(group => {
      const lines = rows.filter(row => row.reference === group.reference);
      const header = headers.find(h => h.reference === group.reference);
      return { transfer_id: group.reference, created_at: group.created_at,
        status: lines.every(row => row.status === 'completed') ? 'completed' : 'in_transit',
        from_warehouse_id: lines[0]?.warehouse_id, to_warehouse_id: lines[0]?.destination_warehouse_id,
        expected_arrival: header?.expected_arrival, carrier: header?.carrier,
        tracking_number: header?.tracking_number, notes: header?.notes,
        lines: lines.map(line => ({ ...line, lot_transfer: byMovement.get(line.id) || null })) };
    }) };
  }

  async createTransferOrder(orgId: string, data: {
    from_warehouse_id: string; to_warehouse_id: string;
    items: Array<{ item_id: string; quantity: number; lot_id?: string }>;
    expected_arrival?: Date | string; carrier?: string; tracking_number?: string; notes?: string; request_id?: string;
  }, actorId?: string) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!data || data.from_warehouse_id === data.to_warehouse_id ||
        typeof data.from_warehouse_id !== 'string' || !uuid.test(data.from_warehouse_id) ||
        typeof data.to_warehouse_id !== 'string' || !uuid.test(data.to_warehouse_id) ||
        !Array.isArray(data.items) || !data.items.length || data.items.length > 500 ||
        data.items.some(i => !i || typeof i.item_id !== 'string' || !uuid.test(i.item_id)) ||
        new Set(data.items.map(i => i.item_id)).size !== data.items.length) {
      throw new BadRequestException('Provide distinct warehouses and up to 500 distinct items');
    }
    for (const line of data.items) {
      if (line.lot_id != null && (typeof line.lot_id !== 'string' || !uuid.test(line.lot_id))) {
        throw new BadRequestException('Invalid source lot ID');
      }
      const qty = Number(line.quantity);
      if (!Number.isFinite(qty) || qty <= 0 || qty > MAX_STOCK_QUANTITY ||
          Math.abs(qty - stockQuantity(stockUnits(qty))) > 1e-9) {
        throw new BadRequestException('Transfer quantities must be positive with at most four decimal places');
      }
    }
    if (data.request_id && (typeof data.request_id !== 'string' || !uuid.test(data.request_id))) {
      throw new BadRequestException('Invalid transfer request ID');
    }
    if ((data.carrier != null && (typeof data.carrier !== 'string' || data.carrier.length > 100)) ||
        (data.tracking_number != null && (typeof data.tracking_number !== 'string' || data.tracking_number.length > 200)) ||
        (data.notes != null && (typeof data.notes !== 'string' || data.notes.length > 5000))) {
      throw new BadRequestException('Invalid transfer details');
    }
    const arrival = data.expected_arrival ? new Date(data.expected_arrival instanceof Date
      ? data.expected_arrival.getTime() : String(data.expected_arrival)) : null;
    if (arrival && !Number.isFinite(arrival.getTime())) throw new BadRequestException('Invalid expected arrival');
    const details = { from: data.from_warehouse_id, to: data.to_warehouse_id,
      items: [...data.items].sort((a, b) => a.item_id.localeCompare(b.item_id))
        .map(line => line.lot_id ? [line.item_id, stockUnits(line.quantity), line.lot_id] : [line.item_id, stockUnits(line.quantity)]),
      arrival: arrival?.toISOString() || null, carrier: data.carrier || null,
      tracking: data.tracking_number || null, notes: data.notes || null };
    const payloadHash = createHash('sha256').update(JSON.stringify(details)).digest('hex');
    // Bind retry identifiers to the workspace so another tenant cannot collide with them.
    const reference = data.request_id ? 'TR-' + createHash('sha256')
      .update(orgId + ':' + data.request_id.toLowerCase()).digest('hex').slice(0, 32) : 'TR-' + randomUUID();
    return this.dataSource.transaction(async manager => {
      if (data.request_id && manager.connection.options.type === 'postgres') {
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [reference]);
      }
      await this.lockTransferWarehouses(manager, orgId, [data.from_warehouse_id, data.to_warehouse_id]);
      const items = manager.getRepository(InventoryItem);
      const movements = manager.getRepository(InventoryMovement);
      const headers = manager.getRepository(InventoryTransfer);
      if (data.request_id) {
        const header = await headers.findOne({ where: { organization_id: orgId, request_id: data.request_id } });
        if (header) {
          if (header.payload_hash !== payloadHash) throw new ConflictException('Transfer request ID was already used with different details');
          const prior = await movements.find({ where: { reference: header.reference, reference_type: 'transfer_order' } });
          return { transfer_id: reference, status: prior.every(line => line.status === 'completed') ? 'completed' : 'in_transit',
            movements: prior, from_warehouse_id: data.from_warehouse_id, to_warehouse_id: data.to_warehouse_id,
            expected_arrival: header.expected_arrival, carrier: header.carrier, tracking_number: header.tracking_number };
        }
      }
      await headers.save(headers.create({ organization_id: orgId, reference, request_id: data.request_id || null,
        payload_hash: payloadHash, from_warehouse_id: data.from_warehouse_id, to_warehouse_id: data.to_warehouse_id,
        expected_arrival: details.arrival, carrier: details.carrier, tracking_number: details.tracking,
        notes: details.notes, created_by: actorId || null }));
      const saved: InventoryMovement[] = [];
      for (const line of [...data.items].sort((a, b) => a.item_id.localeCompare(b.item_id))) {
        const qb = items.createQueryBuilder('item')
          .where('item.id = :id AND item.warehouse_id = :warehouse', { id: line.item_id, warehouse: data.from_warehouse_id });
        if (manager.connection.options.type === 'postgres') qb.setLock('pessimistic_write');
        const item = await qb.getOne();
        if (!item || !item.is_active) throw new NotFoundException('Source item not found');
        const qty = stockUnits(line.quantity);
        const onHand = stockUnits(item.quantity_on_hand);
        const reserved = stockUnits(item.quantity_reserved);
        if (qty > onHand - reserved) throw new BadRequestException('Insufficient unreserved stock for ' + item.sku);
        const lots = manager.getRepository(InventoryLot);
        const tracked = await lots.createQueryBuilder('lot').select('COALESCE(SUM(lot.quantity), 0)', 'quantity')
          .addSelect('COALESCE(MIN(lot.quantity), 0)', 'minimum')
          .where('lot.item_id = :item', { item: item.id }).getRawOne();
        if (stockUnits(tracked.minimum) < 0 || stockUnits(tracked.quantity) > onHand) {
          throw new ConflictException('Source lot balances require reconciliation');
        }
        let sourceLot: InventoryLot | null = null;
        if (line.lot_id) {
          const lotQuery = lots.createQueryBuilder('lot').where('lot.id = :id AND lot.item_id = :item', { id: line.lot_id, item: item.id });
          if (manager.connection.options.type === 'postgres') lotQuery.setLock('pessimistic_write');
          sourceLot = await lotQuery.getOne();
          if (!sourceLot || qty > stockUnits(sourceLot.quantity)) throw new ConflictException('Insufficient source lot stock');
          if (sourceLot.expiry_date && new Date(sourceLot.expiry_date).toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) {
            throw new ConflictException('Expired lots cannot be transferred');
          }
          await lots.update(sourceLot.id, { quantity: stockQuantity(stockUnits(sourceLot.quantity) - qty) });
        } else {
          if (qty > onHand - stockUnits(tracked.quantity)) {
            throw new ConflictException('Select a source lot for tracked stock');
          }
        }
        item.quantity_on_hand = stockQuantity(onHand - qty);
        item.quantity_available = stockQuantity(onHand - qty - reserved);
        item.status = item.quantity_on_hand <= 0 ? 'out_of_stock' : item.quantity_available <= 0 ? 'reserved' :
          item.quantity_available <= Number(item.reorder_point || 0) ? 'low_stock' : 'in_stock';
        await items.save(item);
        const movement = await movements.save(movements.create({
          item_id: item.id, warehouse_id: data.from_warehouse_id, movement_type: 'transfer',
          quantity: stockQuantity(qty), source_warehouse_id: data.from_warehouse_id,
          destination_warehouse_id: data.to_warehouse_id, reference, reference_type: 'transfer_order',
          status: 'in_transit', performed_by: actorId || null, notes: data.notes || null,
        }));
        saved.push(movement);
        if (sourceLot) await manager.getRepository(InventoryTransferLot).save({
          movement_id: movement.id, source_lot_id: sourceLot.id, lot_number: sourceLot.lot_number,
          batch_number: sourceLot.batch_number, manufacturing_date: sourceLot.manufacturing_date,
          expiry_date: sourceLot.expiry_date, quantity: stockQuantity(qty),
        });
      }
      if (actorId) await this.auditService.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'stock_transfer.create', resource_type: 'inventory_transfer', resource_id: reference,
        metadata: { from: data.from_warehouse_id, to: data.to_warehouse_id, lines: saved.length } }, manager);
      return { transfer_id: reference, status: 'in_transit', movements: saved,
        from_warehouse_id: data.from_warehouse_id, to_warehouse_id: data.to_warehouse_id,
        expected_arrival: details.arrival, carrier: details.carrier, tracking_number: details.tracking };
    });
  }

  async receiveTransferOrder(orgId: string, transferId: string, actorId?: string) {
    const reference = String(transferId || '').trim();
    if (!reference || reference.length > 100) throw new BadRequestException('Invalid transfer id');
    return this.dataSource.transaction(async manager => {
      const movements = manager.getRepository(InventoryMovement);
      const qb = movements.createQueryBuilder('m')
        .where('m.reference = :reference AND m.reference_type = :type', { reference, type: 'transfer_order' })
        .orderBy('m.id', 'ASC');
      if (manager.connection.options.type === 'postgres') qb.setLock('pessimistic_write');
      const rows = await qb.getMany();
      if (!rows.length) throw new NotFoundException('Transfer not found');
      await this.lockTransferWarehouses(manager, orgId, rows.flatMap(m => [m.warehouse_id, m.destination_warehouse_id]));
      if (rows.some(m => !m.destination_warehouse_id || !['in_transit', 'completed'].includes(m.status))) {
        throw new ConflictException('Transfer has invalid movement state');
      }
      if (rows.every(m => m.status === 'completed')) return {
        transfer_id: reference, status: 'completed', received: [], already_received: true,
      };
      const items = manager.getRepository(InventoryItem);
      const received = [];
      for (const m of rows) {
        if (m.status === 'completed') continue;
        const source = await items.findOne({ where: { id: m.item_id, warehouse_id: m.warehouse_id } });
        if (!source) throw new ConflictException('Transfer source item is missing');
        const destQuery = items.createQueryBuilder('item').where('item.warehouse_id = :warehouse AND item.sku = :sku', {
          warehouse: m.destination_warehouse_id, sku: source.sku,
        });
        if (manager.connection.options.type === 'postgres') destQuery.setLock('pessimistic_write');
        let dest = await destQuery.getOne();
        const qty = stockUnits(m.quantity);
        if (dest) {
          if (!dest.is_active) throw new ConflictException('Destination item is inactive');
          const next = stockUnits(dest.quantity_on_hand) + qty;
          if (next > stockUnits(MAX_STOCK_QUANTITY)) throw new ConflictException('Destination stock exceeds supported quantity');
          dest.quantity_on_hand = stockQuantity(next);
          dest.quantity_available = stockQuantity(next - stockUnits(dest.quantity_reserved));
          dest.status = dest.quantity_available <= 0 ? 'reserved' :
            dest.quantity_available <= Number(dest.reorder_point || 0) ? 'low_stock' : 'in_stock';
          await items.save(dest);
        } else {
          dest = await items.save(items.create({ warehouse_id: m.destination_warehouse_id, sku: source.sku,
            name: source.name, description: source.description, product_id: source.product_id,
            quantity_on_hand: stockQuantity(qty), quantity_reserved: 0, quantity_available: stockQuantity(qty),
            unit_cost: source.unit_cost, average_cost: source.average_cost, status: 'in_stock', is_active: true }));
        }
        const links = manager.getRepository(InventoryTransferLot);
        const link = await links.findOneBy({ movement_id: m.id });
        if (link) {
          if (link.received_at || stockUnits(link.quantity) !== qty) throw new ConflictException('Transfer lot evidence requires reconciliation');
          const lots = manager.getRepository(InventoryLot);
          const lotQuery = lots.createQueryBuilder('lot').where('lot.item_id = :item AND lot.lot_number = :number', {
            item: dest.id, number: link.lot_number,
          });
          if (manager.connection.options.type === 'postgres') lotQuery.setLock('pessimistic_write');
          const matches = await lotQuery.getMany();
          const dateKey = (date: Date | null) => date ? new Date(date).getTime() : null;
          const same = (lot: InventoryLot) => (lot.batch_number ?? null) === (link.batch_number ?? null) &&
            dateKey(lot.manufacturing_date) === dateKey(link.manufacturing_date) && dateKey(lot.expiry_date) === dateKey(link.expiry_date);
          if (matches.length > 1 || matches.length === 1 && !same(matches[0])) {
            throw new ConflictException('Destination lot number has conflicting traceability details');
          }
          let destinationLot = matches[0];
          if (destinationLot) {
            const next = stockUnits(destinationLot.quantity) + qty;
            if (next > stockUnits(MAX_STOCK_QUANTITY)) throw new ConflictException('Destination lot exceeds supported quantity');
            await lots.update(destinationLot.id, { quantity: stockQuantity(next) });
          } else {
            destinationLot = await lots.save({ item_id: dest.id, lot_number: link.lot_number, batch_number: link.batch_number,
              manufacturing_date: link.manufacturing_date, expiry_date: link.expiry_date, quantity: stockQuantity(qty) });
          }
          link.destination_lot_id = destinationLot.id; link.received_at = new Date();
          await links.save(link);
        }
        m.status = 'completed';
        await movements.save(m);
        received.push({ movement_id: m.id, item_id: m.item_id, quantity: m.quantity });
      }
      if (actorId) await this.auditService.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'stock_transfer.receive', resource_type: 'inventory_transfer', resource_id: reference,
        metadata: { lines: received.length } }, manager);
      return { transfer_id: reference, status: 'completed', received };
    });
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
    if (!Array.isArray(itemIds) || itemIds.length === 0 || itemIds.length > 500) {
      throw new BadRequestException('Provide between 1 and 500 item IDs');
    }
    if (!update || typeof update !== 'object' || Array.isArray(update)) {
      throw new BadRequestException('Update payload must be an object');
    }
    const warehouses = await this.orgWarehouseIds(orgId);
    if (warehouses.length === 0) return { updated: 0 };
    const allowedStrings = ['name', 'description', 'location_zone', 'location_aisle', 'location_bin', 'location_shelf'];
    const allowedNumbers = ['unit_cost', 'selling_price', 'reorder_point', 'reorder_quantity'];
    const allowedStatuses = new Set(['in_stock', 'low_stock', 'out_of_stock', 'discontinued']);
    const patch: Record<string, any> = {};
    for (const key of allowedStrings) {
      if (update[key] !== undefined) {
        if (typeof update[key] !== 'string' || update[key].length > 500) {
          throw new BadRequestException(`${key} must be a string (max 500 chars)`);
        }
        patch[key] = update[key];
      }
    }
    for (const key of allowedNumbers) {
      if (update[key] !== undefined) {
        const val = Number(update[key]);
        if (!Number.isFinite(val) || val < 0) {
          throw new BadRequestException(`${key} must be a non-negative number`);
        }
        patch[key] = val;
      }
    }
    if (update.status !== undefined) {
      if (!allowedStatuses.has(String(update.status))) {
        throw new BadRequestException('Invalid inventory status');
      }
      patch.status = String(update.status);
    }
    if (Object.keys(patch).length === 0) return { updated: 0 };

    return this.itemRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(InventoryItem);
      const items = await repo.find({
        where: { id: In(itemIds), warehouse_id: In(warehouses) },
      });
      for (const item of items) {
        Object.assign(item, patch);
      }
      const saved = await repo.save(items);
      const updated = Array.isArray(saved) ? saved.length : 1;
      await this.auditService.log(
        {
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'inventory.items.bulk_update',
          resource_type: 'inventory_item',
          resource_id: itemIds[0],
          metadata: { count: updated, fields: Object.keys(patch) },
        },
        manager,
      );
      return { updated };
    });
  }

  async bulkCreateItems(
    orgId: string,
    warehouseId: string,
    items: any[],
    actorId?: string,
  ): Promise<InventoryItem[]> {
    if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
      throw new BadRequestException('Provide between 1 and 500 items');
    }
    await this.requireWarehouse(warehouseId, orgId);
    const allowedFields = [
      'sku',
      'name',
      'description',
      'category',
      'unit',
      'unit_cost',
      'selling_price',
      'reorder_point',
      'reorder_quantity',
      'location_zone',
      'location_aisle',
      'location_bin',
      'location_shelf',
      'barcode',
      'product_id',
      'metadata',
    ];
    return this.itemRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(InventoryItem);
      const created: InventoryItem[] = [];
      for (const data of items) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new BadRequestException('Each item must be an object');
        }
        const safe: Record<string, any> = {};
        for (const key of allowedFields) {
          if (data[key] !== undefined) safe[key] = data[key];
        }
        const qtyOnHand = data.quantity_on_hand !== undefined ? Number(data.quantity_on_hand) : 0;
        if (!Number.isFinite(qtyOnHand) || qtyOnHand < 0) {
          throw new BadRequestException('quantity_on_hand must be a non-negative number');
        }
        const item = repo.create({
          ...safe,
          warehouse_id: warehouseId,
          quantity_on_hand: qtyOnHand,
          quantity_reserved: 0,
          quantity_available: qtyOnHand,
          is_active: true,
          status: qtyOnHand > 0 ? 'in_stock' : 'out_of_stock',
        }) as unknown as InventoryItem;
        const savedItem = await repo.save(item);
        created.push(savedItem);
      }
      await this.auditService.log(
        {
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'inventory.items.bulk_create',
          resource_type: 'warehouse',
          resource_id: warehouseId,
          metadata: { count: created.length },
        },
        manager,
      );
      return created;
    });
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
