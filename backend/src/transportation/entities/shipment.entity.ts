import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Carrier } from './carrier.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment as ProcurementShipment } from '../../procurement/entities/shipment.entity';

export enum ShipmentMode {
  TRUCK = 'truck',
  LTL = 'ltl',
  FTL = 'ftl',
  RAIL = 'rail',
  AIR = 'air',
  OCEAN = 'ocean',
  INTERMODAL = 'intermodal',
  COURIER = 'courier',
  LAST_MILE = 'last_mile',
}

export enum ShipmentStatus {
  DRAFT = 'draft',
  PLANNED = 'planned',
  TENDERED = 'tendered',
  AWARDED = 'awarded',
  SCHEDULED = 'scheduled',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  EXCEPTION = 'exception',
}

export enum ShipmentPriority {
  STANDARD = 'standard',
  EXPEDITED = 'expedited',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

export enum TenderStatus {
  CREATED = 'created',
  PUBLISHED = 'published',
  BIDDING = 'bidding',
  AWARDED = 'awarded',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum EquipmentType {
  DRY_VAN = 'dry_van',
  REEFER = 'reefer',
  FLATBED = 'flatbed',
  STEP_DECK = 'step_deck',
  DOUBLE_DROP = 'double_drop',
  TANKER = 'tanker',
  CONTAINER_20 = 'container_20',
  CONTAINER_40 = 'container_40',
  CONTAINER_40HC = 'container_40hc',
  CONTAINER_45 = 'container_45',
  RAIL_BOXCAR = 'rail_boxcar',
  RAIL_FLATCAR = 'rail_flatcar',
  AIR_ULD = 'air_uld',
  COURIER_VAN = 'courier_van',
  SPRINTER = 'sprinter',
  BOX_TRUCK = 'box_truck',
}

@Entity('tms_shipments')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'shipment_mode'])
@Index(['organization_id', 'pickup_date'])
@Index(['shipment_number', 'organization_id'], { unique: true })
@Index(['carrier_id', 'status'])
@Index(['procurement_shipment_id'])
export class Shipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  shipment_number: string;

  @Column({ type: 'enum', enum: ShipmentMode })
  shipment_mode: ShipmentMode;

  @Column({ type: 'enum', enum: ShipmentStatus, default: ShipmentStatus.DRAFT })
  status: ShipmentStatus;

  @Column({ type: 'enum', enum: ShipmentPriority, default: ShipmentPriority.STANDARD })
  priority: ShipmentPriority;

  @Column({ type: 'enum', enum: EquipmentType, nullable: true })
  equipment_type: EquipmentType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, { nullable: true })
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  backup_carrier_id: string;

  @ManyToOne(() => Carrier, { nullable: true })
  @JoinColumn({ name: 'backup_carrier_id' })
  backup_carrier: Carrier;

  @Column({ type: 'text' })
  origin_name: string;

  @Column({ type: 'text', nullable: true })
  origin_address_line1: string;

  @Column({ type: 'text', nullable: true })
  origin_address_line2: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  origin_city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  origin_state_province: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  origin_postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  origin_country: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  origin_contact_name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  origin_contact_phone: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  origin_latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  origin_longitude: number;

  @Column({ type: 'text' })
  destination_name: string;

  @Column({ type: 'text', nullable: true })
  destination_address_line1: string;

  @Column({ type: 'text', nullable: true })
  destination_address_line2: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  destination_city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  destination_state_province: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  destination_postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  destination_country: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  destination_contact_name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  destination_contact_phone: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  destination_latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  destination_longitude: number;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  pickup_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  pickup_window_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  pickup_window_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_pickup_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  delivery_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  delivery_window_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  delivery_window_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_delivery_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weight: number;

  @Column({ type: 'varchar', length: 10, default: 'LBS' })
  weight_uom: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  volume: number;

  @Column({ type: 'varchar', length: 10, default: 'CFT' })
  volume_uom: string;

  @Column({ type: 'int', default: 1 })
  piece_count: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nmfc_class: string;

  @Column({ type: 'boolean', default: false })
  is_hazardous: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  hazardous_class: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  un_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  distance_miles: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_transit_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_transit_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quoted_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  negotiated_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  final_charge: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  fuel_surcharge: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  accessorial_charges: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  procurement_shipment_id: string;

  @ManyToOne(() => ProcurementShipment, { nullable: true })
  @JoinColumn({ name: 'procurement_shipment_id' })
  procurement_shipment: ProcurementShipment;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  origin_warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'origin_warehouse_id' })
  origin_warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  destination_warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'destination_warehouse_id' })
  destination_warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_dispatcher_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_dispatcher_id' })
  assigned_dispatcher: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'text', nullable: true })
  special_instructions: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  reference_numbers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tracking_info: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ShipmentStop, (stop) => stop.shipment)
  stops: ShipmentStop[];

  @OneToMany(() => ShipmentEvent, (event) => event.shipment)
  events: ShipmentEvent[];

  @OneToMany(() => ShipmentDocument, (doc) => doc.shipment)
  documents: ShipmentDocument[];

  get is_overdue(): boolean {
    if (!this.delivery_date || this.status === ShipmentStatus.DELIVERED || this.status === ShipmentStatus.COMPLETED) return false;
    return new Date() > new Date(this.delivery_date);
  }

  get transit_time_variance(): number {
    if (!this.actual_delivery_date || !this.actual_pickup_date) return 0;
    const actual = (this.actual_delivery_date.getTime() - this.actual_pickup_date.getTime()) / (1000 * 60 * 60);
    return actual - this.estimated_transit_hours;
  }

  get cost_variance(): number {
    return this.final_charge - this.quoted_rate;
  }
}

@Entity('tms_shipment_stops')
@Index(['shipment_id', 'sequence'])
@Index(['organization_id', 'status'])
export class ShipmentStop {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  shipment_id: string;

  @ManyToOne(() => Shipment, (s) => s.stops, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'enum', enum: ['PICKUP', 'DELIVERY', 'INTERMEDIATE', 'BORDER_CROSSING', 'TERMINAL'] })
  stop_type: string;

  @Column({ type: 'text' })
  location_name: string;

  @Column({ type: 'text', nullable: true })
  address_line1: string;

  @Column({ type: 'text', nullable: true })
  address_line2: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state_province: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  contact_name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  contact_phone: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  longitude: number;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  scheduled_arrival: Date;

  @Column({ type: 'timestamp', nullable: true })
  scheduled_departure: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_arrival: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_departure: Date;

  @Column({ type: 'timestamp', nullable: true })
  appointment_window_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  appointment_window_end: Date;

  @Column({ type: 'enum', enum: ['PENDING', 'ARRIVED', 'LOADING', 'LOADED', 'UNLOADING', 'UNLOADED', 'DEPARTED', 'SKIPPED', 'CANCELLED'], default: 'PENDING' })
  status: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weight_loaded: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weight_unloaded: number;

  @Column({ type: 'int', default: 0 })
  pieces_loaded: number;

  @Column({ type: 'int', default: 0 })
  pieces_unloaded: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tms_shipment_events')
@Index(['shipment_id', 'event_date'])
@Index(['event_type', 'event_date'])
export class ShipmentEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  shipment_id: string;

  @ManyToOne(() => Shipment, (s) => s.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ type: 'enum', enum: [
    'CREATED',
    'TENDERED',
    'AWARDED',
    'SCHEDULED',
    'DISPATCHED',
    'PICKUP_ARRIVED',
    'PICKUP_DEPARTED',
    'IN_TRANSIT',
    'CHECKPOINT',
    'DELIVERY_ARRIVED',
    'DELIVERY_COMPLETED',
    'EXCEPTION',
    'DELAY',
    'DAMAGE',
    'LOST',
    'CANCELLED',
    'DOCUMENT_UPLOADED',
    'POD_RECEIVED',
  ] })
  event_type: string;

  @Column({ type: 'timestamp' })
  @Index()
  event_date: Date;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'text', nullable: true })
  details: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  longitude: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  location_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reported_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reported_by_id' })
  reported_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('tms_shipment_documents')
@Index(['shipment_id', 'document_type'])
export class ShipmentDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  shipment_id: string;

  @ManyToOne(() => Shipment, (s) => s.documents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ type: 'enum', enum: ['BOL', 'POD', 'INVOICE', 'CUSTOMS', 'INSURANCE', 'HAZMAT', 'RATE_CONFIRMATION', 'APPOINTMENT_CONFIRMATION', 'OTHER'] })
  document_type: string;

  @Column({ type: 'varchar', length: 255 })
  document_name: string;

  @Column({ type: 'varchar', length: 500 })
  file_path: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  uploaded_by_id: string

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploaded_by: User;

  @Column({ type: 'boolean', default: false })
  is_signed: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  signed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'signed_by_id' })
  signed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  signed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tms_tenders')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'tender_date'])
@Index(['shipment_id'])
@Index(['carrier_id', 'status'])
@Index(['tender_number', 'organization_id'], { unique: true })
export class Tender {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  tender_number: string;

  @Column({ type: 'uuid' })
  @Index()
  shipment_id: string;

  @ManyToOne(() => Shipment)
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, { nullable: true })
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'enum', enum: TenderStatus, default: TenderStatus.CREATED })
  status: TenderStatus;

  @Column({ type: 'timestamp' })
  @Index()
  tender_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  response_deadline: Date;

  @Column({ type: 'timestamp', nullable: true })
  awarded_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shipper_budget: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  carrier_bid: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  awarded_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  savings: number;

  @Column({ type: 'int', default: 0 })
  bid_count: number;

  @Column({ type: 'jsonb', nullable: true })
  bid_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evaluation_criteria: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  awarded_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'awarded_by_id' })
  awarded_by: User;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => TenderBid, (bid) => bid.tender)
  bids: TenderBid[];
}

@Entity('tms_tender_bids')
@Index(['tender_id', 'carrier_id'])
@Index(['carrier_id', 'status'])
export class TenderBid {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tender_id: string;

  @ManyToOne(() => Tender, (t) => t.bids, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tender_id' })
  tender: Tender;

  @Column({ type: 'uuid' })
  @Index()
  carrier_id: string

  @ManyToOne(() => Carrier)
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  bid_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  transit_time_hours: number;

  @Column({ type: 'jsonb', nullable: true })
  rate_breakdown: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terms_conditions: Record<string, any>;

  @Column({ type: 'enum', enum: ['SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'COUNTERED'], default: 'SUBMITTED' })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  submitted_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  responded_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  submitted_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'submitted_by_id' })
  submitted_by: User;

  @Column({ type: 'text', nullable: true })
  notes: string

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}