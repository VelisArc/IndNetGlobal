import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SupplyChainEventType {
  ORDER_PLACED = 'order_placed',
  ORDER_CONFIRMED = 'order_confirmed',
  ORDER_MODIFIED = 'order_modified',
  ORDER_CANCELLED = 'order_cancelled',
  PRODUCTION_SCHEDULED = 'production_scheduled',
  PRODUCTION_STARTED = 'production_started',
  PRODUCTION_COMPLETED = 'production_completed',
  PRODUCTION_DELAYED = 'production_delayed',
  QUALITY_CHECK_PASSED = 'quality_check_passed',
  QUALITY_CHECK_FAILED = 'quality_check_failed',
  PACKAGED = 'packaged',
  LABELED = 'labeled',
  PALLETIZED = 'palletized',
  CONTAINERIZED = 'containerized',
  WAREHOUSE_RECEIVED = 'warehouse_received',
  WAREHOUSE_STORED = 'warehouse_stored',
  WAREHOUSE_PICKED = 'warehouse_picked',
  WAREHOUSE_PACKED = 'warehouse_packed',
  WAREHOUSE_SHIPPED = 'warehouse_shipped',
  SHIPMENT_CREATED = 'shipment_created',
  SHIPMENT_PICKED_UP = 'shipment_picked_up',
  SHIPMENT_IN_TRANSIT = 'shipment_in_transit',
  SHIPMENT_CUSTOMS = 'shipment_customs',
  SHIPMENT_CLEARED = 'shipment_cleared',
  SHIPMENT_DELIVERED = 'shipment_delivered',
  SHIPMENT_EXCEPTION = 'shipment_exception',
  PROOF_OF_DELIVERY = 'proof_of_delivery',
  INVOICE_GENERATED = 'invoice_generated',
  INVOICE_SENT = 'invoice_sent',
  PAYMENT_INITIATED = 'payment_initiated',
  PAYMENT_RECEIVED = 'payment_received',
  PAYMENT_FAILED = 'payment_failed',
  DISPUTE_RAISED = 'dispute_raised',
  DISPUTE_RESOLVED = 'dispute_resolved',
  RETURN_INITIATED = 'return_initiated',
  RETURN_RECEIVED = 'return_received',
  RETURN_PROCESSED = 'return_processed',
  RECALL_NOTICE = 'recall_notice',
  RECALL_ACTION = 'recall_action',
  INVENTORY_ADJUSTMENT = 'inventory_adjustment',
  STOCK_TRANSFER = 'stock_transfer',
  CYCLE_COUNT = 'cycle_count',
  REORDER_TRIGGERED = 'reorder_triggered',
  SUPPLIER_ONBOARDED = 'supplier_onboarded',
  SUPPLIER_QUALIFIED = 'supplier_qualified',
  SUPPLIER_AUDITED = 'supplier_audited',
  SUPPLIER_CERTIFIED = 'supplier_certified',
  SUPPLIER_SUSPENDED = 'supplier_suspended',
  CONTRACT_SIGNED = 'contract_signed',
  CONTRACT_RENEWED = 'contract_renewed',
  CONTRACT_TERMINATED = 'contract_terminated',
  CUSTOM = 'custom',
}

export enum EventSource {
  ERP = 'erp',
  WMS = 'wms',
  TMS = 'tms',
  MES = 'mes',
  IOT = 'iot',
  BLOCKCHAIN = 'blockchain',
  MANUAL = 'manual',
  EDI = 'edi',
  API = 'api',
  EMAIL = 'email',
  PORTAL = 'portal',
  MOBILE = 'mobile',
}

export enum EventPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('supply_chain_events')
@Index(['organizationId', 'eventType'])
@Index(['entityId', 'entityType'])
@Index(['correlationId'])
@Index(['timestamp'])
@Index(['source'])
@Index(['blockchainRecorded'])
export class SupplyChainEvent {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column({ type: 'enum', enum: SupplyChainEventType })
  eventType: SupplyChainEventType;

  @Column({ type: 'enum', enum: EventSource })
  source: EventSource;

  @Column({ type: 'enum', enum: EventPriority, default: EventPriority.NORMAL })
  priority: EventPriority;

  @Column('varchar', { length: 100 })
  entityId: string;

  @Column('varchar', { length: 50 })
  entityType: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  correlationId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  causationId: string;

  @Column('timestamp')
  timestamp: Date;

  @Column({ type: 'varchar', length: 200, nullable: true })
  actorId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  actorName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actorRole: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  locationId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  locationName: string;

  @Column('jsonb', { nullable: true })
  eventData: Record<string, any>;

  @Column('jsonb', { nullable: true })
  beforeState: Record<string, any>;

  @Column('jsonb', { nullable: true })
  afterState: Record<string, any>;

  @Column('jsonb', { nullable: true })
  changes: StateChange[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('boolean', { default: false })
  blockchainRecorded: boolean;

  @Column('uuid', { nullable: true })
  blockchainRecordId: string;

  @Column({ type: 'varchar', length: 66, nullable: true })
  blockchainTxHash: string;

  @Column('int', { nullable: true })
  blockchainBlockNumber: number;

  @Column('timestamp', { nullable: true })
  blockchainRecordedAt: Date;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('text', { nullable: true })
  lastError: string;

  @Column('timestamp', { nullable: true })
  nextRetryAt: Date;

  @Column('boolean', { default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface StateChange {
  field: string;
  oldValue: any;
  newValue: any;
  changeType: 'create' | 'update' | 'delete';
  significance: 'critical' | 'major' | 'minor' | 'informational';
}