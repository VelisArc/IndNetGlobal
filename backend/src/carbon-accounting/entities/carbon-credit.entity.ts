import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CARBON_CREDIT_TYPE = [
  'verified_emission_reduction',
  'renewable_energy_certificate',
  'carbon_removal',
  'avoided_emission',
  'renewable_energy_credit',
  'custom',
] as const;
export type CarbonCreditType = (typeof CARBON_CREDIT_TYPE)[number];

export const CARBON_CREDIT_STATUS = [
  'issued',
  'available',
  'reserved',
  'retired',
  'cancelled',
  'expired',
] as const;
export type CarbonCreditStatus = (typeof CARBON_CREDIT_STATUS)[number];

export interface CarbonCreditProject {
  project_id: string;
  project_name: string;
  project_type: string;
  location: string;
  standard: string;
  vintage_year: number;
  methodology: string;
}

export interface CarbonCreditTransaction {
  transaction_id: string;
  type: 'purchase' | 'retire' | 'reserve' | 'release' | 'transfer';
  quantity: number;
  price_per_unit: number;
  currency: string;
  counterparty_id?: string | null;
  counterparty_name?: string | null;
  transaction_date: string;
  reference: string;
  notes?: string;
}

@Entity('carbon_credits')
@Check(
  'CHK_carbon_credits_type',
  "type IN ('verified_emission_reduction','renewable_energy_certificate','carbon_removal','avoided_emission','renewable_energy_credit','custom')",
)
@Check(
  'CHK_carbon_credits_status',
  "status IN ('issued','available','reserved','retired','cancelled','expired')",
)
@Index('UQ_carbon_credits_org_credit_id', ['organization_id', 'credit_id'], {
  unique: true,
})
@Index('IDX_carbon_credits_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_carbon_credits_org_type', ['organization_id', 'type', 'status'])
export class CarbonCredit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  credit_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: CarbonCreditType;

  @Column({ type: 'varchar', length: 24, default: 'issued' })
  status: CarbonCreditStatus;

  @Column({ type: 'simple-json', default: '{}' })
  project: CarbonCreditProject;

  @Column({ default: 0 })
  quantity: number;

  @Column({ default: 0 })
  available_quantity: number;

  @Column({ default: 0 })
  retired_quantity: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', default: '[]' })
  transactions: CarbonCreditTransaction[];

  @Column({ type: 'text', default: '' })
  registry_url: string;

  @Column({ length: 100, nullable: true })
  certificate_serial: string | null;

  @Column({ type: Date, nullable: true })
  issue_date: string | null;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 0 })
  transaction_count: number;

  @Column({ nullable: true })
  last_transaction_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
