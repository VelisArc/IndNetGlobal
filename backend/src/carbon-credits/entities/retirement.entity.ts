import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum RetirementStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum RetirementPurpose {
  VOLUNTARY_OFFSET = 'voluntary_offset',
  COMPLIANCE = 'compliance',
  CARBON_NEUTRAL_CERTIFICATION = 'carbon_neutral_certification',
  NET_ZERO_COMMITMENT = 'net_zero_commitment',
  PRODUCT_CARBON_FOOTPRINT = 'product_carbon_footprint',
  EVENT_OFFSET = 'event_offset',
  SUPPLY_CHAIN_DECARBONIZATION = 'supply_chain_decarbonization',
  OTHER = 'other',
}

@Entity('carbon_retirements')
@Index(['organization_id', 'status'])
@Index(['project_id', 'retired_at'])
@Index(['beneficiary_type', 'beneficiary_id'])
export class RetirementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  project_id: string;

  @Column({ length: 100, nullable: true })
  credit_serial_numbers: string; // Comma-separated or JSON array

  @Column('numeric', { precision: 20, scale: 3 })
  quantity_tco2e: number;

  @Column({
    type: 'enum',
    enum: RetirementStatus,
    default: RetirementStatus.PENDING,
  })
  status: RetirementStatus;

  @Column({
    type: 'enum',
    enum: RetirementPurpose,
  })
  purpose: RetirementPurpose;

  @Column({ length: 200, nullable: true })
  beneficiary_name: string;

  @Column({ length: 50, nullable: true })
  beneficiary_type: string; // 'organization', 'individual', 'product', 'event'

  @Column({ type: 'uuid', nullable: true })
  beneficiary_id: string;

  @Column({ type: 'jsonb', nullable: true })
  beneficiary_details: Record<string, any>;

  @Column({ nullable: true })
  retired_at: Date;

  @Column({ nullable: true })
  registry_retirement_date: Date;

  @Column({ length: 100, nullable: true })
  registry_retirement_id: string; // Registry-specific retirement ID

  @Column({ length: 100, nullable: true })
  certificate_number: string; // Retirement certificate number

  @Column({ length: 500, nullable: true })
  certificate_url: string; // URL to retirement certificate

  @Column({ type: 'jsonb', nullable: true })
  certificate_data: {
    standard: string;
    project_name: string;
    vintage: number;
    quantity: number;
    retirement_date: Date;
    beneficiary: string;
    purpose: string;
    unique_id: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  transaction_details: {
    transaction_id: string;
    price_per_tonne_usd: number;
    total_cost_usd: number;
    fees_usd: number;
  };

  @Column({ type: 'text', nullable: true })
  public_message: string; // Public retirement message

  @Column({ default: false })
  is_public: boolean; // Show in public registry

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}