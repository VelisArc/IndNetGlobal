import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
  JoinColumn,
} from 'typeorm';
import { SupplyChainNode } from './supply-chain-node.entity';

export enum EventType {
  ORDER_CREATED = 'order_created',
  ORDER_CONFIRMED = 'order_confirmed',
  ORDER_CANCELLED = 'order_cancelled',
  SHIPMENT_DISPATCHED = 'shipment_dispatched',
  DELIVERY_IN_TRANSIT = 'delivery_in_transit',
  DELIVERY_DELIVERED = 'delivery_delivered',
  DELIVERY_LATE = 'delivery_late',
  PRODUCTION_STARTED = 'production_started',
  PRODUCTION_COMPLETED = 'production_completed',
  QUALITY_INSPECTION = 'quality_inspection',
  QUALITY_APPROVED = 'quality_approved',
  QUALITY_REJECTED = 'quality_rejected',
  INVENTORY_UPDATE = 'inventory_update',
  STOCK_LOW = 'stock_low',
  STOCK_OUT = 'stock_out',
  SUPPLIER_ALERT = 'supplier_alert',
  DISASTER = 'disaster',
  MAINTENANCE = 'maintenance',
  RECOVERY = 'recovery',
}

export enum EventPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('supply_chain_events')
@Index(['organizationId', 'eventType', 'priority'])
export class SupplyChainEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  sourceNodeId: string;

  @ManyToOne(() => SupplyChainNode)
  @JoinColumn({ name: 'sourceNodeId' })
  sourceNode: SupplyChainNode;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  relatedNodeId: string;

  @Column({ type: 'enum', enum: EventType })
  @Index()
  eventType: EventType;

  @Column({ type: 'enum', enum: EventPriority, default: EventPriority.MEDIUM })
  priority: EventPriority;

  @Column()
  @Index()
  eventId: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  impact: {
    estimatedCost?: number;
    estimatedDelayHours?: number;
    affectedNodes?: string[];
    affectedOrders?: string[];
    affectedShipments?: string[];
  };

  @Column({ default: 'open' })
  @Index()
  status: 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';

  @Column({ nullable: true })
  acknowledgedBy: string;

  @Column({ nullable: true })
  acknowledgedAt: Date;

  @Column({ nullable: true })
  resolvedBy: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  resolutionNotes: string;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;
}