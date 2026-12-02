import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const POOL_STATUSES = [
  'draft',
  'open',
  'locked',
  'fulfilled',
  'cancelled',
  'expired',
] as const;
export type PoolStatus = (typeof POOL_STATUSES)[number];

export const PARTICIPANT_STATUSES = [
  'committed',
  'withdrawn',
  'fulfilled',
] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

/**
 * Volume price tier: once the pool's committed quantity reaches `min_qty`,
 * every participant's locked unit price drops to `unit_price`.
 */
export interface PoolTier {
  min_qty: number;
  unit_price: number;
}

/**
 * A consortium (group-buying) pool hosted by one organisation. Other
 * organisations join by committing quantity; the more quantity committed,
 * the lower the locked unit price through the tier table.
 *
 * Lifecycle: draft -> open -> locked -> fulfilled. draft/open -> cancelled,
 * open past ends_at -> expired (swept by the hourly runner).
 */
@Entity('group_buying_pools')
@Check(
  'CHK_gb_pool_status',
  "status IN ('draft','open','locked','fulfilled','cancelled','expired')",
)
@Check('CHK_gb_pool_target', 'target_quantity > 0')
@Check('CHK_gb_pool_committed', 'committed_quantity >= 0')
@Index('UQ_gb_pool_number', ['organization_id', 'pool_number'], {
  unique: true,
})
@Index('IDX_gb_pool_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_gb_pool_open_ends', ['status', 'ends_at'])
export class GroupPool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Hosting organisation. */
  @Column()
  organization_id: string;

  @Column({ length: 40 })
  pool_number: string;

  @Column({ length: 240 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 120, nullable: true })
  product_id: string | null;

  @Column({ length: 300 })
  product_name: string;

  @Column({ length: 120, default: '' })
  product_sku: string;

  @Column({ length: 120, default: '' })
  category: string;

  @Column({ length: 30, default: 'pcs' })
  unit: string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  /** Unit price before any volume tier applies. */
  @Column('decimal', { precision: 15, scale: 2 })
  base_unit_price: number;

  /** Volume tiers, ascending by min_qty. Empty array = flat base price. */
  @Column({ type: 'simple-json', default: '[]' })
  tiers: PoolTier[];

  @Column('int')
  target_quantity: number;

  @Column('int', { default: 0 })
  committed_quantity: number;

  /** Minimum quantity a single participant must commit. */
  @Column('int', { default: 1 })
  min_commit_per_org: number;

  /** Optional cap on the number of participating organisations. */
  @Column('int', { nullable: true })
  max_participants: number | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: PoolStatus;

  @Column({ type: Date, nullable: true })
  starts_at: Date | null;

  @Column({ type: Date, nullable: true })
  ends_at: Date | null;

  @Column({ length: 200, default: '' })
  delivery_location: string;

  @Column({ length: 40, default: 'DAP' })
  incoterms: string;

  @Column({ length: 120, default: 'Net 30' })
  payment_terms: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ length: 120, nullable: true })
  created_by: string | null;

  @Column({ type: Date, nullable: true })
  published_at: Date | null;

  @Column({ type: Date, nullable: true })
  locked_at: Date | null;

  @Column({ type: Date, nullable: true })
  fulfilled_at: Date | null;

  @Column({ type: Date, nullable: true })
  cancelled_at: Date | null;

  @Column({ length: 300, nullable: true })
  cancel_reason: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * One organisation's commitment inside a pool. The unit price is locked at
 * join time based on the tier the pool's total committed quantity reaches,
 * so later (larger) commitments cannot retroactively change it.
 */
@Entity('group_buying_pool_participants')
@Check(
  'CHK_gb_participant_status',
  "status IN ('committed','withdrawn','fulfilled')",
)
@Check('CHK_gb_participant_qty', 'committed_quantity > 0')
@Index('UQ_gb_participant_pool_org', ['pool_id', 'organization_id'], {
  unique: true,
})
@Index('IDX_gb_participant_org_status', ['organization_id', 'status'])
@Index('IDX_gb_participant_pool_status', ['pool_id', 'status'])
export class GroupPoolParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  pool_id: string;

  /** Participating (buyer) organisation. */
  @Column()
  organization_id: string;

  @Column({ length: 200, default: '' })
  participant_org_name: string;

  @Column('int')
  committed_quantity: number;

  @Column('decimal', { precision: 15, scale: 2 })
  unit_price_at_commit: number;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column({ type: 'varchar', length: 24, default: 'committed' })
  status: ParticipantStatus;

  @Column({ type: Date, nullable: true })
  joined_at: Date | null;

  @Column({ type: Date, nullable: true })
  withdrawn_at: Date | null;

  @Column({ length: 120, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
