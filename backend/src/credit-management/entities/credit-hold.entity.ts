import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CREDIT_HOLD_TYPES = ['manual', 'auto'] as const;
export type CreditHoldType = (typeof CREDIT_HOLD_TYPES)[number];

export const CREDIT_HOLD_STATUSES = ['active', 'released'] as const;
export type CreditHoldStatus = (typeof CREDIT_HOLD_STATUSES)[number];

/**
 * A hold placed on a credit account. Manual holds are placed by finance
 * staff; auto holds are triggered by the policy threshold. Releasing a hold
 * is itself audited and recorded here.
 */
@Entity('credit_holds')
@Check('CHK_credit_hold_type', "hold_type IN ('manual','auto')")
@Check('CHK_credit_hold_status', "status IN ('active','released')")
@Index('UQ_credit_hold_number', ['organization_id', 'hold_number'], {
  unique: true,
})
@Index('IDX_credit_hold_account', ['organization_id', 'account_id', 'status'])
export class CreditHold {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  hold_number: string;

  @Column('uuid')
  account_id: string;

  @Column({ type: 'varchar', length: 12 })
  hold_type: CreditHoldType;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: CreditHoldStatus;

  @Column('uuid', { nullable: true })
  placed_by: string | null;

  @Column('uuid', { nullable: true })
  released_by: string | null;

  @Column({ type: Date, nullable: true })
  released_at: Date | null;

  @Column({ type: 'text', default: '' })
  release_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
