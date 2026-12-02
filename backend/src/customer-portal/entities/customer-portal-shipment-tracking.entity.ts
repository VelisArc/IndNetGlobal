import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SHIPMENT_TRACKING_STATUS = [
  'pending',
  'picked_up',
  'in_transit',
  'at_customs',
  'out_for_delivery',
  'delivered',
  'delayed',
  'exception',
] as const;
export type ShipmentTrackingStatus = (typeof SHIPMENT_TRACKING_STATUS)[number];

@Entity('customer_portal_shipment_tracking')
@Check(
  "CHK_customer_portal_shipment_status",
  "status IN ('pending','picked_up','in_transit','at_customs','out_for_delivery','delivered','delayed','exception')",
)
@Index('UQ_customer_portal_shipment_tracking_number', ['organization_id', 'tracking_number'], {
  unique: true,
})
@Index('IDX_customer_portal_shipment_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_customer_portal_shipment_order', ['customer_portal_order_id'])
export class CustomerPortalShipmentTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  customer_portal_order_id: string;

  @Column({ length: 60 })
  tracking_number: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: ShipmentTrackingStatus;

  @Column({ length: 100, default: '' })
  carrier: string;

  @Column({ length: 100, default: '' })
  service_level: string;

  @Column({ type: Date, nullable: true })
  shipped_date: string | null;

  @Column({ type: Date, nullable: true })
  estimated_delivery_date: string | null;

  @Column({ type: Date, nullable: true })
  actual_delivery_date: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  tracking_events: Array<{
    timestamp: string;
    status: string;
    location: string;
    description: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  delivery_proof: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  exception_reason: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
