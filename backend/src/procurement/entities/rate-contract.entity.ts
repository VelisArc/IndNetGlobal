import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RATE_CONTRACT_STATUSES = [
  'draft',
  'active',
  'suspended',
  'expired',
  'terminated',
] as const;
export type RateContractStatus = (typeof RATE_CONTRACT_STATUSES)[number];

export interface RateContractLine {
  sku: string;
  component_name: string;
  unit: string;
  contracted_unit_price: number;
  min_order_qty?: number;
  max_order_qty?: number;
  lead_time_days?: number;
}

/**
 * Standing Supplier Rate Contract / Blanket Supply Agreement;
 * Locks negotiated SKU pricing, order quantity bounds, and spend ceiling
 * across a validity window, allowing one-click compliant PO generation;
 */
@Entity('procurement_rate_contracts')
@Check('CHK_rate_contract_committed', 'committed_amount > 0')
@Check('CHK_rate_contract_consumed', 'consumed_amount >= 0')
@Check(
  'CHK_rate_contract_status',
  "status IN ('draft','active','suspended','expired','terminated')",
)
@Index('UQ_rate_contract_number', ['organization_id', 'contract_number'], {
  unique: true,
})
@Index('IDX_rate_contract_org_status', ['organization_id', 'status', 'end_date'])
export class RateContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  contract_number: string;

  @Column({ length: 250 })
  title: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300 })
  supplier_name: string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RateContractStatus;

  @Column({ type: Date })
  start_date: string;

  @Column({ type: Date })
  end_date: string;

  @Column('decimal', { precision: 15, scale: 2 })
  committed_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  consumed_amount: number;

  @Column({ length: 120, nullable: true })
  payment_terms: string | null;

  @Column({ length: 50, nullable: true })
  incoterms: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  items: RateContractLine[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

