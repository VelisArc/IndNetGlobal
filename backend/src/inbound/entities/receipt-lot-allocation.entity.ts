import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('inbound_receipt_lot_allocations')
@Index('UQ_receipt_lot_request', ['organization_id', 'client_request_id'], { unique: true })
@Index('UQ_receipt_lot_active', ['organization_id', 'receipt_id'], { unique: true, where: '"revoked_at" IS NULL' })
@Index('IDX_receipt_lot_history', ['organization_id', 'receipt_id', 'created_at'])
@Check('CHK_receipt_lot_allocation', 'quantity > 0 AND ((revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revoke_reason IS NOT NULL))')
export class ReceiptLotAllocation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') receipt_id: string;
  @Column('uuid') lot_id: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column('text') reason: string;
  @Column('uuid') allocated_by: string;
  @CreateDateColumn() created_at: Date;
  @Column({ nullable: true }) revoked_at: Date;
  @Column('uuid', { nullable: true }) revoked_by: string;
  @Column('text', { nullable: true }) revoke_reason: string;
}
