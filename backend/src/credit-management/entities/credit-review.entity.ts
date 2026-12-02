import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CREDIT_REVIEW_STATUSES = [
  'pending',
  'approved',
  'rejected',
] as const;
export type CreditReviewStatus = (typeof CREDIT_REVIEW_STATUSES)[number];

/**
 * A limit-review request on a credit account. Approval applies the new
 * limit atomically and writes a limit_change ledger transaction.
 */
@Entity('credit_reviews')
@Check(
  'CHK_credit_review_status',
  "status IN ('pending','approved','rejected')",
)
@Check('CHK_credit_review_limits', 'current_limit >= 0 AND requested_limit >= 0')
@Index('UQ_credit_review_number', ['organization_id', 'review_number'], {
  unique: true,
})
@Index('IDX_credit_review_account', ['organization_id', 'account_id', 'status'])
export class CreditReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  review_number: string;

  @Column('uuid')
  account_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  current_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  requested_limit: number;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: CreditReviewStatus;

  @Column('uuid', { nullable: true })
  requested_by: string | null;

  @Column('uuid', { nullable: true })
  decided_by: string | null;

  @Column({ type: Date, nullable: true })
  decided_at: Date | null;

  @Column({ type: Date, nullable: true })
  applied_at: Date | null;

  @Column({ type: 'text', default: '' })
  decision_note: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
