import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Pre-computed account balance as of a period end - used for trial balance. */
@Entity('gl_balances')
@Index(['organizationId'])
@Index(['organizationId', 'accountId', 'periodId'], { unique: true })
@Index(['organizationId', 'periodId'])
export class GlBalance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'account_id' })
  accountId!: string;

  @Column({ name: 'period_id' })
  periodId!: string;

  @Column({ type: 'decimal', name: 'opening_balance', precision: 18, scale: 2, default: 0 })
  openingBalance!: number;

  @Column({ type: 'decimal', name: 'debit_turnover', precision: 18, scale: 2, default: 0 })
  debitTurnover!: number;

  @Column({ type: 'decimal', name: 'credit_turnover', precision: 18, scale: 2, default: 0 })
  creditTurnover!: number;

  @Column({ type: 'decimal', name: 'closing_balance', precision: 18, scale: 2, default: 0 })
  closingBalance!: number;

  @Column({ type: Date, name: 'as_of_date' })
  asOfDate!: Date;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}
