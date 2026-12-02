import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WMS_LOCATION_TYPES = [
  'storage',
  'pick',
  'staging',
  'dock',
  'returns',
  'quarantine',
] as const;
export type WmsLocationType = (typeof WMS_LOCATION_TYPES)[number];

export const WMS_VELOCITY_CLASSES = ['fast', 'medium', 'slow'] as const;
export type WmsVelocityClass = (typeof WMS_VELOCITY_CLASSES)[number];

export const WMS_LOCATION_STATUSES = ['active', 'blocked', 'disabled'] as const;
export type WmsLocationStatus = (typeof WMS_LOCATION_STATUSES)[number];

export const WMS_WAVE_STATUSES = [
  'draft',
  'released',
  'picking',
  'completed',
  'cancelled',
] as const;
export type WmsWaveStatus = (typeof WMS_WAVE_STATUSES)[number];

export const WMS_WAVE_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type WmsWavePriority = (typeof WMS_WAVE_PRIORITIES)[number];

export const WMS_PICK_STATUSES = [
  'pending',
  'assigned',
  'picked',
  'short',
  'skipped',
  'cancelled',
] as const;
export type WmsPickStatus = (typeof WMS_PICK_STATUSES)[number];

export const WMS_PACK_STATUSES = ['pending', 'packed', 'shipped', 'cancelled'] as const;
export type WmsPackStatus = (typeof WMS_PACK_STATUSES)[number];

export const WMS_PUTAWAY_STATUSES = [
  'pending',
  'assigned',
  'completed',
  'cancelled',
] as const;
export type WmsPutawayStatus = (typeof WMS_PUTAWAY_STATUSES)[number];

export const WMS_COUNT_STATUSES = [
  'scheduled',
  'in_progress',
  'reconciled',
  'skipped',
] as const;
export type WmsCountStatus = (typeof WMS_COUNT_STATUSES)[number];

export const WMS_APPOINTMENT_DIRECTIONS = ['inbound', 'outbound'] as const;
export type WmsAppointmentDirection = (typeof WMS_APPOINTMENT_DIRECTIONS)[number];

export const WMS_APPOINTMENT_STATUSES = [
  'scheduled',
  'checked_in',
  'loading',
  'completed',
  'cancelled',
  'no_show',
] as const;
export type WmsAppointmentStatus = (typeof WMS_APPOINTMENT_STATUSES)[number];

export interface WmsPackLine {
  sku: string;
  name: string;
  quantity: number;
  location_code: string;
}

@Entity('wms_locations')
@Check(
  'CHK_wms_location_type',
  "location_type IN ('storage','pick','staging','dock','returns','quarantine')",
)
@Check('CHK_wms_location_velocity', "velocity_class IN ('fast','medium','slow')")
@Check('CHK_wms_location_status', "status IN ('active','blocked','disabled')")
@Index('UQ_wms_location_barcode', ['organization_id', 'barcode'], { unique: true })
@Index('IDX_wms_location_org_warehouse', ['organization_id', 'warehouse_id'])
export class WmsLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string | null;

  @Column({ length: 20 })
  zone: string;

  @Column({ length: 20 })
  aisle: string;

  @Column({ length: 20 })
  bay: string;

  @Column({ length: 20, default: '1' })
  level: string;

  @Column({ length: 100 })
  barcode: string;

  @Column({ type: 'varchar', length: 20, default: 'storage' })
  location_type: WmsLocationType;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  velocity_class: WmsVelocityClass;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: WmsLocationStatus;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  max_weight_kg: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  max_volume_m3: number;

  @Column({ type: 'int', default: 0 })
  pick_sequence: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_slotting_rules')
@Check(
  'CHK_wms_slotting_velocity',
  "velocity_class IN ('fast','medium','slow')",
)
@Index('IDX_wms_slotting_org_priority', ['organization_id', 'priority'])
export class WmsSlottingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 160 })
  name: string;

  @Column({ length: 120, default: '*' })
  category: string;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  velocity_class: WmsVelocityClass;

  @Column({ length: 20, default: 'A' })
  preferred_zone: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  max_weight_kg: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  max_volume_m3: number;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_waves')
@Check(
  'CHK_wms_wave_status',
  "status IN ('draft','released','picking','completed','cancelled')",
)
@Check(
  'CHK_wms_wave_priority',
  "priority IN ('low','normal','high','urgent')",
)
@Index('UQ_wms_wave_number', ['organization_id', 'wave_number'], { unique: true })
@Index('IDX_wms_wave_org_status', ['organization_id', 'status', 'created_at'])
export class WmsWave {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  wave_number: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string | null;

  @Column({ type: 'varchar', length: 10, default: 'normal' })
  priority: WmsWavePriority;

  @Column({ type: 'varchar', length: 12, default: 'draft' })
  status: WmsWaveStatus;

  @Column({ type: 'simple-json', default: '[]' })
  order_refs: string[];

  @Column({ type: 'int', default: 0 })
  total_lines: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_units: number;

  @Column({ type: 'int', default: 0 })
  picked_lines: number;

  @Column({ type: 'int', default: 0 })
  short_lines: number;

  @Column({ type: 'simple-json', default: '[]' })
  assigned_pickers: string[];

  @Column({ nullable: true })
  released_at: Date | null;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_pick_tasks')
@Check(
  'CHK_wms_pick_status',
  "status IN ('pending','assigned','picked','short','skipped','cancelled')",
)
@Index('UQ_wms_pick_number', ['organization_id', 'task_number'], { unique: true })
@Index('IDX_wms_pick_org_wave', ['organization_id', 'wave_id', 'sequence'])
export class WmsPickTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  wave_id: string;

  @Column({ length: 60 })
  task_number: string;

  @Column({ type: 'uuid' })
  location_id: string;

  @Column({ length: 100 })
  location_code: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 240, default: '' })
  product_name: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  picked_quantity: number;

  @Column({ type: 'int', default: 0 })
  sequence: number;

  @Column({ length: 20, default: '0' })
  aisle: string;

  @Column({ length: 20, default: '0' })
  bay: string;

  @Column({ length: 20, default: '1' })
  level: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: WmsPickStatus;

  @Column({ length: 160, default: '' })
  assigned_to: string;

  @Column({ nullable: true })
  picked_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_pack_tasks')
@Check('CHK_wms_pack_status', "status IN ('pending','packed','shipped','cancelled')")
@Index('UQ_wms_pack_number', ['organization_id', 'pack_number'], { unique: true })
@Index('IDX_wms_pack_org_wave', ['organization_id', 'wave_id'])
export class WmsPackTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  wave_id: string | null;

  @Column({ length: 60 })
  pack_number: string;

  @Column({ length: 160, default: '' })
  order_ref: string;

  @Column({ type: 'simple-json', default: '[]' })
  items: WmsPackLine[];

  @Column({ type: 'int', default: 1 })
  carton_count: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  gross_weight_kg: number;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: WmsPackStatus;

  @Column({ length: 160, default: '' })
  packed_by: string;

  @Column({ nullable: true })
  packed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_putaway_tasks')
@Check(
  'CHK_wms_putaway_status',
  "status IN ('pending','assigned','completed','cancelled')",
)
@Index('UQ_wms_putaway_number', ['organization_id', 'putaway_number'], {
  unique: true,
})
@Index('IDX_wms_putaway_org_status', ['organization_id', 'status'])
export class WmsPutawayTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  putaway_number: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string | null;

  @Column({ length: 160, default: '' })
  inbound_ref: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  quantity: number;

  @Column({ length: 100, default: '' })
  source_location: string;

  @Column({ type: 'uuid', nullable: true })
  suggested_location_id: string | null;

  @Column({ length: 100, default: '' })
  suggested_location_code: string;

  @Column({ type: 'uuid', nullable: true })
  actual_location_id: string | null;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: WmsPutawayStatus;

  @Column({ length: 160, default: '' })
  assigned_to: string;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_cycle_counts')
@Check(
  'CHK_wms_count_status',
  "status IN ('scheduled','in_progress','reconciled','skipped')",
)
@Index('UQ_wms_count_number', ['organization_id', 'count_number'], { unique: true })
@Index('IDX_wms_count_org_status', ['organization_id', 'status', 'created_at'])
export class WmsCycleCount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  count_number: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string | null;

  @Column({ type: 'uuid' })
  location_id: string;

  @Column({ length: 100 })
  location_code: string;

  @Column({ length: 100, default: '' })
  sku: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  expected_quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  counted_quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  variance: number;

  @Column({ default: false })
  blind: boolean;

  @Column({ type: 'varchar', length: 14, default: 'scheduled' })
  status: WmsCountStatus;

  @Column({ length: 160, default: '' })
  assigned_to: string;

  @Column({ nullable: true })
  counted_at: Date | null;

  @Column({ nullable: true })
  reconciled_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_dock_appointments')
@Check(
  'CHK_wms_appointment_direction',
  "direction IN ('inbound','outbound')",
)
@Check(
  'CHK_wms_appointment_status',
  "status IN ('scheduled','checked_in','loading','completed','cancelled','no_show')",
)
@Index('UQ_wms_appointment_number', ['organization_id', 'appointment_number'], {
  unique: true,
})
@Index('IDX_wms_appointment_org_start', ['organization_id', 'scheduled_start'])
export class WmsDockAppointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  appointment_number: string;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string | null;

  @Column({ length: 40 })
  dock_code: string;

  @Column({ type: 'varchar', length: 10, default: 'inbound' })
  direction: WmsAppointmentDirection;

  @Column({ length: 160, default: '' })
  carrier_name: string;

  @Column({ length: 60, default: '' })
  vehicle_number: string;

  @Column({ length: 160, default: '' })
  driver_name: string;

  @Column({ type: Date })
  scheduled_start: Date;

  @Column({ type: Date })
  scheduled_end: Date;

  @Column({ type: 'varchar', length: 14, default: 'scheduled' })
  status: WmsAppointmentStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('wms_location_stock')
@Index('UQ_wms_location_stock', ['organization_id', 'location_id', 'sku', 'lot_number'], {
  unique: true,
})
@Index('IDX_wms_stock_org_sku', ['organization_id', 'sku'])
export class WmsLocationStock {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  location_id: string;

  @Column({ length: 100 })
  location_code: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 100, default: 'DEFAULT' })
  lot_number: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  reserved: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
