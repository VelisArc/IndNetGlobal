import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { BankAccount } from './bank-account.entity';
import { FinancialTransaction } from './financial-transaction.entity';

export enum ReconciliationStatus {
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DISCREPANCY = 'discrepancy',
  ADJUSTED = 'adjusted',
}

@Entity('bank_reconciliations')
@Index(['organization_id', 'bank_account_id', 'statement_date'])
@Index(['organization_id', 'status'])
export class BankReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  reconciliation_number: string;

  @Column({ type: 'date' })
  @Index()
  statement_date: Date;

  @Column({ type: 'date', nullable: true })
  completed_date: Date;

  @Column({
    type: 'enum',
    enum: ReconciliationStatus,
    default: ReconciliationStatus.IN_PROGRESS,
  })
  status: ReconciliationStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  statement_starting_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  statement_ending_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  book_starting_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  book_ending_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  adjusted_bank_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  adjusted_book_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  difference: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  bank_account_id: string;

  @ManyToOne(() => BankAccount, (ba) => ba.reconciliations)
  @JoinColumn({ name: 'bank_account_id' })
  bank_account: BankAccount;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => FinancialTransaction, (txn) => txn.bank_reconciliation)
  matched_transactions: FinancialTransaction[];

  // Computed properties
  get is_balanced(): boolean {
    return Math.abs(this.difference) < 0.01;
  }

  get is_completed(): boolean {
    return this.status === ReconciliationStatus.COMPLETED;
  }
}
