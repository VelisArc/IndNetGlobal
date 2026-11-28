import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location, LocationStatus, LocationType } from './entities/location.entity';
import { Warehouse, WarehouseStatus, WarehouseType } from './entities/warehouse.entity';
import { WarehouseZone, ZoneType } from './entities/warehouse-zone.entity';
import { WMSInventory, InventoryStatus } from './entities/inventory.entity';
import { Wave, WaveStatus, WaveType } from './entities/wave.entity';
import { WaveTask, WaveTaskStatus, WaveTaskType } from './entities/wave-task.entity';

type PageOptions = { page?: string | number; limit?: string | number };

const PAGE_SIZE_LIMIT = 100;

@Injectable()
export class WmsService {
  constructor(
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(WarehouseZone)
    private readonly zoneRepo: Repository<WarehouseZone>,
    @InjectRepository(Location)
    private readonly locationRepo: Repository<Location>,
    @InjectRepository(WMSInventory)
    private readonly inventoryRepo: Repository<WMSInventory>,
    @InjectRepository(Wave)
    private readonly waveRepo: Repository<Wave>,
    @InjectRepository(WaveTask)
    private readonly waveTaskRepo: Repository<WaveTask>,
  ) {}

  async listWarehouses(
    organizationId: string,
    options: PageOptions & {
      search?: string;
      type?: WarehouseType;
      status?: WarehouseStatus;
    },
  ) {
    const { page, limit } = this.page(options);
    const query = this.warehouseRepo
      .createQueryBuilder('warehouse')
      .where('warehouse.organization_id = :organizationId', { organizationId });

    if (options.search?.trim()) {
      query.andWhere(
        '(warehouse.name ILIKE :search OR warehouse.code ILIKE :search OR warehouse.city ILIKE :search)',
        { search: `%${this.escapeLike(options.search.trim())}%` },
      );
    }
    if (options.type) query.andWhere('warehouse.type = :type', { type: options.type });
    if (options.status) query.andWhere('warehouse.status = :status', { status: options.status });

    const [items, total] = await query
      .orderBy('warehouse.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit };
  }

  async getWarehouse(organizationId: string, id: string): Promise<Warehouse> {
    const warehouse = await this.warehouseRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  async createWarehouse(
    organizationId: string,
    userId: string,
    input: Partial<Warehouse>,
  ): Promise<Warehouse> {
    const code = this.requiredText(input.code, 'code', 50).toUpperCase();
    const name = this.requiredText(input.name, 'name', 255);
    this.assertEnum(input.type, WarehouseType, 'type');
    this.assertEnum(input.status, WarehouseStatus, 'status');

    const warehouse = this.warehouseRepo.create({
      ...this.pick(input, [
        'description', 'type', 'status', 'address', 'city', 'state', 'postal_code',
        'country', 'phone', 'email', 'manager_name', 'manager_id', 'total_area_sqft',
        'usable_area_sqft', 'clear_height_ft', 'number_of_docks', 'number_of_doors',
        'has_cold_storage', 'has_hazmat_area', 'has_bonded_area', 'is_wms_enabled',
        'wms_system', 'operating_hours', 'capabilities', 'certifications', 'metadata',
      ]),
      code,
      name,
      organization_id: organizationId,
      created_by_id: userId,
    });
    return this.warehouseRepo.save(warehouse);
  }

  async updateWarehouse(
    organizationId: string,
    id: string,
    input: Partial<Warehouse>,
  ): Promise<Warehouse> {
    const warehouse = await this.getWarehouse(organizationId, id);
    if (input.code !== undefined) {
      warehouse.code = this.requiredText(input.code, 'code', 50).toUpperCase();
    }
    if (input.name !== undefined) warehouse.name = this.requiredText(input.name, 'name', 255);
    this.assertEnum(input.type, WarehouseType, 'type');
    this.assertEnum(input.status, WarehouseStatus, 'status');
    this.apply(warehouse, input, [
      'description', 'type', 'status', 'address', 'city', 'state', 'postal_code',
      'country', 'phone', 'email', 'manager_name', 'manager_id', 'total_area_sqft',
      'usable_area_sqft', 'clear_height_ft', 'number_of_docks', 'number_of_doors',
      'has_cold_storage', 'has_hazmat_area', 'has_bonded_area', 'is_wms_enabled',
      'wms_system', 'operating_hours', 'capabilities', 'certifications', 'metadata',
    ]);
    return this.warehouseRepo.save(warehouse);
  }

  async listZones(organizationId: string, warehouseId: string) {
    await this.getWarehouse(organizationId, warehouseId);
    return this.zoneRepo.find({
      where: { organization_id: organizationId, warehouse_id: warehouseId },
      order: { code: 'ASC' },
    });
  }

  async createZone(
    organizationId: string,
    warehouseId: string,
    input: Partial<WarehouseZone>,
  ): Promise<WarehouseZone> {
    await this.getWarehouse(organizationId, warehouseId);
    const code = this.requiredText(input.code, 'code', 50).toUpperCase();
    const name = this.requiredText(input.name, 'name', 255);
    this.assertEnum(input.type, ZoneType, 'type', true);

    return this.zoneRepo.save(this.zoneRepo.create({
      ...this.pick(input, [
        'description', 'type', 'area_sqft', 'capacity_cubic_ft', 'max_locations',
        'is_active', 'is_pickable', 'is_replenishment_zone', 'allowed_product_types',
        'restricted_product_types', 'metadata',
      ]),
      code,
      name,
      warehouse_id: warehouseId,
      organization_id: organizationId,
    }));
  }

  async updateZone(
    organizationId: string,
    id: string,
    input: Partial<WarehouseZone>,
  ): Promise<WarehouseZone> {
    const zone = await this.zoneRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!zone) throw new NotFoundException('Warehouse zone not found');
    if (input.code !== undefined) zone.code = this.requiredText(input.code, 'code', 50).toUpperCase();
    if (input.name !== undefined) zone.name = this.requiredText(input.name, 'name', 255);
    this.assertEnum(input.type, ZoneType, 'type');
    this.apply(zone, input, [
      'description', 'type', 'area_sqft', 'capacity_cubic_ft', 'max_locations',
      'is_active', 'is_pickable', 'is_replenishment_zone', 'allowed_product_types',
      'restricted_product_types', 'metadata',
    ]);
    return this.zoneRepo.save(zone);
  }

  async listLocations(
    organizationId: string,
    warehouseId: string,
    options: PageOptions & { zoneId?: string; status?: LocationStatus; type?: LocationType },
  ) {
    await this.getWarehouse(organizationId, warehouseId);
    const { page, limit } = this.page(options);
    const query = this.locationRepo
      .createQueryBuilder('location')
      .where('location.organization_id = :organizationId', { organizationId })
      .andWhere('location.warehouse_id = :warehouseId', { warehouseId });
    if (options.zoneId) query.andWhere('location.zone_id = :zoneId', { zoneId: options.zoneId });
    if (options.status) query.andWhere('location.status = :status', { status: options.status });
    if (options.type) query.andWhere('location.type = :type', { type: options.type });
    const [items, total] = await query
      .orderBy('location.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createLocation(
    organizationId: string,
    warehouseId: string,
    input: Partial<Location>,
  ): Promise<Location> {
    await this.getWarehouse(organizationId, warehouseId);
    const code = this.requiredText(input.code, 'code', 50).toUpperCase();
    this.assertEnum(input.type, LocationType, 'type', true);
    this.assertEnum(input.status, LocationStatus, 'status');
    if (input.zone_id) {
      const zone = await this.zoneRepo.findOne({
        where: { id: input.zone_id, organization_id: organizationId, warehouse_id: warehouseId },
      });
      if (!zone) throw new BadRequestException('Zone must belong to this warehouse');
    }

    return this.locationRepo.save(this.locationRepo.create({
      ...this.pick(input, [
        'name', 'description', 'type', 'status', 'aisle', 'rack', 'level', 'position',
        'length_cm', 'width_cm', 'height_cm', 'max_weight_kg', 'max_volume_cubic_m',
        'is_pickable', 'is_putaway_allowed', 'is_replenishment_source', 'priority',
        'allowed_product_types', 'restricted_product_types', 'metadata', 'zone_id',
      ]),
      code,
      warehouse_id: warehouseId,
      organization_id: organizationId,
    }));
  }

  async updateLocation(
    organizationId: string,
    id: string,
    input: Partial<Location>,
  ): Promise<Location> {
    const location = await this.locationRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!location) throw new NotFoundException('Warehouse location not found');
    if (input.code !== undefined) location.code = this.requiredText(input.code, 'code', 50).toUpperCase();
    if (input.name !== undefined) location.name = input.name?.trim() || null;
    this.assertEnum(input.type, LocationType, 'type');
    this.assertEnum(input.status, LocationStatus, 'status');
    if (input.zone_id) {
      const zone = await this.zoneRepo.findOne({
        where: {
          id: input.zone_id,
          organization_id: organizationId,
          warehouse_id: location.warehouse_id,
        },
      });
      if (!zone) throw new BadRequestException('Zone must belong to this warehouse');
    }
    this.apply(location, input, [
      'description', 'type', 'status', 'aisle', 'rack', 'level', 'position', 'length_cm',
      'width_cm', 'height_cm', 'max_weight_kg', 'max_volume_cubic_m', 'is_pickable',
      'is_putaway_allowed', 'is_replenishment_source', 'priority', 'allowed_product_types',
      'restricted_product_types', 'metadata', 'zone_id',
    ]);
    return this.locationRepo.save(location);
  }

  async listInventory(
    organizationId: string,
    options: PageOptions & {
      warehouseId?: string;
      locationId?: string;
      productId?: string;
      status?: InventoryStatus;
      lotNumber?: string;
    },
  ) {
    const { page, limit } = this.page(options);
    const query = this.inventoryRepo
      .createQueryBuilder('inventory')
      .leftJoinAndSelect('inventory.product', 'product')
      .leftJoinAndSelect('inventory.location', 'location')
      .where('inventory.organization_id = :organizationId', { organizationId });
    if (options.warehouseId) query.andWhere('inventory.warehouse_id = :warehouseId', { warehouseId: options.warehouseId });
    if (options.locationId) query.andWhere('inventory.location_id = :locationId', { locationId: options.locationId });
    if (options.productId) query.andWhere('inventory.product_id = :productId', { productId: options.productId });
    if (options.status) query.andWhere('inventory.status = :status', { status: options.status });
    if (options.lotNumber) query.andWhere('inventory.lot_number = :lotNumber', { lotNumber: options.lotNumber });
    const [items, total] = await query
      .orderBy('inventory.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async listWaves(
    organizationId: string,
    options: PageOptions & { warehouseId?: string; status?: WaveStatus; type?: WaveType },
  ) {
    const { page, limit } = this.page(options);
    const query = this.waveRepo
      .createQueryBuilder('wave')
      .where('wave.organization_id = :organizationId', { organizationId });
    if (options.warehouseId) query.andWhere('wave.warehouse_id = :warehouseId', { warehouseId: options.warehouseId });
    if (options.status) query.andWhere('wave.status = :status', { status: options.status });
    if (options.type) query.andWhere('wave.type = :type', { type: options.type });
    const [items, total] = await query
      .orderBy('wave.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async listWaveTasks(
    organizationId: string,
    options: PageOptions & { waveId?: string; status?: WaveTaskStatus; type?: WaveTaskType; assignedToId?: string },
  ) {
    const { page, limit } = this.page(options);
    const query = this.waveTaskRepo
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.wave', 'wave')
      .leftJoinAndSelect('task.product', 'product')
      .leftJoinAndSelect('task.source_location', 'sourceLocation')
      .leftJoinAndSelect('task.destination_location', 'destinationLocation')
      .where('task.organization_id = :organizationId', { organizationId });
    if (options.waveId) query.andWhere('task.wave_id = :waveId', { waveId: options.waveId });
    if (options.status) query.andWhere('task.status = :status', { status: options.status });
    if (options.type) query.andWhere('task.type = :type', { type: options.type });
    if (options.assignedToId) query.andWhere('task.assigned_to_id = :assignedToId', { assignedToId: options.assignedToId });
    const [items, total] = await query
      .orderBy('task.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  private page(options: PageOptions): { page: number; limit: number } {
    const pageValue = Number(options.page ?? 1);
    const limitValue = Number(options.limit ?? 25);
    const page = Number.isFinite(pageValue) ? Math.max(1, Math.floor(pageValue)) : 1;
    const limit = Number.isFinite(limitValue)
      ? Math.min(PAGE_SIZE_LIMIT, Math.max(1, Math.floor(limitValue)))
      : 25;
    return { page, limit };
  }

  private requiredText(value: unknown, field: string, maxLength: number): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} is required`);
    }
    const text = value.trim();
    if (text.length > maxLength) throw new BadRequestException(`${field} is too long`);
    return text;
  }

  private assertEnum<T extends object>(value: unknown, enumType: T, field: string, required = false): void {
    if (value === undefined || value === null) {
      if (required) throw new BadRequestException(`${field} is required`);
      return;
    }
    if (!Object.values(enumType).includes(value as never)) {
      throw new BadRequestException(`Invalid ${field}`);
    }
  }

  private pick<T extends object>(input: Partial<T>, keys: readonly (keyof T)[]): Partial<T> {
    const result: Partial<T> = {};
    for (const key of keys) {
      if (input[key] !== undefined) result[key] = input[key];
    }
    return result;
  }

  private apply<T extends object>(target: T, input: Partial<T>, keys: readonly (keyof T)[]): void {
    for (const key of keys) {
      if (input[key] !== undefined) target[key] = input[key] as T[keyof T];
    }
  }

  private escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&');
  }
}
