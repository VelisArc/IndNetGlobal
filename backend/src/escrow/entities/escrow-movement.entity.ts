import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  JoinColumn,
} from 'typeorm';
import { EscrowMilestone } from './escrow-milestone.entity';

/**
 * Ledger entry for a milestone. Money movements (`fund`, `release`, `refund`)
 * carry a real amount and a linked `payment_transactions` row; `hold`/`unhold`
 * are administrative and always record `amount = 0`;
 */
export const ESCROW_MOVEMENT_TYPES = [
  'fund',
  'release',
  'refund',
  'hold',
  'unhold',
] as const;
export type EscrowMovementType = (typeof ESCROW_MOVEMENT_TYPES)[number];

/** Movement types that move money and therefore link a transaction. */
export const MONETARY_ESCROW_MOVEMENT_TYPES = [
  'fund',
  'release',
  'refund',
] as const;

@Entity('escrow_movements')
@Check(
  'CHK_escrow_movement_type',
  "movement_type IN ('fund','release','refund','hold','unhold')",
)
@Check('CHK_escrow_movement_amount', 'amount >= 0')
@Index('IDX_escrow_movement_org_created', ['organization_id', 'created_at'])
@Index('IDX_escrow_movement_milestone', ['milestone_id', 'created_at'])
export class EscrowMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Owned by this module — deletes cascade with the parent schedule. */
  @Column('uuid')
  milestone_id: string;

  @ManyToOne(() => EscrowMilestone, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'milestone_id' })
  milestone: EscrowMilestone;

  @Column({ type: 'varchar', length: 20, default: 'fund' })
  movement_type: EscrowMovementType;

  /** `hold`/`unhold` are administrative and persist 0. */
  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 60, default: 'escrow' })
  payment_method: string;

  @Column({ length: 200, nullable: true })
  reference: string | null;

  @Column({ length: 300, nullable: true })
  note: string | null;

  @Column('uuid', { nullable: true })
  recorded_by: string | null;

  /**
   * Set for `fund`/`release`/`refund`: the `payment_transactions.id` row written
   * by the same transaction. Never a foreign key — the payment module owns that
   * table and this module only links to it;
   */
  @Column('uuid', { nullable: true })
  payment_transaction_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
