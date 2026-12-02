import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';

export enum WarehouseType {
  DISTRIBUTION_CENTER = 'distribution_center',
  FULFILLMENT_CENTER = 'fulfillment_center',
  COLD_STORAGE = 'cold_storage',
  HAZMAT = 'hazmat',
  BONDED = 'bonded',
  CROSS_DOCK = 'cross_dock',
  RETAIL = 'retail',
  MANUFACTURING = 'manufacturing',
  CONSOLIDATION = 'consolidation',
  VIRTUAL = 'virtual',
}

export enum WarehouseStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DECOMMISSIONED = 'decommissioned',
}

export enum ZoneType {
  RECEIVING = 'receiving',
  PUTAWAY = 'putaway',
  STORAGE = 'storage',
  PICKING = 'picking',
  PACKING = 'packing',
  SHIPPING = 'shipping',
  QUARANTINE = 'quarantine',
  RETURNS = 'returns',
  VALUE_ADDED = 'value_added',
  COLD = 'cold',
  HAZMAT = 'hazmat',
  HIGH_VALUE = 'high_value',
  BULK = 'bulk',
  MEZZANINE = 'mezzanine',
}

export enum LocationType {
  FLOOR = 'floor',
  RACK = 'rack',
  SHELF = 'shelf',
  BIN = 'bin',
  PALLET = 'pallet',
  CASE_FLOW = 'case_flow',
  PUSH_BACK = 'push_back',
  DRIVE_IN = 'drive_in',
  CANTILEVER = 'cantilever',
  MEZZANINE = 'mezzanine',
  AUTOMATED = 'automated',
  VIRTUAL = 'virtual',
}

export enum InventoryStatus {
  AVAILABLE = 'available',
  ALLOCATED = 'allocated',
  RESERVED = 'reserved',
  QUARANTINE = 'quarantine',
  DAMAGED = 'damaged',
  EXPIRED = 'expired',
  ON_HOLD = 'on_hold',
  IN_TRANSIT = 'in_transit',
}

export enum MovementType {
  RECEIPT = 'receipt',
  PUTAWAY = 'putaway',
  PICK = 'pick',
  PACK = 'pack',
  SHIP = 'ship',
  TRANSFER_IN = 'transfer_in',
  TRANSFER_OUT = 'transfer_out',
  ADJUSTMENT = 'adjustment',
  CYCLE_COUNT = 'cycle_count',
  REPLENISHMENT = 'replenishment',
  RETURN = 'return',
  DISPOSAL = 'disposal',
  KITTING = 'kitting',
  DEKITTING = 'dekittting',
  CONSUMPTION = 'consumption',
  PRODUCTION = 'production',
}

export enum WaveStatus {
  PLANNED = 'planned',
  RELEASED = 'released',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum TaskType {
  RECEIVE = 'receive',
  PUTAWAY = 'putaway',
  PICK = 'pick',
  PACK = 'pack',
  SHIP = 'ship',
  REPLENISH = 'replenish',
  CYCLE_COUNT = 'cycle_count',
  TRANSFER = 'transfer',
  KIT = 'kit',
  INSPECT = 'inspect',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export enum EquipmentType {
  FORKLIFT = 'forklift',
  REACH_TRUCK = 'reach_truck',
  ORDER_PICKER = 'order_picker',
  PALLET_JACK = 'pallet_jack',
  CONVEYOR = 'conveyor',
  AGV = 'agv',
  ASRS = 'asrs',
  SCANNER = 'scanner',
  PRINTER = 'printer',
  SCALE = 'scale',
  DIMENSIONER = 'dimensioner',
}

@Entity('warehouses')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
export class Warehouse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: WarehouseType,
  })
  type: WarehouseType;

  @Column({
    type: 'simple-enum',
    enum: WarehouseStatus,
    default: WarehouseStatus.ACTIVE,
  })
  status: WarehouseStatus;

  @Column({ type: 'simple-json' })
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    latitude?: number;
    longitude?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  contact: {
    name: string;
    phone: string;
    email: string;
    after_hours_phone?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  operating_hours: {
    timezone: string;
    schedule: Array<{
      day: number; // 0-6
      open: string; // HH:mm
      close: string; // HH:mm
      is_closed: boolean;
    }>;
    holidays?: Array<{
      date: string;
      name: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  capacity: {
    total_sqft: number;
    usable_sqft: number;
    max_pallet_positions: number;
    max_weight_lbs: number;
    clear_height_ft: number;
    dock_doors: number;
    drive_in_doors: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: {
    climate_controlled: boolean;
    temperature_range?: { min: number; max: number };
    humidity_controlled: boolean;
    hazmat_certified: boolean;
    food_grade: boolean;
    bonded: boolean;
    foreign_trade_zone: boolean;
    rail_access: boolean;
    cross_dock: boolean;
    automation_level: 'manual' | 'semi_automated' | 'highly_automated' | 'fully_automated';
    wms_integrated: boolean;
    conveyor_system: boolean;
    asrs: boolean;
    agv_agv: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  sla: {
    receiving_cutoff_time: string; // HH:mm
    shipping_cutoff_time: string; // HH:mm
    same_day_ship_cutoff: string; // HH:mm
    next_day_ship_cutoff: string; // HH:mm
    putaway_sla_hours: number;
    pick_pack_sla_hours: number;
    cycle_count_frequency_days: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  integrations: {
    erp?: { system: string; connection_id: string };
    tms?: { system: string; connection_id: string };
    wcs?: { system: string; connection_id: string };
    iot_platform?: { system: string; connection_id: string };
  };

  @Column({ type: 'uuid', nullable: true })
  manager_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'manager_id' })
  manager: User;

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by_id' })
  updated_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_zones')
@Index(['warehouse_id', 'code'], { unique: true })
@Index(['warehouse_id', 'type'])
export class WarehouseZone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ZoneType,
  })
  type: ZoneType;

  @Column({ type: 'simple-json', nullable: true })
  boundaries: {
    polygon?: Array<{ x: number; y: number; z: number }>;
    min_x?: number;
    max_x?: number;
    min_y?: number;
    max_y?: number;
    min_z?: number;
    max_z?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  capacity: {
    max_pallet_positions: number;
    max_weight_lbs: number;
    cubic_feet: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  environment: {
    temperature_controlled: boolean;
    temperature_range?: { min: number; max: number };
    humidity_controlled: boolean;
    humidity_range?: { min: number; max: number };
    security_level: 'standard' | 'high' | 'maximum';
    fire_suppression: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  allowed_products: {
    categories?: string[];
    brands?: string[];
    hazmat_classes?: string[];
    temperature_requirements?: string[];
    max_dimensions?: { length: number; width: number; height: number };
    max_weight_lbs?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  equipment: {
    required_types: EquipmentType[];
    available_count: Record<EquipmentType, number>;
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_locations')
@Index(['warehouse_id', 'zone_id', 'code'], { unique: true })
@Index(['warehouse_id', 'type'])
@Index(['warehouse_id', 'is_active'])
export class WarehouseLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  zone_id: string;

  @ManyToOne(() => WarehouseZone)
  @JoinColumn({ name: 'zone_id' })
  zone: WarehouseZone;

  @Column({ length: 100 })
  code: string; // e.g., A-01-02-03 (Aisle-Rack-Shelf-Position)

  @Column({ length: 200, nullable: true })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: LocationType,
  })
  type: LocationType;

  @Column({ type: 'simple-json', nullable: true })
  coordinates: {
    x: number;
    y: number;
    z: number;
    aisle?: string;
    rack?: string;
    shelf?: string;
    position?: string;
    level?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  dimensions: {
    length: number;
    width: number;
    height: number;
    unit: 'in' | 'cm' | 'ft' | 'm';
    max_weight_lbs: number;
    max_volume_cuft: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  constraints: {
    allowed_categories?: string[];
    restricted_categories?: string[];
    hazmat_allowed: boolean;
    temperature_range?: { min: number; max: number };
    max_weight_lbs?: number;
    max_dimensions?: { length: number; width: number; height: number };
    stacking_limit: number;
    rotation_required: 'FIFO' | 'LIFO' | 'FEFO' | 'none';
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: true })
  is_pickable: boolean;

  @Column({ default: true })
  is_replenishable: boolean;

  @Column({ type: 'simple-json', nullable: true })
  current_contents: {
    product_id?: string;
    quantity: number;
    uom: string;
    lot_number?: string;
    serial_numbers?: string[];
    status: InventoryStatus;
    received_date?: string;
    expiry_date?: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_inventory')
@Index(['warehouse_id', 'product_id'])
@Index(['warehouse_id', 'location_id'])
@Index(['warehouse_id', 'status'])
@Index(['warehouse_id', 'lot_number'])
@Index(['warehouse_id', 'expiry_date'])
export class WarehouseInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  location_id: string;

  @ManyToOne(() => WarehouseLocation)
  @JoinColumn({ name: 'location_id' })
  location: WarehouseLocation;

  @Column({ length: 100, nullable: true })
  lot_number: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_on_hand: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_allocated: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_reserved: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_in_transit: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_quarantine: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, default: 0 })
  quantity_damaged: number;

  @Column({ length: 20, default: 'EA' })
  uom: string;

  @Column({
    type: 'simple-enum',
    enum: InventoryStatus,
    default: InventoryStatus.AVAILABLE,
  })
  status: InventoryStatus;

  @Column({ nullable: true })
  received_date: Date;

  @Column({ nullable: true })
  expiry_date: Date;

  @Column({ nullable: true })
  manufacture_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  supplier_info: {
    supplier_id: string;
    supplier_name: string;
    po_number?: string;
    receipt_number?: string;
    country_of_origin?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality: {
    inspection_status: 'pending' | 'passed' | 'failed' | 'waived';
    inspected_by?: string;
    inspected_at?: string;
    grade?: string;
    notes?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  cost: {
    unit_cost: number;
    currency: string;
    landed_cost?: number;
    valuation_method: 'FIFO' | 'LIFO' | 'WAC' | 'standard';
  };

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ nullable: true })
  last_counted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  last_counted_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_movements')
@Index(['warehouse_id', 'movement_type'])
@Index(['warehouse_id', 'product_id'])
@Index(['warehouse_id', 'from_location_id'])
@Index(['warehouse_id', 'to_location_id'])
@Index(['warehouse_id', 'created_at'])
export class WarehouseMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({
    type: 'simple-enum',
    enum: MovementType,
  })
  movement_type: MovementType;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  from_location_id: string;

  @ManyToOne(() => WarehouseLocation)
  @JoinColumn({ name: 'from_location_id' })
  from_location: WarehouseLocation;

  @Column({ type: 'uuid', nullable: true })
  to_location_id: string;

  @ManyToOne(() => WarehouseLocation)
  @JoinColumn({ name: 'to_location_id' })
  to_location: WarehouseLocation;

  @Column({ length: 100, nullable: true })
  lot_number: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  quantity: number;

  @Column({ length: 20, default: 'EA' })
  uom: string;

  @Column({ type: 'uuid', nullable: true })
  reference_id: string; // PO, SO, Transfer, etc;

  @Column({ length: 50, nullable: true })
  reference_type: string;

  @Column({ length: 100, nullable: true })
  reference_number: string;

  @Column({ type: 'uuid', nullable: true })
  performed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'performed_by_id' })
  performed_by: User;

  @Column({ type: 'uuid', nullable: true })
  equipment_id: string;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  quality_check: {
    required: boolean;
    performed: boolean;
    passed?: boolean;
    inspector_id?: string;
    notes?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('warehouse_waves')
@Index(['warehouse_id', 'wave_number'], { unique: true })
@Index(['warehouse_id', 'status'])
@Index(['warehouse_id', 'planned_start'])
export class WarehouseWave {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ length: 100, unique: true })
  wave_number: string;

  @Column({ length: 200, nullable: true })
  name: string;

  @Column({ type: 'simple-json', nullable: true })
  criteria: {
    order_types?: string[];
    shipping_methods?: string[];
    carriers?: string[];
    regions?: string[];
    priority?: string[];
    date_range?: { start: string; end: string };
    customer_types?: string[];
  };

  @Column({
    type: 'simple-enum',
    enum: WaveStatus,
    default: WaveStatus.PLANNED,
  })
  status: WaveStatus;

  @Column({ nullable: true })
  planned_start: Date;

  @Column({ nullable: true })
  planned_end: Date;

  @Column({ nullable: true })
  released_at: Date;

  @Column({ type: 'uuid', nullable: true })
  released_by_id: string;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  statistics: {
    total_orders: number;
    total_lines: number;
    total_quantity: number;
    total_weight: number;
    estimated_pick_time_minutes: number;
    actual_pick_time_minutes?: number;
    orders_completed: number;
    lines_picked: number;
    short_picks: number;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_tasks')
@Index(['warehouse_id', 'wave_id'])
@Index(['warehouse_id', 'assigned_to_id', 'status'])
@Index(['warehouse_id', 'task_type', 'status'])
@Index(['warehouse_id', 'priority', 'created_at'])
export class WarehouseTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  wave_id: string;

  @ManyToOne(() => WarehouseWave)
  @JoinColumn({ name: 'wave_id' })
  wave: WarehouseWave;

  @Column({
    type: 'simple-enum',
    enum: TaskType,
  })
  task_type: TaskType;

  @Column({ length: 100 })
  task_number: string;

  @Column({ type: 'uuid', nullable: true })
  order_id: string;

  @Column({ type: 'uuid', nullable: true })
  order_line_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  from_location_id: string;

  @ManyToOne(() => WarehouseLocation)
  @JoinColumn({ name: 'from_location_id' })
  from_location: WarehouseLocation;

  @Column({ type: 'uuid', nullable: true })
  to_location_id: string;

  @ManyToOne(() => WarehouseLocation)
  @JoinColumn({ name: 'to_location_id' })
  to_location: WarehouseLocation;

  @Column({ length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  quantity: number;

  @Column({ length: 20, default: 'EA' })
  uom: string;

  @Column({
    type: 'simple-enum',
    enum: TaskStatus,
    default: TaskStatus.PENDING,
  })
  status: TaskStatus;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ nullable: true })
  assigned_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  estimated_duration_seconds: number;

  @Column({ type: 'int', nullable: true })
  actual_duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    required: boolean;
    method: 'scan' | 'weight' | 'dimension' | 'visual' | 'count';
    expected_weight?: number;
    expected_dimensions?: { length: number; width: number; height: number };
    actual_weight?: number;
    actual_dimensions?: { length: number; width: number; height: number };
    verified: boolean;
    verified_at?: string;
    verified_by?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  exceptions: Array<{
    type: 'short' | 'over' | 'wrong_item' | 'damaged' | 'wrong_location' | 'lot_mismatch' | 'serial_mismatch' | 'quality';
    description: string;
    quantity?: number;
    resolution?: string;
    resolved_at?: string;
    resolved_by?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_equipment')
@Index(['warehouse_id', 'code'], { unique: true })
@Index(['warehouse_id', 'type', 'status'])
export class WarehouseEquipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ length: 50, unique: true })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: EquipmentType,
  })
  type: EquipmentType;

  @Column({ length: 100, nullable: true })
  model: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({ nullable: true })
  purchase_date: Date;

  @Column({ nullable: true })
  warranty_expiry: Date;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'varchar', default: 'available' })
  status: 'available' | 'in_use' | 'maintenance' | 'charging' | 'offline' | 'retired';

  @Column({ type: 'simple-json', nullable: true })
  location: {
    zone_id?: string;
    location_id?: string;
    coordinates?: { x: number; y: number; z: number };
  };

  @Column({ type: 'simple-json', nullable: true })
  assigned_operator_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_operator_id' })
  assigned_operator: User;

  @Column({ type: 'simple-json', nullable: true })
  maintenance_schedule: {
    frequency_days: number;
    last_maintenance: string;
    next_maintenance: string;
    maintenance_type: 'preventive' | 'corrective' | 'predictive';
    checklist?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  telemetry: {
    battery_level?: number;
    hours_operated: number;
    distance_traveled: number;
    last_heartbeat: string;
    error_codes?: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_labor')
@Index(['warehouse_id', 'user_id', 'date'])
@Index(['warehouse_id', 'date'])
export class WarehouseLabor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'simple-json' })
  shifts: Array<{
    start_time: string;
    end_time: string;
    break_minutes: number;
    zone_id?: string;
    role: string;
  }>;

  @Column({ type: 'simple-json' })
  productivity: {
    tasks_completed: number;
    units_handled: number;
    lines_picked: number;
    distance_traveled_meters: number;
    active_minutes: number;
    idle_minutes: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality: {
    accuracy_rate: number;
    damage_rate: number;
    return_rate: number;
    exceptions: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  safety: {
    incidents: number;
    near_misses: number;
    ppe_compliance: boolean;
  };

  @Column({ type: 'int', default: 0 })
  overtime_minutes: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warehouse_kpis')
@Index(['warehouse_id', 'date'])
export class WarehouseKPIs {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  warehouse_id: string;

  @ManyToOne(() => Warehouse)
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'simple-json' })
  receiving: {
    volume: number;
    lines: number;
    receipts_processed: number;
    avg_receiving_time_minutes: number;
    dock_utilization_pct: number;
    damage_rate_pct: number;
    accuracy_rate_pct: number;
  };

  @Column({ type: 'simple-json' })
  putaway: {
    volume: number;
    lines: number;
    avg_putaway_time_minutes: number;
    location_accuracy_pct: number;
    travel_distance_pct: number;
  };

  @Column({ type: 'simple-json' })
  storage: {
    utilization_pct: number;
    pallet_positions_used: number;
    pallet_positions_available: number;
    cube_utilization_pct: number;
    inventory_accuracy_pct: number;
    expired_damaged_value: number;
  };

  @Column({ type: 'simple-json' })
  picking: {
    orders_picked: number;
    lines_picked: number;
    units_picked: number;
    avg_lines_per_order: number;
    pick_accuracy_pct: number;
    travel_per_pick_meters: number;
    picks_per_hour: number;
  };

  @Column({ type: 'simple-json' })
  packing: {
    orders_packed: number;
    cartons_used: number;
    avg_pack_time_minutes: number;
    carton_utilization_pct: number;
    shipping_label_accuracy_pct: number;
  };

  @Column({ type: 'simple-json' })
  shipping: {
    orders_shipped: number;
    on_time_shipments: number;
    late_shipments: number;
    avg_shipping_time_minutes: number;
    carrier_compliance_pct: number;
  };

  @Column({ type: 'simple-json' })
  returns: {
    returns_received: number;
    returns_processed: number;
    avg_processing_time_hours: number;
    restock_rate_pct: number;
  };

  @Column({ type: 'simple-json' })
  inventory: {
    cycle_counts_completed: number;
    cycle_count_accuracy_pct: number;
    adjustments_count: number;
    adjustment_value: number;
    shrinkage_rate_pct: number;
  };

  @Column({ type: 'simple-json' })
  labor: {
    total_hours: number;
    productive_hours: number;
    labor_cost: number;
    cost_per_order: number;
    cost_per_line: number;
    overtime_pct: number;
  };

  @Column({ type: 'simple-json' })
  overall: {
    order_accuracy_pct: number;
    on_time_shipping_pct: number;
    perfect_order_pct: number;
    backorder_rate_pct: number;
    inventory_turns: number;
    carrying_cost_pct: number;
  };

  @CreateDateColumn()
  created_at: Date;
}
