import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLLECTION_CASE_STATUSES = [
  'open',
  'in_dispute',
  'promise',
  'escalated',
  'closed',
] as const;
export type CollectionCaseStatus = (typeof COLLECTION_CASE_STATUSES)[number];

export const COLLECTION_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type CollectionPriority = (typeof COLLECTION_PRIORITIES)[number];

export const AGING_BUCKETS = [
  'current',
  '1_30',
  '31_60',
  '61_90',
  'over_90',
] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

/** A collectable overdue invoice/customer exposure assigned to a collector. */
@Entity('collection_cases')
@Check(
  'CHK_collection_case_status',
  "status IN ('open','in_dispute','promise','escalated','closed')",
)
@Check(
  'CHK_collection_case_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check(
  'CHK_collection_case_bucket',
  "aging_bucket IN ('current','1_30','31_60','61_90','over_90')",
)
@Check('CHK_collection_case_amounts', 'outstanding_amount >= 0 AND original_amount >= 0')
@Check('CHK_collection_case_days', 'days_past_due >= 0')
@Index('UQ_collection_case_number', ['organization_id', 'case_number'], {
  unique: true,
})
@Index('IDX_collection_case_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_collection_case_org_bucket', ['organization_id', 'aging_bucket'])
@Index('IDX_collection_case_assigned', ['organization_id', 'assigned_to', 'status'])
export class CollectionCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  case_number: string;

  @Column('uuid')
  customer_id: string;

  @Column({ length: 240, default: '' })
  customer_name: string;

  @Column('uuid', { nullable: true })
  invoice_id: string | null;

  @Column({ length: 80, default: '' })
  invoice_number: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  original_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  outstanding_amount: number;

  @Column({ type: 'integer', default: 0 })
  days_past_due: number;

  @Column({ type: 'varchar', length: 12, default: 'current' })
  aging_bucket: AgingBucket;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: CollectionCaseStatus;

  @Column({ type: 'varchar', length: 12, default: 'medium' })
  priority: CollectionPriority;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column('uuid', { nullable: true })
  policy_id: string | null;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column({ type: Date, nullable: true })
  next_action_date: string | null;

  @Column({ type: 'integer', default: 0 })
  notice_count: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: Date, nullable: true })
  closed_at: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
