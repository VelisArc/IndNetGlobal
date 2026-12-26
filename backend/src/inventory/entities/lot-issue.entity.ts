import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('inventory_lot_issues')
@Index('UQ_lot_issue_request', ['item_id', 'client_request_id'], { unique: true })
@Index('IDX_lot_issue_history', ['item_id', 'created_at'])
@Index('IDX_lot_issue_lot', ['lot_id'])
@Index('IDX_lot_issue_reservation', ['reservation_id', 'created_at'])
@Index('UQ_lot_issue_movement', ['movement_id'], { unique: true })
@Index('UQ_lot_issue_reversal', ['reversal_movement_id'], { unique: true })
@Check('CHK_lot_issue_evidence', 'quantity > 0 AND ((reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL AND reversal_movement_id IS NULL) OR (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND reversal_reason IS NOT NULL AND reversal_movement_id IS NOT NULL))')
@Check('CHK_lot_disposition', "(disposition = 'issue' AND disposal_category IS NULL) OR (disposition = 'disposal' AND disposal_category IS NOT NULL AND disposal_category IN ('expired', 'damaged', 'contaminated', 'recalled', 'other') AND reservation_id IS NULL AND reversed_at IS NULL)")
@Check('CHK_issue_lot_or_reservation', "lot_id IS NOT NULL OR (reservation_id IS NOT NULL AND disposition = 'issue')")
export class InventoryLotIssue {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') item_id: string;
  @Column('uuid', { nullable: true }) lot_id: string | null;
  @Column('varchar', { length: 20, default: 'issue' }) disposition: 'issue' | 'disposal';
  @Column('varchar', { length: 20, nullable: true }) disposal_category: string | null;
  @Column('uuid', { nullable: true }) reservation_id: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @Column('decimal', { precision: 12, scale: 4 }) quantity: number;
  @Column({ length: 200 }) reference: string;
  @Column('text') reason: string;
  @Column('uuid') movement_id: string;
  @Column('uuid') issued_by: string;
  @CreateDateColumn() created_at: Date;
  @Column({ nullable: true }) reversed_at: Date;
  @Column('uuid', { nullable: true }) reversed_by: string;
  @Column('text', { nullable: true }) reversal_reason: string;
  @Column('uuid', { nullable: true }) reversal_movement_id: string;
}
