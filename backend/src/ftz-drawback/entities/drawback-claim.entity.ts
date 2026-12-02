import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DRAWBACK_CLAIM_TYPES = [
  'direct_identification',
  'substitution',
  'manufacturing',
  'rejected_merchandise',
  'unused_merchandise',
] as const;
export type DrawbackClaimType = (typeof DRAWBACK_CLAIM_TYPES)[number];

export const DRAWBACK_CLAIM_STATUSES = [
  'draft',
  'filed',
  'under_review',
  'approved',
  'paid',
  'denied',
  'liquidated',
] as const;
export type DrawbackClaimStatus = (typeof DRAWBACK_CLAIM_STATUSES)[number];

/** Statutory duty-drawback recovery claim filed with CBP (19 USC 1313). */
@Entity('db_claims')
@Check(
  'CHK_db_claim_type',
  "claim_type IN ('direct_identification','substitution','manufacturing','rejected_merchandise','unused_merchandise')",
)
@Check(
  'CHK_db_claim_status',
  "status IN ('draft','filed','under_review','approved','paid','denied','liquidated')",
)
@Check(
  'CHK_db_claim_amounts',
  'claimed_amount >= 0 AND broker_fee >= 0 AND net_recovery >= 0 AND liquidation_reserve_pct >= 0 AND liquidation_reserve_amount >= 0',
)

@Index('UQ_db_claim_number', ['organization_id', 'claim_number'], { unique: true })
@Index('IDX_db_claim_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_db_claim_org_period', ['organization_id', 'claim_period_start', 'claim_period_end'])
export class DrawbackClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  claim_number: string;

  @Column({ type: 'varchar', length: 24 })
  claim_type: DrawbackClaimType;

  @Column({ length: 60, default: '19 USC 1313' })
  statute_ref: string;

  @Column({ type: Date })
  claim_period_start: string;

  @Column({ type: Date })
  claim_period_end: string;

  /** ISO week (YYYY-Www) of the export week this claim covers. */
  @Column({ length: 10 })
  filing_week: string;

  /** Server-side aggregate of the drawback lines. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  claimed_amount: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: DrawbackClaimStatus;

  @Column({ type: Date, nullable: true })
  filed_date: string | null;

  /** Five-year statutory deadline computed from the earliest importation. */
  @Column({ type: Date, nullable: true })
  filing_deadline: string | null;

  @Column({ type: 'boolean', default: false })
  late_filing: boolean;

  @Column({ type: Date, nullable: true })
  cbp_paid_date: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  broker_fee: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  broker_fee_pct: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_recovery: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  liquidation_reserve_pct: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  liquidation_reserve_amount: number;

  @Column({ length: 240, default: '' })
  denied_reason: string;

  /** Earliest importation the claim relies on; drives the five-year deadline. */
  @Column({ type: Date, nullable: true })
  import_date: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
