import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WORKING_CAPITAL_PRODUCT_TYPE = [
  'reverse_factoring',
  'supply_chain_finance',
  'early_payment',
  'inventory_financing',
  'receivables_financing',
] as const;
export type WorkingCapitalProductType = (typeof WORKING_CAPITAL_PRODUCT_TYPE)[number];

export const WORKING_CAPITAL_STATUS = [
  'draft',
  'proposed',
  'approved',
  'active',
  'repaid',
  'defaulted',
  'archived',
] as const;
export type WorkingCapitalStatus = (typeof WORKING_CAPITAL_STATUS)[number];

export interface WorkingCapitalParty {
  party_id: string;
  name: string;
  role: 'buyer' | 'supplier' | 'financier';
  credit_limit?: number;
}

export interface WorkingCapitalTranche {
  tranche_id: string;
  invoice_id: string;
  invoice_amount: number;
  discount_rate_pct: number;
  amount_advanced: number;
  status: string;
  due_date?: string;
}

@Entity('working_capital_programs')
@Index('IDX_wc_org_status', ['organization_id', 'status'])
@Index('IDX_wc_org_product', ['organization_id', 'product_type'])
export class WorkingCapitalProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  program_name: string;

  @Column({ type: 'varchar', length: 40 })
  product_type: WorkingCapitalProductType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: WorkingCapitalStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_facility_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_utilized_amount: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  average_discount_rate_pct: number;

  @Column({ type: 'simple-json', default: '[]' })
  parties: WorkingCapitalParty[];

  @Column({ type: 'simple-json', default: '[]' })
  tranches: WorkingCapitalTranche[];

  @Column({ type: 'text', nullable: true })
  terms_and_conditions: string | null;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  maturity_date: string | null;

  @Column({ type: 'int', default: 0 })
  supplier_count: number;

  @Column({ type: 'int', default: 0 })
  invoice_count: number;

  @Column({ type: 'int', default: 0 })
  financed_invoice_count: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
