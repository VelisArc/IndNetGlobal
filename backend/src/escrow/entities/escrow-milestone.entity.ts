import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * How a milestone tranche is unlocked;
 *
 * - `percent`      — released once the configured percentage of the PO value is
 *                    accredited (schedule-driven, finance controlled);
 * - `on_receipt`   — released against a goods receipt (GRN) reference;
 * - `on_invoice`   — released against a supplier invoice reference;
 * - `manual`       — released only by an explicit action;
 */
export const ESCROW_RELEASE_RULES = [
  'percent',
  'on_receipt',
  'on_invoice',
  'manual',
] as const;
export type EscrowReleaseRule = (typeof ESCROW_RELEASE_RULES)[number];

/** Milestone lifecycle. `held` freezes funds already in escrow. */
export const ESCROW_MILESTONE_STATUSES = [
  'pending',
  'funded',
  'held',
  'released',
  'refunded',
  'cancelled',
] as const;
export type EscrowMilestoneStatus = (typeof ESCROW_MILESTONE_STATUSES)[number];

/** Statuses that still expose money on the escrow ledger. */
export const OPEN_ESCROW_MILESTONE_STATUSES = [
  'pending',
  'funded',
  'held',
] as const;

/**
 * Purchase-order statuses (from `procurement_purchase_orders.status`) that can
 * never take new escrow money: `rejected`, `cancelled` and `closed` have no
 * outgoing transition in the procurement state machine;
 */
export const TERMINAL_PO_STATUSES_FOR_ESCROW = [
  'cancelled',
  'closed',
  'rejected',
] as const;

@Entity('escrow_milestones')
@Check(
  'CHK_escrow_milestone_rule',
  "release_rule IN ('percent','on_receipt','on_invoice','manual')",
)
@Check(
  'CHK_escrow_milestone_status',
  "status IN ('pending','funded','held','released','refunded','cancelled')",
)
@Check('CHK_escrow_milestone_amount', 'amount > 0')
@Index('IDX_escrow_milestone_org_status', [
  'organization_id',
  'status',
  'due_date',
])
@Index('UQ_escrow_milestone_po_sequence', ['purchase_order_id', 'sequence'], {
  unique: true,
})
@Index('IDX_escrow_milestone_po', ['purchase_order_id'])
export class EscrowMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /**
   * Plain column on purpose: the procurement module owns the purchase order and
   * this module must stay readable-only against it (no cross-module FK, no
   * cascade into another domain's aggregate);
   */
  @Column('uuid')
  purchase_order_id: string;

  /** Denormalised so the ledger renders without a procurement join. */
  @Column({ length: 120 })
  po_number: string;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  /** 1..n position inside the purchase-order schedule. */
  @Column({ type: 'int', default: 1 })
  sequence: number;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 500, default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'percent' })
  release_rule: EscrowReleaseRule;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('date', { nullable: true })
  due_date: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: EscrowMilestoneStatus;

  /** GRN / invoice reference captured at release time. */
  @Column({ length: 200, nullable: true })
  evidence_reference: string | null;

  @Column({ nullable: true })
  funded_at: Date | null;

  @Column({ nullable: true })
  released_at: Date | null;

  @Column('uuid', { nullable: true })
  released_by: string | null;

  @Column({ length: 500, nullable: true })
  release_note: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
