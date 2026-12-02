import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';

import {
  Warehouse,
  WarehouseType,
  WarehouseStatus,
  WarehouseZone,
  ZoneType,
  WarehouseLocation,
  LocationType,
  WarehouseInventory,
  InventoryStatus,
  WarehouseMovement,
  MovementType,
  WarehouseWave,
  WaveStatus,
  WarehouseTask,
  TaskType,
  TaskStatus,
  WarehouseEquipment,
  EquipmentType,
  WarehouseLabor,
  WarehouseKPIs,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { QualityModule } from '../quality/quality.module';

// Utility functions
function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class WarehouseManagementService {
  private readonly logger = new Logger(WarehouseManagementService.name);

  constructor(
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(WarehouseZone)
    private readonly zoneRepo: Repository<WarehouseZone>,
    @InjectRepository(WarehouseLocation)
    private readonly locationRepo: Repository<WarehouseLocation>,
    @InjectRepository(WarehouseInventory)
    private readonly inventoryRepo: Repository<WarehouseInventory>,
    @InjectRepository(WarehouseMovement)
    private readonly movementRepo: Repository<WarehouseMovement>,
    @InjectRepository(WarehouseWave)
    private readonly waveRepo: Repository<WarehouseWave>,
    @InjectRepository(WarehouseTask)
    private readonly taskRepo: Repository<WarehouseTask>,
    @InjectRepository(WarehouseEquipment)
    private readonly equipmentRepo: Repository<WarehouseEquipment>,
    @InjectRepository(WarehouseLabor)
    private readonly laborRepo: Repository<WarehouseLabor>,
    @InjectRepository(WarehouseKPIs)
    private readonly kpiRepo: Repository<WarehouseKPIs>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== WAREHOUSE MANAGEMENT ====================

  async createWarehouse(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      type: WarehouseType;
      address: Warehouse['address'];
      contact?: Warehouse['contact'];
      operatingHours?: Warehouse['operating_hours'];
      capacity?: Warehouse['capacity'];
      features?: Warehouse['features'];
      sla?: Warehouse['sla'];
      integrations?: Warehouse['integrations'];
      managerId?: string;
    },
  ): Promise<Warehouse> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.warehouseRepo.findOne({
      where: { organization_id: organizationId, code: data.code },
    });
    if (existing) throw new BadRequestException('Warehouse with this code already exists');

    const warehouse = this.warehouseRepo.create({
      organization_id: organizationId,
      code: data.code,
      name: data.name,
      description: data.description,
      type: data.type,
      address: data.address,
      contact: data.contact,
      operating_hours: data.operatingHours,
      capacity: data.capacity,
      features: data.features,
      sla: data.sla,
      integrations: data.integrations,
      manager_id: data.managerId,
      status: WarehouseStatus.ACTIVE,
    });

    const saved = await this.warehouseRepo.save(warehouse);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'warehouse_created',
      resource_type: 'warehouse',
      resource_id: saved.id,
      metadata: { code: data.code, name: data.name, type: data.type },
    });

    return saved;
  }

  async getWarehouses(
    organizationId: string,
    filters?: { status?: WarehouseStatus; type?: WarehouseType; managerId?: string },
  ): Promise<Warehouse[]> {
    const qb = this.warehouseRepo
      .createQueryBuilder('w')
      .leftJoinAndSelect('w.manager', 'manager')
      .where('w.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('w.status = :status', { status: filters.status });
    if (filters?.type) qb.andWhere('w.type = :type', { type: filters.type });
    if (filters?.managerId) qb.andWhere('w.manager_id = :managerId', { managerId: filters.managerId });

    return qb.orderBy('w.created_at', 'DESC').getMany();
  }

  async getWarehouseById(organizationId: string, warehouseId: string): Promise<Warehouse> {
    const warehouse = await this.warehouseRepo.findOne({
      where: { id: warehouseId, organization_id: organizationId },
      relations: ['manager'],
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  async updateWarehouse(
    organizationId: string,
    userId: string,
    warehouseId: string,
    data: Partial<Warehouse>,
  ): Promise<Warehouse> {
    const warehouse = await this.getWarehouseById(organizationId, warehouseId);
    Object.assign(warehouse, data);
    return this.warehouseRepo.save(warehouse);
  }

  // ==================== ZONE MANAGEMENT ====================

  async createZone(
    organizationId: string,
    userId: string,
    warehouseId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      type: ZoneType;
      boundaries?: WarehouseZone['boundaries'];
      capacity?: WarehouseZone['capacity'];
      environment?: WarehouseZone['environment'];
      allowedProducts?: WarehouseZone['allowed_products'];
      equipment?: WarehouseZone['equipment'];
      priority?: number;
    },
  ): Promise<WarehouseZone> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, warehouseId);

    const existing = await this.zoneRepo.findOne({
      where: { warehouse_id: warehouseId, code: data.code },
    });
    if (existing) throw new BadRequestException('Zone with this code already exists in this warehouse');

    const zone = this.zoneRepo.create({
      warehouse_id: warehouseId,
      code: data.code,
      name: data.name,
      description: data.description,
      type: data.type,
      boundaries: data.boundaries,
      capacity: data.capacity,
      environment: data.environment,
      allowed_products: data.allowedProducts,
      equipment: data.equipment,
      priority: data.priority || 0,
      is_active: true,
    });

    return this.zoneRepo.save(zone);
  }

  async getZones(
    organizationId: string,
    warehouseId: string,
    filters?: { type?: ZoneType; isActive?: boolean },
  ): Promise<WarehouseZone[]> {
    const qb = this.zoneRepo
      .createQueryBuilder('z')
      .where('z.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.type) qb.andWhere('z.type = :type', { type: filters.type });
    if (filters?.isActive !== undefined) qb.andWhere('z.is_active = :isActive', { is_active: filters.isActive });

    return qb.orderBy('z.priority', 'DESC').addOrderBy('z.created_at', 'ASC').getMany();
  }

  // ==================== LOCATION MANAGEMENT ====================

  async createLocation(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      zoneId?: string;
      code: string;
      name?: string;
      type: LocationType;
      coordinates?: WarehouseLocation['coordinates'];
      dimensions?: WarehouseLocation['dimensions'];
      constraints?: WarehouseLocation['constraints'];
      isPickable?: boolean;
      isReplenishable?: boolean;
    },
  ): Promise<WarehouseLocation> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    if (data.zoneId) {
      const zone = await this.zoneRepo.findOne({ where: { id: data.zoneId, warehouse_id: data.warehouseId } });
      if (!zone) throw new NotFoundException('Zone not found in this warehouse');
    }

    const existing = await this.locationRepo.findOne({
      where: { warehouse_id: data.warehouseId, zone_id: data.zoneId, code: data.code },
    });
    if (existing) throw new BadRequestException('Location with this code already exists');

    const location = this.locationRepo.create({
      warehouse_id: data.warehouseId,
      zone_id: data.zoneId,
      code: data.code,
      name: data.name,
      type: data.type,
      coordinates: data.coordinates,
      dimensions: data.dimensions,
      constraints: data.constraints || {
        hazmat_allowed: false,
        stacking_limit: 1,
        rotation_required: 'FIFO',
      },
      is_active: true,
      is_pickable: data.isPickable ?? true,
      is_replenishable: data.isReplenishable ?? true,
    });

    return this.locationRepo.save(location);
  }

  async getLocations(
    organizationId: string,
    warehouseId: string,
    filters?: { zoneId?: string; type?: LocationType; isActive?: boolean; isPickable?: boolean },
  ): Promise<WarehouseLocation[]> {
    const qb = this.locationRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.zone', 'z')
      .where('l.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.zoneId) qb.andWhere('l.zone_id = :zoneId', { zoneId: filters.zoneId });
    if (filters?.type) qb.andWhere('l.type = :type', { type: filters.type });
    if (filters?.isActive !== undefined) qb.andWhere('l.is_active = :isActive', { is_active: filters.isActive });
    if (filters?.isPickable !== undefined) qb.andWhere('l.is_pickable = :isPickable', { isPickable: filters.isPickable });

    return qb.orderBy('l.code', 'ASC').getMany();
  }

  async getLocationById(organizationId: string, warehouseId: string, locationId: string): Promise<WarehouseLocation> {
    const location = await this.locationRepo.findOne({
      where: { id: locationId, warehouse_id: warehouseId },
      relations: ['zone'],
    });
    if (!location) throw new NotFoundException('Location not found');
    return location;
  }

  // ==================== INVENTORY MANAGEMENT ====================

  async receiveInventory(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      locationId?: string;
      productId: string;
      quantity: number;
      uom: string;
      lotNumber?: string;
      serialNumber?: string;
      status?: InventoryStatus;
      receivedDate?: Date;
      expiryDate?: Date;
      manufactureDate?: Date;
      supplierInfo?: WarehouseInventory['supplier_info'];
      quality?: WarehouseInventory['quality'];
      cost?: WarehouseInventory['cost'];
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ): Promise<WarehouseInventory> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    let locationId = data.locationId;
    if (!locationId) {
      // Find default putaway location
      const defaultLocation = await this.locationRepo.findOne({
        where: { warehouse_id: data.warehouseId, is_active: true, type: LocationType.FLOOR },
        order: { code: 'ASC' },
      });
      if (defaultLocation) locationId = defaultLocation.id;
    }

    const inventory = this.inventoryRepo.create({
      warehouse_id: data.warehouseId,
      location_id: locationId,
      product_id: data.productId,
      lot_number: data.lotNumber,
      serial_number: data.serialNumber,
      quantity_on_hand: data.quantity,
      quantity_allocated: 0,
      quantity_reserved: 0,
      quantity_in_transit: 0,
      quantity_quarantine: 0,
      quantity_damaged: 0,
      uom: data.uom,
      status: data.status || InventoryStatus.AVAILABLE,
      received_date: data.receivedDate || new Date(),
      expiry_date: data.expiryDate,
      manufacture_date: data.manufactureDate,
      supplier_info: data.supplierInfo,
      quality: data.quality,
      cost: data.cost,
    });

    const saved = await this.inventoryRepo.save(inventory);

    // Create movement record
    await this.createMovement(organizationId, userId, {
      warehouse_id: data.warehouseId,
      movement_type: MovementType.RECEIPT,
      product_id: data.productId,
      to_location_id: locationId,
      lot_number: data.lotNumber,
      serial_number: data.serialNumber,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.referenceId,
      reference_type: data.referenceType,
      reference_number: data.referenceNumber,
      performed_by_id: userId,
    });

    return saved;
  }

  async putawayInventory(
    organizationId: string,
    userId: string,
    data: {
      inventoryId: string;
      toLocationId: string;
      quantity: number;
    },
  ): Promise<WarehouseMovement> {
    const inventory = await this.inventoryRepo.findOne({
      where: { id: data.inventoryId },
      relations: ['location'],
    });
    if (!inventory) throw new NotFoundException('Inventory not found');

    if (inventory.quantity_on_hand < data.quantity) {
      throw new BadRequestException('Insufficient inventory quantity');
    }

    // Update inventory location
    inventory.location_id = data.toLocationId;
    await this.inventoryRepo.save(inventory);

    // Create movement
    return this.createMovement(organizationId, userId, {
      warehouse_id: inventory.warehouse_id,
      movement_type: MovementType.PUTAWAY,
      product_id: inventory.product_id,
      from_location_id: inventory.location_id,
      to_location_id: data.toLocationId,
      lot_number: inventory.lot_number,
      serial_number: inventory.serial_number,
      quantity: data.quantity,
      uom: inventory.uom,
      performed_by_id: userId,
    });
  }

  async pickInventory(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      productId: string;
      quantity: number;
      uom: string;
      fromLocationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      orderId?: string;
      orderLineId?: string;
      taskId?: string;
    },
  ): Promise<WarehouseMovement> {
    await this.getWarehouseById(organizationId, data.warehouseId);

    const inventoryQuery = this.inventoryRepo.createQueryBuilder('inv')
      .where('inv.warehouse_id = :warehouseId', { warehouseId: data.warehouseId })
      .andWhere('inv.product_id = :productId', { productId: data.productId })
      .andWhere('inv.quantity_on_hand - inv.quantity_allocated >= :quantity', { quantity: data.quantity })
      .andWhere('inv.status = :status', { status: InventoryStatus.AVAILABLE });

    if (data.fromLocationId) inventoryQuery.andWhere('inv.location_id = :fromLocationId', { fromLocationId: data.fromLocationId });
    if (data.lotNumber) inventoryQuery.andWhere('inv.lot_number = :lotNumber', { lotNumber: data.lotNumber });
    if (data.serialNumber) inventoryQuery.andWhere('inv.serial_number = :serialNumber', { serialNumber: data.serialNumber });

    const inventory = await inventoryQuery.getOne();
    if (!inventory) throw new BadRequestException('Insufficient available inventory');

    // Allocate quantity
    inventory.quantity_allocated += data.quantity;
    await this.inventoryRepo.save(inventory);

    // Create movement
    return this.createMovement(organizationId, userId, {
      warehouse_id: data.warehouseId,
      movement_type: MovementType.PICK,
      product_id: data.productId,
      from_location_id: inventory.location_id,
      lot_number: data.lotNumber || inventory.lot_number,
      serial_number: data.serialNumber || inventory.serial_number,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.orderId,
      reference_type: 'order',
      reference_number: data.orderLineId,
      performed_by_id: userId,
    });
  }

  async shipInventory(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      movementId: string; // Pick movement to ship
      carrier?: string;
      trackingNumber?: string;
    },
  ): Promise<WarehouseMovement> {
    await this.getWarehouseById(organizationId, data.warehouseId);

    const pickMovement = await this.movementRepo.findOne({
      where: { id: data.movementId, warehouse_id: data.warehouseId, movement_type: MovementType.PICK },
    });
    if (!pickMovement) throw new NotFoundException('Pick movement not found');

    // Create ship movement
    const shipMovement = await this.createMovement(organizationId, userId, {
      warehouse_id: data.warehouseId,
      movement_type: MovementType.SHIP,
      product_id: pickMovement.product_id,
      from_location_id: pickMovement.from_location_id,
      to_location_id: pickMovement.to_location_id,
      lot_number: pickMovement.lot_number,
      serial_number: pickMovement.serial_number,
      quantity: pickMovement.quantity,
      uom: pickMovement.uom,
      reference_id: pickMovement.reference_id,
      reference_type: pickMovement.reference_type,
      reference_number: pickMovement.reference_number,
      performed_by_id: userId,
      metadata: {
        carrier: data.carrier,
        tracking_number: data.trackingNumber,
        original_pick_movement_id: data.movementId,
      },
    });

    // Update inventory - reduce on hand
    const inventory = await this.inventoryRepo.findOne({
      where: {
        warehouse_id: data.warehouseId,
        product_id: pickMovement.product_id,
        location_id: pickMovement.from_location_id,
        lot_number: pickMovement.lot_number,
        serial_number: pickMovement.serial_number,
      },
    });

    if (inventory) {
      inventory.quantity_on_hand -= pickMovement.quantity;
      inventory.quantity_allocated -= pickMovement.quantity;
      await this.inventoryRepo.save(inventory);
    }

    return shipMovement;
  }

  async adjustInventory(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      productId: string;
      locationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      adjustmentType: 'increase' | 'decrease';
      quantity: number;
      uom: string;
      reason: string;
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ): Promise<WarehouseMovement> {
    await this.getWarehouseById(organizationId, data.warehouseId);

    const movementType = data.adjustmentType === 'increase' ? MovementType.ADJUSTMENT : MovementType.ADJUSTMENT;

    const movement = await this.createMovement(organizationId, userId, {
      warehouse_id: data.warehouseId,
      movement_type: movementType,
      product_id: data.productId,
      to_location_id: data.locationId,
      lot_number: data.lotNumber,
      serial_number: data.serialNumber,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.referenceId,
      reference_type: data.referenceType,
      reference_number: data.referenceNumber,
      performed_by_id: userId,
      metadata: {
        adjustment_type: data.adjustmentType,
        reason: data.reason,
      },
    });

    // Update inventory
    const inventoryQuery = this.inventoryRepo.createQueryBuilder('inv')
      .where('inv.warehouse_id = :warehouseId', { warehouseId: data.warehouseId })
      .andWhere('inv.product_id = :productId', { productId: data.productId });

    if (data.locationId) inventoryQuery.andWhere('inv.location_id = :locationId', { locationId: data.locationId });
    if (data.lotNumber) inventoryQuery.andWhere('inv.lot_number = :lotNumber', { lotNumber: data.lotNumber });
    if (data.serialNumber) inventoryQuery.andWhere('inv.serial_number = :serialNumber', { serialNumber: data.serialNumber });

    const inventory = await inventoryQuery.getOne();
    if (inventory) {
      if (data.adjustmentType === 'increase') {
        inventory.quantity_on_hand += data.quantity;
      } else {
        if (inventory.quantity_on_hand < data.quantity) {
          throw new BadRequestException('Insufficient inventory for decrease adjustment');
        }
        inventory.quantity_on_hand -= data.quantity;
      }
      await this.inventoryRepo.save(inventory);
    }

    return movement;
  }

  async transferInventory(
    organizationId: string,
    userId: string,
    data: {
      fromWarehouseId: string;
      toWarehouseId: string;
      productId: string;
      quantity: number;
      uom: string;
      fromLocationId?: string;
      toLocationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ): Promise<{ transferOut: WarehouseMovement; transferIn: WarehouseMovement }> {
    await this.getWarehouseById(organizationId, data.fromWarehouseId);
    await this.getWarehouseById(organizationId, data.toWarehouseId);

    // Transfer out
    const transferOut = await this.createMovement(organizationId, userId, {
      warehouse_id: data.fromWarehouseId,
      movement_type: MovementType.TRANSFER_OUT,
      product_id: data.productId,
      from_location_id: data.fromLocationId,
      to_location_id: data.toLocationId,
      lot_number: data.lotNumber,
      serial_number: data.serialNumber,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.referenceId,
      reference_type: data.referenceType,
      reference_number: data.referenceNumber,
      performed_by_id: userId,
      metadata: { destination_warehouse: data.toWarehouseId },
    });

    // Transfer in
    const transferIn = await this.createMovement(organizationId, userId, {
      warehouse_id: data.toWarehouseId,
      movement_type: MovementType.TRANSFER_IN,
      product_id: data.productId,
      from_location_id: data.fromLocationId,
      to_location_id: data.toLocationId,
      lot_number: data.lotNumber,
      serial_number: data.serialNumber,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.referenceId,
      reference_type: data.referenceType,
      reference_number: data.referenceNumber,
      performed_by_id: userId,
      metadata: { source_warehouse: data.fromWarehouseId },
    });

    return { transferOut, transferIn };
  }

  async getInventory(
    organizationId: string,
    warehouseId: string,
    filters?: { productId?: string; locationId?: string; status?: InventoryStatus; lotNumber?: string },
  ): Promise<WarehouseInventory[]> {
    const qb = this.inventoryRepo
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.product', 'p')
      .leftJoinAndSelect('inv.location', 'loc')
      .where('inv.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.productId) qb.andWhere('inv.product_id = :productId', { productId: filters.productId });
    if (filters?.locationId) qb.andWhere('inv.location_id = :locationId', { locationId: filters.locationId });
    if (filters?.status) qb.andWhere('inv.status = :status', { status: filters.status });
    if (filters?.lotNumber) qb.andWhere('inv.lot_number = :lotNumber', { lotNumber: filters.lotNumber });

    return qb.orderBy('inv.created_at', 'DESC').getMany();
  }

  // ==================== MOVEMENT HISTORY ====================

  private async createMovement(
    organizationId: string,
    userId: string,
    data: {
      warehouse_id: string;
      movement_type: MovementType;
      product_id: string;
      from_location_id?: string;
      to_location_id?: string;
      lot_number?: string;
      serial_number?: string;
      quantity: number;
      uom: string;
      reference_id?: string;
      reference_type?: string;
      reference_number?: string;
      performed_by_id?: string;
      quality_check?: WarehouseMovement['quality_check'];
      metadata?: Record<string, any>;
    },
  ): Promise<WarehouseMovement> {
    const movement = this.movementRepo.create({
      warehouse_id: data.warehouse_id,
      movement_type: data.movement_type,
      product_id: data.product_id,
      from_location_id: data.from_location_id,
      to_location_id: data.to_location_id,
      lot_number: data.lot_number,
      serial_number: data.serial_number,
      quantity: data.quantity,
      uom: data.uom,
      reference_id: data.reference_id,
      reference_type: data.reference_type,
      reference_number: data.reference_number,
      performed_by_id: data.performed_by_id,
      quality_check: data.quality_check,
    });

    const saved = await this.movementRepo.save(movement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'warehouse_movement_created',
      resource_type: 'warehouse_movement',
      resource_id: saved.id,
      metadata: { type: data.movement_type, product: data.product_id, quantity: data.quantity },
    });

    return saved;
  }

  async getMovements(
    organizationId: string,
    warehouseId: string,
    filters?: { movementType?: MovementType; productId?: string; fromDate?: Date; toDate?: Date },
  ): Promise<WarehouseMovement[]> {
    const qb = this.movementRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.product', 'p')
      .leftJoinAndSelect('m.fromLocation', 'fl')
      .leftJoinAndSelect('m.toLocation', 'tl')
      .leftJoinAndSelect('m.performedBy', 'u')
      .where('m.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.movementType) qb.andWhere('m.movement_type = :movementType', { movementType: filters.movementType });
    if (filters?.productId) qb.andWhere('m.product_id = :productId', { productId: filters.productId });
    if (filters?.fromDate) qb.andWhere('m.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('m.created_at <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  // ==================== WAVE MANAGEMENT ====================

  async createWave(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      name?: string;
      criteria: WarehouseWave['criteria'];
    },
  ): Promise<WarehouseWave> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    const waveNumber = await this.generateWaveNumber(organizationId);

    const wave = this.waveRepo.create({
      warehouse_id: data.warehouseId,
      wave_number: waveNumber,
      name: data.name,
      criteria: data.criteria,
      status: WaveStatus.PLANNED,
      created_by_id: userId,
    });

    return this.waveRepo.save(wave);
  }

  private async findWaveInOrg(waveId: string, organizationId: string): Promise<WarehouseWave | null> {
    return this.waveRepo
      .createQueryBuilder('w')
      .innerJoin('w.warehouse', 'wh')
      .where('w.id = :waveId', { waveId })
      .andWhere('wh.organization_id = :orgId', { org_id: organizationId })
      .getOne();
  }

  async releaseWave(organizationId: string, waveId: string, userId: string): Promise<WarehouseWave> {
    const wave = await this.findWaveInOrg(waveId, organizationId);
    if (!wave) throw new NotFoundException('Wave not found');

    wave.status = WaveStatus.RELEASED;
    wave.released_at = new Date();
    wave.released_by_id = userId;
    return this.waveRepo.save(wave);
  }

  async getWaves(
    organizationId: string,
    warehouseId: string,
    filters?: { status?: WaveStatus; fromDate?: Date; toDate?: Date },
  ): Promise<WarehouseWave[]> {
    const qb = this.waveRepo
      .createQueryBuilder('w')
      .innerJoin('w.warehouse', 'wh')
      .leftJoinAndSelect('w.releasedBy', 'releaser')
      .leftJoinAndSelect('w.createdBy', 'creator')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .andWhere('w.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.status) qb.andWhere('w.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('w.planned_start >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('w.planned_end <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('w.created_at', 'DESC').getMany();
  }

  private async generateWaveNumber(organizationId: string): Promise<string> {
    const count = await this.waveRepo
      .createQueryBuilder('w')
      .innerJoin('w.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .getCount();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `WAV-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== TASK MANAGEMENT ====================

  async createTask(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      waveId?: string;
      taskType: TaskType;
      orderId?: string;
      orderLineId?: string;
      productId: string;
      fromLocationId?: string;
      toLocationId?: string;
      lotNumber?: string;
      quantity: number;
      uom: string;
      priority?: number;
      assignedToId?: string;
      verification?: WarehouseTask['verification'];
    },
  ): Promise<WarehouseTask> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    const taskNumber = await this.generateTaskNumber(organizationId);

    const task = this.taskRepo.create({
      warehouse_id: data.warehouseId,
      wave_id: data.waveId,
      task_type: data.taskType,
      task_number: taskNumber,
      order_id: data.orderId,
      order_line_id: data.orderLineId,
      product_id: data.productId,
      from_location_id: data.fromLocationId,
      to_location_id: data.toLocationId,
      lot_number: data.lotNumber,
      quantity: data.quantity,
      uom: data.uom,
      priority: data.priority || 0,
      assigned_to_id: data.assignedToId,
      verification: data.verification,
      status: TaskStatus.PENDING,
    });

    return this.taskRepo.save(task);
  }

  private async findTaskInOrg(taskId: string, organizationId: string): Promise<WarehouseTask | null> {
    return this.taskRepo
      .createQueryBuilder('t')
      .innerJoin('t.warehouse', 'wh')
      .where('t.id = :taskId', { taskId })
      .andWhere('wh.organization_id = :orgId', { org_id: organizationId })
      .getOne();
  }

  async assignTask(
    organizationId: string,
    taskId: string,
    userId: string,
    assignedToId: string,
  ): Promise<WarehouseTask> {
    const task = await this.findTaskInOrg(taskId, organizationId);
    if (!task) throw new NotFoundException('Task not found');

    task.assigned_to_id = assignedToId;
    task.status = TaskStatus.ASSIGNED;
    task.assigned_at = new Date();
    return this.taskRepo.save(task);
  }

  async startTask(organizationId: string, taskId: string, userId: string): Promise<WarehouseTask> {
    const task = await this.findTaskInOrg(taskId, organizationId);
    if (!task) throw new NotFoundException('Task not found');

    task.status = TaskStatus.IN_PROGRESS;
    task.started_at = new Date();
    return this.taskRepo.save(task);
  }

  async completeTask(
    organizationId: string,
    taskId: string,
    userId: string,
    data: {
      actualQuantity?: number;
      verification?: WarehouseTask['verification'];
      exceptions?: WarehouseTask['exceptions'];
    },
  ): Promise<WarehouseTask> {
    const task = await this.findTaskInOrg(taskId, organizationId);
    if (!task) throw new NotFoundException('Task not found');

    task.status = TaskStatus.COMPLETED;
    task.completed_at = new Date();
    task.actual_duration_seconds = Math.floor((task.completed_at.getTime() - task.started_at!.getTime()) / 1000);
    if (data.verification) task.verification = data.verification;
    if (data.exceptions) task.exceptions = data.exceptions;
    if (data.actualQuantity !== undefined) task.quantity = data.actualQuantity;

    return this.taskRepo.save(task);
  }

  async getTasks(
    organizationId: string,
    warehouseId: string,
    filters?: { waveId?: string; assignedToId?: string; taskType?: TaskType; status?: TaskStatus },
  ): Promise<WarehouseTask[]> {
    const qb = this.taskRepo
      .createQueryBuilder('t')
      .innerJoin('t.warehouse', 'wh')
      .leftJoinAndSelect('t.product', 'p')
      .leftJoinAndSelect('t.fromLocation', 'fl')
      .leftJoinAndSelect('t.toLocation', 'tl')
      .leftJoinAndSelect('t.assignedTo', 'u')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .andWhere('t.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.waveId) qb.andWhere('t.wave_id = :waveId', { waveId: filters.waveId });
    if (filters?.assignedToId) qb.andWhere('t.assigned_to_id = :assignedToId', { assignedToId: filters.assignedToId });
    if (filters?.taskType) qb.andWhere('t.task_type = :taskType', { taskType: filters.taskType });
    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });

    return qb.orderBy('t.priority', 'DESC').addOrderBy('t.created_at', 'ASC').getMany();
  }

  private async generateTaskNumber(organizationId: string): Promise<string> {
    const count = await this.taskRepo
      .createQueryBuilder('t')
      .innerJoin('t.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .getCount();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `TSK-${dateStr}-${String(count + 1).padStart(8, '0')}`;
  }

  // ==================== EQUIPMENT MANAGEMENT ====================

  async createEquipment(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      code: string;
      name: string;
      type: EquipmentType;
      model?: string;
      serialNumber?: string;
      purchaseDate?: Date;
      warrantyExpiry?: Date;
      specifications?: Record<string, any>;
      maintenanceSchedule?: WarehouseEquipment['maintenance_schedule'];
    },
  ): Promise<WarehouseEquipment> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    const existing = await this.equipmentRepo.findOne({
      where: { warehouse_id: data.warehouseId, code: data.code },
    });
    if (existing) throw new BadRequestException('Equipment with this code already exists');

    const equipment = this.equipmentRepo.create({
      warehouse_id: data.warehouseId,
      code: data.code,
      name: data.name,
      type: data.type,
      model: data.model,
      serial_number: data.serialNumber,
      purchase_date: data.purchaseDate,
      warranty_expiry: data.warrantyExpiry,
      specifications: data.specifications,
      maintenance_schedule: data.maintenanceSchedule,
      status: 'available',
      telemetry: {
        hours_operated: 0,
        distance_traveled: 0,
        last_heartbeat: new Date().toISOString(),
      },
    });

    return this.equipmentRepo.save(equipment);
  }

  async getEquipment(
    organizationId: string,
    warehouseId: string,
    filters?: { type?: EquipmentType; status?: string },
  ): Promise<WarehouseEquipment[]> {
    const qb = this.equipmentRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.assignedOperator', 'op')
      .where('e.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.type) qb.andWhere('e.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('e.status = :status', { status: filters.status });

    return qb.orderBy('e.created_at', 'DESC').getMany();
  }

  // ==================== LABOR TRACKING ====================

  async recordLabor(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      date: Date;
      shifts: WarehouseLabor['shifts'];
      productivity: WarehouseLabor['productivity'];
      quality?: WarehouseLabor['quality'];
      safety?: WarehouseLabor['safety'];
      overtimeMinutes?: number;
    },
  ): Promise<WarehouseLabor> {
    await this.validateOrgAccess(userId, organizationId);
    await this.getWarehouseById(organizationId, data.warehouseId);

    const labor = this.laborRepo.create({
      warehouse_id: data.warehouseId,
      user_id: userId,
      date: data.date,
      shifts: data.shifts,
      productivity: data.productivity,
      quality: data.quality,
      safety: data.safety,
      overtime_minutes: data.overtimeMinutes || 0,
    });

    return this.laborRepo.save(labor);
  }

  async getLaborRecords(
    organizationId: string,
    warehouseId: string,
    filters?: { userId?: string; fromDate?: Date; toDate?: Date },
  ): Promise<WarehouseLabor[]> {
    const qb = this.laborRepo
      .createQueryBuilder('l')
      .innerJoin('l.warehouse', 'wh')
      .leftJoinAndSelect('l.user', 'u')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .andWhere('l.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.userId) qb.andWhere('l.user_id = :userId', { userId: filters.userId });
    if (filters?.fromDate) qb.andWhere('l.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('l.date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('l.date', 'DESC').getMany();
  }

  // ==================== KPI TRACKING ====================

  async recordDailyKPIs(organizationId: string, warehouseId: string, date: Date = new Date()): Promise<WarehouseKPIs> {
    // Aggregate KPIs from various sources
    // For now, create a basic KPI record

    const kpis = this.kpiRepo.create({
      warehouse_id: warehouseId,
      date: date,
      receiving: {
        volume: 0,
        lines: 0,
        receipts_processed: 0,
        avg_receiving_time_minutes: 0,
        dock_utilization_pct: 0,
        damage_rate_pct: 0,
        accuracy_rate_pct: 100,
      },
      putaway: {
        volume: 0,
        lines: 0,
        avg_putaway_time_minutes: 0,
        location_accuracy_pct: 100,
        travel_distance_pct: 0,
      },
      storage: {
        utilization_pct: 0,
        pallet_positions_used: 0,
        pallet_positions_available: 0,
        cube_utilization_pct: 0,
        inventory_accuracy_pct: 100,
        expired_damaged_value: 0,
      },
      picking: {
        orders_picked: 0,
        lines_picked: 0,
        units_picked: 0,
        avg_lines_per_order: 0,
        pick_accuracy_pct: 100,
        travel_per_pick_meters: 0,
        picks_per_hour: 0,
      },
      packing: {
        orders_packed: 0,
        cartons_used: 0,
        avg_pack_time_minutes: 0,
        carton_utilization_pct: 0,
        shipping_label_accuracy_pct: 100,
      },
      shipping: {
        orders_shipped: 0,
        on_time_shipments: 0,
        late_shipments: 0,
        avg_shipping_time_minutes: 0,
        carrier_compliance_pct: 100,
      },
      returns: {
        returns_received: 0,
        returns_processed: 0,
        avg_processing_time_hours: 0,
        restock_rate_pct: 100,
      },
      inventory: {
        cycle_counts_completed: 0,
        cycle_count_accuracy_pct: 100,
        adjustments_count: 0,
        adjustment_value: 0,
        shrinkage_rate_pct: 0,
      },
      labor: {
        total_hours: 0,
        productive_hours: 0,
        labor_cost: 0,
        cost_per_order: 0,
        cost_per_line: 0,
        overtime_pct: 0,
      },
      overall: {
        order_accuracy_pct: 100,
        on_time_shipping_pct: 100,
        perfect_order_pct: 100,
        backorder_rate_pct: 0,
        inventory_turns: 0,
        carrying_cost_pct: 0,
      },
    });

    return this.kpiRepo.save(kpis);
  }

  async getKPIs(
    organizationId: string,
    warehouseId: string,
    filters?: { fromDate?: Date; toDate?: Date },
  ): Promise<WarehouseKPIs[]> {
    const qb = this.kpiRepo
      .createQueryBuilder('k')
      .innerJoin('k.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { org_id: organizationId })
      .andWhere('k.warehouse_id = :warehouseId', { warehouseId });

    if (filters?.fromDate) qb.andWhere('k.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('k.date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('k.date', 'DESC').getMany();
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailyKPIAggregation(): Promise<void> {
    const warehouses = await this.warehouseRepo.find({ where: { status: WarehouseStatus.ACTIVE } });
    for (const warehouse of warehouses) {
      try {
        await this.recordDailyKPIs(warehouse.organization_id, warehouse.id);
      } catch (error) {
        this.logger.error(`Daily KPI aggregation failed for warehouse ${warehouse.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkEquipmentMaintenance(): Promise<void> {
    // Check equipment maintenance schedules
    this.logger.log('Checking equipment maintenance schedules');
  }

  // ==================== ADVANCED WAREHOUSE FUNCTIONS ====================

  /**
   * Warehouse analytics - needs organization isolation
   */
  async getWarehouseAnalytics(
    organizationId: string,
    warehouseId: string,
    options?: { fromDate?: Date; toDate?: Date; metrics?: string[] }
  ): Promise<any> {
    const warehouse = await this.getWarehouseById(organizationId, warehouseId);
    const [inventorySummary, movementSummary, kpiSummary] = await Promise.all([
      this.getInventorySummary(organizationId, warehouseId, options),
      this.getMovementSummary(organizationId, warehouseId, options),
      this.getKPIs(organizationId, warehouseId, options),
    ]);

    return {
      warehouse: {
        id: warehouse.id,
        code: warehouse.code,
        name: warehouse.name,
        type: warehouse.type,
        status: warehouse.status,
      },
      inventory: inventorySummary,
      movements: movementSummary,
      kpis: kpiSummary,
      lastUpdated: new Date(),
    };
  }

  /**
   * Get inventory summary with value analytics
   */
  async getInventorySummary(
    warehouseId: string,
    options?: { fromDate?: Date; toDate?: Date }
  ): Promise<any> {
    const inventory = await this.inventoryRepo.find({
      where: { warehouse_id: warehouseId },
      relations: ['product'],
    });

    const totalValue = inventory.reduce(
      (sum, item) => sum + (Number(item.quantity_on_hand) * Number(item.cost?.unit_cost || 0)),
      0
    );

    const byStatus = inventory.reduce((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + Number(item.quantity_on_hand);
      return acc;
    }, {} as Record<string, number>);

    const byCategory = inventory
      .filter((item) => item.product?.category)
      .reduce((acc, item) => {
        const cat = item.product!.category;
        acc[cat] = (acc[cat] || 0) + Number(item.quantity_on_hand);
        return acc;
      }, {} as Record<string, number>);

    return {
      totalItems: inventory.length,
      totalQuantity: inventory.reduce((sum, item) => sum + Number(item.quantity_on_hand), 0),
      totalValue: round2(totalValue),
      byStatus,
      byCategory,
      expiredItems: inventory.filter((i) => i.expiry_date && new Date(i.expiry_date) < new Date()).length,
      damagedItems: inventory.filter((i) => i.status === InventoryStatus.DAMAGED).length,
    };
  }

  /**
   * Get movement summary and trending
   */
  async getMovementSummary(
    warehouseId: string,
    options?: { fromDate?: Date; toDate?: Date }
  ): Promise<any> {
    const movements = await this.movementRepo.find({
      where: { warehouse_id: warehouseId },
      relations: ['product'],
    });

    const byType = movements.reduce((acc, mov) => {
      acc[mov.movement_type] = (acc[mov.movement_type] || 0) + Number(mov.quantity);
      return acc;
    }, {} as Record<string, number>);

    const inbound = movements.filter((m) => [MovementType.RECEIPT, MovementType.TRANSFER_IN].includes(m.movement_type));
    const outbound = movements.filter((m) => [MovementType.SHIP, MovementType.TRANSFER_OUT, MovementType.DISCOSAL].includes(m.movement_type));

    return {
      totalMovements: movements.length,
      inboundCount: inbound.length,
      outboundCount: outbound.length,
      inboundQty: inbound.reduce((sum, m) => sum + Number(m.quantity), 0),
      outboundQty: outbound.reduce((sum, m) => sum + Number(m.quantity), 0),
      byType,
      averageDwellHours: this.calculateAverageDwell(movements),
    };
  }

  private calculateAverageDwell(movements: WarehouseMovement[]): number {
    const completed = movements.filter((m) => m.completed_at);
    if (completed.length === 0) return 0;
    const totalHours = completed.reduce((sum, m) => {
      const start = new Date(m.started_at || m.created_at).getTime();
      const end = new Date(m.completed_at!).getTime();
      return sum + (end - start) / (1000 * 60 * 60);
    }, 0);
    return totalHours / completed.length;
  }

  /**
   * Cycle count inventory - physical verification
   */
  async cycleCount(
    organizationId: string,
    userId: string,
    data: {
      warehouseId: string;
      productId?: string;
      locationId?: string;
      countedQuantity: number;
      uom: string;
      lotNumber?: string;
      serialNumbers?: string[];
      notes?: string;
    }
  ): Promise<WarehouseMovement> {
    await this.validateOrgAccess(userId, organizationId);

    // Find the inventory item
    const inventoryQuery = this.inventoryRepo.createQueryBuilder('inv')
      .where('inv.warehouse_id = :warehouseId', { warehouseId: data.warehouseId })
      .andWhere('inv.status = :status', { status: InventoryStatus.AVAILABLE });

    if (data.productId) inventoryQuery.andWhere('inv.product_id = :productId', { productId: data.productId });
    if (data.locationId) inventoryQuery.andWhere('inv.location_id = :locationId', { locationId: data.locationId });
    if (data.lotNumber) inventoryQuery.andWhere('inv.lot_number = :lotNumber', { lotNumber: data.lotNumber });

    const inventory = await inventoryQuery.getOne();
    if (!inventory) throw new NotFoundException('Inventory item not found for cycle count');

    // Create cycle count movement
    const movement = await this.createMovement(
      organizationId,
      userId,
      {
        warehouse_id: data.warehouseId,
        movement_type: MovementType.CYCLE_COUNT,
        product_id: inventory.product_id,
        location_id: inventory.location_id,
        lot_number: data.lotNumber || inventory.lot_number,
        serial_number: undefined,
        quantity: data.countedQuantity,
        uom: data.uom,
        performed_by_id: userId,
        metadata: {
          cycle_count_notes: data.notes,
          counted_quantity: data.countedQuantity,
          system_quantity: Number(inventory.quantity_on_hand),
          variance: data.countedQuantity - Number(inventory.quantity_on_hand),
        },
      }
    );

    // Update inventory with counted quantity
    inventory.quantity_on_hand = data.countedQuantity;
    inventory.last_counted_at = new Date();
    inventory.last_counted_by_id = userId;
    await this.inventoryRepo.save(inventory);

    return movement;
  }

  /**
   * Generate picking optimization - bin location suggestions
   */
  async optimizePicking(
    organizationId: string,
    warehouseId: string,
    options?: {
      productId: string;
      orderId: string;
      preferredZones?: string[];
      avoidZones?: string[];
    }
  ): Promise<{ recommendedLocationId: string; path: string[] }> {
    // Find available inventory in preferred zones first
    let location = await this.inventoryRepo.findOne({
      where: {
        warehouse_id: warehouseId,
        product_id: options!.productId,
        location_id: In((
          await this.locationRepo.find({
            where: {
              warehouse_id: warehouseId,
              is_active: true,
              is_pickable: true,
              zone_id: In(options!.preferredZones || []),
            },
            select: ['id'],
          }).then(res => res.map(r => r.id))
        )),
        quantity_on_hand: MoreThan(0),
        status: InventoryStatus.AVAILABLE,
      },
      relations: ['location'],
    });

    // Fallback to any available pickable location
    if (!location) {
      location = await this.inventoryRepo.findOne({
        where: {
          warehouse_id: warehouseId,
          product_id: options!.productId,
          quantity_on_hand: MoreThan(0),
          status: InventoryStatus.AVAILABLE,
        },
        relations: ['location'],
      });
    }

    if (!location) {
      throw new BadRequestException('No available inventory found for picking');
    }

    // Generate optimized path (simplified - would integrate with pathfinding algorithm)
    const path = await this.generateOptimizedPath(warehouseId, location.location_id, options!.orderId);

    return {
      recommendedLocationId: location.location_id,
      path,
    };
  }

  private async generateOptimizedPath(
    warehouseId: string,
    startLocationId: string,
    orderId: string
  ): Promise<string[]> {
    // Simplified path generation - integrate with actual WMS routing
    const locations = await this.locationRepo.find({
      where: { warehouse_id: warehouseId, is_pickable: true },
      order: { code: 'ASC' },
      take: 10,
    });

    const startIdx = locations.findIndex((l) => l.id === startLocationId);
    const path: string[] = [startLocationId];

    for (let i = 1; i < Math.min(5, locations.length - startIdx); i++) {
      path.push(locations[startIdx + i].id);
    }

    return path;
  }

  /**
   * Zone replenishment - find items needing restock in zones
   */
  async getZoneReplenishmentNeeds(
    organizationId: string,
    warehouseId: string,
    options?: {
      minStockThreshold?: number;
      sortBy?: 'proximity' | 'urgency';
    }
  ): Promise<Array<{
    locationId: string;
    productId: string;
    currentQty: number;
    recommendedQty: number;
    urgency: 'high' | 'medium' | 'low';
  }>> {
    const locations = await this.locationRepo.find({
      where: { warehouse_id: warehouseId, is_replenishable: true },
    });

    const results: Array<{
      locationId: string;
      productId: string;
      currentQty: number;
      recommendedQty: number;
      urgency: 'high' | 'medium' | 'low';
    }> = [];

    for (const location of locations) {
      const inventory = await this.inventoryRepo.find({
        where: {
          warehouse_id: warehouseId,
          location_id: location.id,
          status: InventoryStatus.AVAILABLE,
        },
      });

      for (const item of inventory) {
        const minQty = Number(item.quantity_on_hand);
        const allocQty = Number(item.quantity_allocated);
        const availableQty = minQty - allocQty;

        if (availableQty <= (options?.minStockThreshold || 10)) {
          const recommendedQty = Math.max(0, 100 - availableQty);
          const urgency: 'high' | 'medium' | 'low' = availableQty <= 0 ? 'high' : availableQty < 5 ? 'medium' : 'low';

          results.push({
            locationId: location.id,
            productId: item.product_id,
            currentQty: availableQty,
            recommendedQty,
            urgency,
          });
        }
      }
    }

    return results.sort((a, b) => {
      if (options?.sortBy === 'urgency') {
        const order = { high: 0, medium: 1, low: 2 };
        return order[a.urgency] - order[b.urgency];
      }
      return a.currentQty - b.currentQty;
    });
  }

  /**
   * Wave optimization - auto-schedule waves based on business rules
   */
  async autoScheduleWave(
    organizationId: string,
    warehouseId: string,
    options?: {
      priority: 'order_count' | 'high_value' | 'urgent';
      timeWindow?: { start: string; end: string };
    }
  ): Promise<WarehouseWave> {
    // Get pending tasks to create wave from
    const pendingTasks = await this.taskRepo.find({
      where: {
        warehouse_id: warehouseId,
        status: TaskStatus.PENDING,
      },
      order: {
        priority: 'DESC',
        created_at: 'ASC',
      },
      take: 100,
    });

    if (pendingTasks.length === 0) {
      throw new BadRequestException('No pending tasks found for wave creation');
    }

    // Determine wave priority and timing
    const waveNumber = await this.generateWaveNumber(organizationId);
    const now = new Date();
    const waveEnd = new Date(now.getTime() + 4 * 60 * 60 * 1000); // 4 hour window

    const wave = this.waveRepo.create({
      warehouse_id: warehouseId,
      wave_number: waveNumber,
      name: `Auto-scheduled Wave ${new Date().toISOString().toLocaleDateString()}`,
      criteria: {
        order_types: ['standard'],
        priority: ['high', 'medium'],
      },
      status: WaveStatus.PLANNED,
      planned_start: now,
      planned_end: waveEnd,
      created_by_id: (pendingTasks[0]?.performed_by_id) || undefined,
    });

    return this.waveRepo.save(wave);
  }

  /**
   * Digital twin integration - export current warehouse state
   */
  async exportDigitalTwinState(organizationId: string, warehouseId: string): Promise<any> {
    const warehouse = await this.getWarehouseById(organizationId, warehouseId);
    const [zones, locations, inventory, equipment] = await Promise.all([
      this.getZones(organizationId, warehouseId),
      this.getLocations(organizationId, warehouseId),
      this.getInventory(organizationId, warehouseId),
      this.getEquipment(organizationId, warehouseId),
    ]);

    return {
      timestamp: new Date().toISOString(),
      warehouse,
      zones: zones.map((z) => ({
        id: z.id,
        code: z.code,
        name: z.name,
        type: z.type,
        boundaries: z.boundaries,
        capacity: z.capacity,
      })),
      locations: locations.map((l) => ({
        id: l.id,
        code: l.code,
        type: l.type,
        coordinates: l.coordinates,
        dimensions: l.dimensions,
        contents: l.current_contents,
      })),
      inventorySummary: inventory.reduce(
        (acc, inv) => {
          acc[inv.product_id] = {
            quantity: Number(inv.quantity_on_hand),
            locationId: inv.location_id,
            lotNumber: inv.lot_number,
            status: inv.status,
          };
          return acc;
        },
        {} as Record<string, any>
      ),
      equipment: equipment.map((e) => ({
        id: e.id,
        code: e.code,
        name: e.name,
        type: e.type,
        status: e.status,
        location: e.location,
        maintenance: e.maintenance_schedule,
      })),
    };
  }

  /**
   * Safety stock calculation using statistical methods
   */
  async calculateSafetyStock(
    organizationId: string,
    productId: string,
    options?: {
      leadTimeDays?: number;
      serviceLevel?: number; // 0.95 = 95% service level
      lookbackPeriods?: number;
    }
  ): Promise<{
    safetyStock: number;
    reorderPoint: number;
    demandStdDev: number;
    leadTimeDemand: number;
  }> {
    const leadTimeDays = options?.leadTimeDays || 7;
    const serviceLevel = options?.serviceLevel || 0.95;
    const lookbackPeriods = options?.lookbackPeriods || 90;

    // Get historical demand data
    const movements = await this.movementRepo.find({
      where: {
        product_id: productId,
        movement_type: In([MovementType.SHIP, MovementType.DAMAGE]),
      },
    });

    const since = new Date();
    since.setDate(since.getDate() - lookbackPeriods);

    const demandValues = movements
      .filter((m) => new Date(m.created_at) >= since)
      .map((m) => Number(m.quantity));

    if (demandValues.length < 2) {
      throw new BadRequestException('Insufficient historical data for safety stock calculation');
    }

    // Calculate standard deviation
    const mean = demandValues.reduce((sum, v) => sum + v, 0) / demandValues.length;
    const variance = demandValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (demandValues.length - 1);
    const demandStdDev = Math.sqrt(variance);

    // Z-score for service level (approximation)
    const zScore = serviceLevel === 0.95 ? 1.645 : serviceLevel === 0.99 ? 2.326 : 1.28;

    // Daily demand and lead time
    const dailyDemand = mean / 30;
    const leadTimeDemand = dailyDemand * leadTimeDays;
    const safetyStock = zScore * demandStdDev * Math.sqrt(leadTimeDays / 30);

    return {
      safetyStock: Math.ceil(safetyStock),
      reorderPoint: Math.ceil(dailyDemand * leadTimeDays + safetyStock),
      demandStdDev: round2(demandStdDev),
      leadTimeDemand: round2(leadTimeDemand),
    };
  }

  /**
   * Equipment utilization analytics
   */
  async getEquipmentUtilization(
    organizationId: string,
    warehouseId: string,
    options?: { hoursAgo?: number }
  ): Promise<{
    total: number;
    inUse: number;
    available: number;
    maintenance: number;
    utilizationRate: number;
    byType: Record<string, { total: number; utilization: number }>;
  }> {
    const equipment = await this.getEquipment(organizationId, warehouseId);

    const statusCounts = equipment.reduce((acc, eq) => {
      acc[eq.status] = (acc[eq.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const total = equipment.length;
    const inUse = statusCounts['in_use'] || 0;
    const maintenance = statusCounts['maintenance'] || 0;
    const available = statusCounts['available'] || 0;

    const utilizationRate = total > 0 ? ((total - available - maintenance) / total) * 100 : 0;

    const byType = equipment.reduce((acc, eq) => {
      if (!acc[eq.type]) acc[eq.type] = { total: 0, utilization: 0 };
      acc[eq.type].total += 1;
      if (eq.status === 'in_use') acc[eq.type].utilization += 1;
      return acc;
    }, {} as Record<string, { total: number; utilization: number }>);

    for (const type in byType) {
      byType[type].utilization = (byType[type].utilization / byType[type].total) * 100;
    }

    return {
      total,
      inUse,
      available,
      maintenance,
      utilizationRate: round2(utilizationRate),
      byType,
    };
  }

  /**
   * Get barcode scan integration for inventory
   */
  async processBarcodeScan(
    organizationId: string,
    userId: string,
    data: {
      barcode: string;
      action: 'locate' | 'adjust' | 'transfer';
      locationId?: string;
      quantity?: number;
    }
  ): Promise<any> {
    // Lookup inventory by barcode (lot/serial number or product code)
    let inventory = await this.inventoryRepo.findOne({
      where: {
        warehouse_id: In((await this.orgWarehouseIds(organizationId))),
        lot_number: data.barcode,
        status: InventoryStatus.AVAILABLE,
      },
      relations: ['product', 'location'],
    });

    if (!inventory) {
      // Try as serial number
      inventory = await this.inventoryRepo.findOne({
        where: {
          warehouse_id: In((await this.orgWarehouseIds(organizationId))),
          serial_number: data.barcode,
        },
        relations: ['product', 'location'],
      });
    }

    if (!inventory && data.action === 'locate') {
      return { found: false, message: 'Item not found in inventory' };
    }

    if (!inventory) {
      throw new BadRequestException('Item not found in inventory');
    }

    const result: any = {
      found: true,
      productId: inventory.product_id,
      currentLocation: inventory.location_id,
      currentQuantity: Number(inventory.quantity_on_hand),
      product: inventory.product?.name || 'Unknown',
    };

    if (data.action === 'locate') {
      return result;
    }

    // Handle adjustment or transfer
    if (data.action === 'adjust' && data.quantity !== undefined) {
      const adjustment = await this.adjustInventory(
        organizationId,
        userId,
        {
          warehouseId: inventory.warehouse_id,
          productId: inventory.product_id,
          quantity: Math.abs(data.quantity),
          uom: inventory.uom,
          adjustmentType: data.quantity > 0 ? 'increase' : 'decrease',
          reason: 'Barcode scan adjustment',
        },
      );
      result.adjustment = adjustment;
      result.newQuantity = Number(inventory.quantity_on_hand) + (data.quantity > 0 ? data.quantity : -Math.abs(data.quantity));
      return result;
    }

    return result;
  }

  // ==================== PUTAWAY OPTIMIZATION ====================

  /**
   * Optimize putaway locations based on product characteristics
   */
  async optimizePutaway(
    organizationId: string,
    warehouseId: string,
    options?: {
      items: Array<{
        inventoryId: string;
        quantity: number;
        priority?: 'high' | 'medium' | 'low';
        requiresCold?: boolean;
        hazmatAllowed?: boolean;
      }>;
      algorithm?: 'nearest' | 'cluster' | 'zone' | 'hybrid';
    }
  ): Promise<{
    assignments: Array<{
      inventoryId: string;
      locationId: string;
      distanceFromDock: number;
    }>;
    totalDistance: number;
    zonesUsed: number;
  }> {
    const locations = await this.locationRepo.find({
      where: {
        warehouse_id: warehouseId,
        is_active: true,
        is_replenishable: true,
      },
    });

    if (!options?.items || options.items.length === 0) {
      return { assignments: [], totalDistance: 0, zonesUsed: 0 };
    }

    const assignments = [];
    const zonesUsed = new Set<string>();
    let totalDistance = 0;

    for (const item of options.items) {
      // Find best location based on algorithm and constraints
      let bestLocation: WarehouseLocation | null = null;
      let minDistance = Infinity;

      for (const loc of locations) {
        // Apply constraints
        if (item.requiresCold && loc.constraints?.temperature_range) continue;
        if (!item.hazmatAllowed && loc.constraints?.hazmat_allowed) continue;

        // Calculate distance penalty (simplified)
        const distancePenalty = this.calculateLocationScore(loc, item.priority || 'medium');

        if (distancePenalty < minDistance) {
          minDistance = distancePenalty;
          bestLocation = loc;
        }
      }

      if (bestLocation) {
        assignments.push({
          inventoryId: item.inventoryId,
          locationId: bestLocation.id,
          distanceFromDock: minDistance,
        });
        zonesUsed.add(bestLocation.zone_id || 'default');
        totalDistance += minDistance;
      }
    }

    return {
      assignments,
      totalDistance,
      zonesUsed: zonesUsed.size,
    };
  }

  private calculateLocationScore(
    location: WarehouseLocation,
    priority: 'high' | 'medium' | 'low'
  ): number {
    // Simplified scoring - lower is better
    // Would integrate with actual dock locations and paths
    const priorityMultiplier = priority === 'high' ? 1.5 : priority === 'medium' ? 1.0 : 0.8;
    const zonePenalty = location.type === LocationType.BIN ? 1 : 2;
    const pickPenalty = location.is_pickable ? 0 : 1;

    return (location.id.length * 0.1) * priorityMultiplier + zonePenalty + pickPenalty;
  }

  // ==================== INVENTORY VALUATION ====================

  /**
   * Calculate inventory valuation using different methods
   */
  async getInventoryValuation(
    warehouseId: string,
    method: 'FIFO' | 'LIFO' | 'WAC' | 'standard' = 'FIFO'
  ): Promise<{
    totalValue: number;
    byCategory: Array<{
      category: string;
      value: number;
      quantity: number;
    }>;
    byStatus: Array<{
      status: string;
      value: number;
      quantity: number;
    }>;
    method: string;
  }> {
    const inventory = await this.inventoryRepo.find({
      where: { warehouse_id: warehouseId },
      relations: ['product'],
    });

    const byCategory: Record<string, { value: number; quantity: number }> = {};
    const byStatus: Record<string, { value: number; quantity: number }> = {};
    let totalValue = 0;

    for (const item of inventory) {
      const cost = Number(item.cost?.unit_cost || 0);
      const qty = Number(item.quantity_on_hand);
      const value = cost * qty;

      // By category
      const category = item.product?.category || 'uncategorized';
      if (!byCategory[category]) {
        byCategory[category] = { value: 0, quantity: 0 };
      }
      byCategory[category].value += value;
      byCategory[category].quantity += qty;

      // By status
      if (!byStatus[item.status]) {
        byStatus[item.status] = { value: 0, quantity: 0 };
      }
      byStatus[item.status].value += value;
      byStatus[item.status].quantity += qty;

      totalValue += value;
    }

    return {
      totalValue: round2(totalValue),
      byCategory: Object.entries(byCategory).map(([category, data]) => ({
        category,
        value: round2(data.value),
        quantity: data.quantity,
      })),
      byStatus: Object.entries(byStatus).map(([status, data]) => ({
        status,
        value: round2(data.value),
        quantity: data.quantity,
      })),
      method,
    };
  }

  // ==================== WAVE MANAGEMENT ENHANCEMENTS ====================

  /**
   * Execute wave - progress through wave lifecycle
   */
  async executeWave(
    organizationId: string,
    waveId: string,
    userId: string,
  ): Promise<WarehouseWave> {
    const wave = await this.findWaveInOrg(waveId, organizationId);
    if (!wave) throw new NotFoundException('Wave not found');

    if (wave.status !== WaveStatus.RELEASED) {
      throw new BadRequestException('Wave must be released before execution');
    }

    wave.status = WaveStatus.IN_PROGRESS;
    wave.started_at = new Date();
    wave.started_by_id = userId;

    return this.waveRepo.save(wave);
  }

  /**
   * Complete wave
   */
  async completeWave(
    organizationId: string,
    waveId: string,
    userId: string,
  ): Promise<WarehouseWave> {
    const wave = await this.findWaveInOrg(waveId, organizationId);
    if (!wave) throw new NotFoundException('Wave not found');

    if (wave.status !== WaveStatus.IN_PROGRESS) {
      throw new BadRequestException('Wave must be in progress to complete');
    }

    wave.status = WaveStatus.COMPLETED;
    wave.completed_at = new Date();
    wave.completed_by_id = userId;

    // Update statistics
    const tasks = await this.taskRepo.find({ where: { wave_id: waveId } });
    wave.statistics = {
      total_orders: tasks.length,
      total_lines: tasks.reduce((sum, t) => sum + (Number(t.quantity) || 0), 0),
      total_quantity: tasks.reduce((sum, t) => sum + (Number(t.quantity) || 0), 0),
      total_weight: 0,
      estimated_pick_time_minutes: 0,
      actual_pick_time_minutes: 0,
      orders_completed: tasks.filter(t => t.status === TaskStatus.COMPLETED).length,
      lines_picked: tasks.filter(t => t.status === TaskStatus.COMPLETED).length,
      short_picks: 0,
    };

    return this.waveRepo.save(wave);
  }

  /**
   * Cancel wave
   */
  async cancelWave(
    organizationId: string,
    waveId: string,
    userId: string,
    reason?: string,
  ): Promise<WarehouseWave> {
    const wave = await this.findWaveInOrg(waveId, organizationId);
    if (!wave) throw new NotFoundException('Wave not found');

    wave.status = WaveStatus.CANCELLED;
    wave.cancelled_at = new Date();
    wave.cancelled_by_id = userId;

    if (reason) {
      wave.metadata = {
        ...wave.metadata,
        cancellation_reason: reason,
      };
    }

    return this.waveRepo.save(wave);
  }

  // ==================== LABOR OPTIMIZATION ====================

  /**
   * Analyze labor productivity and suggest improvements
   */
  async analyzeLaborProductivity(
    organizationId: string,
    warehouseId: string,
    options?: { fromDate?: Date; toDate?: Date; taskId?: string }
  ): Promise<{
    totalWorkers: number;
    avgTasksPerHour: number;
    avgProductivity: number;
    productivityByRole: Array<{
      role: string;
      avgTasksPerHour: number;
      avgQuality: number;
      count: number;
    }>;
    improvementOpportunities: string[];
  }> {
    const laborRecords = await this.getLaborRecords(organizationId, warehouseId, options);

    const totalWorkers = new Set(laborRecords.map(l => l.user_id)).size;
    const totalTasks = laborRecords.reduce((sum, l) => sum + l.shifts.length, 0);
    const totalMinutes = laborRecords.reduce(
      (sum, l) => sum + l.shifts.reduce((s, shift) => s + (
        new Date(`1970-01-01T${shift.end_time}`).getTime() -
        new Date(`1970-01-01T${shift.start_time}`).getTime()
      ) / 60000, 0),
      0
    );

    const avgTasksPerHour = totalMinutes > 0 ? totalTasks / (totalMinutes / 60) : 0;

    // Analyze by role
    const roleStats: Record<string, { tasks: number; minutes: number; quality: number; count: number }> = {};

    for (const record of laborRecords) {
      for (const shift of record.shifts) {
        const role = shift.role;
        if (!roleStats[role]) {
          roleStats[role] = { tasks: 0, minutes: 0, quality: 0, count: 0 };
        }
        roleStats[role].tasks += record.productivity.tasks_completed;
        roleStats[role].minutes += (
          new Date(`1970-01-01T${shift.end_time}`).getTime() -
          new Date(`1970-01-01T${shift.start_time}`).getTime()
        ) / 60000;
        roleStats[role].quality += record.quality?.accuracy_rate || 100;
        roleStats[role].count++;
      }
    }

    const productivityByRole = Object.entries(roleStats).map(([role, stats]) => ({
      role,
      avgTasksPerHour: stats.minutes > 0 ? stats.tasks / (stats.minutes / 60) : 0,
      avgQuality: stats.quality / stats.count,
      count: stats.count,
    }));

    const improvementOpportunities = [
      'Cross-train workers on multiple roles',
      'Optimize task sequencing to reduce travel time',
      'Implement pick-to-light systems for faster fulfillment',
      'Add more picking zones to reduce congestion',
    ];

    return {
      totalWorkers: totalWorkers,
      avgTasksPerHour: round2(avgTasksPerHour),
      avgProductivity: 0,
      productivityByRole,
      improvementOpportunities,
    };
  }

  // ==================== EQUIPMENT MAINTENANCE ====================

  /**
   * Predictive maintenance scheduling
   */
  async scheduleEquipmentMaintenance(
    organizationId: string,
    warehouseId: string,
    equipmentId: string,
    maintenanceType: 'preventive' | 'corrective' | 'predictive'
  ): Promise<{ scheduledAt: Date; dueDate: Date; maintenanceType: string }> {
    const equipment = await this.equipmentRepo.findOne({
      where: {
        id: equipmentId,
        warehouse_id: warehouseId,
      },
    });

    if (!equipment) throw new NotFoundException('Equipment not found');

    const now = new Date();
    const dueDate = new Date();

    const schedules = {
      preventive: 30,  // days
      predictive: 0,   // immediate
      corrective: 0,   // immediate
    };

    dueDate.setDate(now.getDate() + (schedules[maintenanceType] || 30));

    // Update equipment status
    equipment.status = maintenanceType === 'corrective' ? 'maintenance' : equipment.status;

    await this.equipmentRepo.save(equipment);

    return {
      scheduledAt: now,
      dueDate,
      maintenanceType,
    };
  }

  /**
   * Get equipment maintenance alerts
   */
  async getEquipmentMaintenanceAlerts(
    organizationId: string,
    warehouseId: string,
  ): Promise<Array<{
    equipmentId: string;
    equipmentName: string;
    alertType: 'overdue' | 'due_soon' | 'completed';
    daysUntilDue: number;
    maintenanceType: string;
  }>> {
    const equipment = await this.getEquipment(organizationId, warehouseId);

    return equipment.map(eq => {
      const lastMaintenance = eq.maintenance_schedule?.last_maintenance;
      const frequency = eq.maintenance_schedule?.frequency_days || 90;

      if (!lastMaintenance) {
        return {
          equipmentId: eq.id,
          equipmentName: eq.name,
          alertType: 'overdue' as const,
          daysUntilDue: -frequency,
          maintenanceType: 'preventive',
        };
      }

      const lastDate = new Date(lastMaintenance);
      const today = new Date();
      const daysSince = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
      const daysUntilDue = frequency - daysSince;

      let alertType: 'overdue' | 'due_soon' | 'completed';
      if (daysUntilDue <= 0) alertType = 'overdue';
      else if (daysUntilDue <= 7) alertType = 'due_soon';
      else alertType = 'completed';

      return {
        equipmentId: eq.id,
        equipmentName: eq.name,
        alertType,
        daysUntilDue,
        maintenanceType: 'preventive',
      };
    });
  }

  // ==================== DIGITAL TWIN ADVANCED ====================

  /**
   * Digital twin simulation - test warehouse changes
   */
  async simulateWarehouseChanges(
    warehouseId: string,
    changes: Array<{
      type: 'add_location' | 'remove_location' | 'move_inventory' | 'change_capacity';
      data: any;
    }>
  ): Promise<{
    impactScore: number;
    affectedZones: string[];
    recommendations: string[];
    simulationResults: any;
  }> {
    // This would run simulation with a digital twin engine
    const affectedZones = new Set<string>();
    const recommendations: string[] = [];

    for (const change of changes) {
      if (change.type === 'move_inventory') {
        recommendations.push(`Verify inventory transfer from ${change.data.fromLocation} to ${change.data.toLocation}`);
      }
      if (change.type === 'change_capacity') {
        recommendations.push('Review zone capacity after adjustment');
      }
    }

    return {
      impactScore: changes.length * 10,
      affectedZones: Array.from(affectedZones),
      recommendations,
      simulationResults: {
        throughputChange: 0,
        pickingEfficiency: 0,
        spaceUtilization: 0,
      },
    };
  }

  // ==================== UTILITIES ====================

  private async orgWarehouseIds(organizationId: string): Promise<string[]> {
    const warehouses = await this.warehouseRepo.find({
      where: { organization_id: organizationId },
      select: ['id'],
    });
    return warehouses.map(w => w.id);
  }

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    // Access validation - in production, verify user belongs to organization
    if (!userId) throw new BadRequestException('User ID is required');
    if (!organizationId) throw new BadRequestException('Organization ID is required');
  }
}
