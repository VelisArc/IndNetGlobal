import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECON_MATCH_TYPE = ['auto', 'manual', 'rule_based'] as const;
export type ReconMatchType = (typeof RECON_MATCH_TYPE)[number];

@Entity('reconciliation_matches')
@Check(
  "CHK_recon_match_type",
  "match_type IN ('auto','manual','rule_based')",
)
@Index('IDX_recon_match_session', ['reconciliation_session_id'])
@Index('IDX_recon_match_bank_tx', ['bank_transaction_id'])
@Index('UQ_recon_match_bank_tx', ['bank_transaction_id'], {
  unique: true,
  where: 'reconciliation_matches.deleted_at IS NULL',
})
export class ReconciliationMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  reconciliation_session_id: string;

  @Column()
  bank_transaction_id: string;

  @Column('uuid')
  matched_document_id: string;

  @Column({ length: 40 })
  matched_document_type: string; // invoice, payment, purchase_order, etc;

  @Column({ length: 40 })
  matched_document_number: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  matched_amount: number;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  match_type: ReconMatchType;

  @Column({ default: 100 })
  match_confidence: number;

  @Column({ type: 'text', default: '' })
  match_reason: string;

  @Column({ type: 'text', default: '' })
  matched_by: string;

  @Column({ nullable: true })
  matched_at: Date | null;

  @Column({ nullable: true })
  deleted_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
