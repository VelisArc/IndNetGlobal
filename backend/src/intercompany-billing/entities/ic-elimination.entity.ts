import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const IC_ELIMINATION_TYPES = [
  'profit_in_inventory',
  'dividend',
  'loan_interest',
  'receivable_payable',
  'revenue_cost',
] as const;
export type IcEliminationType = (typeof IC_ELIMINATION_TYPES)[number];

/**
 * One consolidation elimination line. Intercompany profit still sitting in
 * inventory is reversed so consolidated inventory is stated at cost.
 */
@Entity('ic_eliminations')
@Check(
  'CHK_ic_elimination_type',
  "elimination_type IN ('profit_in_inventory','dividend','loan_interest','receivable_payable','revenue_cost')",
)
@Check('CHK_ic_elimination_amount', 'amount >= 0')
@Index('IDX_ic_elimination_period', ['organization_id', 'period'])
@Index('IDX_ic_elimination_transaction', ['organization_id', 'transaction_id'])
export class IcElimination {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  settlement_id: string | null;

  /** Consolidation period the elimination belongs to, YYYY-MM. */
  @Column({ length: 7, default: '' })
  period: string;

  @Column('uuid', { nullable: true })
  transaction_id: string | null;

  @Column({ length: 40, default: '' })
  transaction_number: string;

  @Column({ type: 'varchar', length: 20 })
  elimination_type: IcEliminationType;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  /** Reversed amount. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  amount: number;

  /** Portion of the mirrored cost still held in inventory at period end. */
  @Column({ type: 'numeric', precision: 8, scale: 4, default: 0 })
  unrealised_pct: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}