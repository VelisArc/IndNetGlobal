import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type GlAccountType =
  | 'asset'
  | 'liability'
  | 'equity'
  | 'revenue'
  | 'expense'
  | 'cost_of_goods_sold';

export type GlAccountStatus = 'active' | 'inactive' | 'deprecated';

/** Chart of accounts entry - the master list of every general ledger account. */
@Entity('gl_accounts')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'accountType'])
@Index(['organizationId', 'status'])
export class GlAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({
    type: 'varchar',
    name: 'account_type',
    length: 40,
  })
  accountType!: GlAccountType;

  @Column({
    type: 'varchar',
    name: 'normal_balance',
    length: 10,
    default: 'debit',
  })
  normalBalance!: 'debit' | 'credit';

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'active' })
  status!: GlAccountStatus;

  @Column({ name: 'parent_id', nullable: true })
  parentId?: string | null;

  @Column({ type: 'int', name: 'level', default: 0 })
  level!: number;

  @Column({ default: false })
  isPostingAllowed!: boolean;

  @Column({ type: 'decimal', name: 'opening_balance', precision: 18, scale: 2, default: 0 })
  openingBalance!: number;

  @Column({ type: 'decimal', name: 'current_balance', precision: 18, scale: 2, default: 0 })
  currentBalance!: number;

  @Column({ name: 'currency_code', length: 8, default: 'INR' })
  currencyCode!: string;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}
