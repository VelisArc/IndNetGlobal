import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TravelExpenseCategory = {
  FLIGHT: 'flight',
  HOTEL: 'hotel',
  TRAIN: 'train',
  CAB: 'cab',
  RAIL: 'rail',
  MEAL: 'meal',
  ACCOMMODATION: 'accommodation',
  OTHER: 'other',
} as const;
export type TravelExpenseCategory =
  (typeof TravelExpenseCategory)[keyof typeof TravelExpenseCategory];

export const TravelExpensePolicyFlag = {
  WITHIN_POLICY: 'within_policy',
  OVER_LIMIT: 'over_limit',
  PENDING_REVIEW: 'pending_review',
} as const;
export type TravelExpensePolicyFlag =
  (typeof TravelExpensePolicyFlag)[keyof typeof TravelExpensePolicyFlag];

@Entity('travel_expense_items')
@Index(['organizationId'])
@Index(['organizationId', 'claimId'])
@Index(['organizationId', 'category'])
export class TravelExpenseItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'claim_id', length: 60 })
  claimId!: string;

  @Column({
    name: 'category',
    type: 'varchar',
    length: 30,
  })
  category!: TravelExpenseCategory;

  @Column({ length: 300 })
  description!: string;

  @Column({ name: 'merchant', length: 200 })
  merchant!: string;

  @Column({ name: 'spent_at', type: Date })
  spentAt!: string;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({
    name: 'policy_flag',
    type: 'varchar',
    length: 30,
    default: 'within_policy',
  })
  policyFlag!: TravelExpensePolicyFlag;

  @Column({ name: 'policy_limit_amount', type: 'decimal', precision: 14, scale: 2, nullable: true })
  policyLimitAmount!: number | null;

  @Column({ name: 'receipt_file_url', length: 500, nullable: true })
  receiptFileUrl!: string | null;

  @Column({ name: 'receipt_file_name', length: 300, nullable: true })
  receiptFileName!: string | null;

  @Column({ name: 'receipt_mime_type', length: 100, nullable: true })
  receiptMimeType!: string | null;

  @Column({ length: 1000, nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
