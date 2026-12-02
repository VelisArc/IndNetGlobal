import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RevenuePerformanceObligation } from './revenue-performance-obligation.entity';

export const REVENUE_CONTRACT_STATUS = [
  'draft',
  'active',
  'completed',
  'suspended',
  'terminated',
  'expired',
] as const;
export type RevenueContractStatus = (typeof REVENUE_CONTRACT_STATUS)[number];

export const REVENUE_CONTRACT_TYPE = [
  'sale_of_goods',
  'sale_of_services',
  'subscription',
  'license',
  'maintenance',
  'support',
  'combination',
  'other',
] as const;
export type RevenueContractType = (typeof REVENUE_CONTRACT_TYPE)[number];

export interface RevenueContractParty {
  party_id: string;
  party_type: 'customer' | 'vendor' | 'partner';
  party_name: string;
  contract_role: string;
}

export interface RevenueContractTerms {
  payment_terms: string;
  billing_frequency: 'monthly' | 'quarterly' | 'annually' | 'one_time' | 'custom';
  currency: string;
  tax_treatment: string;
  discount_terms: string;
  variable_consideration: string;
}

@Entity('revenue_contracts')
@Check(
  'CHK_revenue_contracts_status',
  "status IN ('draft','active','completed','suspended','terminated','expired')",
)
@Check(
  'CHK_revenue_contracts_type',
  "type IN ('sale_of_goods','sale_of_services','subscription','license','maintenance','support','combination','other')",
)
@Index('IDX_revenue_contracts_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_revenue_contracts_org_customer', [
  'organization_id',
  'customer_id',
])
export class RevenueContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  contract_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: RevenueContractType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: RevenueContractStatus;

  @Column({ length: 200, nullable: true })
  customer_id: string | null;

  @Column({ length: 200, nullable: true })
  customer_name: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  parties: RevenueContractParty[];

  @Column({ type: 'simple-json', default: '{}' })
  terms: RevenueContractTerms;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_contract_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_allocated_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_recognized_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_deferred_revenue: number;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  end_date: string | null;

  @Column({ type: Date, nullable: true })
  recognition_start_date: string | null;

  @Column({ nullable: true })
  signed_at: Date | null;

  @Column({ nullable: true })
  effective_at: Date | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(
    () => RevenuePerformanceObligation,
    (po) => po.contract,
    { cascade: true },
  )
  performance_obligations: RevenuePerformanceObligation[];
}
