import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CarbonProjectEntity } from './carbon-project.entity';

export enum CreditStatus {
  ISSUED = 'issued',
  HELD = 'held',
  LISTED = 'listed',
  SOLD = 'sold',
  RETIRED = 'retired',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  TRANSFERRING = 'transferring',
}

export enum CreditVintage {
  Y2020 = 2020,
  Y2021 = 2021,
  Y2022 = 2022,
  Y2023 = 2023,
  Y2024 = 2024,
  Y2025 = 2025,
  Y2026 = 2026,
}

@Entity('carbon_credits')
@Index(['project_id', 'status'])
@Index(['serial_number'], { unique: true })
@Index(['vintage', 'status'])
@Index(['owner_account_id', 'status'])
export class CarbonCreditEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  project_id: string;

  @ManyToOne(() => CarbonProjectEntity, (p) => p.credits, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: CarbonProjectEntity;

  @Column({ length: 100, unique: true })
  serial_number: string; // Standard-specific serial number

  @Column({ length: 100 })
  registry: string; // 'vcs', 'gold_standard', etc;

  @Column({
    type: 'enum',
    enum: CreditVintage,
  })
  vintage: number;

  @Column('numeric', { precision: 20, scale: 3 })
  quantity_tco2e: number; // Tonnes CO2e

  @Column({
    type: 'enum',
    enum: CreditStatus,
    default: CreditStatus.ISSUED,
  })
  status: CreditStatus;

  @Column({ type: 'uuid', nullable: true })
  owner_account_id: string; // Registry account

  @Column({ length: 100, nullable: true })
  owner_organization_id: string;

  @Column({ nullable: true })
  issuance_date: Date;

  @Column({ nullable: true })
  listing_price_usd: number; // Price per tonne

  @Column({ nullable: true })
  listed_at: Date;

  @Column({ nullable: true })
  sold_at: Date;

  @Column({ nullable: true })
  sold_price_usd: number;

  @Column({ type: 'uuid', nullable: true })
  buyer_organization_id: string;

  @Column({ nullable: true })
  retired_at: Date;

  @Column({ type: 'uuid', nullable: true })
  retired_by: string;

  @Column({ type: 'text', nullable: true })
  retirement_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  retirement_beneficiary: {
    name: string;
    type: 'organization' | 'individual' | 'event' | 'product';
    reference_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  transaction_history: Array<{
    type: 'issuance' | 'transfer' | 'listing' | 'sale' | 'retirement' | 'cancellation';
    from_account: string;
    to_account: string;
    quantity: number;
    price_usd?: number;
    transaction_id: string;
    timestamp: Date;
    block_hash?: string; // If on blockchain
  }>;

  @Column({ type: 'jsonb', nullable: true })
  attributes: {
    additionality_verified: boolean;
    permanence_risk: 'low' | 'medium' | 'high';
    leakage_risk: 'low' | 'medium' | 'high';
    co_benefits_verified: boolean;
    sdg_contributions: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}