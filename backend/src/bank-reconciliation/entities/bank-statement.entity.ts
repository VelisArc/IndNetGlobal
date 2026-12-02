import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BANK_STATEMENT_STATUS = [
  'draft',
  'imported',
  'reconciled',
  'archived',
] as const;
export type BankStatementStatus = (typeof BANK_STATEMENT_STATUS)[number];

@Entity('bank_statements')
@Check(
  "CHK_bank_statement_status",
  "status IN ('draft','imported','reconciled','archived')",
)
@Index('UQ_bank_statement_ref', ['organization_id', 'reference'], {
  unique: true,
})
@Index('IDX_bank_statement_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_bank_statement_account', ['organization_id', 'account_number'])
export class BankStatement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  reference: string;

  @Column({ length: 40 })
  account_number: string;

  @Column({ length: 20, default: 'INR' })
  currency: string;

  @Column({ type: Date })
  statement_date: string;

  @Column({ type: Date, nullable: true })
  from_date: string | null;

  @Column({ type: Date, nullable: true })
  to_date: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  opening_balance: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  closing_balance: number;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: BankStatementStatus;

  @Column({ type: 'simple-json', default: '{}' })
  file_metadata: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  import_error: string;

  @Column({ type: 'integer', default: 0 })
  transaction_count: number;

  @Column({ type: 'simple-json', default: '{}' })
  reconciliation_summary: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  uploaded_by: string;

  @Column({ nullable: true })
  imported_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
