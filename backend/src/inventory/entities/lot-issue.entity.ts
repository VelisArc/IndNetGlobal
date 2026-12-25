import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('inventory_lot_issues')
@Index('UQ_lot_issue_request', ['item_id', 'client_request_id'], { unique: true })
@Index('IDX_lot_issue_history', ['item_id', 'created_at'])
@Index('IDX_lot_issue_lot', ['lot_id'])
@Index('IDX_lot_issue_reservation', ['reservation_id', 'created_at'])
@Index('UQ_lot_issue_movement', ['movement_id'], { unique: true })
@Index('UQ_lot_issue_reversal', ['reversal_movement_id'], { unique: true })
@Check('CHK_lot_issue_evidence', 'quantity > 0 AND ((reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL AND reversal_movement_id IS NULL) OR (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND reversal_reason IS NOT NULL AND reversal_movement_id IS NOT NULL))')
export class InventoryLotIssue {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') item_id: string;
  @Column('uuid') lot_id: string;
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
