import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
export const INBOUND_STATUSES = [
  'expected',
  'partial',
  'received',
  'cancelled',
] as const;
export type InboundStatus = (typeof INBOUND_STATUSES)[number];
export const OPEN_INBOUND_STATUSES = ['expected', 'partial'];

@Entity('inventory_inbound_plans')
@Check(
  'CHK_inbound_plan_quantities',
  'expected_quantity > 0 AND accepted_quantity >= 0 AND accepted_quantity <= expected_quantity AND rejected_quantity >= 0',
)
@Index('IDX_inbound_workspace_due', [
  'organization_id',
  'status',
  'expected_date',
])
@Index('IDX_inbound_item', ['item_id', 'status'])
@Index('IDX_inbound_order_line', ['order_line_id', 'status'])
export class InboundPlan {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') warehouse_id: string;
  @Column({ length: 300 }) warehouse_name: string;
  @Column('uuid') item_id: string;
  @Column({ length: 100 }) sku: string;
  @Column({ length: 300 }) item_name: string;
  @Column({ nullable: true, length: 50 }) unit: string;
  @Column({ length: 200 }) reference: string;
  @Column({ length: 300, default: '' }) supplier_name: string;
  @Column('uuid', { nullable: true }) purchase_order_id: string;
  @Column('uuid', { nullable: true }) order_line_id: string;
  @Column('uuid', { nullable: true }) replacement_for_return_id: string | null;
  @Column({ length: 100, nullable: true }) po_number: string;
  @Column('decimal', { precision: 12, scale: 4 }) expected_quantity: number;
  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  accepted_quantity: number;
  @Column('decimal', { precision: 12, scale: 4, default: 0 })
  rejected_quantity: number;
  @Column({ type: Date }) expected_date: string;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ type: 'varchar', length: 20, default: 'expected' }) status: InboundStatus;
  @Column('uuid') created_by: string;
  @Column({ nullable: true }) completed_at: Date;
  @Column({ type: 'text', nullable: true }) cancellation_reason: string;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('inventory_inbound_receipts')
@Check(
  'CHK_inbound_receipt_quantities',
  'accepted_quantity >= 0 AND rejected_quantity >= 0 AND accepted_quantity + rejected_quantity > 0',
)
@Index('UQ_inbound_receipt_request', ['organization_id', 'client_request_id'], {
  unique: true,
})
@Index('IDX_inbound_receipt_plan', ['organization_id', 'plan_id', 'created_at'])
export class InboundReceipt {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') plan_id: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column('decimal', { precision: 12, scale: 4 }) accepted_quantity: number;
  @Column('decimal', { precision: 12, scale: 4 }) rejected_quantity: number;
  @Column('decimal', { precision: 15, scale: 4, nullable: true })
  unit_purchase_cost: number | null;
  @Column('decimal', { precision: 15, scale: 4, default: 0 })
  landed_cost_per_unit: number;
  @Column('decimal', { precision: 15, scale: 4, nullable: true })
  effective_unit_cost: number | null;
  @Column({ length: 200, default: '' }) delivery_reference: string;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column('uuid') received_by: string;
  @Column({ length: 200 }) receiver_name: string;
  @Column('uuid', { nullable: true }) movement_id: string;
  @Column('uuid', { nullable: true }) lot_id: string;
  @Column({ type: 'simple-json', nullable: true }) lot_details: {
    lot_number: string;
    batch_number: string | null;
    manufacturing_date: string | null;
    expiry_date: string | null;
  };
  @CreateDateColumn() created_at: Date;
}

@Entity('inventory_inbound_events')
@Index('IDX_inbound_event_timeline', [
  'organization_id',
  'plan_id',
  'created_at',
])
export class InboundEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') plan_id: string;
  @Column('uuid') actor_id: string;
  @Column({ length: 200 }) actor_name: string;
  @Column({ length: 30 }) kind: string;
  @Column({ type: 'text' }) message: string;
  @Column({ type: 'simple-json', nullable: true }) metadata: Record<
    string,
    unknown
  >;
  @CreateDateColumn() created_at: Date;
}
