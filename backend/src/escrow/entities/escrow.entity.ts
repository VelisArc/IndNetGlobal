import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

export const ESCROW_STATUSES = [
  'pending',
  'funded',
  'released',
  'refunded',
  'cancelled',
] as const;
export type EscrowStatus = (typeof ESCROW_STATUSES)[number];

export const ESCROW_TRANSITIONS: Record<EscrowStatus, EscrowStatus[]> = {
  pending: ['funded', 'cancelled'],
  funded: ['released', 'refunded', 'cancelled'],
  released: [],
  refunded: [],
  cancelled: [],
};

/**
 * Platform-held funds for one marketplace order. Neither the buyer nor the
 * seller can move money alone: the buyer funds, the buyer or the protection
 * window releases, and a dispute links the hold to the case queue.
 */
@Entity('escrow_holds')
@Check(
  'CHK_escrow_status',
  "status IN ('pending','funded','released','refunded','cancelled')",
)
@Check('CHK_escrow_amount', 'amount > 0')
@Check('CHK_escrow_protection', 'protection_days >= 1')
@Index('UQ_escrow_order', ['marketplace_order_id'], { unique: true })
@Index('IDX_escrow_org_status', ['organization_id', 'status', 'funded_at'])
export class EscrowHold {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  hold_number: string;

  @Column()
  marketplace_order_id: string;

  @Column({ length: 40 })
  order_number: string;

  @Column()
  buyer_org_id: string;

  @Column({ length: 200, default: '' })
  buyer_name: string;

  @Column()
  seller_org_id: string;

  @Column({ length: 200, default: '' })
  seller_name: string;

  @Column({ length: 300, default: '' })
  product_name: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 20, default: 'pending' })
  status: EscrowStatus;

  /** Days after funding before a release may be requested unilaterally. */
  @Column({ default: 7 })
  protection_days: number;

  @Column({ nullable: true })
  funded_at: Date | null;

  @Column({ length: 120, default: '' })
  funding_reference: string;

  @Column({ nullable: true })
  release_due_at: Date | null;

  @Column({ nullable: true })
  released_at: Date | null;

  @Column({ length: 120, default: '' })
  release_reference: string;

  @Column({ nullable: true })
  refunded_at: Date | null;

  @Column({ length: 500, default: '' })
  refund_reason: string;

  @Column({ length: 500, default: '' })
  cancel_reason: string;

  @Column({ nullable: true })
  dispute_id: string | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @VersionColumn()
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Ledger for one hold: funding evidence, releases, refunds and dispute links.
 */
@Entity('escrow_events')
@Index('IDX_escrow_events', ['hold_id', 'created_at'])
export class EscrowEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  hold_id: string;

  @Column({ length: 40 })
  kind: string;

  @Column({ length: 500 })
  message: string;

  @Column({ length: 40, default: '' })
  from_status: string;

  @Column({ length: 40, default: '' })
  to_status: string;

  @Column({ nullable: true })
  actor_id: string | null;

  @Column({ length: 200, default: '' })
  actor_name: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;
}