import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INBOUND_RETURN_STATUSES = [
  'pending',
  'approved',
  'completed',
  'cancelled',
] as const;
export type InboundReturnStatus = (typeof INBOUND_RETURN_STATUSES)[number];

export const INBOUND_RETURN_REASONS = [
  'quality',
  'damaged',
  'wrong_item',
  'expired',
  'over_delivery',
  'other',
] as const;
export type InboundReturnReason = (typeof INBOUND_RETURN_REASONS)[number];

export const INBOUND_RETURN_DISPOSITIONS = [
  'replacement',
  'credit',
  'scrap',
] as const;
export type InboundReturnDisposition =
  (typeof INBOUND_RETURN_DISPOSITIONS)[number];

export const INBOUND_RETURN_RECOVERY_STATUSES = [
  'not_required',
  'awaiting_supplier',
  'acknowledged',
  'in_replacement',
  'credited',
  'settled',
  'disputed',
] as const;
export type InboundReturnRecoveryStatus =
  (typeof INBOUND_RETURN_RECOVERY_STATUSES)[number];

/**
 * A supplier return is a controlled, reversible claim against goods that were
 * previously accepted into stock. It is deliberately separate from the
 * immutable receipt ledger: receipts record what physically arrived, while
 * returns record what was subsequently sent back and why;
 *
 * Lifecycle: pending -> approved -> completed, or pending/approved -> cancelled;
 * Stock only moves when the return is completed. Pending and approved returns
 * reserve returnable quantity on their receipt so the same units cannot be
 * claimed twice;
 *
 * Recovery lifecycle (after completion for replacement/credit dispositions):
 * awaiting_supplier -> acknowledged -> in_replacement / credited -> settled (or disputed);
 */
@Entity('inventory_inbound_returns')
@Check('CHK_inbound_return_quantity', 'quantity > 0')
@Check(
  'CHK_inbound_return_status',
  "status IN ('pending','approved','completed','cancelled')",
)
@Check(
  'CHK_inbound_return_reason',
  "reason IN ('quality','damaged','wrong_item','expired','over_delivery','other')",
)
@Check(
  'CHK_inbound_return_disposition',
  "disposition IN ('replacement','credit','scrap')",
)
@Check(
  'CHK_inbound_return_recovery_status',
  "recovery_status IN ('not_required','awaiting_supplier','acknowledged','in_replacement','credited','settled','disputed')",
)
@Index('UQ_inbound_return_request', ['organization_id', 'client_request_id'], {
  unique: true,
})
@Index('IDX_inbound_return_plan', ['organization_id', 'plan_id', 'created_at'])
@Index('IDX_inbound_return_receipt', [
  'organization_id',
  'receipt_id',
  'status',
])
@Index('IDX_inbound_return_workspace_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_inbound_return_recovery', [
  'organization_id',
  'recovery_status',
  'status',
])
export class InboundReturn {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') plan_id: string;
  @Column('uuid') receipt_id: string;
  @Column('uuid', { nullable: true }) purchase_order_id: string;
  @Column('uuid', { nullable: true }) order_line_id: string;
  @Column('uuid') item_id: string;
  @Column('uuid') warehouse_id: string;
  @Column('uuid', { nullable: true }) lot_id: string;
  @Column({ length: 100 }) sku: string;
  @Column({ length: 300 }) item_name: string;
  @Column({ nullable: true, length: 50 }) unit: string;
  @Column({ length: 200 }) reference: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column({ type: 'varchar', length: 30 }) reason: InboundReturnReason;
  @Column({ type: 'varchar', length: 20 }) disposition: InboundReturnDisposition;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: InboundReturnStatus;
  @Column({ type: 'varchar', length: 30, default: 'not_required' })
  recovery_status: InboundReturnRecoveryStatus;
  @Column({ nullable: true, length: 120 })
  supplier_rma_number: string | null;
  @Column({ nullable: true }) supplier_acknowledged_at: Date | null;
  @Column({ type: 'text', default: '' }) supplier_reference_notes: string;
  @Column('uuid', { nullable: true }) replacement_plan_id: string | null;
  @Column('uuid', { nullable: true }) credit_note_invoice_id: string | null;
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  credit_amount: number | null;
  @Column({ nullable: true, length: 10 }) credit_currency: string | null;
  @Column('uuid', { nullable: true }) settled_by: string | null;
  @Column({ nullable: true, length: 200 }) settler_name: string | null;
  @Column({ nullable: true }) settled_at: Date | null;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ type: 'text', default: '' }) resolution_notes: string;
  @Column('uuid') requested_by: string;
  @Column({ length: 200 }) requester_name: string;
  @Column('uuid', { nullable: true }) approved_by: string;
  @Column({ nullable: true, length: 200 }) approver_name: string;
  @Column({ nullable: true }) approved_at: Date;
  @Column('uuid', { nullable: true }) completed_by: string;
  @Column({ nullable: true, length: 200 }) completer_name: string;
  @Column({ nullable: true }) completed_at: Date;
  @Column('uuid', { nullable: true }) cancelled_by: string;
  @Column({ nullable: true, length: 200 }) canceller_name: string;
  @Column({ nullable: true }) cancelled_at: Date;
  @Column('uuid', { nullable: true }) movement_id: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

