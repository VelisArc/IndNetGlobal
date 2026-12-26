import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RETURN_STATUSES = [
  'requested',
  'dispatched',
  'acknowledged',
  'credited',
  'closed',
  'cancelled',
  'recovered',
] as const;
export type InboundReturnStatus = (typeof RETURN_STATUSES)[number];
export const ACTIVE_RETURN_STATUSES = [
  'requested',
  'dispatched',
  'acknowledged',
  'credited',
  'closed',
] as const;
export const OPEN_RETURN_STATUSES = [
  'requested',
  'dispatched',
  'acknowledged',
] as const;

export const RETURN_TYPES = ['supplier_return', 'receipt_reversal'] as const;
export type InboundReturnType = (typeof RETURN_TYPES)[number];

export const RETURN_REASON_CATEGORIES = [
  'damaged',
  'wrong_item',
  'quality_failure',
  'over_shipment',
  'duplicate_receipt',
  'expired',
  'other',
] as const;
export type ReturnReasonCategory = (typeof RETURN_REASON_CATEGORIES)[number];

export const RETURN_CREDIT_STATUSES = [
  'none',
  'pending_claim',
  'credited',
  'waived',
] as const;
export type ReturnCreditStatus = (typeof RETURN_CREDIT_STATUSES)[number];

@Entity('inbound_rma_returns')
@Check('CHK_inbound_rma_return_quantity', 'returned_quantity > 0')
@Check('CHK_inbound_return_recovered_quantity', "recovered_quantity >= 0 AND recovered_quantity <= returned_quantity AND (status <> 'recovered' OR recovered_quantity = returned_quantity) AND (recovered_quantity < returned_quantity OR status = 'recovered') AND (status <> 'cancelled' OR recovered_quantity = 0)")
@Check('CHK_inbound_rma_recovered_evidence', "status <> 'recovered' OR (stock_reversed = false AND reverse_movement_id IS NOT NULL AND credit_note_invoice_id IS NULL AND credit_status <> 'credited')")
@Index('UQ_inbound_rma_return_number', ['organization_id', 'return_number'], {
  unique: true,
})
@Index('UQ_inbound_rma_return_request', ['organization_id', 'client_request_id'], {
  unique: true,
})
@Index('UQ_inbound_rma_return_credit', ['organization_id', 'credit_note_invoice_id'], {
  unique: true,
})
@Index('IDX_inbound_rma_return_receipt', ['organization_id', 'receipt_id', 'status'])
@Index('IDX_inbound_rma_return_plan', ['organization_id', 'plan_id', 'created_at'])
@Index('IDX_inbound_rma_return_po', ['organization_id', 'purchase_order_id', 'order_line_id'])
@Index('IDX_inbound_rma_return_status_due', [
  'organization_id',
  'status',
  'expected_resolution_date',
])
export class InboundReturn {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column({ length: 100 }) return_number: string;
  @Column('uuid') plan_id: string;
  @Column('uuid') receipt_id: string;
  @Column('uuid', { nullable: true }) purchase_order_id: string;
  @Column('uuid', { nullable: true }) order_line_id: string;
  @Column({ length: 100, nullable: true }) po_number: string;
  @Column('uuid') warehouse_id: string;
  @Column({ length: 300 }) warehouse_name: string;
  @Column('uuid') item_id: string;
  @Column({ length: 100 }) sku: string;
  @Column({ length: 300 }) item_name: string;
  @Column({ nullable: true, length: 50 }) unit: string;
  @Column({ length: 300, default: '' }) supplier_name: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column('varchar', { length: 30, default: 'supplier_return' })
  return_type: InboundReturnType;
  @Column('decimal', { precision: 12, scale: 4 }) returned_quantity: number;
  @Column('decimal', { precision: 12, scale: 4, default: 0 }) recovered_quantity: number;
  @Column({ default: false }) reopen_commitment: boolean;
  @Column('varchar', { length: 40, default: 'quality_failure' })
  reason_category: ReturnReasonCategory;
  @Column({ type: 'text' }) reason_notes: string;
  @Column('varchar', { length: 20, default: 'requested' })
  status: InboundReturnStatus;
  @Column({ length: 150, default: '' }) carrier: string;
  @Column({ length: 200, default: '' }) tracking_reference: string;
  @Column({ length: 200, default: '' }) supplier_rma_reference: string;
  @Column({ type: 'date', nullable: true }) expected_resolution_date: string;
  @Column({ nullable: true }) dispatched_at: Date;
  @Column({ nullable: true }) acknowledged_at: Date;
  @Column({ nullable: true }) closed_at: Date;
  @Column({ type: 'text', nullable: true }) cancellation_reason: string;
  @Column('varchar', { length: 20, default: 'none' })
  credit_status: ReturnCreditStatus;
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  credit_amount: number;
  @Column({ length: 3, nullable: true }) credit_currency: string;
  @Column('uuid', { nullable: true }) credit_note_invoice_id: string;
  @Column('uuid', { nullable: true }) movement_id: string;
  @Column('uuid', { nullable: true }) reverse_movement_id: string;
  @Column('uuid', { nullable: true }) lot_id: string;
  @Column({ default: true }) stock_reversed: boolean;
  @Column('uuid') requested_by: string;
  @Column({ length: 200 }) requester_name: string;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('inbound_rma_return_events')
@Index('IDX_inbound_rma_return_event_timeline', [
  'organization_id',
  'return_id',
  'created_at',
])
export class InboundReturnEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') return_id: string;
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

/** Immutable physical recoveries, each identified by a client retry key. */
@Entity('inbound_return_recoveries')
@Check('CHK_inbound_return_recovery_quantity', 'quantity > 0')
@Index('UQ_inbound_return_recovery_request', ['organization_id', 'client_request_id'], { unique: true })
@Index('IDX_inbound_return_recovery_history', ['organization_id', 'return_id', 'created_at'])
export class InboundReturnRecovery {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') return_id: string;
  @Column('uuid') client_request_id: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column('uuid') movement_id: string;
  @Column('uuid') actor_id: string;
  @Column('text') reason: string;
  @CreateDateColumn() created_at: Date;
}
